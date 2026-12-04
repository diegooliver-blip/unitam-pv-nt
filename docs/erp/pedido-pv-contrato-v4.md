# Contrato `Usp_InsPedidoPv` v4 (21-oct)

SP: `docs/erp/Usp_InsPedidoPv.v4.sql`. Respaldo del vivo anterior:
`docs/erp/Usp_InsPedidoPv.respaldo-2026-10-21.sql`.

**Compatible hacia atrás:** todo nodo/llave nuevo es opcional. Si no viene, el SP escribe
exactamente lo que escribía el vivo del 21-oct (constantes de hoy entre paréntesis).
Los nodos existentes (`general`, `logotipos`, `pedidoEnc`, `pedidoPartidas`, `pedidoLogos`)
no cambian de nombre ni de tipo.

**Regla de llaves** (la misma del vivo, ver `src/lib/erp/pedido-pv/llaves-del-sp.ts`):
nombre de la columna destino en camelCase (`cve_logo`→`cveLogo`, `Id_Paqueteria`→`idPaqueteria`,
`DDireccion1`→`dDireccion1`); `num_part` se queda igual.

## 1. `pedidoEnc.superFast` → `pvpedidos.paquete`

| Llave | Tipo | Columna | Si no viene |
|---|---|---|---|
| `pedidoEnc.superFast` | `'S'` \| `'N'` | `pvpedidos.paquete` | `'N'` |

Igual que `spu_Pedidos_Ins_Upd` (`paquete = @pSuperFast`, :985). **Sólo marca**: no cambia
precios (Diego). Cualquier valor distinto de `'S'` se guarda `'N'`.

## 2. `pedidoObserv` (objeto) → `pvpedobserv`

Columnas como `spu_Pedidos_Ins_Upd` :1081-1094.

| Llave | Tipo | Columna | Si no viene |
|---|---|---|---|
| `observaciones` | string | `observaciones` (varchar max, NOT NULL) | leyenda fija del apartado de hoy |
| `dirEntrega` | string | `dir_entrega` (varchar max) | NULL |
| `codigoPostal` | string ≤10 | `codigo_postal` | NULL |
| `dDireccion1` | string ≤140 (calle) | `DDireccion1` | NULL |
| `dDireccion2` | string ≤140 (entre calles) | `DDireccion2` | NULL |
| `dNumExterior` | string ≤20 | `DNumExterior` | NULL |
| `dNumInterior` | string ≤10 | `DNumInterior` | NULL |
| `dCiudad` | string ≤50 | `DCiudad` | NULL |
| `dColonia` | string ≤160 | `DColonia` | NULL |
| `dEstado` | string ≤50 | `DEstado` | NULL |
| `telefono` | string ≤20 | `Telefono` | NULL |
| `celular` | string ≤20 | `Celular` | NULL |
| `atencionA` | string ≤100 | `AtencionA` | NULL |
| `idPaqueteria` | int 0-255 | `Id_Paqueteria` | `3` (recoge en tienda) |
| `sucursal` | string ≤20 (sucursal que envía) | `Sucursal` | NULL |
| `recogerEnSucursal` | `'S'` \| `'N'` | `RecogerEnSucursal` | `'S'` |
| `fletesCalculados` | int | `FletesCalculados` | `0` |
| `pesoCalculado` | number | `PesoCalculado` | `0` |

Si `observaciones` viene vacía o null se usa la leyenda fija (la columna es NOT NULL y el NT la imprime).

## 3. `pedidoNombres` (arreglo) → `pvpednombre`

Como `spu_Pedidos_Ins_Upd` :1240-1261 (depto/texto3 vacíos limpian su color y letra).

| Llave | Tipo | Columna |
|---|---|---|
| `num_part` | string ≤4 (consecutivo del nombre, `"001"`) | `num_part` |
| `nombre` | string ≤50 | `nombre` |
| `depto` | string ≤50 | `depto` (`''` si vacío) |
| `cveColorn` | string ≤4 | `cve_colorn` |
| `cveLetran` | string ≤4 | `cve_letran` |
| `cveColord` | string ≤4 | `cve_colord` (`''` si no hay depto) |
| `cveLetrad` | string ≤4 | `cve_letrad` (`''` si no hay depto) |
| `texto3` | string ≤50 | `texto3` (`''` si vacío) |
| `cveColort3` | string ≤4 | `cve_colort3` (`''` si no hay texto3) |
| `cveLetrat3` | string ≤4 | `cve_letrat3` (`''` si no hay texto3) |

Si `num_part` no viene, se numera `001, 002…` en el orden del arreglo. Sin nodo → 0 filas (hoy).

## 4. `pedidoDigit` (arreglo) → `pvpeddigit`

Como `spu_Pedidos_Ins_Upd` :1485-1495: una fila por logo distinto, `logo` en mayúsculas.
La tabla **no tiene** `num_part`: la liga con la partida DIGITALIZACIO es por pedido + logo.

| Llave | Tipo | Columna |
|---|---|---|
| `num_part` | string ≤3 (partida DIGITALIZACIO en `pedidoPartidas`) | — (informativa, no se guarda) |
| `refLogo` | string ≤10 (logo nuevo de `logotipos[]`) | `logo` = cve_logo recién creado |
| `logo` | string ≤20 (logo existente) | `logo` (si no viene `refLogo`) |

Si `refLogo` no resuelve a un logo del mismo JSON y no hay `logo`, la fila se omite.
Si el `logo` existente se recodificó (§6) se guarda la clave nueva.

## 5. `logotipos[].observacion` → `pvlogoobserv.observaciones`

| Llave | Tipo | Columna | Si no viene |
|---|---|---|---|
| `logotipos[].observacion` | string | `pvlogoobserv.observaciones` | `'--#--  CAPTURADO: PVIA '` (hoy) |

Con texto: `'--#-- ' + observacion + ' CAPTURADO: PVIA '` (se conserva el prefijo/sufijo de hoy).

## 6. Recodificación: `pedidoLogos[].recodificar` + `sucursalLogo`

| Llave | Tipo | Uso |
|---|---|---|
| `pedidoLogos[].recodificar` | int `1` \| `0` | 1 = el `logo` existente es de otra sucursal y se recodifica a PRUEBAS |
| `pedidoLogos[].sucursalLogo` | string ≤15 | sucursal dueña del `logo` (ej. `REYNOSA`) |

Dentro de la transacción, **una vez por logo distinto** con `recodificar = 1`, el SP ejecuta
`Spu_SolLogGeneraRecodificacion` (MismaTienda = 0, Sucursal = PRUEBAS, qgenera = `general.qGenera`,
tieneImagen = 1 si el original tiene `FechaImagen`, cve_tipotela del original, art = `clave` de la
primera partida de ese logo, observación `Recodificación de <logo> de sucursal <sucursalLogo>`).
La clave nueva (sin el `*` que agrega el NT) sustituye al `logo` en **todas** las filas de
`pvPedKitLog` (y `pvpeddigit`) de ese logo. Si la clave sale vacía (logo en `LogosNoRecod`,
logo inexistente en `sucursalLogo`) → ROLLBACK y error
`No se pudo recodificar <logo> de <sucursalLogo>`.

## Resultado (recordsets)

1. `seriePedido`, `foliopedido`, `cve_logotipo_ini`, `cve_logotipo_fin` (igual que hoy).
2. `refLogo`, `cve_logotipo` (igual que hoy).
3. **Nuevo**: `logo` (original), `sucursalLogo`, `cveLogo` (nuevo en PRUEBAS). 0 filas si no hubo recodificación.

## v4.1 (21-oct): posiciones del logotipo y @art del recodificado

Sin llaves nuevas. Por cada logo nuevo (pedidoLogos[].refLogo) y cada recodificado (ecodificar = 1)
el SP registra sus posiciones con `spu_GuardaPosicionesSolicitudLogotipo_Ins` (el que llama
`Spu_SolLogInsertaNvoLog` con `@xmlPosiciones`); al recodificado se le pasan en `@xmlPosiciones`.
Se resuelven en el catálogo del ERP: `SUBSTRING(clave,1,10)` -> `pvuTiposPrendaDetalle.Id_TipoPrenda`;
`cveLinea`+`cveSublinea`+`cvePosic` -> `pvuPosicionPrenda` (Id_PosicionPrenda, Id_Clase);
`pvuPosicionPrendaDetalle` -> Ancho/Alto/Diametro y tramos de talla (TallaIni/TallaFin). Aro = mayor Diametro.
`@art` del recodificado = `ITEMNMBR` del original en `pvcatlogotipos` (si vacío, la clave de la partida).
**Hueco declarado:** LocX/LocY/Fondo/AnchoRect y coordenadas de líneas (lienzo del NT) van NULL;
`pvlogoobserv2` del logo nuevo no se escribe. Prueba: PB 10578 (PB424 nuevo, PB425 recodificado de LY24569A).
El bridge lee el 3er recordset, copia la imagen del original (POST sin archivo) y la comprueba con GET;
responde `recodificados[] = { logo, sucursalLogo, cveLogo, imagen: copiada|simulada|error }`.

## v4.2 (21-oct) · texto bordado

El texto viaja con su cobro como un `pedidoLogos` más, igual que lo guarda el NT (spu_Pedidos_Ins_Upd :1310-1326; filas de N- 110656 NORTE): `logo` = `cveLogotipo` = LG006A (un renglón) o LG007A (dos), su posición, `refLogo` null y `ruta` = renglones de pvpednombre que cubre ("1", "12", "23"…). El SP v4.2 escribe `ruta` en pvPedKitLog (antes fijo ''). Respaldo de la v4.1 viva: `Usp_InsPedidoPv.respaldo-v4.1-2026-10-21.sql`. Probado PB 10581.

## v4.3 (21-oct) · un nombre por renglón y su liga a la partida (`pvpednommod`)

SP: `docs/erp/Usp_InsPedidoPv.v4.3.sql` (vivo: `Usp_InsPedidoPv.vivo.sql`). Respaldo del v4.2 vivo:
`Usp_InsPedidoPv.respaldo-v4.2-2026-10-21.sql`.

**Cómo lo hace el NT** (`spu_Pedidos_Ins_Upd` :1240-1305 y filas reales de NORTE): `pvpednombre` lleva
**un renglón por nombre distinto**, no por talla (N- 110606: «0001» en las partidas 001 y 002 con 2 piezas
cada una; N- 110656: un nombre con nombre+depto+texto3 para 2 piezas). `num_part` es de **4 dígitos**
(`'0001'`, :1276). La liga va en `pvpednommod`: una fila por partida (`kit`) + nombre + SKU + manga corta,
`cantidad` = piezas con ese nombre (el NT manda un `Item` por pieza y hace `count(*)`), `talla` =
`substring(SKU,14,2)`, `clave` = `substring(SKU,1,13)`, `paquete = 'N'`, `cve_posic = NULL`.

Cambios: `pedidoNombres[].num_part` ahora `'0001'` (el SP lo rellena a 4 si llega más corto) y el mismo
nombre en varias tallas o partidas viaja **una vez**.

### `pedidoNombresPartidas` (arreglo) → `pvpednommod`

| Llave | Tipo | Columna |
|---|---|---|
| `num_part` | string 4 dígitos (el `num_part` del nombre en `pedidoNombres`) | `num_part` |
| `kit` | string 3 dígitos (la `num_part` de la partida en `pedidoPartidas`) | `kit` |
| `clave` | string ≤15 (modelo de 13) | `clave` |
| `talla` | string ≤50 | `talla` |
| `cantidad` | entero > 0 (piezas con ese nombre) | `cantidad` (se suma por la misma llave) |
| `mc` | `'S'` \| `'N'` | `mc` (otro valor → `'N'`) |

`paquete` fijo `'N'`, `cve_posic` NULL (como el NT). Sin nodo → 0 filas.
**Hueco declarado:** el renglón «MANGA CORTA» (R11) se manda en `pedidoNombres` sin liga en
`pedidoNombresPartidas` (`mc = 'S'` aún no se usa).

Probado: **PB 10582** — `pvpednombre` 1 fila (`0001` «DIEGO RUIZ», color 17, letra 14); `pvpednommod`
2 filas (`0001` · kit `001` · CACSMLPK1679C · tallas 42 y 44 · 5 piezas cada una · mc N · paquete N),
igual en forma que N- 110606 NORTE. Antes (PB 10581) iban dos `pvpednombre` repetidos y 0 `pvpednommod`.

## v4.7 (4-dic) · surtido como el ERP de escritorio, prospecto, equipo y peso

SP: `docs/erp/Usp_InsPedidoPv.v4.7.sql` (**pendiente de instalar**: `docs/erp/INSTALAR-Usp_InsPedidoPv-v4.7.md`).
Respaldo del v4.6 vivo: `docs/erp/Usp_InsPedidoPv.respaldo-v4.6-2026-12-04.sql`. Origen: bitácora de pruebas
de Sistemas del 3-dic-2026, Prueba 1 · CIE-01 y Prueba 3 · CAT-01 («Al guardar»).

| Llave | Tipo | Columna | Si no viene |
|---|---|---|---|
| `pedidoEnc.idProspecto` | entero (la plataforma manda `0`) | `pvpedidos.Id_Prospecto` | `0` (antes NULL) |
| `pedidoEnc.equipoGen` | string ≤25 (se recorta a 25) | `pvpedidos.EquipoGen` | `''` (antes NULL) |
| `pedidoObserv.pesoCalculado` | number | `pvpedobserv.PesoCalculado` | lo calcula el SP (antes `0`) |

Sin llaves nuevas en `pedidoPartidas`; cambia lo que el SP escribe en `pvpedmod`
(líneas de la definición viva de `spu_Pedidos_Ins_Upd`, 4-dic-2026):

- `xsurtir` = `cantidad − csurtida` (:1216); en un alta `csurtida` es 0, así que `xsurtir = cantidad`. Antes 0 fijo.
- `cant_almpt` / `cant_plan` / `cant_aprod`: lo pedido a almacén (`cantAlmpt`) se reparte como el ciclo
  :1137-1199: primero lo disponible en ALM PT (`IV00102` existencia − apartado, :523-534), luego lo planeado
  (órdenes de producción para STOCK, :537-554) y el resto a producción. Antes `cant_almpt` era `cantAlmpt` tal
  cual y los otros dos 0. `cant_tienda` no cambia. Siempre `cant_almpt + cant_plan + cant_aprod = cantAlmpt`.
- **Descontinuado** (:583-599): si un artículo con `IV00101.ITEMTYPE = 2` pide a almacén más de lo disponible en
  ALM PT, el SP rechaza el pedido completo, antes de apartar folio, con el mensaje del escritorio:
  `Algunas partidas no se pueden surtir debido a que el producto está descontinuado.<SKU>`.
- `PesoCalculado`: si `pesoCalculado` no viene o viene 0, Σ `IV00101.ITEMSHWT` / 1000 × piezas de almacén
  (el escritorio con Entrega Local, `PedidoItem.cs:396`). Con paquetería 1, 4 o 5 el escritorio aplica factores
  que el SP no replica: queda 0.

La plataforma manda `idProspecto: 0` siempre y `equipoGen` = el servidor que atiende a la tablet (el navegador
no conoce el nombre de su equipo; el escritorio guarda `HOST_NAME()`, :984). La v4.6 instalada acepta el mismo
JSON: lee `pedidoEnc` con `JSON_VALUE` llave por llave y no ve las dos llaves nuevas.
