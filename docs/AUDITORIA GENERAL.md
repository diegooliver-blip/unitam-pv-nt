# AUDITORÍA GENERAL — Kiosko UNITAM Sucursales

**Base auditada:** commit `258a286` · **Fecha:** 2026-09-09
**Producción:** https://unitam-kiosko.vercel.app (Vercel) + API en Railway
**Alcance:** 9 346 líneas leídas (páginas, componentes, rutas, adaptadores) + semillas de
datos, tokens de diseño, `vercel.json`, los 12 specs de Playwright y
`docs/decisiones-producto.md`.

> Copia guardada en el proyecto de Claude el 2026-09-09, tal como Diego la pegó en la
> conversación, para que el prompt v27 (`prompt-claude-code-rediseno-2.0-checkout-4-pasos-
v27.md`) pueda referenciarla sin repetirla. La fuente real vive en el repo del proyecto
> (con `CLAUDE.md`, `docs/`, `.claude/agents/`) — esta copia es de referencia para el lado
> de Claude/Cowork, no reemplaza al documento del repo.

**Objetivo del documento:** dejar por escrito cómo funciona el sistema actual, qué está
configurado específicamente para UNITAM, qué bloqueadores se heredan, y con qué base se
puede construir un 2.0 de 3–4 pestañas con 70 % menos clicks sin perder ninguna capacidad.

---

## 0. Veredicto en cuatro cifras

| Métrica                                 | Hoy         | Objetivo 2.0        |
| --------------------------------------- | ----------- | ------------------- |
| Taps para un pedido típico de mostrador | **37**      | **11** (−70 %)      |
| Taps para el mínimo absoluto            | 20          | 6                   |
| Pantallas del cliente                   | 6 (7 rutas) | 4 pestañas (1 ruta) |
| Taps que **no** se pueden quitar        | 6           | 6 (intactos)        |

El «pedido típico» es: 12 piezas en 3 tallas, logo del catálogo bordado en dos posiciones,
recoger en sucursal. El 70 % sale de recortar 26 de los 31 taps que sí son deuda de
interacción — **no** de tocar los 6 que sostienen consentimiento, evidencia o precio.

Los conteos no son estimaciones: corresponden al recorrido guionado en
`tests/e2e/specs/_ayudas-v25.ts`, que es el que la suite ejecuta contra la app real, más los
`onClick` leídos en cada pantalla.

---

## 1. Cómo funciona el sistema hoy

### 1.1 Arquitectura

```
apps/kiosko   React 19 + TypeScript + Vite + Tailwind 4 + motion  → Vercel (estático)
apps/api      Fastify 5 + Socket.IO + sharp + tsx                → Railway
packages/design-system   tokens.css / tokens.ts (marca real de UNITAM)
tests/e2e     Playwright, 12 specs, workers: 1
assets/       catalogo-real (127 MB curados), logos, hero, generado (gitignorado)
```

El kiosko es estático en Vercel; `vercel.json` reescribe `/api/*` y `/assets/*` hacia
Railway del lado del servidor, así que el frontend llama todo como same-origin.

### 1.2 Las 7 rutas del cliente

| #   | Ruta                          | Pantalla                                   | Guardia        |
| --- | ----------------------------- | ------------------------------------------ | -------------- |
| 1   | `/`                           | Bienvenida — el único formulario (lead)    | —              |
| 2   | `/catalogo`                   | Grilla de 97 productos, 15 por página      | `RequiereLead` |
| 3   | `/producto/:sku`              | Ficha: color, curva de tallas, agregar     | `RequiereLead` |
| 4   | `/producto/:sku/personalizar` | Bordado completo + firma (1 642 líneas)    | `RequiereLead` |
| 5   | `/producto/:sku` **otra vez** | Rebote: agregar al carrito                 | `RequiereLead` |
| 6   | `/carrito`                    | Desglose, entrega, confirmar               | `RequiereLead` |
| 7   | `/confirmacion/:folio`        | Folio                                      | —              |
| —   | `/panel`                      | Panel interno, fuera del flujo del cliente | token          |

`App.tsx` resetea el scroll de forma instantánea en cada cambio de ruta: arregla un bug real
donde el `scrollIntoView` de foco de Bienvenida seguía animando y dejaba el header del
Catálogo colapsado desde el primer render.

### 1.3 El recorrido tap por tap — escenario mínimo

Una prenda, una pieza, logo de catálogo por clave, recoger en sucursal, producto en la
primera página.

| Ruta                          | Qué toca el cliente                                                                                                  |   Taps |  Teclas |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------- | -----: | ------: |
| `/`                           | Nombre, WhatsApp, casilla de consentimiento, _Continuar_                                                             |      4 |     ~22 |
| `/catalogo`                   | Tarjeta del producto                                                                                                 |      1 |       — |
| `/producto/:sku`              | Chip de color, tile de talla (1 tap = 1 pieza), _Personaliza con tu logo_                                            |      3 |       — |
| `/producto/:sku/personalizar` | Ubicación, Tamaño, Sucursal, campo de clave + _Buscar_, _Generar mi bordado_, trazo de firma, _Confirmar mi bordado_ |      9 |      ~6 |
| `/producto/:sku` (rebote)     | _Agregar al carrito_                                                                                                 |      1 |       — |
| `/carrito`                    | _Carrito_, _Confirmar pedido_ (sucursal ya es default)                                                               |      2 |       — |
| `/confirmacion/:folio`        | Nada                                                                                                                 |      0 |       — |
| **Total**                     | 6 pantallas · 1 rebote · 1 trazo                                                                                     | **20** | **~28** |

### 1.4 El recorrido tap por tap — escenario típico de mostrador

12 piezas en 3 tallas, logo buscado por nombre, bordado en dos posiciones.

| Ruta           | Desglose                                                                                                                         |   Taps |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------- | -----: |
| Bienvenida     | 2 campos + consentimiento + Continuar                                                                                            |      4 |
| Catálogo       | 1 filtro + 2 taps de paginación (97 productos / 15 por página) + tarjeta                                                         |      4 |
| Ficha          | Color + **12 taps de pieza** (uno por prenda) + Personalizar                                                                     |     14 |
| Personalizar   | 2 × (Ubicación + Tamaño) + Sucursal + buscar por nombre (3) + _Usar este logo en las 2 posiciones_ + Generar + firma + Confirmar |     12 |
| Ficha (rebote) | Agregar al carrito                                                                                                               |      1 |
| Carrito        | Carrito + Confirmar pedido                                                                                                       |      2 |
| **Total**      |                                                                                                                                  | **37** |

Dónde está el gasto: **tallas y bordado concentran 26 de los 37 taps.**

---

## 2. Los cinco sumideros de clicks

Ninguno es descuido. Los cinco salen de decisiones documentadas que resolvían un problema
real; lo que cambió es que ya se acumularon unas sobre otras.

### 2.1 Un tap por pieza — 14 taps

`CurvaTallas.tsx` convierte el cuerpo del tile en un «+1». El propio archivo explica por qué
no hay campo de texto: _«es una tablet que se usa de pie y con el dedo… el − corrige sin tener
que abrir un teclado numérico que tapa media pantalla»_. El razonamiento es correcto para
cantidades de 1 a 6 y falso para 12. **Es el sumidero más grande del sistema.**

### 2.2 El rebote personalizar → ficha → carrito — 3 pantallas

Al confirmar el bordado, `PersonalizarBordado.tsx` navega **de vuelta** a `/producto/:sku`
pasando la selección por el `state` del router, y ahí el cliente vuelve a tocar _Agregar al
carrito_. La ficha se monta dos veces en el mismo pedido, y por eso `color`, `cantidades`,
`seleccionInicial`, `express` y `firma` tienen que viajar de ida y vuelta por el router para
no perderse. **Toda esa complejidad de estado existe únicamente porque el flujo retrocede.**

### 2.3 Catálogo paginado — hasta 7 páginas

No hay búsqueda por texto en la grilla. Hay filtro de género, cinco categorías por un mapeo
manual (`CATEGORIA_A_TIPOS`, porque el catálogo real todavía no tiene campo de industria) y
paginación numerada de 15 en 15 sobre 97 productos. Encontrar un SKU concreto puede costar
más taps que pedirlo.

### 2.4 Elegir sucursal en cada pedido — 1 tap evitable

La pantalla de bordado pregunta «¿Desde qué sucursal haces tu pedido?» para saber en qué
índice de logos buscar. **La persistencia ya existe** (`SUCURSAL_KEY = "unitam:sucursal-logos"`
en `localStorage`) pero el chip se sigue mostrando siempre. Una tablet atornillada en
Sucursal Norte no debería preguntarlo nunca.

### 2.5 Cuatro controles antes de poder buscar el logo — 4 taps

Ubicación, tipo de bordado, tamaño y sucursal están **antes** del buscador, y el tamaño se
elige sin haber visto el logo puesto. El orden natural es el inverso: primero el logo, luego
dónde y de qué tamaño, viéndolo.

---

## 3. Los seis taps que NO se pueden quitar

**Esto es lo más importante de la auditoría.** Un recorte de 70 % hecho a ciegas se lleva
estos seis, y cada uno existe por una razón legal, contractual o de evidencia — no por diseño
de interacción.

|  Taps | Qué es                    | Por qué se queda                                                                                                                               |
| ----: | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
|     1 | Casilla de consentimiento | Fricción intencional de B.8 — bloquea _Continuar_, y el backend rechaza el lead con `consentimiento_requerido` si no viene en `true`. LFPDPPP. |
|     1 | Activar el bordado        | «Bordado activado por elección del cliente, nunca por defecto» (B.8). No puede venir preseleccionado.                                          |
|     1 | Elegir logo o texto       | Misma regla: _Un logo_ arranca activo, pero _Mi texto_ exige elección explícita.                                                               |
|     1 | _Generar mi bordado_      | Produce la imagen que el cliente tiene que **ver** antes de firmar.                                                                            |
|     1 | Trazo de la firma         | Es la evidencia. Validada por bytes en `lib/firmas.ts`.                                                                                        |
|     1 | _Confirmar mi bordado_    | El acto de aceptación que la firma respalda.                                                                                                   |
| **6** |                           | **Piso duro del flujo con bordado**                                                                                                            |

### 3.1 NO NEGOCIABLE: el par generar → firmar

Hasta v24 **un solo clic generaba el bordado y lo confirmaba**, y avanzaba solo. v25 lo partió
en dos **a propósito**:

> «eso era más corto, pero no deja constancia de que el cliente vio y aprobó el diseño — que
> es justo lo que la sucursal necesita poder demostrar al bordar»

La firma se captura después de que existe la imagen, nunca antes, y v26 la manda al NT como
PNG en base64 junto con la lista `aprobo` (qué logo, en qué posición, a qué tamaño). **Volver a
fusionar estos dos clicks destruye toda la cadena de evidencia de v25 + v26.**

Además, si el cliente elige envío a domicilio se suman 4 campos validados en backend (CP de 5
dígitos), y el toggle de _Bordado express_ es opt-in por decisión de negocio. Ninguno es
obligatorio en el camino base.

---

## 4. Inventario del sistema — lo que el 2.0 debe heredar

Todo lo de abajo funciona hoy en producción. Es la parte cara del proyecto y **no tiene
relación con el número de pestañas**: se traslada tal cual.

### 4.1 Los 19 endpoints

| Endpoint                                   | Función                                                                                                             | Acceso    |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | --------- |
| `GET /api/productos`                       | Catálogo completo (97 productos, 525 variantes)                                                                     | público   |
| `GET /api/productos/:sku`                  | Ficha + posiciones de bordado de la categoría                                                                       | público   |
| `GET /api/sucursales`                      | Sucursales activas                                                                                                  | público   |
| `POST /api/leads`                          | Lead con consentimiento · **5/min por IP**                                                                          | público   |
| `POST /api/pedidos`                        | Crea pedido, expande la curva de tallas, recalcula cargos, guarda firma, dispara el envío al NT · **10/min por IP** | público   |
| `GET /api/pedidos/:id`                     | Pedido por id                                                                                                       | público   |
| `POST /api/personalizacion/generar`        | Compone el bordado de imagen (sharp)                                                                                | público   |
| `POST /api/personalizacion/texto/generar`  | Bordado de texto — ruta deliberadamente separada                                                                    | público   |
| `GET /api/personalizacion/texto/catalogos` | Fuentes reales de la API (`Cursiva`, `Normal`) y colores de hilo                                                    | público   |
| `GET /api/personalizacion/texto/previa`    | Previa del texto                                                                                                    | público   |
| `GET /api/logos/sucursales`                | Sucursales con índice de logos cargado                                                                              | público   |
| `GET /api/logos/buscar`                    | Búsqueda por nombre en 2 columnas, puntaje explicable                                                               | público   |
| `GET /api/logos`                           | Semilla de 20 logos de demo                                                                                         | público   |
| `POST /api/subida-logo/sesion`             | Abre sala + devuelve el QR ya renderizado · TTL 10 min                                                              | público   |
| `GET /upload`                              | Uploader móvil en HTML plano, servido por el backend                                                                | público   |
| `POST /api/chat`                           | Chat del catálogo (OpenAI + function calling)                                                                       | público   |
| `GET /api/reportes/pedidos-semanal`        | Agregado semanal del ERP, ene–ago 2026                                                                              | **token** |
| `GET /api/pedidos/:folio/documento`        | El JSON que viaja al NT, con firma en base64                                                                        | **token** |
| `GET /api/pedidos/:folio/reporte`          | Ese documento, imprimible y autocontenido                                                                           | **token** |

Las tres rutas con token comparten `PANEL_ACCESS_TOKEN` y la misma regla de **fallar cerrado**:
sin token configurado responden `503`, nunca abierto. Verificado en producción:
`/documento` sin token da `401`.

### 4.2 Los 9 adaptadores — la regla que no se rompe

B.8 es tajante: **ningún módulo llama al sistema interno directamente**. En el 2.0 esto se
conserva letra por letra, porque es lo que permite cambiar la integración sin tocar la app.

| Adaptador                     | Qué aísla                                                                                               | Estado               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------- |
| `integracion.ts`              | Las 3 funciones hacia el NT: sincronizar catálogo, obtener logos, enviar pedido                         | mock honesto         |
| `documentoPedido.ts`          | El `DocumentoPedido` derivado del pedido — nunca persistido aparte                                      | contrato provisional |
| `reportePedidoHtml.ts`        | La cara legible del mismo documento — no hace aritmética de dinero                                      | verificado           |
| `integracionEstampadoReal.ts` | La API real de estampado de RocketCode                                                                  | **bloqueado**        |
| `bordadoDeterminista.ts`      | Compositing con warp por pliegues, puntada, relieve y satín                                             | verificado           |
| `bordadoTexto.ts`             | Motor de bordado de texto (492 líneas)                                                                  | verificado           |
| `chatIA.ts`                   | OpenAI — el modelo nunca recibe una lista pegada a mano, consulta el catálogo real por function calling | verificado           |
| `materializarLogo.ts`         | Logo del cliente (data URL del celular) → archivo en disco                                              | verificado           |
| `rutaAssetLocal.ts`           | URL servida → ruta de archivo, con contención de directorio                                             | verificado           |

### 4.3 Variables de entorno y llaves

| Variable                 | Para qué                                         | Default / estado                             |
| ------------------------ | ------------------------------------------------ | -------------------------------------------- |
| `STAMPING_API_URL`       | API de estampado de RocketCode                   | `prod.unitam.therocketcode.com/api/stamping` |
| `STAMPING_API_KEY`       | Header `authorization` de esa API                | Solo backend, jamás en el bundle             |
| `OPENAI_API_KEY`         | Chat del catálogo                                | Solo backend                                 |
| `OPENAI_MODEL`           | Modelo del chat                                  | `gpt-4o-mini`                                |
| `PANEL_ACCESS_TOKEN`     | Panel interno + documento/reporte del NT         | Sin él → `503`                               |
| `PUBLIC_BASE_URL`        | Origen público para el QR del celular            | Se deriva de `x-forwarded-host`              |
| `PUBLIC_ASSET_BASE_URL`  | URL absoluta del logo que se manda a la API real | —                                            |
| `ALLOWED_ORIGINS`        | Orígenes CORS extra (previews de Vercel)         | Lista blanca, no `origin: true`              |
| `LEADS_MAX_POR_MINUTO`   | Tope de leads por IP                             | 5 producción · 200 pruebas                   |
| `PEDIDOS_MAX_POR_MINUTO` | Tope de pedidos por IP                           | 10 producción · 500 pruebas                  |
| `FOTOS_REALES_DIR`       | Override local de la carpeta de fotos reales     | —                                            |
| `VITE_GOOGLE_CLIENT_ID`  | Botón opcional de Google (no es login)           | **no existe**                                |

### 4.4 Decisiones de seguridad ya tomadas (no se re-discuten)

- **CSP explícita en `vercel.json`**, con `img-src` limitado al blob de Azure y `connect-src`
  al backend de Railway más su `wss://`. Cualquier host nuevo del 2.0 hay que agregarlo ahí o
  falla en silencio.
- **Rate limit global de 100/min** con los assets estáticos en `allowList` — se descubrió
  porque contar cada `<img>` quemaba la cuota de una tablet en una sola pantalla de catálogo.
- **La firma se valida por bytes**, no por el prefijo declarado: se exige literal
  `data:image/png;base64,` + la firma de archivo `\x89PNG\r\n\x1a\n` + tope de 512 KB.
  Aceptar cualquier `data:` en una carpeta servida estáticamente admitiría un SVG con script.
- **El nombre de archivo de la firma sale del servidor** (`folio` + `grupoId`), nunca de un
  campo del cliente.
- **El QR aísla por sala**: `io.to(sessionId)`, TTL de 10 min, límite de 4 MB revalidado en
  servidor, MIME en lista blanca. La imagen no puede filtrarse a la tablet de otra sucursal.
- **Los montos nunca se aceptan del cliente**: el frontend solo declara `origen` y `express`;
  `lib/cargos.ts` en el backend calcula el dinero.
- **El RFC no se indexa** en la búsqueda de logos — dato fiscal identificable que el kiosko no
  necesita.
- **Headers**: `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`,
  `Permissions-Policy` (cámara, micrófono y geolocalización apagados).

---

## 5. Configuraciones propias de UNITAM

Nada de esto es genérico ni se puede regenerar «a ojo». Varias piezas se obtuvieron leyendo
el sitio real o los Excel reales, y **ese trabajo no se repite**.

### 5.1 Marca

- `--color-unitam-navy: #081d3e` — `backgroundColor` real del botón «Agregar» de unitam.com,
  leído con `getComputedStyle` **en vivo**, no aproximado por captura.
- `--color-unitam-azure: #1979c3` — color real de los links de navegación. Corrigió un
  `#4a9eff` que era una estimación por screenshot.
- **Montserrat** es la fuente de cuerpo real del sitio (`getComputedStyle(body).fontFamily`),
  no una elección de diseño. `--font-family-display` es Playfair Display.
- La rampa completa `brand-50…950` se **deriva** del navy real (`--brand-hue: 217`,
  `--brand-saturation: 77%`) en vez de ser once colores sueltos.
- Tokens de placeholder honesto: `--color-estimado-bg / border / text` en ámbar, con el
  mandato de que nunca sean silenciosos.
- Escala tipográfica modular ratio 1.25 sobre 16 px, espaciado en grid 4/8 pt, cuatro
  duraciones (`--duration-fast/base/slow/slower`) y tres easings nombrados
  (`--ease-out-expo`, `--ease-in-out-quart`, `--ease-spring`), todos con variante reducida
  real bajo `prefers-reduced-motion`.

### 5.2 Datos reales

- **97 productos, 525 variantes**, 7 categorías (`bata-clinica`, `chamarra-industrial`,
  `filipina`, `pantalon-industrial`, `pantalon-quirurgico`, `playera-industrial`,
  `playera-polo`).
- **17 de 97** productos con `fotoEsGenerica: true` y **20 de 525** variantes con
  `esPrecioEstimado: true` — marcados en datos **y** en UI.
- **10 tallas reales** del catálogo, incluidas `0S / 0M / 0L`, que **no** son las etiquetas que
  ve el cliente. El sistema carga las dos formas a propósito: el código real conecta con las
  medidas de bordado, la etiqueta estandarizada es la que el cliente reconoce.
- Las tallas extra cuestan más en **98 de 128** combinaciones SKU+color — por eso **no existe
  un «precio único por partida»**.
- **8 posiciones de bordado** con cm reales de `catalogo_posiciones.csv`, incluida la
  constatación de que el bordado **no escala con la talla**: el máximo es idéntico en las 8
  tallas, verificado contra 88 filas.
- **127 MB de fotos reales** commiteadas como subconjunto curado de ~800 MB. Un solo SKU
  (`PLCSCCHD1002C`, polo blanco) tiene 4 vistas fotográficas.
- **Índice de logos de Sucursal Norte**: 26 859 filas del Excel real, de las que **5 085**
  tienen arte publicado. El contenedor de Azure **no se puede listar**
  (`404 ResourceNotFound`: el acceso público es a nivel blob, no container), así que el índice
  externo no es un atajo — es la única vía. Los blobs se nombran por clave y el nombre del
  cliente no vive ahí.
- La resolución de arte es por convención: `LOGO_BASE_URL + CLAVE + ".png"` en un solo lugar
  (`lib/logosPos.ts`). Acceso anónimo confirmado el 2026-09-07. Si algún día la cuenta activa
  autenticación, **no** se pone un SAS en el bundle: se cambia esa función por una llamada al
  backend.

### 5.3 Reglas de negocio

- `CARGO_DIGITALIZACION = 160` cuando el arte lo sube el cliente; `CARGO_EXPRESS = 140`. Ambos
  **una vez por partida**, nunca por talla ni por posición — cobrarlos por renglón
  multiplicaría $300 por el número de tallas del pedido.
- IVA 16 %. Folio `F-YYYYMMDD-NNNN`.
- Topes: 6 bordados por partida, 12 tallas por partida, 99 piezas por talla.
- Los cargos se **derivan**, no se guardan como bandera: si el cliente cambia su logo propio
  por uno de catálogo, la línea deja de existir. Cero residuo, cero duplicado.
- WhatsApp en **E.164** validado en frontend _y_ backend.
- `grupoId` une los renglones de una curva como **una sola partida comercial**; los pedidos
  anteriores a v25 no lo traen y cada item es su propio grupo (compatibilidad hacia atrás sin
  migración).
- Bordado de texto: las fuentes son literales del contrato real de la API
  (`"Cursiva"` / `"Normal"`, distinguen mayúsculas), descubiertas con llamadas reales porque
  no hay documentación.

### 5.4 El kiosko como dispositivo

- `overscroll-behavior: none` y `touch-action: manipulation`: sin pull-to-refresh ni rebote
  elástico. Zoom bloqueado por meta viewport (`user-scalable=no`).
- Blancos de toque de **44 pt** (Apple HIG) verificados por Playwright en iPad Pro 11. La
  comparación usa tolerancia 43.9 porque el layout devuelve 43.99998 para un botón de 44
  exactos.
- Histéresis en el header (entra compacto a 64 px, sale a 24 px) porque un umbral único lo
  hacía jalonear.
- `window.scrollTo` instantáneo en cada cambio de ruta (bug real de v14).

---

## 6. Modelo de datos

```
Sucursal      id, nombre, codigoInterno, activa, fechaAlta
Producto      sku, nombreModelo, genero, categoria, descripcion,
              fotoEsGenerica, fotoUrl, vistas?, destacados?
Variante      id, productoSku, talla, color, precioLista, esPrecioEstimado
PosicionBordado  claveInternaPos, nombre, vista?, xPct, yPct, anchoMaxPct,
                 diametroMaxCm?, anchoMaxCm?, altoMaxCm?, fuente?
Personalizacion  logoId, posicion, xPct, yPct, imagenUrl, vista?, tamano?,
                 texto?, origen?  ("catalogo" | "cliente")
FirmaBordado  imagenUrl, firmadoEn
PedidoItem    id, grupoId?, productoSku, talla, color, cantidad, precioUnitario,
              requiereBordado, personalizaciones[], express?, cargosExtra[],
              firmaBordado?, personalizacion? (@deprecated)
Pedido        id, sucursalId, folio, estatus, items[], subtotal, iva, total,
              creadoEn, sincronizadoEn, leadId, direccionEnvio?
Lead          id, nombre, whatsappE164, consentimiento, creadoEn
```

**Privacidad — separación que no se mezcla:** `leads` (nombre + WhatsApp) vive en tabla
aparte de `pedidos` desde el día uno. `direccionEnvio` es dato personal sensible y va colgada
del pedido, **nunca** dentro de `leads`. El `DocumentoPedido` de v26 incluye
`cliente { leadId, nombre, whatsappE164 }` pero **lo deriva al construirse**; nunca se copia
dentro de `pedidos.json`. Es un artefacto de salida, no un registro.

**Almacén actual:** archivos planos (`store.ts`). `readSeed` para catálogo (versionado en
git), `readRuntime` / `writeRuntime` para pedidos y leads. Se leen **completos** en cada
consulta, y por eso la suite corre con `workers: 1`.

---

## 7. Conceptos importantes del proyecto

Vocabulario que hay que conservar en el 2.0 porque cada término carga una decisión.

| Concepto                     | Qué significa                                                                                                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Placeholder honesto**      | Un dato incompleto siempre marcado, en código y en UI, nunca en silencio (principio 3). Foto genérica de categoría, precio estimado, medida de posición pendiente.      |
| **Mock honesto**             | El adaptador responde algo utilizable y **declara** que no hay sistema real detrás (`esMock: true`). No simula éxito.                                                   |
| **Fricción intencional**     | Clicks que existen a propósito: consentimiento, activar bordado, elegir texto, firmar.                                                                                  |
| **Partida comercial**        | Prenda + color + bordados + express. Su curva de tallas es interna. Los cargos se cobran una vez por partida.                                                           |
| **Curva de tallas**          | «4 XL, 3 S y 8 M» pedido de una sola vez. Se guarda como un `PedidoItem` por talla (la fábrica necesita el desglose y el precio cambia por talla) unidos por `grupoId`. |
| **Adaptador**                | La frontera con el sistema interno. Regla dura: nadie más lo llama directo.                                                                                             |
| **Contrato provisional**     | `unitam-sucursales/pedido@provisional-1` — los nombres de campo del NT no están confirmados y eso está declarado en código, en `avisos` y en el reporte.                |
| **Fallar cerrado**           | Sin `PANEL_ACCESS_TOKEN` la ruta responde `503`, nunca abierto por defecto.                                                                                             |
| **2D con coordenadas fijas** | La previsualización de bordado es foto real + overlay en `{xPct, yPct}`. 3D e IA generativa quedaron descartados con evidencia (B.8) y no se re-discuten.               |
| **Terminado**                | Verificado con Playwright contra la app real corriendo. No contra código leído.                                                                                         |
| **Máximo 5 etapas**          | Nunca una sexta fase (B.1 #6).                                                                                                                                          |

### 7.1 Clasificación de prioridad (economía de tokens)

| Nivel  | Qué es                                       | Verificación mínima                                                  |
| ------ | -------------------------------------------- | -------------------------------------------------------------------- |
| **P0** | Bug que bloquea el flujo principal o la demo | `curl`/API, un solo test dirigido                                    |
| **P1** | Feature priorizada por Diego                 | `tsc` + Playwright dirigido, una sola captura al final si hace falta |
| **P2** | Pulido visual menor                          | Revisión de código + como mucho una captura, agrupando cambios       |
| **P3** | Documentación, exploración                   | Sin verificación visual                                              |

---

## 8. Bloqueadores heredados que un rediseño NO arregla

Van al 2.0 tal cual. Ninguno depende del número de pestañas y todos necesitan una decisión o
un dato externo.

| Bloqueador                            | Qué falta                                                                                                                                                                                                                                                                                                                                                                          | De quién depende |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| **`position` de la API de estampado** | Se probaron «Pecho Lado Izquierdo/Derecho», «Frente», «Pecho», «PECHO_DER», «Pecho Derecho», «Lado Derecho» contra `category="PT_PLAYERA"` con un SKU real y **todas** devolvieron `position not found!`. Por eso `mapeoCategoriaEstampado` está vacío y **ninguna categoría usa la API real**: todo el bordado se compone localmente con sharp, marcado `esEstampadoReal: false`. | RocketCode       |
| **Nombres de campo del NT**           | El contrato existe pero no se tuvo a mano. Cuando llegue, **solo cambia el mapeo de `documentoPedido.ts`**.                                                                                                                                                                                                                                                                        | Diego            |
| **Dirección de envío en el NT**       | El sistema interno real no tiene hoy campo conocido para domicilio; el contrato solo cubre pedidos de mostrador. Lo que existe es una extensión del mock, declarada como tal.                                                                                                                                                                                                      | Diego            |
| **Plazo del bordado express**         | Se cobran $140 de producción prioritaria y la UI **no promete ningún plazo**, solo prioridad.                                                                                                                                                                                                                                                                                      | Diego            |
| **Client ID de Google OAuth**         | El botón está visible y deshabilitado, con el motivo a la vista. Nunca simulado.                                                                                                                                                                                                                                                                                                   | Google Cloud     |
| **Sucursales reales**                 | La semilla tiene **una**: «UNITAM Sucursal Piloto». El índice de logos tiene otra distinta, «Sucursal Norte». Para 100 sucursales hacen falta los datos reales y un índice por sucursal.                                                                                                                                                                                           | Diego            |
| **Retención de la firma local**       | La copia que viaja al NT ya es autocontenida (base64). La conservación a largo plazo de _nuestra_ copia en `assets/generado/firmas/` sigue sin resolver.                                                                                                                                                                                                                           | Arquitectura     |
| **Almacén de archivos planos**        | `pedidos.json` (137 KB) y `leads.json` (168 KB) se leen **completos** en cada consulta. No aguanta 100 sucursales.                                                                                                                                                                                                                                                                 | Arquitectura     |

### 8.1 Consecuencia directa para el 2.0

**El almacén plano es el bloqueador que sí hay que resolver junto con el rediseño, no
después.** El 2.0 promete un flujo más dinámico —autoguardado, carrito que sobrevive a un
refresh, panel que consulta pedidos— y todo eso son lecturas y escrituras que hoy releen el
archivo entero. PostgreSQL ya está previsto en `docs/arquitectura.md` para la Fase 4; el 2.0
debería adelantarlo.

---

## 9. Arquitectura 2.0 — cuatro pestañas, un formulario

Una sola ruta con cuatro pasos y estado persistente, en lugar de siete rutas que se pasan
datos por el `state` del router. El principio: **el cliente nunca retrocede** — se elimina el
rebote, y cada pestaña termina en la siguiente.

### Pestaña 1 · Quién eres — 4 taps → **2**

- El único formulario del sistema: nombre, WhatsApp, consentimiento.
- `autofocus` en Nombre y avance con _Enter_: el teclado hace la navegación, no el dedo.
- El consentimiento sigue bloqueando el avance — **intocable**.
- Sucursal detectada por la tablet, no preguntada.

### Pestaña 2 · Qué quieres — 18 taps → **5**

- Catálogo y ficha en una sola vista: el detalle abre como panel sobre la grilla, sin cambiar
  de ruta.
- Búsqueda por texto en la grilla y scroll continuo — se va la paginación de 7 páginas.
- **Teclado numérico y atajos de curva** (`+6`, `+12`, _docena_) junto al `+1` por tile, que
  se conserva para 1–6 piezas.
- El chat del catálogo se queda: es un atajo, no un paso.

### Pestaña 3 · Tu bordado — 12 taps → **3** + firma

- Se **invierte el orden**: primero el logo (búsqueda por nombre, recientes, clave o QR),
  luego posición y tamaño **viéndolo puesto**.
- Recientes por tablet ya existe (`unitam:logos-recientes`, 6 entradas) y resuelve al empleado
  que atiende a varios de la misma empresa seguidos.
- Sin rebote: al confirmar se va a Confirmar, no de vuelta a la ficha.
- **Generar → ver → firmar → confirmar se conserva completo.**

### Pestaña 4 · Confirmar — 3 taps → **1**

- Resumen editable, entrega y confirmación en una vista.
- Recoger en sucursal sigue siendo el default; domicilio despliega los 4 campos.
- El folio reemplaza el contenido de _esta_ pestaña — se va la séptima ruta (que hoy además
  pierde el detalle si alguien recarga).
- El desglose por talla con su precio y los cargos se conserva íntegro.

**Suma: 11 taps contra los 37 actuales para el mismo pedido — 70 % menos, con los 6 taps
intocables intactos dentro de esos 11.**

### 9.1 Lo que hace posible el recorte

1. **Un solo estado del pedido**, en lugar de pasar `seleccionInicial`, `express`,
   `cantidades`, `color` y `firma` por el `state` del router entre dos rutas que se montan y
   desmontan. Esa gimnasia desaparece con el rebote.
2. **El backend no cambia.** Los 19 endpoints, los 9 adaptadores y el modelo de datos se
   consumen igual. El 2.0 es una reescritura del cliente, no del sistema.
3. **Persistencia por tablet** para todo lo que no cambia entre clientes: sucursal, logos
   recientes, y el borrador del pedido en curso.

---

## 10. Conservar · reescribir · eliminar

### Conservar sin tocar

- **Todo `apps/api`**: 19 endpoints, 9 adaptadores, `lib/cargos.ts`, `lib/firmas.ts`,
  `lib/validacion.ts`, y el modelo de `types.ts` con sus campos aditivos y sus `@deprecated`
  legibles.
- **`packages/design-system/tokens.css`**: los colores y la fuente son datos reales de
  unitam.com, no decisiones de estilo. Se heredan sin abrir a discusión.
- **Semillas y el índice de logos**: 97 productos, 525 variantes, 8 posiciones con cm reales,
  5 085 claves con arte publicado, 127 MB de fotos curadas.
- **`FirmaCliente.tsx`, `SubirLogoQR.tsx`, `CurvaTallas.tsx`**: los tres tienen bugs reales ya
  resueltos dentro (el socket que se reabría en cada render y perdía la imagen del celular; el
  `setPointerCapture` con pointerId sintético; el tile de 44 px). **Se portan, no se
  reescriben.**
- **La CSP, los rate limits y el token del panel**: salieron de una auditoría concreta.
- **Los 12 specs de Playwright**: son la definición operativa de «terminado». Se adaptan a las
  rutas nuevas; no se tiran.

### Reescribir

- **`PersonalizarBordado.tsx` (1 642 líneas)** — la pantalla más grande del sistema, con 26
  `useState`. Se parte en tres: buscador de logo, editor de posición, y el par
  firma/confirmación.
- **`Catalogo.tsx` + `FichaProducto.tsx`** — se fusionan en la pestaña 2. Con ellas se va la
  ida y vuelta de estado por el router.
- **Selección de cantidades** — se conserva el `+1` por tile y se le suman teclado numérico y
  atajos de curva. Es **aditivo**, no un reemplazo.
- **La capa de datos** — de archivos planos a PostgreSQL.

### Eliminar

- La ruta `/producto/:sku/personalizar` **como destino con retorno**. El rebote es la causa
  raíz de la complejidad de estado del flujo actual.
- La paginación numerada de 7 páginas.
- La barra de confianza colapsable del header (réplica de unitam.com con su histéresis de
  scroll). En un kiosko donde el cliente ya está en la tienda no cumple la función que cumple
  en la web.
- La ruta `/confirmacion/:folio` — el folio es un estado de la pestaña 4.
- El chip de sucursal en el flujo del cliente — pasa a configuración de la tablet.

---

## 11. Riesgos de la simplificación

Cuatro cosas que un recorte de clicks puede romper sin que se note hasta que ya hay pedidos
reales mal hechos.

1. **Que la firma pierda su valor.** Si el 2.0 comprime _generar → ver → firmar → confirmar_
   para ahorrar taps, la firma vuelve a ser un trazo sin objeto. **Es el riesgo más caro de la
   lista.**
2. **Que los placeholders se vuelvan silenciosos.** Hay 17 fotos genéricas, 20 precios
   estimados, el sobreprecio por talla extra, el cargo de digitalización y el aviso de medida
   pendiente. Una interfaz más limpia tiende a esconder avisos, y el principio 3 dice lo
   contrario. En el 2.0 hay menos superficie donde ponerlos, así que hay que decidir dónde van
   **antes** de maquetar.
3. **Que se pierda la fricción intencional del lead.** «Un formulario» no puede convertirse en
   «un formulario que se puede saltar».
4. **Que el estado único se vuelva un estado frágil.** Hoy el rebote entre rutas es molesto
   pero cada pantalla revalida lo que recibe (la ficha filtra renglones huérfanos cuando cambia
   el color). Un estado único tiene que conservar esas validaciones, o el 2.0 mandará al
   backend combinaciones que hoy se filtran en el cliente y volverán como
   `variante_no_encontrada`.

---

## 12. Plan — cinco etapas, no una sexta

Respeta el máximo de cinco etapas del master prompt. Cada una cierra con verificación real de
Playwright contra la app corriendo y su tag.

| Etapa                   | Qué se construye                                                                                                                                                       | Cómo se verifica                                                             |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| **E1 · Cimientos**      | PostgreSQL detrás del mismo contrato de `store.ts`, con los 19 endpoints intactos. Migración de `pedidos.json` y `leads.json`. Se levanta el `workers: 1` de la suite. | Los 12 specs actuales pasan **sin cambios** contra el backend nuevo          |
| **E2 · Estado único**   | Una ruta con cuatro pasos, estado único del pedido con las validaciones portadas, persistencia por tablet (sucursal, recientes, borrador). Sin UI nueva todavía.       | Spec del recorrido completo contra el estado nuevo, contando taps            |
| **E3 · Pestañas 1 y 2** | El formulario único y la vista fusionada de catálogo + prenda, con búsqueda, scroll continuo, teclado numérico y atajos de curva.                                      | Medición real: 12 piezas en 3 tallas en ≤ 5 taps                             |
| **E4 · Pestañas 3 y 4** | Bordado con el orden invertido (logo primero), `FirmaCliente` y `SubirLogoQR` portados sin tocar, confirmación en la misma pestaña. Se elimina el rebote.              | Spec de v26 adaptado: el documento al NT sale idéntico, con firma y `aprobo` |
| **E5 · Cierre**         | Auditoría de placeholders honestos en la superficie nueva, blancos de toque de 44 pt, variantes de movimiento reducido, CSP actualizada, checklist de producción.      | Checklist de `docs/checklist-lanzamiento.md` completo + conteo final de taps |

### 12.1 Lo primero que hay que resolver, antes de E1

Dos preguntas que **no son técnicas** y que cambian el alcance:

1. **¿Cuáles son las sucursales reales** y hay un índice de logos por cada una? Hoy la semilla
   dice «Piloto» y el índice dice «Norte».
2. **¿Aparece la especificación de campos del NT** antes de E4? Si aparece, el mapeo de
   `documentoPedido.ts` se hace una vez en el 2.0 en lugar de dos veces.

---

## Nota metodológica

Auditoría hecha leyendo el código en el commit `258a286` — 9 346 líneas entre páginas,
componentes, rutas y adaptadores — más las semillas de datos, los tokens de diseño,
`vercel.json`, los 12 specs de Playwright y `docs/decisiones-producto.md`.

Los conteos de taps del sistema actual corresponden al recorrido guionado en
`tests/e2e/specs/_ayudas-v25.ts`, que es el que la suite ejecuta contra la app real, más los
`onClick` leídos en cada pantalla. **Las cifras del 2.0 son objetivos de diseño, no medidas:**
se verifican en E3 y E5.
