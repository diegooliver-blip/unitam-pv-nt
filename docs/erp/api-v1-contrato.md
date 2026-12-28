# API v1 del ERP — contrato común (2026-10-07)

Orden de Diego (2026-10-07): todo dato del ERP sale del SQL en vivo por APIs con API keys.
Decisiones de Diego: **túnel seguro** (tablet → función de servidor en Vercel, que guarda la key →
Cloudflare Tunnel saliente → bridge en una PC de UNITAM → SQL) y **SELECT parametrizados desde
el bridge, sin crear SPs** ni escribir en la base.

**Sin inicio de sesión** (Diego lo revirtió el 2026-10-07: «No creo que sea necesario integrar el
inicio de sesión, quítalo»). No hay `/entrar`, ni botón «Salir», ni cookie de sesión. Quién atiende
y dónde se escribe está fijo en `src/lib/erp/hardcodes.ts`: agente **JBARRIOS**
(`AGENTE_FIJO`, también `qgenera`) en la sucursal **PRUEBAS** (`SUCURSAL_DEL_ENVIO`); las
existencias, el artículo y demás consultas salen de **NORTE** (`SUCURSAL_DE_CONSULTA`). La
API key (scopes + sucursales de la llave) es la única credencial, y vive sólo en el servidor.

## Capas

```
navegador ──(sin sesión; JBARRIOS/PRUEBAS fijos)──▶ src/server/erp/*.ts (createServerFn + contextoDePlataforma)
          ──(Authorization: Bearer unt_…, ERP_API_URL/ERP_API_KEY sólo en servidor)──▶
          Cloudflare Tunnel ──▶ bridge/servidor.ts  /api/v1/*  ──▶ SQL (solo lectura)
```
`/erp/*` se queda como alias autenticado durante la migración. Ninguna key llega al navegador.

## Interfaces fijas (todos programan contra esto)

```ts
// bridge/llaves.ts
export type Scope =
  | "salud:leer" | "clientes:buscar" | "clientes:leer" | "clientes:historial" | "listas:leer"
  | "precios:leer" | "catalogo:leer" | "existencias:leer" | "posiciones:leer"
  | "logotipos:leer" | "logotipos:imagen" | "sucursales:leer" | "hilos:leer" | "flete:autorizar";
export type RegistroDeLlave = {
  id: string; nombre: string; scopes: Scope[]; sucursales: string[]; // [] = todas
  creada: string; expira: string; revocada: boolean; rpm: number;
};
export function verificarLlave(cabecera: string | undefined): RegistroDeLlave | null;

// bridge/rutas.ts  (cada módulo de consultas exporta su arreglo; el router los monta)
export type Peticion = { params: Record<string, string>; query: URLSearchParams; llave: RegistroDeLlave; sucursal: string };
export type Ruta = { plantilla: string; scope: Scope; ttlMs: number; manejar(ctx: Peticion): Promise<unknown> };
```
- La sucursal sale de la llave (`sucursales[0]` o `?sucursal=` sólo si la llave la incluye); nunca se confía en la URL.
- Respuesta: envoltura existente `{ datos, origen: "vivo" | "snapshot" | "simulado", al }`; páginas: `{ datos: T[], total, mas }`.
- Errores: `{ error: { codigo, mensaje, ref } }`; 400 validación, 401 sin/mala/vencida (mismo cuerpo), 403 scope o sucursal, 429 con `Retry-After`, 503 ERP caído.
- Validación Zod a la entrada y a la salida. Esquemas en `src/lib/erp/api-v1/*.ts`.
- Consultas: SELECT parametrizados (`request.input`), `TOP` siempre, timeout por consulta, sin `EXEC` dinámico ni concatenación. Clientes nunca a snapshot. Bitácora sin datos personales (id de llave, plantilla de ruta, status, filas, ms).

## Recursos y dueños

| Ruta `/api/v1` | Scope | Fuente | Módulo |
|---|---|---|---|
| `GET /salud` | salud:leer | `SELECT @@VERSION` | router |
| `GET /clientes?q=` (≥3 car., máx 20, `mas`) | clientes:buscar | SELECT TOP 21 RM00101 ⨝ pvcatclientes, prefijo/clave exacta primero, «contiene» como respaldo | `bridge/consultas-clientes.ts` |
| `GET /clientes/:clave` | clientes:leer | `spu_pvuClientes_Sel` + ListaPrecio + SALSTERR; RFC enmascarado | idem |
| `GET /clientes/:clave/listas` | listas:leer | `spu_ListaPrecio_Lkp(@suc)` ∩ prioridad (`CUSTPRIORITY` + `fncClasifCli`) ∩ candados de `spu_Pedidos_Ins_Upd` :179/:366/:432/:439 → `{habilitadas[], preferida, motivos{lista: porqué}}` | idem |
| `GET /listas` | listas:leer | IV40800 ordenado por `pvOrdenLista` | idem |
| `GET /precios?modelo=<10|13>&lista=` | precios:leer | IV00108 ⨝ IV00101, MXP, UOMPRICE>0, por talla y color | idem |
| `GET /catalogo/familias` | catalogo:leer | `spu_FamiliasDisponibles_Grd` | `bridge/consultas-catalogo.ts` |
| `GET /catalogo/modelos?clase=` | catalogo:leer | consulta de `spu_Productos_Pedidos_Grd` + nº de tallas vigentes | idem |
| `GET /catalogo/modelos/:sku13` | catalogo:leer | tallas, precio × lista, existencia (tienda/almacén/tránsito) de la sucursal de la llave | idem |
| `GET /existencias/:sku13` | existencias:leer | equivalente SELECT de `Spu_ExistenciaxSuc` (todas las sucursales) | idem |
| `GET /sucursales` | sucursales:leer | `spu_pvCatSucursal_Lkp` sin `PassOrig` | idem |
| `GET /hilos` | hilos:leer | `pvcatcolor` activos (clave, nombre, RGB) | idem |
| `GET /super-fast/calendario` | existencias:leer | `Spu_SuperFastInfo @Aplica=0` sin PIVOT: `pvTopeSF` desde hoy, Resta por día y tipo B/I, corte de las 16:00 con `GETDATE()` del servidor SQL → `{ ahoraServidor, horaDeCorte, dias[] }` (v44 · P8B) | `bridge/consultas-entrega.ts` |
| `GET /super-fast/hoy` | existencias:leer | Cupo Super Fast de HOY, nacional y en piezas: `pvTopeSF` de hoy (Tope, Acumulado por tipo B/I) + pedidos del día de `pvTopeSFDet`; 0 desde las 16:00; sin fila de hoy → límite `null` → `{ consultadoEn, limiteDelDia, usadosHoy, quedan, bordados, impresiones, pedidosHoy, pedidosPorConfirmar }` (V13, 2026-12-28) | `bridge/consultas-entrega.ts` |
| `GET /festivos?desde=YYYY-MM-DD` | sucursales:leer | `Usp_ObtenerFestivos` (`pvDiasFestivos`) desde la fecha (o hoy del servidor) | idem |
| `GET /sucursales/contacto` | sucursales:leer | `spu_pvCatSucursal_Domicilio_Lkp` para todas, SÓLO clave, nombre, telefono1, telefono2 | idem |
| posiciones, logotipos, historial, flete | (existentes) | SP actuales de la lista blanca | router (alias) |

## 2026-10-08 · `POST /logotipos/imagen` — la imagen del logotipo al servicio PHP del ERP

Única ruta que escribe (Diego 2026-10-08). Destino: `http://172.16.0.17/ServiciosPHP/SolicitudLogotipos.php`,
red interna: **sólo el bridge lo alcanza** (VPN/túnel), nunca Vercel directo. Módulo `bridge/logotipos-imagen.ts`.

| | |
|---|---|
| Scope | `logotipos:imagen` (llave aparte; la sucursal del cuerpo debe ser de la llave → si no, 403 `sucursal_ajena`) |
| Cuerpo | `{ cve_sucursal, cve_logo, jpg }` — `jpg` en base64 (acepta `data:image/jpeg;base64,`); objeto estricto |
| Validación | JPG real (SOI `FF D8 FF` + EOI `FF D9`), ≤ 2 MB (413 si excede), `cve_logo` = serie + número `^[A-Z]{1,6}[0-9]{1,9}$` (≤ 15, p. ej. `PB370`) |
| Reenvío | `POST multipart/form-data`, campos EXACTOS del ERP de escritorio en el alta (`GuardaImagen`, NT-ventas `AccionesLogotipos.cs:132-163`, llamado en `:2081`): `fileToUpload` = bytes con nombre `<cve_logo>.jpg` (`:151`), `Sucursal` = sucursal que captura (`:155/:160`), `sucursalLogo` = `""` (`:156/:161`, sólo lleva valor en recodificación), `NombreLogo` = `<cve_logo>` (`:157/:162`), `logosOriginal` = `""` (`:158/:163`) |
| Éxito | cualquier 2xx del PHP (`resp.IsSuccessStatusCode`, `:168`); el cuerpo no se interpreta. No 2xx → 502 `imagen_rechazada`; red/tiempo (20 s) → 503 `imagenes_no_disponible` |
| Respuesta | `{ datos: { simulado, servicio, archivo, rutaEnElErp: "<suc>\<cve_logo>.jpg", campos, bytes, sha256, status }, origen: "simulado" \| "vivo", al }` |
| Entorno | `ERP_LOGOTIPOS_URL` (por omisión la de arriba); `ERP_LOGOTIPOS_SIMULAR` — **simulado salvo que valga `0`**: valida y devuelve lo que habría mandado sin tocar el PHP. Con el bridge en modo simulado, siempre simulado. Apagarlo requiere orden de Diego. |

Alcance verificado 2026-10-08 desde la PC del bridge (sólo `HEAD`/`GET`, ningún POST): `200 OK`, cuerpo
vacío, `Server: Microsoft-IIS/10.0`, `X-Powered-By: PHP/8.2.8`. El `GET` no pide autenticación; si el POST
la pide, no se sabe (Sistemas).

**Quién la llama.** `src/server/erp/imagen-logotipo.server.ts` (`imagenesDespuesDelSp`), DESPUÉS de que
`Usp_InsPedidoPv` conteste: `asignarClaves` (`src/lib/alta-nt/imagen-al-servicio.ts`) liga cada `ref_logo`
con su `cve_logo` — con el mapa del SP, o con un solo logo nuevo y una sola clave; con 2+ logos sin mapa
completo queda **Pendiente «sistemas»** y no se adivina —, y `subirImagenes` manda cada JPG elegido
(`arteAlNtDe` → `imagenParaElNTDesde`) con dos intentos. Lo que no entra se avisa en pantalla: «El logotipo
PB370 quedó dado de alta sin imagen; vuelve a mandarla». «Simular envío» enseña el paso (`envio.imagenes`).
Evals: `reglas-bridge-imagen-logotipo.ts`, `reglas-imagen-despues-del-sp.ts`.
