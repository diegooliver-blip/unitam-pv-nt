# ARQUITECTURA — UNITAM PV-NT (PRUEBA 2)

Documento para quien diseñe el backend definitivo (revisión de arquitectura AWS).
Describe **lo que hay en el código hoy**, no lo que se planea, salvo en §6, donde cada
propuesta va marcada como **recomendación**.

- Base: commit `5c270f2` más los cambios sin commit del árbol de trabajo al 2026-09-28
  (entre ellos, el traslado de los índices de logotipos a `src/server/logotipos/`).
- Toda afirmación lleva `archivo:línea`. Las líneas son del árbol de trabajo en esa fecha.
- Lo que está fuera de este repo (código del ERP) se marca como **externo** y no se verificó
  desde aquí.

---

## 1. Qué es y qué no es

| Es | No es |
| --- | --- |
| El **punto de venta de mostrador** de sucursal: una web en tablet para levantar pedidos de uniformes (cliente → prendas y tallas → bordado → cierre con firma y cobro). | El sistema de registro. El **ERP "NT"** (SQL Server `[UNITAM]` en `172.16.0.17`, red interna) sigue siendo la fuente oficial de clientes, logotipos, inventario y pedidos (`conocimiento/negocio/contrato-logotipo-nt.md:26`). |
| El reemplazo de la **pantalla de pedidos del ERP de escritorio** (`README.md`, `CLAUDE.md` §"Qué es este proyecto"). | Un ERP nuevo: no hay inventario, facturación CFDI, autorización de logotipos ni cartera. |
| Una app TanStack Start (React 19 + SSR + funciones de servidor) compilada con Nitro y desplegada hoy en **Vercel** (`vite.config.ts:40-45`, `src/lib/cabeceras-seguridad.ts:7-23`). | Una app conectada al ERP: **hoy no hay ninguna conexión en vivo con el NT**. Los catálogos entran como archivos generados; el alta de logotipos tiene puerto real escrito pero sin URL (`src/lib/alta-nt/puerto.ts:113-211`). |
| Un pipeline de arte **en el navegador**: foto → vector → medida en cm → hilos → alta de logotipo lista para el NT. | Un servicio de imágenes del lado del servidor: el servidor nunca procesa píxeles. |

Consecuencia de diseño que ordena todo: **el pedido se levanta contra una base propia**
(Supabase/Postgres, tablas `pv_*`) y el NT todavía no recibe nada. La integración con el NT es
la pieza pendiente más grande (§4.6, §6.2).

---

## 2. Mapa del sistema

### 2.1 Despliegue hoy

```
  Tablet de mostrador (iPad, navegador)              Celular del cliente (sin cuenta)
  ┌──────────────────────────────────────┐          ┌────────────────────────────┐
  │ React SSR hidratado                  │          │ /subir/$sesion             │
  │ · estado del pedido (pedido-erp.tsx) │          │ · normalizarImagen         │
  │ · motor de precios (calculo.ts)      │          │ · codificarParaViajar      │
  │ · pipeline de arte + ONNX (WASM)     │          └─────────────┬──────────────┘
  │ · borrador en localStorage           │                        │ publicarLogo (POST)
  └───────────────┬──────────────────────┘                        │ estadoDelRelevo (GET)
                  │ server functions (POST/GET /_serverFn/…)       │
                  ▼                                                ▼
  ┌─────────────────────────────────────────────────────────────────────────────┐
  │ Vercel Function (Nitro, Node 24) — src/server.ts → src/start.ts             │
  │  request mw: cabeceras de seguridad · página de error · CSRF                │
  │  function mw: attachSupabaseAuth (cliente) · contextoDePlataforma (servidor)│
  │  · índices server-only: 4 329 clientes, 26 859 logotipos (*.server.ts)      │
  │  · límites de frecuencia y presupuesto RENO en MEMORIA DE LA INSTANCIA      │
  └──────┬──────────────────────┬──────────────────────┬────────────────────────┘
         │ service_role          │ HTTPS (opcional)      │ HTTPS multipart (sin URL hoy)
         ▼                       ▼                       ▼
  ┌──────────────┐        ┌───────────────┐       ┌──────────────────────────────┐
  │ Supabase     │        │ OpenAI        │       │ Fachada del NT (NO EXISTE)   │
  │ Postgres     │        │ (RENO; nadie  │       │ POST /logotipos/alta         │
  │ pv_* +       │        │ lo llama hoy) │       │  ───► SQL Server 172.16.0.17 │
  │ relevo_logo  │        └───────────────┘       └──────────────────────────────┘
  │ Auth (JWT)   │
  └──────────────┘   Estático: arte de logotipos en azureblobunitamadmin.blob.core.windows.net
                     (src/lib/cabeceras-seguridad.ts:47); modelo ONNX en /modelos (8.9 MB).
```

Camino **provisional** de datos del ERP: `scripts/exportar-del-erp.ps1` (corre dentro de la
LAN, solo `SELECT`) → CSV en `datos-reales/importar/` → `npm run datos:importar`
(`scripts/importar-erp.mjs`) → JSON/TS generados que se empaquetan en el build.

### 2.2 Rutas

| Ruta | Archivo | Qué es | Notas |
| --- | --- | --- | --- |
| `/` | `src/routes/index.tsx` | El flujo del pedido: momentos Armar (pasos 1-3) y Cerrar (paso 4). | Única ruta de producto. |
| `/logotipo` | `src/routes/logotipo.tsx` | Ajuste del bordado: subir arte (tablet o QR), pipeline, medida, alta NT simulada. | Importa el pipeline dinámico (`logotipo.tsx:141`, `:207`); sondea `consultarLogo` (`:855-856`). |
| `/subir/$sesion` | `src/routes/subir.$sesion.tsx` | Pantalla del **celular del cliente** que abre el QR. | Llama `estadoDelRelevo` (`:68`) y `publicarLogo` (`:109`). |
| `/logotipo/banco` | `src/routes/logotipo_.banco.tsx` | Banco de medición del pipeline. | Solo en desarrollo: `notFound()` si no es DEV (`:35`). |
| `/datos` | `src/routes/datos.tsx` | Tablero de procedencia de datos. | Solo en desarrollo (`:20`). |
| raíz | `src/routes/__root.tsx` | Layout, fuentes, `QueryClient`. | — |

### 2.3 Módulos de cliente relevantes para el backend

| Módulo | Qué hace | Por qué importa al backend |
| --- | --- | --- |
| `src/lib/pedido-erp.tsx` | Estado único del pedido (`PedidoProvider`), borrador en `localStorage`, `confirmar` (`:635-697`). | Genera la llave de idempotencia (`:626-629`, `nuevaLlave` `:841`) y llama `levantarPedido` (`:666`). |
| `src/lib/pedido-solicitud.ts` | Traduce el estado a `SolicitudLevantarPedido` **sin precios** (`armarSolicitud` `:94`); desarma errores (`falloDeLlamada` `:157`). | Único productor del contrato del lado cliente. |
| `src/lib/calculo.ts` | Motor de importes y totales (`calcularTotales` `:373`). | **Mismo código** en tablet y servidor. |
| `src/lib/cierre.ts` | Reglas que impiden levantar (`bloqueosParaLevantar` `:387`). | Corre en los dos lados. |
| `src/lib/pago.ts` | Formas de pago, faltantes de cobro (`faltaParaCobrar` `:247`). | Corre en los dos lados. |
| `src/lib/centavos.ts` | Redondeo a centavos al par, como `decimal.Round` de .NET (`aCentavos` `:27`, `redondear` `:40`). | Evita diferencias de centavo entre firma y servidor. |
| `src/lib/precio-de-partida.ts` | Precio oficial lista × SKU × talla (`precioOficialDe` `:20`). | El servidor busca aquí; nunca lo recibe. |
| `src/lib/entrada-de-imagen.ts` | Puerta única de imágenes (`normalizarImagen` `:234`). | Todo el arte sale de aquí como PNG. |
| `src/lib/vector/**` | Pipeline de arte (pre-análisis, detector ONNX, fondo, contorno, trazo, medida). | 100 % navegador (ver §6.8). |
| `src/lib/alta-nt/**` | Contrato, armador, JPG y puerto hacia el NT. | Define lo que la fachada del NT debe aceptar. |
| `src/lib/relay-logo.ts` | Relevo celular → tablet (funciones de servidor). | Mueve hasta ~4 MB por llamada. |

### 2.4 Funciones de servidor

Todas pasan por `contextoDePlataforma` (global en `src/start.ts:46-49`; varias además lo
declaran explícito). Límites de `src/server/plataforma/limites.ts:147-159`, contados por
`fn|actor` donde actor = `u:<sub>` o `ip:<ip>` (`limites.ts:178-179`).

| Función | Archivo | Método | Entrada (zod) | Auth | Límite/min | Qué hace | Efectos |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `levantarPedido` | `src/server/pedidos/levantar.ts:29` | POST | `SolicitudLevantarPedido` estricto (`src/server/pedidos/contrato.ts:170`) | `AUTH_MODO` | 30 | Recalcula, idempotencia, firma, bloqueos, folio, guarda (`servicio.ts:87-189`). | Escribe `pv_pedidos`, `pv_partidas`, `pv_pagos`, `pv_evidencia_firma`, `pv_bitacora`; consume folio. |
| `buscarClientesDelERP` | `src/server/clientes/directorio.ts:39` | GET | `{ q ≤80, limite 1..20 }` (`:34-37`, no estricto) | `AUTH_MODO` | 90 | Busca en el índice server-only; <3 letras no busca. | Ninguno. Devuelve ≤20 `[nombre, clave]`. |
| `revisarClaveEnDirectorio` | `src/server/clientes/directorio.ts:70` | GET | `{ nombre? ≤200, clave? ≤40 }` (`:54-59`) | `AUTH_MODO` | 90 | Propone clave para un nombre; dice si una clave existe. | Ninguno. |
| `buscarLogotipos` | `src/server/logotipos/catalogo.ts:56` | GET | `{ q ≤80, cliente? ≤200, limite 1..30 }` estricto (`:49-54`) | `AUTH_MODO` | 90 | Busca logotipos por clave/descripción; marca `delCliente` sin revelar el nombre. | Ninguno. |
| `logotiposDelCliente` | `src/server/logotipos/catalogo.ts:80` | GET | `{ cliente ≤200, limite 1..30 }` estricto (`:75-78`) | `AUTH_MODO` | 60 | Logotipos a nombre **exacto** del cliente. | Ninguno. |
| `publicarLogo` | `src/lib/relay-logo.ts:313` | POST | `{ sesion ≤64, dataUrl ≤~5.6 M car., nombre ≤255 }` (`:305-309`) | **Exenta** (`SIN_CUENTA`, `contexto.ts:79-82`) | 20 | Valida sesión, MIME (PNG/JPEG/WEBP) y 4 MB; guarda. | Upsert en `relevo_logo` (o `Map` en memoria) + borra vencidos (`:188-201`). |
| `estadoDelRelevo` | `src/lib/relay-logo.ts:358` | GET | — | **Exenta** | 30 | ¿Hay almacén compartido? ¿arrancan las funciones? | Lectura de `relevo_logo`. |
| `consultarLogo` | `src/lib/relay-logo.ts:330` | GET | `{ sesion ≤64 }` | `AUTH_MODO` | 240 | Recoge el arte de la sesión (un solo uso). | **Borra** la fila al entregarla (`:233`). |
| `enviarAltaAlNT` | `src/lib/alta-nt/enviar.ts:98` | POST | Estructura de `AltaDeLogotipoNT` con topes (`:47-89`, no estricto) | `AUTH_MODO` | 10 | Revalida (`validarAlta`) y manda al NT, o simula. | Hoy ninguno (puerto simulado). **Ninguna pantalla la llama.** |
| `pensar` | `src/lib/reno/cerebro.ts:727` | POST | `{ mensajes ≤30×4 000, contexto ≤256 KB }` (`:706-725`) | `AUTH_MODO` | 30 | Turno del asistente RENO contra OpenAI o motor local. | Llamada pagada a OpenAI; presupuesto en memoria (`reno/registro.ts:79-90`). **Ninguna pantalla la llama.** |
| `cotizar` | `src/lib/reno/cotizar.ts:239` | POST | `SolicitudDeCotizacion` estricto, ≤12 escenarios (`:179-181`) | `AUTH_MODO` | 60 | Cotiza escenarios con precios oficiales. | Ninguno. **Ninguna pantalla la llama.** |

`AUTH_MODO` (`src/lib/entorno-servidor.ts:48-58`): `registrar` (omisión) deja pasar sin sesión
y registra `sin-autenticar`; `obligatorio` responde 401 `NO_AUTENTICADO`. Un valor mal escrito
cuenta como `obligatorio`. **Hoy no hay pantalla de login**, así que en la práctica ninguna
llamada lleva JWT (`src/integrations/supabase/auth-attacher.ts`).

### 2.5 Cadena de middleware

```
petición HTTP
  └─ requestMiddleware (src/start.ts:48)
       1. securityHeadersMiddleware   CSP, HSTS, XFO… sobre toda respuesta   (start.ts:13-17)
       2. errorMiddleware             excepción → página 500 genérica         (start.ts:19-32)
       3. csrfMiddleware              solo handlerType === "serverFn"         (start.ts:37-39)
  └─ functionMiddleware (src/start.ts:47)
       1. attachSupabaseAuth  [cliente]  pone Authorization: Bearer <jwt> si hay sesión
       2. contextoDePlataforma [servidor] (src/server/plataforma/contexto.ts:169-257)
            a. x-request-id: reutiliza si /^[A-Za-z0-9-]{8,64}$/, si no randomUUID (:182-183)
            b. JWT → supabase.auth.getUser(token), caché 60 s por token (:95-141)
            c. AUTH_MODO / SIN_CUENTA → 401 o sigue (:209-211)
            d. límite de frecuencia fn|actor (:214-226) → 429 + retry-after
            e. next() → inputValidator (zod) → handler
            f. log JSON de una línea por llamada, sin PII (:161-165)
            g. cualquier excepción → ErrorTipado, estado HTTP, mensaje con código y ref (:233-255)
```

### 2.6 Datos en reposo

**Supabase / Postgres** (`supabase/migrations/`, proyecto en `supabase/config.toml`). RLS
encendida y **cero políticas** en todas las tablas de PRUEBA 2: solo `service_role` entra.

| Tabla / función | Migración | Contenido | Escribe |
| --- | --- | --- | --- |
| `pv_folios` | `20260927120000_pedidos_folios_bitacora.sql:38-43` | Último número por serie (1-2 caracteres). | `pv_siguiente_folio` |
| `pv_siguiente_folio(serie)` | `…:45-57` | `INSERT … ON CONFLICT DO UPDATE ultimo+1 RETURNING` (atómico). | `PedidosEnSupabase.siguienteFolio` (`src/server/pedidos/repositorio.ts:221-226`) |
| `pv_pedidos` | `…:63-99` | Encabezado, cliente y fiscales, montos calculados, `total_firmado`, `llave_idempotencia UNIQUE`, `huella_solicitud`, `registro JSONB` completo. CHECKs: `tasa_iva IN (0.16,0.08)`, `apartado > 0 AND apartado <= total` (`:86`). | `pv_guardar_pedido` |
| `pv_partidas` | `…:103-116` | Renglón: modelo, lista, SKU, talla, cantidad 1-99, `precio_unitario` del servidor, `bordados JSONB`. | `pv_guardar_pedido` |
| `pv_pagos` | `…:120-128` | Clave ERP (`EF,TA,TD,CH,CP,TR,CR`), importe > 0, referencia, autorización. | `pv_guardar_pedido` |
| `pv_evidencia_firma` | `…:132-144` | Solo **huellas** sha-256 (trazo, posición, parámetros, preview, texto del consentimiento) y tiempos. Ninguna imagen. | `pv_guardar_pedido` |
| `pv_bitacora` | `…:154-188` | Append-only: `tipo`, `request_id`, llave, sucursal, folio, detalle. Triggers bloquean UPDATE/DELETE/TRUNCATE incluso para `service_role`. | `pv_guardar_pedido` (evento de éxito) y `BitacoraEnSupabase.anotar` (rechazos, reintentos) |
| `pv_guardar_pedido(registro, evento)` | `…:198-315` | Una transacción: pedido + partidas + pagos + evidencia + bitácora; si la llave ya existe devuelve `{guardado:false, existente}`. | `PedidosEnSupabase.guardar` (`repositorio.ts:228-242`) |
| `relevo_logo` | `20260923120000_relevo_logo.sql:36-62` | `sesion PK`, `data_url TEXT` (arte ≤4 MB en base64), `nombre`, `creado_en`. TTL 10 min aplicado en código. | `publicarLogo` / `consultarLogo` |
| `pedidos` (PRUEBA 1) | `20260909180503_…sql` | Tabla vieja del kiosko, con INSERT para `anon`. | Revocada y borrada si está vacía por `20260927090000_revocar_pedidos_anon.sql:23-57`. |

**Adaptadores en memoria** (cuando no hay `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`):

| Adaptador | Archivo | Declaración honesta |
| --- | --- | --- |
| `PedidosEnMemoria` / `BitacoraEnMemoria` | `src/server/pedidos/repositorio.ts:123-168` | `almacen.durable = false` en cada respuesta y aviso en pantalla (`:116-121`). Folio con prefijo aleatorio por instancia. |
| `Map` del relevo | `src/lib/relay-logo.ts:110` | `almacen.compartido = false` + motivo en cada respuesta (`:88-93`). |
| `VentanaDeslizanteEnMemoria` | `src/server/plataforma/limites.ts:57-102` | `compartido = false`; "N por instancia, no N en total" (`:23-29`). |
| Presupuesto RENO | `src/lib/reno/registro.ts:79-90` | Por actor, por instancia. |
| Caché de JWT verificados | `src/server/plataforma/contexto.ts:95-96` | 60 s, se vacía al pasar de 5 000. |

**Datos empaquetados en el servidor** (sufijo `.server.ts`: el build falla si el navegador los
importa): `src/server/clientes/indice.server.ts` (4 329 nombres, 1 482 con clave, sin RFC) y
`src/server/logotipos/indice.server.ts` (26 859 logotipos, 5 085 con PNG publicado). Se
regeneran con scripts desde Excel que viven fuera del repo.

**Datos empaquetados en el cliente**: catálogo de prendas y precios, sucursales, posiciones,
catálogo de hilos (`src/lib/catalogo-oficial.ts`, `src/lib/datos-reales.ts`, etc.). El
servidor usa esas **mismas** copias para recalcular.

### 2.7 Sistemas externos

| Sistema | Estado | Dónde | Credencial |
| --- | --- | --- | --- |
| ERP NT (SQL Server `172.16.0.17`, base `[UNITAM]`) | **Sin conexión.** Solo exportación manual por CSV. | `scripts/exportar-del-erp.ps1:20-26` | La de quien corre el script (integrada o ventana); nunca en el repo. |
| Fachada del NT `POST /logotipos/alta` | **No existe.** Puerto HTTP escrito, sin URL. | `src/lib/alta-nt/puerto.ts:113-211`, `src/lib/alta-nt/enviar.ts:93-96` | `NT_ALTA_URL` + `NT_ALTA_TOKEN` (par). |
| Supabase (Postgres + Auth) | Opcional; con él, pedidos y relevo son durables. | `src/integrations/supabase/client.server.ts` | `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (par). |
| OpenAI (RENO) | Opcional; sin llave, motor local. Sin llamadores en la UI. | `src/lib/reno/cerebro.ts:38-39` (`gpt-5.5` por omisión) | `OPENAI_API_KEY`, `RENO_MODEL`. |
| Azure Blob (arte de logotipos) | Solo lectura desde el navegador (`img-src`). | `src/lib/cabeceras-seguridad.ts:47` | Pública. |

Inventario completo de variables: `.env.example`. Toda lectura del entorno del servidor pasa por
`src/lib/entorno-servidor.ts` (`createServerOnlyFn`, pares obligatorios, aviso si una credencial
lleva prefijo `VITE_` en `:98-109`).

---

## 3. Los tres flujos

### 3a. Imagen → alta de logotipo para el NT

Un solo armador para `/logotipo` y para el cierre del pedido (`src/lib/alta-nt/armar.ts:29-40`).

```
Tablet / celular            Navegador (todo local)                                   Servidor
─────────────────           ─────────────────────────────────────────────────────    ────────
archivo (cualquier formato)
   │
   ├─► normalizarImagen                         entrada-de-imagen.ts:234
   │     · formato por bytes (no por MIME)      :125
   │     · HEIC→libheif (worker), TIFF→utif2, PDF→pdfjs, SVG saneado (:494)
   │     · EXIF, sRGB, ≤25 MB entrada, PNG ≤4000 px de salida (:49, :53)
   │
   ├─► prepararLogotipo                         vector/preparar-logotipo.ts:184
   │     · pre-análisis                          vector/pre-analisis-navegador.ts
   │     · detector ONNX (worker, WASM)          vector/detector-logotipo-navegador.ts:29
   │       + localizador clásico                 vector/localizar-logotipo.ts
   │     · etapasDelPipeline                     vector/pipeline-logotipo.ts:163
   │         recortar → quitar fondo → centrar al contorno → vectorizar (vtracer/imagetracer)
   │     · compuerta de fidelidad del SVG        (si falla: sin vector, PNG marcado)
   │     · estado: listo | sin-vector | volver-a-tomar
   │
   ├─► ajustarParaElErpDesde  (cm, aro, clave de tamaño)   preparar-logotipo.ts:374
   ├─► leerHilosDelLogotipo   (paleta de hilos)            preparar-logotipo.ts:425
   ├─► imagenParaElNT         (JPG opaco, lado mayor 350)  alta-nt/imagen.ts:24
   │
   ├─► entradaDesdeResultado (/logotipo)   ó   entradaDesdeEleccion (cierre, Paso4Cerrar.tsx:284)
   │                                  armar.ts:247 / :296
   └─► armarAltaDelLogotipo  → AltaDeLogotipoNT (puro, determinista)    armar.ts:98
          │
          ├─ /logotipo: simularAlta contra una base simulada   EnvioAlSistema.tsx:92
          ├─ pedido: viaja dentro del PDF del cliente           Paso4Cerrar.tsx:240-242
          └─ (sin llamador) enviarAltaAlNT ───────────────────────────────────────►  validarAlta
                                                                                     PuertoSimulado
                                                                                     | PuertoHttp
```

Puntos para el backend:
- El servidor **no ve la foto original** en ningún caso; solo vería el JPG de 350 px dentro del
  alta (tope 2 M caracteres base64, `enviar.ts:35`).
- La llave de idempotencia del alta es FNV-1a de 64 bits del contenido (`armar.ts:85-96`,
  `:216-218`): misma alta, misma llave.
- `validarAlta` (`alta-nt/contrato.ts:403-474`) revisa largos T-SQL, tipos, JPG real por
  cabecera de bytes (`:298-345`), lado de 350 px, hilos 1..12 y reglas del ERP. **Corre en los
  dos lados**, pero `contexto.clienteEsMostrador` y `contexto.reglasDelErp` los declara el
  navegador (ver §5.2).

### 3b. Levantar el pedido

```
Tablet                                         Servidor (levantar.ts → servicio.ts)          Postgres
──────                                         ─────────────────────────────────────          ────────
firma puesta → llave = uuid v4
  (pedido-erp.tsx:626-629)
«Levantar el pedido»
  confirmar()  (pedido-erp.tsx:635)
  · dos toques = una sola llamada (vuelo)
  · armarSolicitud: SIN precios,          ──► contextoDePlataforma (auth, 30/min, request id)
    totalMostrado = lo firmado                 validarCon(SolicitudLevantarPedido)  strictObject
    (pedido-solicitud.ts:94)                     precio colado → ENTRADA_INVALIDA
  · huella local: si el contenido            1 calcularPedido(sol)          calcular.ts:156
    cambió, llave nueva (:655-661)              precio = precioOficialDe(modelo,talla,lista)
                                                calcularTotales (IVA 16/8 por sucursal)
                                                anticipoDe, bloqueosParaLevantar, RFC SAT
                                              huella = sha256(JSON canónico sin llave)
                                             2 porLlave(llave) ─────────────────────────────► SELECT
                                                · misma huella → mismo folio (repetido:true)
                                                · otra huella  → DUPLICADO
                                             3 totalMostrado ≈ total (±0.005 a centavos)
                                                no → MONTO_DISTINTO_AL_FIRMADO  (+bitácora)
                                             4 bloqueos ≠ ∅ → BLOQUEADO(motivos) (+bitácora)
                                             5 serie de la sucursal → siguienteFolio ───────► pv_siguiente_folio
                                             6 guardar(registro, evento) ───────────────────► pv_guardar_pedido
                                                carrera perdida → devuelve el existente        (1 transacción)
  ◄── { ok:true, folio, montos(origen:"servidor"), avisos, almacen }
  ◄── { ok:false, error:{codigo…} }   ó   excepción → falloDeLlamada → SIN_CONEXION / INTERNO
  · ok: setFolio, olvida el borrador
  · error: pedido sigue en la tablet; mismo botón reintenta con la misma llave
```

Referencias: orden y justificación en `src/server/pedidos/servicio.ts:19-45` (la idempotencia va
**antes** de las reglas para no rechazar el reintento de un pedido que sí se levantó). El folio
es serie + 15 dígitos, 17 caracteres (`repositorio.ts:105-110`, `pv_pedidos.folio`
`CHECK length ≤ 17`). Sin servidor **no hay folio** (`servicio.ts:37-44`, igual que el ERP).

Lo que el servidor **declara no saber** (`calcular.ts:52-58`): existencia (no hay feed de
inventario) y precio de cintas (entra en 0 con aviso). Crédito: se acepta con el aviso
`AVISO_CREDITO_SIN_VALIDAR` (`pago.ts:334`); nadie valida la línea.

### 3c. Relevo por QR, celular → tablet

```
Tablet (/logotipo o paso 3)          Celular (/subir/$sesion)              Servidor                   relevo_logo
───────────────────────────          ────────────────────────              ────────                   ───────────
sesion = nuevaSesion()
 20 car. base36, ~103 bits
 (destino-de-subida.ts:73)
QR → VITE_URL_PUBLICA/subir/<sesion>
                                     abre la URL
                                     estadoDelRelevo() ─────────────────►  exenta, 30/min/IP
                                     ◄── {compartido, motivo}              SELECT de sondeo ────────► 
                                     elige archivo
                                     normalizarImagen + codificarParaViajar
                                      (tope 0.97 × 4 MiB, subir.$sesion.tsx:19)
                                     publicarLogo({sesion,dataUrl,nombre}) ► exenta, 20/min/IP
                                                                           sesionValida /^[a-z0-9]{16,32}$/
                                                                           MIME ∈ {png,jpeg,webp}, ≤4 MB
                                                                           upsert ──────────────────► fila
                                                                           delete vencidos ─────────► 
sondeo cada ~2 s                                                          
consultarLogo({sesion}) ─────────────────────────────────────────────────► AUTH_MODO, 240/min
 (LlegaDelCelular.tsx:195,                                                 SELECT creado_en ≥ now-10min
  logotipo.tsx:855)                                                        DELETE (un solo uso) ────► 
◄── {listo:true, dataUrl} ─────────────────────────────────────────────────
normalizarImagen → flujo 3a
```

Sin Supabase el relevo cae a un `Map` por instancia y **lo dice** en cada respuesta; en Vercel
con varias instancias eso significa que el arte puede no llegar (`relay-logo.ts:20-34`).

---

## 4. Contratos

### 4.1 `SolicitudLevantarPedido` (`src/server/pedidos/contrato.ts:170-194`)

Todos los objetos son `z.strictObject`: un campo desconocido (p. ej. `precio`) es
`ENTRADA_INVALIDA`. Los únicos números de dinero que viajan de ida son `pagos[].importe` (lo
contó la cajera) y `totalMostrado` (para comprobar, no para cobrar) (`:17-25`).

| Campo | Tipo y límites |
| --- | --- |
| `version` | literal `1` |
| `llaveIdempotencia` | `uuid` |
| `sucursal` | 1..40, debe existir en `SUCURSALES` (`:39-43`) |
| `agente` | texto ≤80 (texto libre; no hay catálogo) |
| `cliente` | `nombre` 2..200, `clave` ≤20, `registrado` bool, `rfc` ≤13, `regimenFiscal` ≤120, `usoCfdi` ≤120, `tipoPersona` ≤20, `correo` ≤120, `telefono` ≤20, `ordenCompra` ≤40 (`:101-112`) |
| `lista` | enum de `LISTAS` (4 listas reales) |
| `condicionPago` ≤40, `tipoDocumento` ≤10 | texto |
| `opciones` | 6 booleanos: `surtirParcial, prendasDanadas, todoMC, ivaDesglosado, incluirLogo, incluirCinta` (`:159-166`) |
| `partidas` | 1..40 × { `id` 1..40, `modelo` 1..20, `descripcion` ≤200, `color` ≤80, `lista` enum, `express`, `mc`, `renglones` 1..12 } (`:88-99`) |
| `partidas[].renglones[]` | `sku` 1..20, `talla` 1..10, `cantidad` entero 1..99, `manga` ∈ {Original, Larga, Corta}, `recorte` bool, `bordados` ≤6 (`:79-86`) |
| `…bordados[]` | `posicion` 1..40, `modo` ∈ {imagen, texto}, `logo` ≤40, `logoNombre` ≤120 (arte del cliente → `arte:<fnv1a>:<largo>`, `pedido-solicitud.ts:52-55`), `arteDelCliente`, `tamano` ∈ {chico, mediano, grande}, `tipo` ≤60, `texto{texto ≤200, fuente enum, colorHex ≤9, altoLetraCm 0..50, hiloClave, tipoLetra}`, `generado` bool, `nota?` ≤500 (`:51-77`) |
| `entrega` | `tipo` ∈ {TIENDA, DOMICILIO}, domicilio (calle ≤120 … `codigoPostal` ≤5), `fechaEntrega` "" o ISO date, `fechaAceptada` (`:114-128`) |
| `observaciones` | ≤2 000 |
| `pagos` | ≤12 × { `clave` ∈ {EF,TA,TD,CH,CP,TR,CR}, `importe` >0 ≤10 M, `referencia` ≤60, `autorizacion` ≤60 } (`:130-135`) |
| `firma` | `null` sin bordado, o { `sha256Trazo` hex64, `sha256Posicion`/`Params`/`Preview` ≤80, `timestampCliente` ISO con zona, `folioProvisional` ≤40, `consentimiento{version, aceptadoEn, sha256Texto hex64}` } (`:141-157`) |
| `totalMostrado` | número 0..100 M |

### 4.2 Respuesta y errores de negocio (`contrato.ts:202-290`)

`PedidoLevantado`: `{ ok:true, folio, serie, repetido, montos, avisos, almacen{durable,motivo},
levantadoEn }`. `montos` trae subtotales, `tasaIva`, `iva`, `total`, `anticipoMinimo`,
`apartado`, `quedaADeber`, `metodoPago` (PUE/PPD) y `origen:"servidor"`.

| Código | Origen | Forma | Qué dice la pantalla (`QUE_HACER`) |
| --- | --- | --- | --- |
| `ENTRADA_INVALIDA` | plataforma (zod) | `campos[]` (ruta + código zod, sin valores), `referencia` | revisar lo capturado |
| `MONTO_DISTINTO_AL_FIRMADO` | negocio | `firmado`, `calculado` | que el cliente firme otra vez |
| `BLOQUEADO` | negocio | `motivos[]` (mismos textos que la tablet) | falta algo |
| `DUPLICADO` | negocio | `folio` del pedido que ya usó la llave | firmar de nuevo si cambió |
| `INTERNO` | plataforma | `referencia` (= request id) | no entregar comprobante |
| `SIN_CONEXION` | cliente | — | el pedido NO se levantó; reintentar |

### 4.3 Errores de plataforma (`src/server/plataforma/errores.ts`)

| Código | HTTP | Cuándo |
| --- | --- | --- |
| `NO_AUTENTICADO` | 401 | `AUTH_MODO=obligatorio` sin JWT válido |
| `ENTRADA_INVALIDA` | 400 | `validarCon` (`:141-150`), ≤5 issues como `ruta: código` |
| `DEMASIADAS_PETICIONES` | 429 | límite; cabecera `retry-after` |
| `SERVICIO_NO_CONFIGURADO` | 503 | `ErrorDeEntorno` (par incompleto, URL mala) |
| `INTERNO` | 500 | cualquier otra excepción; detalle solo en el log del servidor |

Transporte: TanStack Start serializa solo `Error.message`, así que el código viaja al final del
mensaje, `«… [CODIGO · ref <requestId>]»` (`errores.ts:111-114`), y el cliente lo desarma con
`leerError` (`:120-129`). **Para un backend nuevo conviene un cuerpo JSON
`{codigo, mensaje, requestId, detalle}` explícito** (esa es la forma lógica, `:44-49`).

### 4.4 Otros contratos

| Función | Entrada | Salida |
| --- | --- | --- |
| `publicarLogo` | `{sesion, dataUrl, nombre}` | `{ok, error, almacen{compartido, motivo}}` — errores de sesión/formato como **valor**, no excepción (`relay-logo.ts:302-304`) |
| `consultarLogo` | `{sesion}` | `{listo:false, almacen}` ó `{listo:true, dataUrl, nombre, almacen}` |
| `buscarClientesDelERP` | `{q, limite?}` | `{filas: [nombre, clave][] ≤20, total}` — nunca RFC |
| `buscarLogotipos` | `{q, cliente?, limite?}` | `{filas: {clave, descripcion, arte, delCliente?}[] ≤30, total}` — nunca el nombre del cliente |
| `enviarAltaAlNT` | `{alta: AltaDeLogotipoNT}` | `dado-de-alta{cveLogotipo}` \| `no-conectado{payload, validacion}` \| `rechazado{validacion}` \| `error{tipo: sin-configuracion \| pendientes \| tiempo-agotado \| red \| http \| respuesta-invalida}` (`puerto.ts:23-54`) |
| `cotizar` | `{escenarios ≤12}` | `{ok, cotizaciones[]}` con precios corregidos contra la lista oficial |

### 4.5 El contrato del NT: `Spu_SolLogInsertaNvoLog` (+ hilos + imagen)

Fuente: `conocimiento/negocio/contrato-logotipo-nt.md` §2 (leído del T-SQL del NT, SVN
`UnitamCode` r3921) y su versión tipada `src/lib/alta-nt/contrato.ts:66-104`. Estado de cada
campo según el armador `src/lib/alta-nt/armar.ts:141-177`.

| # | Campo | T-SQL | Estado | Por qué está pendiente |
| --- | --- | --- | --- | --- |
| 1 | `descripcion` | varchar(60) | valor | La teclea quien atiende; vacío = error, no se inventa. |
| 2 | `cve_cte` | varchar(15) | valor | Del pedido; mostrador prohibido (`AccionesLogotipos.cs:1954-1959`, externo). |
| 3 | `cve_sucursal` | varchar(15) | valor | Del encabezado (hoy lo declara la tablet). |
| 4 | `tipologo` | varchar(50) | **pendiente** | Viaja como **texto exacto** del catálogo del NT (`Spu_SolLogObtieneTamañoLogo`), no como id; no lo tenemos. |
| 5 | `tamano` | varchar(80) | **pendiente** | Igual que 4. |
| 6 | `agente` | varchar(15) | **pendiente** | Falta el padrón de agentes por sucursal (`Spu_CatAgentes_Sel` por sucursal). |
| 7-8 | `ancho`, `alto` | varchar(15) | valor | cm con 2 decimales, fórmula del ERP. |
| 9 | `cve_tipotela` | varchar(16) | **pendiente** | Falta el catálogo de telas de muestra (`pvuTipoTela`). |
| 10 | `art` | varchar(17) | **pendiente** | El par (art, clave) debe existir en catálogo del NT. |
| 11 | `num_hilos` | varchar(2) | valor | Conteo, no lista. |
| 12 | `qgenera` | varchar(15) | valor | "Usuario de la sesión"; sin login hoy se usa el **agente** (`Paso4Cerrar.tsx:290`). |
| 13 | `observacion` | varchar(8000) | valor | — |
| 14 | `cvetamano` | varchar(15) | valor o pendiente | Se resuelve sola (`clave-tamano.ts`) salvo ambigüedad o sin medida. |
| 15 | `cve_logotipo` | varchar(15) OUTPUT | `null` siempre | La genera el NT; es lo que se necesita de vuelta. |
| 16 | `tieneImagen` | int | valor | 1/0. |
| 17 | `tipo` | varchar(1) | valor | `"N"` (alta nueva). |
| 18 | `celular` | numeric(18,0) | valor | 0 = sin celular. |
| 19 | `correo` | varchar(100) | valor | — |
| 20 | `opcionTamano` | int null | valor | Índice ERP o null. |
| 21 | `duplica` | varchar(15) | valor | Vacío salvo recodificación. |
| 22 | `colorRibete` | varchar(8) | pendiente si tipo 4 | Falta catálogo de ribetes. |
| 23 | `idTipoVinil` | tinyint | pendiente si tipo 8 | Falta catálogo de viniles. |
| 24 | `xmlPosiciones` | XML | **pendiente** | Depende de `spu_PosicionesPorTipoPrenda_Sel`. |
| 25 | `xmlContorno` | XML | valor | Lo arma el compilador (`xmlDeContorno`). |
| P2 | hilos `<Hilos><Hilo ClaveHilo NumeroHilo/></Hilos>` | `Spu_SolLogInsertaHilos` | valor o pendiente | Pendiente mientras las claves salgan del catálogo demo; 1..12 sin repetir, 0 permitido en tipos 3 y 8. |
| P3 | imagen `fileToUpload` + `Sucursal`, `sucursalLogo`, `NombreLogo`, `logosOriginal` | POST al servicio "Logotipos" | valor | Solo JPG, nombre `{cve_sucursal}\{cve_logo}.jpg` (`contrato.ts:167`). URL real de `rest.ObtieneURl("Logotipos")` **desconocida** (`contrato-logotipo-nt.md:101-104`). |

**Regla de envío:** `PuertoHttp` se niega a mandar un alta con pendientes
(`puerto.ts:126-135`); `PuertoSimulado` la valida y contesta "no conectado" sin inventar clave
(`puerto.ts:89-100`). Con los 8 pendientes estructurales de hoy, **ningún alta real saldría**
aunque existiera la URL: primero hacen falta los catálogos de §4.6.

**Atomicidad exigida a la fachada** (`contrato-logotipo-nt.md:35-44`): en el ERP el `Commit`
del alta ocurre solo si el POST de la imagen respondió OK (`AccionesLogotipos.cs:2079-2086`,
externo). Desde fuera, las tres partes tienen que ser **una** operación del lado del NT.

### 4.6 Lo que el lado ERP tiene que exponer

**Escritura** (una sola, `contrato-logotipo-nt.md` §2):

| Endpoint | Cuerpo | Respuesta | Requisitos |
| --- | --- | --- | --- |
| `POST /logotipos/alta` | `multipart/form-data`: `alta` (JSON de los parámetros 1-25), `hilos` (XML), `Sucursal`, `sucursalLogo`, `logosOriginal`, `fileToUpload` (JPG) — tal como lo arma `PuertoHttp` (`puerto.ts:137-153`) | `200 { "cveLogotipo": "…", "imagenGuardada": true }`; error con `{ mensaje }` | Token de servicio por ambiente en `Authorization` (hoy se manda **sin** prefijo `Bearer`, `puerto.ts:162`); `Idempotency-Key` (`puerto.ts:162`); alta + hilos + imagen en **una** transacción; contestar después del commit; timeout del cliente 20 s (`puerto.ts:110`); borrado de pruebas (`spEliminaSoli`). |

**Lecturas** (hoy exportadas a mano; `datos-reales/importar/README.md`,
`conocimiento/negocio/contrato-existencia.md`, `contrato-logotipo-nt.md` §4):

| Lectura | Origen en el ERP | Para qué | Camino interino |
| --- | --- | --- | --- |
| Existencia por SKU-talla-sucursal (existencia, asignado, disponible) + OP en camino | `Spu_ExistenciaxSuc` | R1/R2: hoy nadie valida existencia (`calcular.ts:53-55`) | — (no exportado) |
| Mapa sucursal → `SucLib` / SuperFast | `Spu_SucursalLib` | "tomar de tienda" | — |
| Hilos | `pvcatcolor (cve_color, color, rgb, activo)`; `Spu_SolLogObtieneColoresHilo`, `spu_CatHilos`, `Spu_CatProductoHilos_Sel` | Nombrar la paleta; emparejamiento automático necesita **RGB** | `hilos.csv` |
| Telas de muestra | `pvuTipoTela` ⨝ `unita..IV00101` | `cve_tipotela`, `art` | `telas.csv` |
| Regiones del dibujo | `pvuRegionPrenda` ⨝ `pvuVistasTiposPrenda` | Casillas 12 + 3 por tipo de prenda | `regiones.csv` |
| Posiciones con medida por talla (+ `C_Diametro`, `V_Diametro`) | `pvuPosicionPrenda` ⨝ `…Detalle` ⨝ `pvcatloxlin` ⨝ `pvuTiposPrenda`; `spu_PosicionesPorTipoPrenda_Sel`, `spu_Posiciones_Grd`, `spu_MedidasPorTallas_Sel` | Tope de medida real; `xmlPosiciones` | `posiciones.csv` |
| Tipos de prenda por SKU | `pvuTiposPrendaDetalle (SKU, Id_TipoPrenda)` | Qué posiciones aplican a qué modelo | `tipos-prenda-detalle.csv` (obligatorio con posiciones) |
| Tipos de logotipo y tamaños con texto exacto | `Spu_SolLogObtieneTamañoLogo`, `Spu_SolLogObtieneTipoTamañoMedidasLogo` | Campos 4 y 5 | — |
| Precios de bordado por tamaño | `spu_LogotiposListaPrecios_Sel` | Que el bordado deje de ser "sin precio" | — |
| Validación técnica × tipo de prenda | `spu_ValTipoLogoXTipoPrenda` | Avisar antes del rechazo | — |
| Clientes (nombre, clave, RFC, régimen, uso CFDI) | tablas de clientes del NT | Sustituir `indice.server.ts` (hoy sin RFC; 2 847 sin clave) | `scripts/generar-clientes.mjs` desde Excel |
| Logotipos (clave, descripción, cliente, `Cobrado` S/N/vacío) | `pvcatlogotipos` | Sustituir `src/server/logotipos/indice.server.ts`; R25 | Excel `logos_norte.xlsx` |
| Agentes por sucursal | `Spu_CatAgentes_Sel(Sucursal)` | Campo 6 del alta, agente del pedido | — |
| Sucursales por usuario | `Spu_PvCatSucursal_Usuario_Lkp`, `Spu_SucursalSuper` | Autorización por sucursal (§6.1) | — |
| Plazos de entrega, topes por SKU, topes SuperFast | `Spu_PlazoEntregaPedido_Lkp`, `spu_Pedidos_Restricciones_Cantidad_Productos`, `Spu_TopeSF` | Fecha de entrega y capacidad | — |
| Imágenes de posición | archivos `{Lin}{SubLin}{ClavePosic}.jpg` | Previsualización | copiar a `public/posiciones/` |

`scripts/exportar-del-erp.ps1` cubre hoy las cinco primeras exportables (hilos, telas,
regiones, posiciones, tipos-prenda-detalle): solo `SELECT`, `ApplicationIntent=ReadOnly`,
credenciales de quien lo corre (`:1-18`, `:78-79`).

---

## 5. Seguridad

### 5.1 Lo que existe

| Control | Dónde | Detalle |
| --- | --- | --- |
| Cabeceras en toda respuesta SSR | `src/lib/cabeceras-seguridad.ts:146-174`, `src/start.ts:13-17` | CSP (`default-src 'self'`, sin `unsafe-eval`, `wasm-unsafe-eval` para ONNX/vtracer, `connect-src` solo self + Supabase, `frame-ancestors 'none'`, `object-src 'none'`), HSTS 2 años, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (micrófono solo self). |
| CSRF | `src/start.ts:37-39` | `createCsrfMiddleware` para server functions. Frena navegadores de otros orígenes, **no** scripts. |
| Request id | `contexto.ts:182-183` | Vuelve en cabecera, log y error. |
| Verificación de JWT | `contexto.ts:108-141` | `supabase.auth.getUser` en el servidor; nunca se cree al navegador. |
| `AUTH_MODO` | `entorno-servidor.ts:48-58` | `registrar` \| `obligatorio`; mal escrito = obligatorio. |
| zod en **toda** función | ver §2.4 | `validarCon` convierte a `ENTRADA_INVALIDA` sin eco de valores. Contrato de pedido estricto. |
| Montos del servidor | `src/server/pedidos/calcular.ts` | La solicitud no trae precios; se comparan con lo firmado. |
| Idempotencia y folio atómico | `servicio.ts:111-120`, migración `:45-57`, `:249` | UNIQUE en llave; UPSERT de folio. |
| Bitácora inmutable | migración `:171-188`, `:333` | Triggers + solo `SELECT, INSERT` a `service_role`. |
| RLS sin políticas | migraciones | `anon`/`authenticated` sin acceso; tabla vieja de PRUEBA 1 revocada. |
| Límites de frecuencia | `limites.ts:147-159` | Por función y actor. Por instancia. |
| Módulos solo servidor | `*.server.ts`, `createServerOnlyFn` | Índices de clientes y logotipos, cliente `service_role`, entorno. El build falla si el navegador importa un `.server.ts`. |
| Sin directorio ni catálogo en el bundle | `directorio.ts:9-27`, `catalogo.ts:7-33` | Consultas acotadas (≤20/≤30 filas, ≥3/≥2 letras), sin RFC ni nombre de cliente. |
| Secretos solo servidor | `.env.example:4-6`, `entorno-servidor.ts:98-109` | Aviso si una credencial lleva `VITE_`. |
| Relevo | `relay-logo.ts:60-64`, `:279-289`, `destino-de-subida.ts:52-83` | Sesión ~103 bits, TTL 10 min, un solo uso, lista blanca de MIME, 4 MB revalidado. |
| SVG saneado | `entrada-de-imagen.ts:494` | El SVG del cliente no viaja; se rasteriza. |
| Pantallas internas cerradas en prod | `datos.tsx:20`, `logotipo_.banco.tsx:35` | `notFound()`. |
| Log sin PII | `contexto.ts:26-28`, `:161-165` | Sin IP, correo ni cuerpo. |

### 5.2 Lo que NO está hecho, por gravedad

1. **No hay login.** `AUTH_MODO=registrar` por omisión: cualquiera con la URL pública puede
   llamar `levantarPedido` (escribe en la base y consume folios), recorrer el directorio de
   clientes (90/min por IP e instancia) y el índice de logotipos (`contexto.ts:38-44`).
2. **La identidad y el alcance los declara el cliente.** `sucursal`, `agente`, `cliente.*` del
   pedido y, en el alta NT, `cve_sucursal`, `qgenera`, `contexto.clienteEsMostrador` y
   `contexto.reglasDelErp` llegan del navegador y el servidor los acepta
   (`enviar.ts:82-87`, `alta-nt/contrato.ts:433`, `:466-471`). Con login, deben salir de los
   claims del usuario y del catálogo, no del cuerpo.
3. **Límites y presupuesto por instancia.** No es defensa ante un ataque distribuido
   (`limites.ts:23-29`); el presupuesto de OpenAI tampoco (`reno/registro.ts:90`).
4. **IP del primer salto de `x-forwarded-for`.** Correcto en Vercel, falsificable detrás de un
   ALB (`limites.ts:10-15`, `:169-175`).
5. **Tamaño de carga en funciones.** El relevo acepta hasta ~5.6 M caracteres por petición y
   devuelve lo mismo (`relay-logo.ts:64`). Vercel Functions documenta un tope de cuerpo de
   ~4.5 MB por petición/respuesta; un arte cerca de los 4 MB probablemente no pase
   (**verificar**; §6.5 propone sacarlo de las funciones).
6. **El relevo no revisa bytes, solo el prefijo `data:<mime>`** (`relay-logo.ts:279-289`). La
   tablet vuelve a decodificar con `normalizarImagen`, pero el servidor guarda lo que llegue.
7. **Evidencia de firma incompleta del lado servidor.** Se guardan huellas, no el PNG del trazo
   ni el PDF (`pv_evidencia_firma`). Para no repudio hace falta custodia del original (§6.5).
8. **CSP con `'unsafe-inline'` en scripts** por la hidratación sin nonce de Start
   (`cabeceras-seguridad.ts:56-75`).
9. **Revocación de JWT con retraso de hasta 60 s** por la caché (`contexto.ts:91-96`).
10. **PII en claro en `pv_pedidos`** (nombre, RFC, teléfono, correo y todo el `registro JSONB`),
    sin política de retención ni cifrado por columna.
11. **Crédito y existencia sin validar** (`pago.ts:334`, `calcular.ts:53-55`).
12. **Estáticos del CDN sin estas cabeceras** (declarado, `cabeceras-seguridad.ts:25-29`).
13. **Hallazgo del lado ERP (externo, no verificado aquí):**
    `Unitam.Utils/ColorDetector/DalColor.cs:18` trae una cadena de conexión con usuario `sa` y
    contraseña en texto plano como valor por omisión (`conocimiento/negocio/pendientes.md`,
    "Hallazgo de seguridad, aparte"). **Recomendación: rotar esa contraseña, quitarla del
    SVN (y de su historial) y dejar de usar `sa` para aplicaciones.** La fachada del NT no debe
    heredar esa credencial.

---

## 6. Decisiones abiertas para la arquitectura AWS

Todo lo de esta sección es **recomendación**, anclada en la costura que el código ya dejó.

### 6.1 Identidad de las trabajadoras

- **Recomendación:** Cognito User Pool federado con el directorio de UNITAM (SAML/OIDC; si
  hay Entra ID/AD, IAM Identity Center o Cognito como broker). Claims mínimos: `sub`, sucursales
  que opera y supervisa (hoy `Spu_PvCatSucursal_Usuario_Lkp` / `Spu_SucursalSuper`), clave de
  agente del NT, rol.
- Costura: `verificarToken` (`contexto.ts:108-141`) es el único punto a cambiar: validar el JWT
  de Cognito con JWKS (sin ida a red por petición) y poblar `UsuarioVerificado`.
- Al tener login: `AUTH_MODO=obligatorio`; `sucursal` y `agente` del pedido se **derivan** del
  token o se validan contra él (§5.2-2); `qgenera` = usuario real.
- Tablets compartidas por turno: sesión corta con renovación silenciosa; considerar PIN por
  trabajadora sobre un dispositivo registrado.
- `SIN_CUENTA` se queda para el celular del cliente (`contexto.ts:79-82`).

### 6.2 Conectividad con el ERP interno

- **Recomendación:** Site-to-Site VPN (o Direct Connect si el volumen/latencia lo pide) entre la
  VPC y la LAN de `172.16.0.17`, con una **fachada API dentro de la VPC** (o en la LAN, detrás de
  la VPN) que exponga los endpoints de §4.6 y ejecute los SP del NT. La app nunca tiene cadena
  de conexión al SQL Server (lo pide el propio contrato, `contrato-logotipo-nt.md:165-169`).
- La fachada hace la transacción alta + hilos + imagen como una sola (§4.5).
- Alternativa descartable: publicar el SQL Server o la fachada a internet (camino B del
  contrato, `contrato-logotipo-nt.md:29-33`).
- Lecturas de catálogo: sincronización periódica (EventBridge Scheduler → Lambda en VPC →
  fachada → S3/RDS) en vez de CSV manual. Existencia sí conviene en vivo (cache corto).

### 6.3 Dónde vive la base de pedidos

- **Recomendación:** RDS for PostgreSQL (o Aurora PostgreSQL) sustituyendo a Supabase. Las
  migraciones `pv_*` son Postgres estándar (sin extensiones; `gen_random_uuid` es nativo desde
  PG13) y se aplican tal cual; hay que quitar `GRANT … service_role` y crear un rol de
  aplicación con `EXECUTE` sobre `pv_siguiente_folio` / `pv_guardar_pedido` y `SELECT, INSERT`
  sobre `pv_bitacora`.
- Costura: `RepositorioPedidos` y `BitacoraRepo` (`src/server/pedidos/repositorio.ts:73-103`) y
  la fábrica `abrirRepositorios` (`:271-277`). Un `PedidosEnPostgres` con `pg` y RDS Proxy
  implementa `porLlave`, `siguienteFolio`, `guardar`, `anotar` sin tocar `levantar.ts` ni
  `servicio.ts`. El propio archivo anota la variante DynamoDB (`:32-35`); con folios por serie y
  una transacción multi-tabla, Postgres es el ajuste más directo.
- Decidir: ¿el pedido debe llegar también al NT? Si sí, es otro outbox (§6.6) con su propio
  contrato, que hoy **no existe** ni del lado ERP.

### 6.4 Almacén compartido de límites y presupuesto

- **Recomendación:** ElastiCache (Redis/Valkey) con ventana deslizante o token bucket, o
  DynamoDB con TTL y `UpdateItem ADD` condicionado si se prefiere sin servidor.
- Costura: `AlmacenDeLimites` + `usarAlmacenDeLimites` (`limites.ts:49-54`, `:107-109`); el
  presupuesto de RENO (`reno/registro.ts`) necesita la misma interfaz.
- Cambiar `ipDelCliente` para tomar el salto que agrega el proxy de confianza o
  `CloudFront-Viewer-Address` (`limites.ts:10-15`). Poner AWS WAF con reglas de tasa por IP
  delante como primera capa.

### 6.5 Almacenamiento de objetos para el arte y la evidencia

- **Recomendación:** S3 con URLs prefirmadas.
  - Relevo QR: `publicarLogo` devuelve una URL `PUT` prefirmada (clave `relevo/<sesion>`,
    `Content-Type` fijo, `content-length-range` ≤ 4 MB, expira en minutos); el celular sube
    directo; `consultarLogo` devuelve una URL `GET` prefirmada y borra el objeto al recoger.
    Lifecycle de 1 día como red de seguridad. Elimina los ~5.6 MB por función (§5.2-5) y la
    columna `data_url TEXT`.
  - Validar bytes (magic number) con un Lambda en el evento `ObjectCreated` antes de marcar
    "listo".
  - Evidencia: PNG del trazo, captura de la previsualización y PDF del cliente a un bucket con
    Object Lock (modo compliance) y SSE-KMS, referenciados por sha-256 desde
    `pv_evidencia_firma`. Hoy solo quedan huellas (§5.2-7).
  - JPG de 350 px del alta: guardarlo en S3 al armar el alta para que el outbox (§6.6) no
    dependa de que la tablet siga abierta.

### 6.6 Outbox asíncrono para el alta en el NT

- Hoy la tablet mandaría el alta síncrona con 20 s de timeout (`puerto.ts:110`), y ninguna
  pantalla la manda.
- **Recomendación:** al levantar el pedido (o al confirmar en `/logotipo`), escribir el alta en
  una tabla `pv_altas_nt` dentro de la misma transacción del pedido (outbox), publicar a SQS
  (FIFO, `MessageGroupId` = sucursal, `MessageDeduplicationId` = llave del alta de
  `armar.ts:216-218`), consumir con Lambda en VPC → fachada del NT con `Idempotency-Key`;
  reintento exponencial, DLQ y estado visible (`pendiente → enviada → dada-de-alta{cve} |
  rechazada{motivo}`). La clave `cve_logotipo` vuelve al pedido por ese estado.
- La fachada debe deduplicar por `Idempotency-Key` (el contrato ya lo pide, `puerto.ts:162`).
- Condición previa: los catálogos de §4.6; sin ellos `PuertoHttp` rechaza por pendientes.

### 6.7 Observabilidad

- Ya existe una línea JSON por llamada con `fn`, `requestId`, `ms`, `resultado`, `codigo`,
  `auth`, `modo` (`contexto.ts:151-165`) y un evento OTel-like por turno de RENO
  (`reno/registro.ts:43-45`).
- **Recomendación:** CloudWatch Logs con esquema fijo y Logs Insights/metric filters por
  `codigo`; métricas EMF para `MONTO_DISTINTO_AL_FIRMADO`, `DUPLICADO`, `INTERNO`,
  `DEMASIADAS_PETICIONES`, latencia de `levantarPedido`; X-Ray/ADOT propagando `x-request-id`
  hasta la fachada del NT. Alarmas sobre `INTERNO` y sobre la DLQ del outbox.

### 6.8 Pipeline de imagen: navegador vs servidor

| | Mantener en el navegador (hoy) | Mover al servidor |
| --- | --- | --- |
| Costo | 0 USD (declarado, `preparar-logotipo.ts:27-28`) | Cómputo por logotipo (ONNX + trazo); GPU no necesaria, pero sí ≥2-3 GB de memoria |
| Latencia | Depende de la tablet; hoy corre en hilo principal (`docs/PLANO-EXPERIENCIA.md` §4.3) | Predecible, más subida de la foto completa |
| Privacidad | La foto original no sale del dispositivo | La foto viaja y se custodia |
| Confianza | El servidor recibe un resultado que no puede recomputar (JPG, medidas, hilos) | El servidor produce la medida y el JPG que van al NT |
| Descarga | Modelo ONNX 8.9 MB + WASM a cada tablet | Nada extra en la tablet |

**Recomendación:** mantenerlo en el navegador para la interacción (la trabajadora corrige en
vivo) y **re-validar en el servidor** lo que se manda al NT: `validarAlta` ya corre allá; añadir
la lectura del JPG desde S3 y recomputar medidas desde el `xmlContorno`. El módulo es puro
(`pipeline-logotipo.ts:14-18`) y los evals ya lo corren en Node, así que moverlo a Lambda
(contenedor) es viable si más adelante se decide.

### 6.9 Hosting

| Opción | A favor | En contra |
| --- | --- | --- |
| Seguir en Vercel + backend en AWS | Cero cambio de build (Nitro preset Vercel); previews por PR | Salir a la VPC exige un túnel o endpoint público de la fachada; límites de cuerpo (§5.2-5); dos proveedores |
| Amplify Hosting (SSR) | Administrado, CI por rama | Soporte de TanStack Start/Nitro por verificar; mismo modelo de funciones |
| ECS Fargate (Nitro `node-server`) detrás de ALB + CloudFront | Dentro de la VPC (acceso directo a la fachada y RDS), sin límites de cuerpo de funciones, memoria estable para cachés | Operar contenedores; escalar |
| Lambda (Nitro preset `aws-lambda`) + CloudFront | Sin servidores, en VPC | Límite de 6 MB de payload síncrono; arranques en frío con los índices de 1.4 MB |

**Recomendación:** ECS Fargate + ALB + CloudFront + WAF, en la misma VPC que RDS y la fachada.
La CSP y las cabeceras ya se ponen en la app, no en el proveedor (`cabeceras-seguridad.ts:1-30`).
Ajustar `ipDelCliente` al pasar detrás del ALB.

### 6.10 Secretos

- **Recomendación:** Secrets Manager para `NT_ALTA_TOKEN`, credenciales de RDS (rotación
  automática), `OPENAI_API_KEY`; Parameter Store para `AUTH_MODO`, `NT_ALTA_URL`,
  `RENO_MODEL`. Inyección como variables del task/función; `entorno-servidor.ts` no cambia.
- `VITE_*` son públicas por diseño (`.env.example:4-6`); `VITE_URL_PUBLICA` decide a dónde
  apunta el QR.

---

## 7. Cómo correr y verificar

### 7.1 Comandos (`package.json`)

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Vite dev en `:8080`, `host: true`; inyecta `VITE_URL_PUBLICA` con la IP de red para el QR (`vite.config.ts:62-71`). |
| `npm run build` | `datos:validar` + `vite build`. |
| `npm run preview` / `npm run e2e:servidor` | Servidor de producción local (`:4173` para e2e). |
| `npm run lint`, `npm run format` | ESLint / Prettier. |
| `npx tsc --noEmit -p .` | Tipos (lo corre CI). |
| `npm run datos:validar` | `scripts/validar-datos-negocio.mjs`: nada entra sin fuente. |
| `npm run datos:probar:todo` | `scripts/probar-todo.mjs`: corre **todos** los `evals/datos/reglas-*.ts`. |
| `npm run datos:probar:levantar` | Reglas del levantamiento en servidor (`evals/datos/reglas-levantar-pedido.ts`). |
| `npm run datos:importar [-- --ver]` | Carga los CSV de `datos-reales/importar/`. |
| `npm run e2e` | Playwright (levanta build + preview si no hay servidor en `:4173`). |
| `npm run fixtures:formatos` | Regenera los fixtures de formatos de entrada. |

Sin ninguna variable de entorno la app arranca: pedidos y relevo en memoria (no durables, lo
dice la pantalla), alta NT simulada, RENO local (`.env.example:8-10`).

### 7.2 CI (`.github/workflows/verificar.yml`)

Node 24, en cada push y PR a `main`, sin secretos.

| Job | Pasos | Bloquea |
| --- | --- | --- |
| `estatico` | `npm ci`, `tsc --noEmit`, `lint`, `datos:validar`, `vite build` | sí |
| `reglas` | `datos:probar:todo` (~14 min) | sí |
| `e2e` | Chromium, `npm run e2e` con `CI=1` (1 worker, 1 reintento); sube `test-results/` si falla | **no** (`continue-on-error: true`) |

### 7.3 Suites

- **Reglas (`evals/datos/`)**: 79 módulos `reglas-*.ts`, todos descubiertos por
  `scripts/probar-todo.mjs`. El último conteo documentado es 76 módulos / 3 722 aserciones
  (`docs/PLANO-EXPERIENCIA.md` §1, 2026-09-27); el número vigente lo imprime `probar-todo`.
  Incluyen el servicio de levantamiento con el adaptador en memoria.
- **E2E (`e2e/`)**: 38 specs, proyecto iPad (gen 7) horizontal sobre Chromium
  (`playwright.config.ts:60-67`), contra el build de producción. `datos.spec.ts` y
  `logotipo-banco.spec.ts` se saltan fuera de dev; `flujo-automatico.spec.ts` se salta sin su
  foto sintética.
- **Inestables conocidas**: con más de 3 workers los fallos cambian de sitio entre corridas
  del mismo commit (`recepcion-logo`, `deteccion-de-hilos`, `cobro`, `ficha`, `flujo`,
  `playwright.config.ts:26-44`); `v36-qr-relevo.spec.ts` necesita Supabase real
  (`verificar.yml:62-69`).
- **Fixtures de 11 formatos** (`e2e/fixtures/formatos/`, `scripts/generar-formatos-de-entrada.mjs`):
  `logo.{png,jpg,webp,gif,bmp,avif,heic,tiff,svg,pdf}`, `logo-exif-6.jpg` (rotación), más
  `logo-danado.png` como caso de rechazo. Los ejercita `e2e/formatos-de-entrada.spec.ts` y
  `evals/datos/reglas-entrada-de-imagen.ts`.

---

## 8. Deuda conocida y huecos de datos declarados

Regla del proyecto: un dato que no está en `datos-reales/` es un **hueco declarado**, se marca
en código y en pantalla y no se rellena (`CLAUDE.md`, "Reglas duras").

### 8.1 Huecos de datos que afectan al backend

| Hueco | Fuente | Efecto hoy |
| --- | --- | --- |
| Posiciones de bordado **solo de Polo Caballero**: 18 de 512 prendas (3.5 %) | `datos-reales/MASTER-DATOS-REALES.md` §8.1; `src/lib/posiciones-de-la-prenda.ts:22` | Las otras 494 se miden contra reglas genéricas y lo dicen. Cierra con `posiciones.csv` + `tipos-prenda-detalle.csv`. |
| `C_Diametro`/`V_Diametro` por posición | `conocimiento/negocio/pendientes.md` #31 | "aro" vs "tela" se declara inferido. |
| RGB de `pvcatcolor` | `pendientes.md` #19 | 298 claves reales cargadas sin color: emparejamiento automático de hilos apagado; en el alta, hilos pendientes si salen del catálogo demo. |
| Telas de muestra (`pvuTipoTela`) | `pendientes.md` #20 | `cve_tipotela` y `art` pendientes. |
| Regiones del dibujo (`pvuRegionPrenda`) | `pendientes.md` #21 | Previsualización por región sin coordenadas reales. |
| ¿8 × 7.6 cm del logotipo chico es tamaño **fijo** o **máximo**? | `pendientes.md` #22 (Diego) | Se trata como máximo y se declara. |
| Precios solo MENUDEO en el Excel de posiciones/tamaños | `MASTER-DATOS-REALES.md` §8.2 | Otras listas sin precio de bordado. |
| Mapa oficial sucursal → IVA 16 %/8 % | §8.3, `pendientes.md` #18 | Inferido del CSV (`src/lib/datos-reales.ts:540-542`); es dinero. |
| Especificación de campos del pedido del NT | §8.4 | No hay contrato para mandar el **pedido** al NT. |
| Cargo express y recorte de manga | `pendientes.md` #16; `calcular.ts:196-199` | Montos demo con aviso en la respuesta. |
| Cintas sin precio | `calcular.ts:56-57`, `:93` | Entran en $0.00 con aviso. |
| Clientes sin RFC en el repo; 2 847 sin clave | `src/server/clientes/indice.server.ts:10-20` | La clave se captura a mano. |
| Existencia, `SucLib`, plazos, topes | `conocimiento/negocio/contrato-existencia.md` | Reglas escritas que no protegen de nada. |
| Agentes por sucursal | `conocimiento/negocio/reglas-agentes-sucursales.md` | `agente` es texto libre en el pedido; pendiente en el alta. |

### 8.2 Deuda técnica

- `enviarAltaAlNT`, `pensar` y `cotizar` no tienen llamador en la UI (§2.4): contratos vivos,
  sin tráfico.
- Discrepancias de producto sobre los 6 taps intocables: "activar bordado" nace activado
  (`src/lib/pedido-erp.tsx:220`) y el consentimiento va después de "generar"
  (`docs/PLANO-EXPERIENCIA.md` §2). Decisión de UNITAM, no de arquitectura, pero cambia la
  cadena de evidencia.
- IVA: el ERP lo redondea por renglón a 4 decimales; aquí sobre el subtotal a centavos
  (`centavos.ts:16-22`). Hasta un centavo de diferencia con el NT por pedido.
- Componentes grandes y estado del pedido con re-render global (`docs/PLANO-EXPERIENCIA.md`
  §4). Pipeline en hilo principal.
- `src/integrations/supabase/types.ts` no declara las tablas `pv_*` (`repositorio.ts:178-180`).
- Folios con huecos cuando una carrera de idempotencia se pierde (aceptado,
  `servicio.ts:181-186`).
- **Dependencia LGPL-3.0:** `libheif-js` para HEIC, cargada **perezosa** en un worker propio y
  sin modificar (`src/lib/entrada-de-imagen.ts:29-33`,
  `src/lib/heic/decodificar-heic-worker.ts:10-16`). Mantener así: sin empaquetarla con el
  código propio ni modificarla, y conservar el aviso de licencia.
- Suite e2e opcional en CI mientras haya specs inestables (§7.3).

---

## Anexo — discrepancias encontradas al leer el código

Se encontraron al escribir este documento (2026-09-28) y **todas se corrigieron** en el
mismo cierre. Se dejan listadas porque dicen dónde estaban las costuras débiles.

| # | Dónde | Qué era | Estado |
| --- | --- | --- | --- |
| 1 | `relay-logo.ts`, `subir.$sesion.tsx` | Cuerpos de ~5.5 MB, por encima del tope de Vercel (~4.5 MB) | ✅ `MAX_DATA_URL_DEL_RELEVO = 4 000 000` en un solo lugar; el celular reintenta por debajo |
| 2 | migración `:86` vs `pago.ts:249` | `apartado > 0` en la base; un apartado 0 salía como `INTERNO` | ✅ `bloqueosParaLevantar` lo bloquea antes (`BLOQUEADO`), como el ERP (`UscPedidosEdit.cs:1474`) |
| 3 | `pv_guardar_pedido` | Bordados por `partida + sku` con `LIMIT 1` | ✅ Se empareja por ordinal de partida y renglón, con índice único |
| 4 | `repositorio.ts` | Prometía folio sin huecos | ✅ Comentario veraz: puede dejar huecos; el ERP no (`spu_Pedidos_Ins_Upd.sql:881`) |
| 5 | `alta-nt/enviar.ts` | Validaba y reenviaba la entrada sin parsear | ✅ Esquema estricto (`alta-nt/entrada.ts`), se reenvía lo parseado |
| 6 | `alta-nt/contrato.ts` | `clienteEsMostrador` y `reglasDelErp` los decidía el navegador | ✅ Se recalculan en el servidor (`altaDelServidor`) |
| 7 | `alta-nt/puerto.ts` | `Authorization` sin esquema | ✅ Crudo por omisión (como el contrato); `NT_ALTA_ESQUEMA` opcional |
| 8 | `Paso4Cerrar.tsx` | `qgenera` con el nombre libre del agente | ✅ Usuario verificado si cabe en 15; si no, `pendiente` — nunca se trunca |
| 9 | `reno/cotizar.ts` | Aceptaba `costoCintas` (dinero) del cliente y sucursal sin validar | ✅ Fuera del esquema; sucursal contra `SUCURSALES` |
| 10 | `server/clientes/directorio.ts` | `z.object` no estricto | ✅ `z.strictObject` |
| 11 | `cabeceras-seguridad.ts` | Citaba un `Reno.tsx` inexistente | ✅ Cita `src/lib/voz/escucha.ts` |
| 12 | `playwright.config.ts` | Citaba un spec `umbral` inexistente | ✅ Anotado (se quitó en `9363a76`) |
| 13 | `docs/PLANO-EXPERIENCIA.md` | Tamaño del detector y "no hay montos en servidor" | ✅ Nota de actualización 2026-09-28 |
| 14 | `README.md` | Estructura con componentes que ya no existen | ✅ Árbol actual |

Queda una sola, fuera del camino vivo: `logo-alta.ts:396` trunca `qgenera` a 15 en el
armador viejo que solo usan las pruebas.
