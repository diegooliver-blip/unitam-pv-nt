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

## Endpoints (solo GET)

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

- **No escribe.** Solo ejecuta los 9 SP de la lista blanca (`bridge/sql.ts`) y
  `SELECT @@VERSION`. Antes de ejecutar un SP por primera vez lee su definición real y lo
  rechaza si escribe fuera de tablas temporales (`bridge/guarda.ts`), incluidos los SP que
  llame. Cualquier método que no sea GET responde 405.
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
