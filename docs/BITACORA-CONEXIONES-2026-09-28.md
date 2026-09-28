# Bitácora de conexiones · 25 al 28 de septiembre de 2026

Qué se conectó con qué, de dónde salió cada dato, dónde queda guardado y con qué lógica.
Fuentes: `git log`, logs de ejecución de Vercel (producción), la API de despliegues, y el
registro de esta sesión de trabajo. **Ningún secreto aparece aquí**: solo nombres de variables.

---

## 1. Actividad por día

| Día | Commits | Qué se hizo |
|---|---:|---|
| 25-sep | 107 | Vector (vtracer), detector de logotipos en producción, paquete de arte para Diseño, ronda de hallazgos de la auditoría |
| 26-sep | 10 | Estación de bordado y resultado automático; el cliente solo sube su logo; bordado en todas las familias |
| 27-sep | 3 | Lectura profunda y limpieza (`d60fccd`); entrada universal de formatos y salida única al NT (`e967584`); pedido en servidor y plataforma de seguridad (`5c270f2`) |
| 28-sep | 3 | Código listo para revisión AWS (`ad35233`); CI (`da02caa`); fotos difíciles, reflejo, manga y quitar arte (`6b7d922`) |

Despliegues a producción de esta sesión (Vercel, todos READY): `d60fccd`, `e967584`,
`5c270f2`, `ad35233`, `da02caa`, `6b7d922`. Dominio: `unitam-pv-nt.vercel.app`.

---

## 2. Lo que la app hizo en producción (logs de Vercel)

Retención visible: las líneas individuales cubren desde el último despliegue; los errores
agrupados cubren 23 al 28-sep.

**Tráfico de hoy (28-sep, 13:49–13:58 hora de México), todo 200:**

| Función de servidor | Llamadas | Qué es |
|---|---:|---|
| `consultarLogo` | 37 | La tablet pregunta cada 2 s si el celular ya subió el logo (QR) |
| `logotiposDelCliente` | 4 | Logotipos del cliente del pedido (catálogo del ERP en servidor) |
| `buscarClientesDelERP` | 3 | Búsqueda de cliente (directorio en servidor, sin RFC) |
| `publicarLogo` | 2 | El celular sube el logo (2 sesiones QR: `/subir/3he3…`, `/subir/3ljx…`) |
| `estadoDelRelevo` | 2 | El celular revisa que el relevo esté vivo antes de subir |

Cada línea trae `requestId`, milisegundos, resultado y `auth: "sin-autenticar"` —porque
`AUTH_MODO=registrar` mientras no haya pantalla de login— o `"exento"` para el celular.

**Error recurrente (320 veces, 23→28-sep, 3 usuarios):**
`[Supabase] Missing … SUPABASE_SERVICE_ROLE_KEY`. **En producción no está configurada la
llave de servicio de Supabase.** Consecuencias:
- El relevo del QR vive en la memoria de cada instancia del servidor. Funciona mientras
  celular y tablet caigan en la misma instancia; si no, el logo no llega.
- `levantarPedido` usa el repositorio **en memoria**: el folio es de prueba y el pedido
  no queda guardado de forma durable. La pantalla lo dice («Folio de prueba»).

---

## 3. Conexiones externas que hice en esta sesión

| Destino | Qué | Para qué | Datos enviados |
|---|---|---|---|
| GitHub `diegooliver-blip/unitam-pv-nt` | 6 `git push` | Publicar commits | Código |
| Vercel API (MCP) | `list_deployments`, `get_deployment`, `filter_project_envs`, `get_runtime_logs`, `get_runtime_errors` | Ver despliegues, nombres de variables y logs | Nada; solo lectura. Las variables se listaron **sin descifrar** |
| Vercel (vía GitHub) | Despliegue automático por push | Producción | — |
| OpenAI `GET /v1/models` | 1 vez | Ver qué modelos de imagen permite la key | La key (encabezado); no se imprimió |
| OpenAI `POST /v1/images/edits` | 1 vez (prueba) | Probar la reconstrucción | Un logo de prueba degradado → respuesta 429 **sin saldo**, costo $0 |
| `ai.google.dev`, `developers.openai.com` | Búsquedas y lecturas de docs | Precios y formato de las APIs de imagen | Nada |
| ERP `172.16.0.17:1433` | Prueba de puerto TCP, **sin credenciales** | Ver si esta PC alcanza la base | Nada. No respondió (red interna) |
| Blob público de Azure `azureblobunitamadmin…/unitamblobcontaineraz` | Descarga de 60 PNG de logos | Medir el emparejamiento de hilos | Nada; los PNG quedaron en la carpeta temporal, no en el repo |
| npm / PyPI | `zod`, `libheif-js`, `pdfjs-dist`, `utif2`; `knip` (npx); `pillow-heif` (solo para crear el fixture HEIC) | Dependencias y herramientas | — |
| `localhost:4173` y `:5190-5193` | Servidores locales | Pruebas de pantalla | — |

**Lo que NO toqué:** ninguna base de datos del ERP, ninguna credencial del ERP (la contraseña
`sa` en texto plano de `DalColor.cs:18` se reportó, no se usó), Supabase, ni variables de
Vercel (no creé ni cambié ninguna).

---

## 4. Endpoints de la app (lo que expone y lo que consume)

**Expone** (funciones de servidor TanStack, todas con zod estricto, límite por minuto y
request-id; `src/server/plataforma/*`):

| Función | Archivo | Límite/min |
|---|---|---:|
| `levantarPedido` | `src/server/pedidos/levantar.ts` | 30 |
| `cotizar` | `src/lib/reno/cotizar.ts` | 60 |
| `buscarClientesDelERP`, `revisarClaveEnDirectorio` | `src/server/clientes/directorio.ts` | 90 |
| `buscarLogotipos`, `logotiposDelCliente` | `src/server/logotipos/catalogo.ts` | 90 / 60 |
| `publicarLogo`, `consultarLogo`, `estadoDelRelevo` | `src/lib/relay-logo.ts` | 20 / 240 / 120 |
| `reconstruirLogotipo` | `src/server/logotipos/reconstruir.ts` | 6 |
| `enviarAltaAlNT` | `src/lib/alta-nt/enviar.ts` | 10 |
| `pensar` (RENO) | `src/lib/reno/cerebro.ts` | 30 |

**Consume:**

| Servicio | URL | Estado |
|---|---|---|
| Supabase (relevo QR, pedidos) | `SUPABASE_URL` | Sin llave de servicio en producción → memoria |
| OpenAI chat (RENO) | `api.openai.com/v1/chat/completions` | Key presente, **cuenta sin saldo** |
| OpenAI imágenes (reconstrucción) | `api.openai.com/v1/images/edits` | Apagada (`IMAGEN_IA_PROVEEDOR` sin definir) |
| Gemini imágenes (alternativa) | `generativelanguage.googleapis.com/v1beta/interactions` | Apagada |
| NT · alta de logotipo | `NT_ALTA_URL` (por definir por Sistemas) | Puerto simulado |
| Arte de logotipos del ERP | Blob público de Azure (arriba) | Activo, solo lectura |
| Tipografías | `fonts.googleapis.com`, `fonts.gstatic.com` | Activo |

---

## 5. De dónde sale cada dato

| Dato | Fuente | Dónde vive |
|---|---|---|
| Precios, SKUs, tallas, IVA por sucursal | Excel oficial + volcado del ERP | `datos-reales/` → `src/lib/precios.ts`, `datos-reales.ts` |
| Posiciones de bordado (solo Polo Caballero) | `SKUsPosicionesTamanosLogos.xlsx` | `datos-reales/derivados/matriz-posiciones.json` |
| Reglas del ERP (142) | Código fuente SVN `UnitamCode` leído en `~/Documents/NT-ventas` (fuera del repo) | `conocimiento/` y módulos de `src/lib/erp/` con cita `Archivo.cs:línea` |
| Directorio de clientes (4 329, solo Norte y con logo) | `logos_norte.xlsx` en `~/Documents/UNITAM-DATOS-PRIVADOS/` | `src/server/clientes/indice.server.ts` (solo servidor) |
| Catálogo de logotipos (26 859) | mismo Excel | `src/server/logotipos/indice.server.ts` (solo servidor) |
| Hilos (298 claves reales, sin RGB) | Carta IRIS transcrita | `datos-reales/negocio/colores-hilo.json` |
| Catálogos pendientes (hilos RGB, telas, regiones, posiciones, tipos de prenda) | Base del ERP | Por exportar con `scripts/exportar-del-erp.ps1` al buzón `datos-reales/importar/` |

---

## 6. Dónde se guarda cada cosa

| Qué | Dónde | En git |
|---|---|---|
| Código, datos derivados, reglas, documentación | Repositorio | Sí |
| Keys (OpenAI) | `.env` en esta PC y variables de Vercel | **No** |
| Token OIDC de Vercel, key de Retell | `.env.local` | **No** |
| CSV exportados del ERP | `datos-reales/importar/*.csv` | **No** (ignorados) |
| Fotos reales de logos (tu foto de Kingston) | `evals/logos-de-prueba/fotos-reales/` | **No** (regla del repo) |
| Excel con clientes | `~/Documents/UNITAM-DATOS-PRIVADOS/` | **No** |
| Código del ERP | `~/Documents/NT-ventas` | **No** |
| Mediciones, capturas, benchmarks de esta sesión | Carpeta temporal de la sesión | **No** (se borra) |
| Preferencias de trabajo (ciclo de entrega, 30 min por agente…) | Memoria del asistente | **No** |
| **En la tablet (navegador):** borrador del pedido (v2, 8 h, con pagos), contactos de clientes, sucursal, agente, logos recientes | `localStorage`: `unitam:borrador`, `unitam:contacto-clientes`, `unitam:sucursal`, `unitam:agente`, `unitam:logos-recientes` | — |
| **En el servidor hoy:** relevo QR y pedidos | Memoria de la instancia (por falta de Supabase) | — |

---

## 7. La lógica, en cuatro caminos

1. **Imagen → logotipo trabajado.** Cualquier formato → `normalizarImagen` (bytes, EXIF,
   sRGB, ≤ 4000 px) → localizar (clásico + detector ONNX + contraste) → enderezar →
   recortar completo con margen → quitar fondo → quitar raya de orilla y repintar
   reflejo → vector (vtracer) → medida en cm y aro del ERP → hilos (CIEDE2000).
   Si no alcanza: «volver a tomar» con motivo → reconstrucción por IA (si está encendida)
   → filtro de fidelidad → el cliente decide «Usar este».
2. **Pedido.** La tablet arma la solicitud **sin precios** → `levantarPedido` recalcula
   todo con el mismo código → compara con lo firmado → bloqueos → idempotencia → folio →
   guarda + bitácora.
3. **Salida al NT.** Un solo armador (`src/lib/alta-nt/armar.ts`) para `/logotipo` y para el
   pedido → JPG opaco 350 px + XML del contorno + campos de `Spu_SolLogInsertaNvoLog` →
   puerto simulado hasta que Sistemas publique `POST /logotipos/alta`.
4. **QR.** Tablet crea sesión de 20 caracteres → celular sube (normaliza y comprime bajo el
   tope de Vercel) → la tablet recoge y la fila se borra (un solo uso).

---

## 8. Lo que hay que atender

| Prioridad | Qué | Quién |
|---|---|---|
| Alta | Configurar `SUPABASE_SERVICE_ROLE_KEY` en Vercel y aplicar las migraciones: sin eso el QR es frágil y los pedidos no se guardan | Diego / Sistemas |
| Alta | Rotar la contraseña `sa` del ERP (texto plano en `DalColor.cs:18`) | Sistemas |
| Media | Saldo en OpenAI (RENO y reconstrucción de fotos imposibles) | Diego |
| Media | Correr `scripts/exportar-del-erp.ps1` dentro de la red (hilos con RGB, telas, posiciones de todas las prendas) | Sistemas |
| Media | Login para pasar `AUTH_MODO` a `obligatorio` | Arquitectura AWS |
