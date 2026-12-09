# Bridge del ERP (solo lectura)

Servicio Node que lee el SQL Server del ERP (base `UNITAM`) con stored procedures de una
lista blanca y devuelve las formas de `src/lib/erp/contrato-bridge.ts`, validadas con Zod.
Mapa de SP, parámetros y columnas: `docs/erp/mapa-erp.md`.

## Correrlo en el piloto

En el equipo de la tienda **con la VPN conectada** (el SQL está en la red interna):

```sh
npm install
npm run erp:bridge          # = npx tsx bridge/servidor.ts
curl http://127.0.0.1:8787/erp/health
```

Sin VPN, para probar: `ERP_BRIDGE_SIMULADO=1 npm run erp:bridge` (datos de ejemplo de
`bridge/fixtures/`, con origen `simulado`). Prueba automática: `npm run datos:probar:bridge`.

## Variables (`.env.local` en la raíz; nunca en git)

| Variable                                                                                | Para qué                                                                    | Default                 |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ----------------------- |
| `UNITAM_SQL_SERVER` · `UNITAM_SQL_DATABASE` · `UNITAM_SQL_USER` · `UNITAM_SQL_PASSWORD` | Conexión (obligatorias en vivo)                                             | —                       |
| `UNITAM_SQL_INSTANCE`                                                                   | Instancia con nombre (pregunta el puerto al SQL Browser, UDP 1434)          | —                       |
| `UNITAM_SQL_PORT`                                                                       | Puerto fijo; gana sobre la instancia si la VPN no deja pasar UDP            | —                       |
| `UNITAM_SQL_ENCRYPT`                                                                    | Cifrado TLS de tedious; apagado porque un SQL viejo no habla TLS 1.2        | `false`                 |
| `UNITAM_SQL_TRUST_CERT`                                                                 | Aceptar el certificado autofirmado del servidor                             | `true`                  |
| `UNITAM_SQL_TLS_MIN`                                                                    | Solo si el cifrado es obligatorio y el servidor solo sabe TLS 1.0 (`TLSv1`) | —                       |
| `ERP_BRIDGE_PUERTO`                                                                     | Puerto HTTP                                                                 | `8787`                  |
| `ERP_BRIDGE_HOST`                                                                       | Interfaz; `0.0.0.0` para que la tablet lo alcance por la red de la tienda   | `127.0.0.1`             |
| `ERP_BRIDGE_ORIGENES`                                                                   | Orígenes con CORS, separados por coma                                       | `http://localhost:8080` |
| `ERP_BRIDGE_SIMULADO`                                                                   | `1` = fixtures, sin SQL                                                     | apagado                 |
| `ERP_BRIDGE_SNAPSHOT_DIR`                                                               | Dónde guardar la última respuesta buena                                     | `bridge/.snapshot/`     |

## API v1 (`/api/v1`, con llave)

Contrato: `docs/erp/api-v1-contrato.md`. Router: `bridge/api-v1.ts`; tipos `Peticion`/`Ruta` y
registro de rutas: `bridge/rutas.ts` (cada `bridge/consultas-*.ts` exporta `rutas: Ruta[]`).

- **Llave obligatoria**: `Authorization: Bearer unt_…` o `X-Api-Key: unt_…` (`bridge/llaves.ts`).
  Sin llave, mala, revocada o vencida → 401 con el mismo cuerpo genérico.
- **Scope por ruta** (403 `sin_permiso`) y **sucursal de la llave**: `sucursales[0]`, o
  `?sucursal=` sólo si la llave la incluye (403 `sucursal_ajena`). En el POST de flete la
  sucursal del cuerpo pasa por la misma regla.
- **Límite por llave** (`rpm` del registro, ventana de 60 s) → 429 + `Retry-After: 60`. La v1
  no usa el límite por IP: detrás del túnel todo llega de 127.0.0.1.
- Parámetros de ruta: 1–64 caracteres, sin `/ \ < >` ni de control → 400 `validacion`.
- **Caché por ruta** (`ttlMs`; clave = plantilla + params + query + sucursal) y **ETag débil**
  (`W/"sha1(datos)"`; `If-None-Match` igual → 304). `Cache-Control: no-store` en clientes;
  el resto `private, max-age=ttl`.
- Respuesta `{ datos, origen, al }`; páginas `{ datos, total, mas, origen, al }`; errores
  `{ error: { codigo, mensaje, ref } }` (400/401/403/404/429/503 ERP caído/500). Un manejador
  lanza `ErrorDeApi(status, codigo, mensaje)` para un error del contrato.
- **Bitácora JSONL** (`ERP_BRIDGE_BITACORA`; por omisión `bitacora-api.jsonl` junto al almacén
  de llaves): `{ al, keyId, plantilla, status, filas, ms }` (+ `ref` en errores). Nunca query,
  clave de cliente, sucursal pedida, IP ni secreto.
- Alias autenticados de lo existente (manejadores de `servicio.ts`): `GET /salud`
  (salud:leer) · `/posiciones`, `/posiciones/agregadas`, `/posiciones/tamano-logo`, `/vistas`
  (posiciones:leer) · `/tipos-prenda`, `/tipos-prenda/:sku` (catalogo:leer) · `/logotipos`
  (logotipos:leer) · `/clientes/:clave/pedidos`, `/pedidos/:serie/:folio`, `/pedidos/:serie/:folio/hoja` (clientes:historial)
  · `POST /flete/autorizar` (flete:autorizar).

**Los `/erp/*` viejos también exigen llave** (cualquier llave válida; el flete además
`flete:autorizar`). Interruptor temporal de migración: `ERP_BRIDGE_LEGADO_SIN_LLAVE=1` los
deja abiertos (apagado por omisión; el bridge lo avisa al arrancar). CORS:
`Allow-Headers: Content-Type, Authorization, X-Api-Key`.

**Túnel**: la tablet nunca habla con el bridge. `src/server/erp/*` (Vercel; `ERP_API_URL` y
`ERP_API_KEY` sólo en el servidor) → Cloudflare Tunnel saliente desde la PC de UNITAM →
`http://127.0.0.1:8787/api/v1`. El bridge sigue escuchando sólo en 127.0.0.1.

Prueba: `npx tsx evals/datos/reglas-bridge-v1.ts` (simulado, llaves en almacén temporal).

| Variable | Para qué | Default |
| --- | --- | --- |
| `ERP_BRIDGE_LLAVES` · `ERP_BRIDGE_PEPPER` · `ERP_BRIDGE_ENTORNO` | Almacén de llaves, pepper del HMAC, entorno del prefijo (ver `llaves.ts`) | `%ProgramData%\unitam-bridge\llaves.json` · — · `prod` |
| `ERP_BRIDGE_BITACORA` | Bitácora JSONL de la v1 | junto al almacén |
| `ERP_BRIDGE_LEGADO_SIN_LLAVE` | `1` = `/erp/*` sin llave (temporal) | apagado |

## Endpoints viejos `/erp/*` (GET, salvo `POST /erp/autorizar-flete`; con llave)

`/erp/health` · `/erp/clientes?q=` (o `?clave=`) · `/erp/sucursales` · `/erp/productos` ·
`/erp/articulo/:sku` · `/erp/reglas/mangas?sku=`. Del bordado (v42, `mapa-erp.md` R10):

| Endpoint                                                                                  | SP                                                 | Devuelve                                                                                                                                                      |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/erp/tipos-prenda`                                                                       | `Spu_Tipos_Productos_Pedidos_Grd` (sin parámetros) | Todo el catálogo: `{skuPadre, idTipoPrenda, descripcion, clase}` (799 filas). TTL de catálogo, va a snapshot                                                  |
| `/erp/tipo-prenda/:sku`                                                                   | el mismo catálogo, filtrado en el bridge           | SKU padre (10), padre+color (13) o completo (15) → `{sku, skuPadre, idTipoPrenda, descripcion, clase, otrasCoincidencias}`; `datos: null` si el padre no está |
| `/erp/vistas?clase=&idTipoPrenda=&girado=&bordado3d=`                                     | `Spu_VistasClase_Lkp`                              | `[{idVista, clase, descripcion, archivo, idTipoPrenda}]`                                                                                                      |
| `/erp/posiciones?vista=&clase=&idTipoPrenda=&tipoMediano=&idTipoLogo=&girado=&bordado3d=` | `Spu_RegionesPrendaPosic_Sel` (3 result sets)      | `{regiones[], posiciones[], medidas[]}` (camisa 13: 12 / 156 / 13 632, ~2.6 MB)                                                                               |

`girado`, `bordado3d`, `tipoMediano` e `idTipoLogo` son opcionales: si faltan, el bridge usa
los valores **PROVISIONALES** de `src/lib/erp/hardcodes.ts` (pendientes de confirmar con
Matías). Enteros mal formados → 400; en `/erp/posiciones`, `girado` es `VARCHAR(1)`.

Toda respuesta va en la envoltura
`{ datos, origen: "vivo" | "snapshot" | "simulado", al }`. Si el ERP no responde se sirve
el último snapshot con el encabezado `X-Erp-Aviso`; sin snapshot, 503 «ERP no disponible
(¿VPN conectada?)». Los clientes no se guardan en snapshot (datos personales).

## Qué NO hace

- **No escribe.** Ejecuta sólo los SP de la lista blanca `SP_PERMITIDOS` (`bridge/sql.ts`),
  `SELECT @@VERSION` y, en la v1, SELECT parametrizados con `TOP` (`bridge/consultar-catalogo.ts`). Antes de ejecutar un SP por primera vez lee su definición real y lo
  rechaza si escribe fuera de tablas temporales (`bridge/guarda.ts`), incluidos los SP que
  llame. Métodos: GET, más `POST /erp/autorizar-flete` y `POST /api/v1/flete/autorizar`
  (sólo comparan la contraseña, no escriben); cualquier otro responde 405.
- No guarda credenciales ni las imprime: los errores se sanean antes del log.
- No devuelve `PassOrig` (la contraseña en claro de `spu_pvCatSucursal_Lkp`). Al leerla se
  registra en memoria (`registrarSecreto`) y `sanearMensaje` la tacha de todo error.
- **No abre conexiones por sucursal.** `spu_pvCatSucursal_Lkp` no trae servidor, instancia
  ni base (solo `cve_sucursal`, `sucursal`, `PassOrig`), y en el NT `PassOrig` no forma
  parte de ninguna cadena de conexión: es la clave que autoriza guardar un pedido sin
  partida de flete (`EditorPedido.cs:2558`). Todo va a la central; la sucursal es parámetro
  del SP. Detalle: `docs/erp/mapa-erp.md`, «R12».
- No aplica reglas de la plataforma (p. ej. overol sin corte de manga): manda lo que dice
  el ERP y la plataforma decide.

## v44 · Puente robusto: resiliencia, frescura y operación del piloto

### Inventario (endpoint → SP → contrato Zod)

| Endpoint | SP | Contrato | Snapshot en disco | TTL bridge | `?fresco=1` |
|---|---|---|---|---|---|
| `/erp/health` | `SELECT @@VERSION` | `SaludDelErp` (+ `circuito`, `porSp`) | — | — | — |
| `/erp/clientes?q=` | `spu_pvuClientes_Lkp` | `ClienteDelErp[]` | **nunca** | 1 min | — |
| `/erp/cliente/:clave` | `spu_pvuClientes_Sel` + `_Lkp` | `FichaClienteDelErp` | **nunca** | 1 min | sí |
| `/erp/sucursales` | `spu_pvCatSucursal_Lkp` | `SucursalDelErp[]` (`PassOrig` no sale) | sí | 10 min | — |
| `/erp/productos` | `spu_Productos_Pedidos_Grd` | `ProductoDelErp[]` | sí | 5 min | sí |
| `/erp/familias` | `spu_FamiliasDisponibles_Grd` | `FamiliaDelErp[]` | sí | 10 min | — |
| `/erp/articulo/:sku` | `spu_ConsultaArticulo` + `spu_PedidoPartida_Sel` | `ArticuloDelErp` | sí (marcado) | 15 s | sí |
| `/erp/tipos-prenda`, `/erp/tipo-prenda/:sku` | `Spu_Tipos_Productos_Pedidos_Grd` | `TipoPrendaDelErp[]` / `TipoPrendaDeSku` | sí | 10 min | — |
| `/erp/vistas` | `Spu_VistasClase_Lkp` | `VistaDelErp[]` | sí | 60 min | — |
| `/erp/posiciones` (`&talla=CH,XL` opcional) | `Spu_RegionesPrendaPosic_Sel` | `PosicionesDelErp` | sí | 60 min | — |
| `/erp/posiciones-agregadas` | `spu_Posiciones_Grd` | `PosicionAgregadaDelErp[]` | sí | 60 min | — |
| `/erp/tamano-logo` | `Spu_SolLogObtieneTamanoLogo` | `TamanoLogoDelErp[]` | sí | 60 min | — |

Todo sale por `respuesta(esquema)` → Zod; lo que no cumple, 502 con el campo.

### Resiliencia (`resiliencia.ts`, `sql.ts`)

- **Reintentos** con espera 300 ms / 900 ms, **solo** en errores de red; nunca en un
  error de SQL ni en un timeout del SP.
- **Timeout por SP** (`TIMEOUT_POR_SP`): 45 s ConsultaArticulo y RegionesPrendaPosic,
  30 s Posiciones_Grd y Productos, 15 s el resto. Al vencer se hace `cancel()`.
- **Circuito**: 3 fallos de red seguidos lo abren 30 s; mientras, nadie le pega al SQL y
  se sirve el snapshot (o 503) al instante, con `X-Erp-Aviso`. Luego deja pasar una prueba.
- **gzip** si el cliente manda `Accept-Encoding: gzip` (respuestas ≥ 1 KB).
- **Seguridad**: llave en todo (ver «API v1»); solo GET salvo el flete; preflight de un origen fuera de `ERP_BRIDGE_ORIGENES` → 403;
  429 si una IP pasa del tope de GET/min (3000; `ERP_BRIDGE_GET_POR_MINUTO`); el 404 no repite la ruta; los logs registran
  `/erp/cliente/:clave` y `/erp/articulo/:sku`, nunca la clave ni la búsqueda.

Medición en vivo (camisa, `idTipoPrenda=13`, vista frente, 13 632 medidas, 33 tallas):
2 621 373 B sin gzip → **58 243 B con gzip** (−97.8 %); `&talla=CH`: 72 919 B / 5 675 B gzip.

### Frescura en la tablet (`bridge-cliente.ts`)

Existencias/precios (`articulo:`) y productos son volátiles: su copia en memoria vale
30 s y se vuelven a pedir al abrir la prenda, al volver a la ventana (focus) y, antes de
cerrar el pedido, `revalidarExistencias` pide `?fresco=1`. La pastilla del pie
(`AvisoDelErp`) dice «ERP en vivo · hace 12 s», «ERP sin conexión · copia de las 10:42»
o «ERP sin conexión»; la hora sale del `al` de la respuesta (también en `X-Erp-Al`).

### Operación del piloto

**¿Está vivo?** `curl http://127.0.0.1:8787/erp/health` → `datos.sql` (alcanza el SQL),
`datos.circuito` (`cerrado` = normal) y `datos.porSp` con llamadas, errores, último
éxito y p50/p95 de cada SP. No trae parámetros ni datos.

**Arrancarlo solo al iniciar sesión (Windows, con VPN).** La VPN se conecta con la
sesión del usuario; por eso es una *tarea programada al iniciar sesión*, no un servicio
de sistema:

```powershell
$repo = "C:\Users\<usuario>\Documents\UNITAM PRUEBA 2 PV-NT"
$accion = New-ScheduledTaskAction -Execute "cmd.exe" `
  -Argument "/c npx tsx bridge\servidor.ts >> bridge\.snapshot\bridge.log 2>&1" `
  -WorkingDirectory $repo
$disparo = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$disparo.Delay = "PT60S"   # da tiempo a que la VPN conecte
$ajustes = New-ScheduledTaskSettingsSet -RestartCount 999 `
  -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName "UNITAM ERP bridge" -Action $accion -Trigger $disparo -Settings $ajustes
```

Si la VPN aún no conecta, el bridge arranca igual: contesta con snapshot (circuito
abierto) y se recupera solo cuando el SQL vuelve. Credenciales: solo en `.env.local`.
Para detenerlo: `Stop-ScheduledTask "UNITAM ERP bridge"`.
