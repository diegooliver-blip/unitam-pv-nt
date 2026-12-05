# Diccionario del JSON del pedido · `Usp_InsPedidoPv` v4.3

Qué lleva cada nodo y cada llave del JSON que la plataforma manda al NT
(bridge `POST /erp/pedido-pv` → `Usp_InsPedidoPv @json`).

**Fuentes (2026-10-23):**
- llaves y anchos del SP: `docs/erp/Usp_InsPedidoPv.vivo.sql` (`DECLARE`, `JSON_VALUE`, `OPENJSON … WITH (…)`);
- nombre de cada llave: `src/lib/erp/pedido-pv/llaves-del-sp.ts`, que convierte las llaves internas (snake) a las del SP (camel);
- tamaño real de la columna destino: `INFORMATION_SCHEMA.COLUMNS` en SERVERDB (SELECT del 2026-10-23).

**Cómo leer las columnas**
- **Oblig.**: **SÍ** quiere decir que, si falta, el SP falla, descarta el renglón o deja el
  dato del NT incompleto (se dice qué pasa). *opc.* quiere decir que el SP pone un valor
  por defecto o la deja en NULL sin dañar nada.
- **SP**: el tipo y el ancho con que el SP lee la llave. En `OPENJSON … WITH`
  y en un `DECLARE VARCHAR(n)`, un texto más largo **se corta en silencio** a `n`.
  `JSON_VALUE` suelto devuelve hasta 4000 caracteres; si no cabe en la columna, el `INSERT`
  **falla** («String or binary data would be truncated») y se revierte TODO el pedido.
- **Máx.**: el máximo de caracteres que se puede mandar sin pérdida, es decir el menor
  entre el ancho del SP y el de la columna.
- 🔑 = **llave clave**: liga un nodo con otro. Si falla, el renglón se pierde o se liga mal.
- ⚠ = riesgo de pérdida o de corte (resumen al final).

Ningún nodo lleva `serie` ni `folio`: los pone el SP desde `pvcatsucfolio`
(tipo `P` para el pedido y tipo `L` para el logotipo).
La llave `_explicacion` que se ve en «Simular envío» es sólo para quien lee el JSON:
**se quita antes de enviarlo** y el SP nunca la recibe.

---

## `general` (objeto) · los datos comunes, que se leen una sola vez

| Llave | Qué es | Oblig. | SP | Destino (tamaño real) | Máx. |
|---|---|---|---|---|---|
| 🔑 `cveSucursal` | La sucursal que levanta el pedido. | **SÍ** en producción: sin ella no se encuentra el folio y fallan los INSERT. **Hoy el SP la ignora** y fija `'PRUEBAS'` | VARCHAR(15) | pvpedidos.cve_sucursal varchar(15), y la misma en todas las tablas hijas | 15 |
| 🔑 `cveCte` | La clave del cliente en el NT. | **SÍ**: sin ella el pedido queda sin cliente (el SP no lo valida) | VARCHAR(15) | pvpedidos.cve_cte varchar(15); pvcatlogotipos.cve_cte varchar(15) | 15 |
| `agente` | La vendedora (agente). | **SÍ** para el negocio (el SP acepta NULL) | VARCHAR(45) | pvpedidos.agente **varchar(15)** ⚠; pvcatlogotipos.agente varchar(45) | **15** |
| `qGenera` | El usuario que captura. | **SÍ** para el negocio (el SP acepta NULL) | VARCHAR(15) | pvpedidos.qgenera nchar(30); pvcatlogotipos.qgenera varchar(15) | 15 |

## `pedidoEnc` (objeto) · el encabezado, que va a `pvpedidos`

Cada llave se lee con `JSON_VALUE` (hasta 4000 caracteres): manda el límite de la columna.

| Llave | Qué es | Oblig. | Destino (tamaño real) | Máx. |
|---|---|---|---|---|
| `subtotal` | El subtotal sin IVA. Lo calcula el servidor y debe ser igual a Σ partidas + Σ logos. | **SÍ** (si falta, el pedido queda sin monto) | pvpedidos.subtotal numeric(14,2) | 12 enteros, 2 decimales |
| `iva` | El IVA, al 16 % fijo. | **SÍ** | pvpedidos.iva numeric(14,4) | 10 enteros, 4 decimales |
| `total` | El total con IVA. | **SÍ** | pvpedidos.total numeric(14,2) | 12 enteros, 2 decimales |
| `mc` | Si es manga corta: `S` o `N`. | **SÍ** (si falta queda NULL; el NT espera S/N) | pvpedidos.mc varchar(1) | 1 |
| `plazo` | La condición de pago. | opc. | pvpedidos.plazo nchar(30) | 30 |
| `idDireccion` | El tipo de documento: BO, BC, DE o EC (con logo o sin él, con cinta o sin ella). | **SÍ** (el NT clasifica el pedido con este dato) | pvpedidos.id_direccion varchar(15) | 15 |
| `cveLp` | La lista de precios del encabezado. | **SÍ** | pvpedidos.cve_lp varchar(15) | 15 |
| `cveIva` | La tasa de IVA: hoy `"16"`. | **SÍ** | pvpedidos.cve_iva **varchar(2)** | 2 |
| `montoApartado` | El anticipo que se cobró. | opc. (queda NULL) | pvpedidos.monto_apartado numeric(18,2) | 16 enteros, 2 decimales |
| `fechaEnt` | La fecha de entrega prometida. | opc. | pvpedidos.fechaent datetime | fecha ISO |
| `cveEntrega` | La clave del plazo de entrega. | opc. | pvpedidos.cve_entrega **char(2)** | 2 |
| `superFast` | Si el pedido es «pedido fast»: `S` o `N`. | opc. (cualquier valor distinto de `S` cuenta como `N`) | pvpedidos.**paquete** varchar(1) | 1 |
| `idProspecto` | El prospecto del pedido. La plataforma manda `0` (sin prospecto), como el ERP de escritorio. **Lo lee el SP v4.7**; la v4.6 lo ignora. | opc. (si falta, 0) | pvpedidos.Id_Prospecto int | entero |
| `equipoGen` | El equipo que generó el pedido: el servidor que atiende a la tablet. **Lo lee el SP v4.7**; la v4.6 lo ignora. | opc. (si falta, vacío) | pvpedidos.EquipoGen varchar(25) | 25 (el SP recorta) |

## `pedidoPartidas` (arreglo) · las prendas y la partida DIGITALIZACIO, que van a `pvpedmod`

Hay un renglón por talla. **Partida del NT** = mismo modelo, mismo precio unitario y misma
lista. Si una talla tiene otro precio, va en otra partida.
**Digitalización:** va en UNA sola partida `DIGITALIZACIO` + talla `N`, con `cantidad` = el
número de logos por digitalizar. Así la registra el NT (SELECT del 2026-10-23: los 8 pedidos
reales más recientes con ≥2 logos en pvpeddigit tienen 1 renglón con cantidad N).

| Llave | Qué es | Oblig. | SP | Destino (tamaño real) | Máx. |
|---|---|---|---|---|---|
| 🔑 `num_part` | La partida del NT: «001», «002»… La comparten `pedidoLogos[]` y `pedidoNombresPartidas[].kit`. | **SÍ** en la práctica: si falta, el SP numera por orden y la liga con el kit se pierde | VARCHAR(3) | pvpedmod.num_part varchar(3) | 3 |
| 🔑 `clave` | El modelo de 13 caracteres, o `DIGITALIZACIO`. | **SÍ** | VARCHAR(15) | pvpedmod.clave varchar(15) | 15 |
| `talla` | La talla de 2 caracteres (en la digitalización, `N`). La clave + la talla forman el SKU de 15. | **SÍ** | VARCHAR(50) | pvpedmod.talla varchar(50) | 50 (en la práctica, 2) |
| `cantidad` | Las piezas (en DIGITALIZACIO, el número de logos). | **SÍ** | numeric | pvpedmod.cantidad numeric(8,0) | 8 dígitos |
| `precioU` | El precio unitario sin IVA (IV00108 × lista × talla). | **SÍ** | NUMERIC(10,2) | pvpedmod.preciou numeric(10,2) | 8 enteros, 2 decimales |
| `iva` | El IVA del renglón. | opc. | NUMERIC(14,4) | pvpedmod.iva numeric(14,4) | |
| `total` | Cantidad × precioU. | opc. (el NT lo usa) | NUMERIC(18,2) | pvpedmod.total numeric(18,2) | |
| `cveLp` | La lista del renglón (PRCLEVEL). | **SÍ** | VARCHAR(15) | pvpedmod.cve_lp varchar(15) | 15 |
| `cantTienda` | Las piezas que salen de la tienda. | **SÍ** (el NT espera un número, nunca NULL) | VARCHAR(15) | pvpedmod.cant_tienda numeric(18,0) | número |
| `cantAlmpt` | Las piezas que se piden a ALM PT. Con el SP v4.7 se reparten como en el escritorio: lo disponible en ALM PT a `cant_almpt`, lo planeado a `cant_plan` y el resto a `cant_aprod`; `xsurtir` = cantidad. | **SÍ** (igual que cantTienda) | VARCHAR(15) | pvpedmod.cant_almpt + cant_plan + cant_aprod numeric(18,0) | número |

## `pedidoLogos` (arreglo) · los bordados y los textos de cada partida, que van a `pvPedKitLog`

Hay un renglón por partida y bordado. Un texto bordado también es un renglón:
`logo` = `cveLogotipo` = LG006A o LG007A, y `ruta` = los renglones de texto que cubre.
**El SP descarta el renglón** si no trae `refLogo` (con su alta en `logotipos[]`) ni `logo`.

| Llave | Qué es | Oblig. | SP | Destino (tamaño real) | Máx. |
|---|---|---|---|---|---|
| 🔑 `num_part` | La partida de SU prenda en `pedidoPartidas`. | **SÍ** (si falta, el SP numera por orden y la liga con la prenda queda mal) | VARCHAR(3) | pvpedkitlog.num_part varchar(3) | 3 |
| 🔑 `clave` | El modelo de 13 que lleva el bordado. El SP usa sus primeros 10 para resolver la posición del logo nuevo. | **SÍ** | VARCHAR(15) (17 en la sección de posiciones) | pvpedkitlog.clave varchar(15) | 15 |
| 🔑 `refLogo` | Liga con el logo NUEVO de este JSON (`logotipos[].refLogo`). | **SÍ** si el logo es nuevo (va esto o `logo`) | VARCHAR(10) | se cambia por la clave nueva → pvpedkitlog.logo | **10** ⚠ |
| 🔑 `logo` | La clave de un logo EXISTENTE (LN…/AC…), o LG006A/LG007A si es texto. | **SÍ** si el logo ya existe (va esto o `refLogo`) | VARCHAR(15) | pvpedkitlog.logo varchar(60) | 15 |
| `cveLogotipo` | La LG00xx del tamaño (la que fija el precio). | **SÍ** | VARCHAR(15) | pvpedkitlog.cve_logotipo varchar(15) | 15 |
| `cveLinea` | La línea de la posición (2). | **SÍ** (sin ella el logo nuevo no da de alta su posición) | VARCHAR(2) | pvpedkitlog.cve_linea varchar(2) | 2 |
| `cveSublinea` | La sublínea de la posición (2). | **SÍ** | VARCHAR(2) | pvpedkitlog.cve_sublinea varchar(2) | 2 |
| `cvePosic` | La clave de la posición (2). | **SÍ** | VARCHAR(2) | pvpedkitlog.cve_posic varchar(2) | 2 |
| `cantidad` | Las piezas de la partida que llevan el bordado. | **SÍ** | numeric | pvpedkitlog.cantidad numeric(8,0) | 8 dígitos |
| `precioU` | El precio del bordado sin IVA. | **SÍ** | DECIMAL(10,2) | pvpedkitlog.preciou numeric(10,2) | |
| `total` | Cantidad × precioU. | **SÍ** (entra en Σ = subtotal) | DECIMAL(18,2) | pvpedkitlog.total numeric(18,2) | |
| `iva` | El IVA del renglón. | opc. | numeric(14,4) | pvpedkitlog.iva numeric(14,4) | |
| `cveLp` | La lista del bordado. | **SÍ** | VARCHAR(15) | pvpedkitlog.cve_lp varchar(15) | 15 |
| `cveGpoGp` | La clase de la prenda (PT_CAMISA…). | opc. | VARCHAR(15) | pvpedkitlog.cve_gpo_gp varchar(15) | 15 |
| `ruta` | Los renglones de texto que cubre: «1», «12»… En un logotipo va `""`. | opc. (queda `''`) | VARCHAR(5) | pvpedkitlog.ruta varchar(250) | 5 |
| `recodificar` | Vale `1` si `logo` es de otra sucursal y hay que recodificarlo. | opc. (si falta, no se recodifica) | INT | no tiene columna: dispara `Spu_SolLogGeneraRecodificacion` | |
| `contorno[]` | Sólo en una recodificación con contorno original malo (sin puntos, menos de 4 segmentos o caja a más de 0.5 cm del catálogo): el recorte automático del original, de 3 a 50 segmentos `{LinIniX, LinIniY, LinFinX, LinFinY, Aro}` en el lienzo de 500. Desde v4.5. | opc. (sin él se copian los del original) | ≤50 × SMALLINT×4 + NUMERIC(8,2) | pvuPuntContornoImgLogo de la clave recodificada (spu_pvuPuntContornoImgLogo_Ins) | |
| `sucursalLogo` | La sucursal dueña de `logo`. | **SÍ** si `recodificar` = 1 (sin ella hay RAISERROR y se revierte todo) | VARCHAR(15) | no tiene columna (es parámetro de la recodificación) | 15 |

## `logotipos` (arreglo) · el alta de cada logo nuevo, que va a `pvcatlogotipos`

Cada logo recibe la clave `serie L + consecutivo`, en el orden del arreglo.

| Llave | Qué es | Oblig. | SP | Destino (tamaño real) | Máx. |
|---|---|---|---|---|---|
| 🔑 `refLogo` | La referencia temporal del logo. La usan `pedidoLogos` y `pedidoDigit`. | **SÍ**: es la llave primaria de `@mapLogos`. Si es NULL, el INSERT falla; si se repite, falla | VARCHAR(10) | no se guarda (se cambia por cve_logo varchar(15)) | **10** ⚠ |
| `descripcion` | El nombre del logotipo. | **SÍ** | VARCHAR(60) | pvcatlogotipos.descripcion varchar(60) | 60 |
| `ancho` | El ancho en cm, como texto. | **SÍ** | VARCHAR(15) | pvcatlogotipos.ancho varchar(15) | 15 |
| `alto` | El alto en cm, como texto. | **SÍ** | VARCHAR(15) | pvcatlogotipos.alto varchar(15) | 15 |
| `tamano` | La descripción del tamaño. | **SÍ** | VARCHAR(80) | pvcatlogotipos.tamano varchar(80) | 80 |
| `cveTamano` | La clave LG00xx del tamaño. | **SÍ** | VARCHAR(15) | pvcatlogotipos.cve_tamano varchar(15) | 15 |
| `codigoDigit` | El código de digitalización. | opc. | **CHAR(1)** | pvcatlogotipos.codigo_digit varchar(15) | **1** ⚠ |
| `cveTipoTela` | El tipo de tela. | **SÍ** | VARCHAR(16) | pvcatlogotipos.cve_tipotela varchar(16) | 16 |
| `numHilos` | El número de hilos. | **SÍ** | VARCHAR(2) | pvcatlogotipos.num_hilos varchar(2) | 2 |
| `tipoLogo` | La técnica (bordado, impreso…). | **SÍ** | VARCHAR(50) | pvcatlogotipos.tipo_Logo varchar(50) | 50 |
| `itemNmbr` | El artículo de la solicitud. | opc. | VARCHAR(17) | pvcatlogotipos.ITEMNMBR varchar(17) | 17 |
| `tieneImagen` | Vale `1` si se sube la imagen, y entonces pone FechaImagen. | opc. | INT | pvcatlogotipos.FechaImagen datetime | |
| `contorno[]` | El recorte del logotipo: de 3 a 50 segmentos cerrados (opción B, recorte automático preciso) `{LinIniX, LinIniY, LinFinX, LinFinY, Aro}` en píxeles del lienzo de 500 del NT (centro 250,250; px/cm según el aro). Son los puntos que el cliente vio en pantalla. Con menos de 3 el SP no lo guarda. Desde v4.4. | opc. | ≤50 × SMALLINT×4 + NUMERIC(8,2) | pvuPuntContornoImgLogo (spu_pvuPuntContornoImgLogo_Ins) | |
| `observacion` | Las observaciones del estudio de bordado, más las notas para el taller. | opc. | NVARCHAR(MAX) | pvlogoobserv.observaciones text, guardada como `--#-- … CAPTURADO: PVIA` | sin límite |
| `autorizacion` | Arreglo con `{celular, correo}` del cliente que autoriza. | opc. (si falta, no hay renglón de autorización) | | pvlogoautorizacion | |
| · `celular` | El celular, en número. | opc. | NUMERIC | pvlogoautorizacion.Celular numeric(18,0) | 18 dígitos |
| · `correo` | El correo. | opc. | VARCHAR(100) | pvlogoautorizacion.Correo varchar(100) | 100 |
| `hilos` | Arreglo con `{cveColor, num}`. | opc. (si falta, el logo queda sin hilos) | | pvcatlogohil | |
| · `cveColor` | La clave del color de hilo. | **SÍ** dentro de `hilos` | VARCHAR(2) | pvcatlogohil.cve_color varchar(2) | 2 |
| · `num` | El orden del hilo. | **SÍ** dentro de `hilos` | VARCHAR(2) | pvcatlogohil.num varchar(2) | 2 |

## `pedidoObserv` (objeto) · las observaciones y el domicilio, que van a `pvpedobserv`

El nodo entero es **opcional** (`OUTER APPLY`). Si no llega, el SP escribe el texto fijo
«Una vez facturado el apartado…». El SP lee solamente el primer objeto.

| Llave | Qué es | Oblig. | SP | Destino (tamaño real) | Máx. |
|---|---|---|---|---|---|
| `observaciones` | Las observaciones del pedido. | opc. (si va vacía, se escribe el texto fijo) | NVARCHAR(MAX) | pvpedobserv.observaciones varchar(max) | sin límite |
| `dirEntrega` | El domicilio completo, en el formato del NT. | **SÍ** si la entrega es a domicilio | NVARCHAR(MAX) | pvpedobserv.dir_entrega varchar(max) | sin límite |
| `codigoPostal` | El código postal. | **SÍ** si es a domicilio | VARCHAR(10) | codigo_postal varchar(10) | 10 |
| `dDireccion1` | La calle. | **SÍ** si es a domicilio | VARCHAR(140) | DDireccion1 varchar(140) | 140 |
| `dDireccion2` | Las referencias. | opc. | VARCHAR(140) | DDireccion2 varchar(140) | 140 |
| `dNumExterior` | El número exterior. | **SÍ** si es a domicilio | VARCHAR(20) | DNumExterior varchar(20) | 20 |
| `dNumInterior` | El número interior. | opc. | VARCHAR(10) | DNumInterior varchar(10) | 10 |
| `dCiudad` | La ciudad. | **SÍ** si es a domicilio | VARCHAR(50) | DCiudad varchar(50) | 50 |
| `dColonia` | La colonia. | **SÍ** si es a domicilio | VARCHAR(160) | DColonia varchar(160) | 160 |
| `dEstado` | El estado. | **SÍ** si es a domicilio | VARCHAR(50) | DEstado varchar(50) | 50 |
| `telefono` | El teléfono. | opc. | VARCHAR(20) | Telefono varchar(20) | 20 |
| `celular` | El celular, como texto. | opc. | VARCHAR(20) | Celular varchar(20) | 20 |
| `atencionA` | A quién se entrega. | opc. | VARCHAR(100) | AtencionA varchar(100) | 100 |
| `idPaqueteria` | La paquetería (3 = entrega local). | opc. (si falta, 3) | TINYINT | Id_Paqueteria tinyint | 0–255 |
| `sucursal` | La sucursal de entrega. | opc. | VARCHAR(20) | Sucursal varchar(20) | 20 |
| `recogerEnSucursal` | Vale `N` si es a domicilio. | opc. (cualquier valor distinto de `N` cuenta como `S`) | VARCHAR(2) | RecogerEnSucursal varchar(2) | 2 |
| `fletesCalculados` | El flete calculado. | opc. (si falta, 0) | INT | FletesCalculados int | |
| `pesoCalculado` | El peso. **Hoy no se manda**: el SP v4.7 lo calcula (Σ IV00101.ITEMSHWT / 1000 × piezas de almacén; con paquetería 1, 4 o 5 queda 0). | opc. (si falta: v4.6 → 0, v4.7 → calculado) | NUMERIC(10,3) | PesoCalculado numeric(10,3) | |

## `pedidoNombres` (arreglo) · los textos bordados, que van a `pvpednombre`

Hay un renglón por nombre distinto.

| Llave | Qué es | Oblig. | SP | Destino (tamaño real) | Máx. |
|---|---|---|---|---|---|
| 🔑 `num_part` | El consecutivo del nombre, de 4 dígitos («0001»). | opc. (si falta, se usa la posición en el arreglo + 1). Es la llave de `pedidoNombresPartidas` | VARCHAR(4) | pvpednombre.num_part varchar(4) | 4 |
| `nombre` | El texto 1. | **SÍ** | VARCHAR(50) | nombre varchar(50) | 50 |
| `cveColorn` | El color del texto 1. | **SÍ** | VARCHAR(4) | cve_colorn varchar(4) | 4 |
| `cveLetran` | La letra del texto 1. | **SÍ** | VARCHAR(4) | cve_letran varchar(4) | 4 |
| `depto` | El texto 2. | opc. | VARCHAR(50) | depto varchar(50) | 50 |
| `cveColord` | El color del texto 2 (sólo cuenta si hay `depto`). | opc. | VARCHAR(4) | cve_colord varchar(4) | 4 |
| `cveLetrad` | La letra del texto 2 (sólo cuenta si hay `depto`). | opc. | VARCHAR(4) | cve_letrad varchar(4) | 4 |
| `texto3` | El texto 3. | opc. | VARCHAR(50) | texto3 varchar(50) | 50 |
| `cveColort3` | El color del texto 3 (sólo cuenta si hay `texto3`). | opc. | VARCHAR(4) | cve_colort3 varchar(4) | 4 |
| `cveLetrat3` | La letra del texto 3 (sólo cuenta si hay `texto3`). | opc. | VARCHAR(4) | cve_letrat3 varchar(4) | 4 |

## `pedidoNombresPartidas` (arreglo) · la liga entre cada nombre y su partida, que va a `pvpednommod`

El SP **descarta el renglón** si le falta `num_part`, `kit` o `clave`.

| Llave | Qué es | Oblig. | SP | Destino (tamaño real) | Máx. |
|---|---|---|---|---|---|
| 🔑 `num_part` | El consecutivo del nombre (el `num_part` de `pedidoNombres`). | **SÍ** | VARCHAR(4) | pvpednommod.num_part varchar(4) | 4 |
| 🔑 `kit` | La partida de la prenda (el `num_part` de `pedidoPartidas`). | **SÍ** | VARCHAR(3) | pvpednommod.kit varchar(3) | 3 |
| 🔑 `clave` | El modelo de 13. | **SÍ** | VARCHAR(15) | pvpednommod.clave varchar(15) | 15 |
| `talla` | La talla. | **SÍ** para que la liga sea útil | VARCHAR(50) | talla varchar(50) | 50 |
| `cantidad` | Las piezas. El SP suma las que repiten llave. | opc. (si falta, 0) | NUMERIC(18,2) | cantidad numeric(8,0) | 8 dígitos |
| `mc` | Si es manga corta: `S` o `N`. | opc. (cualquier valor distinto de `S` cuenta como `N`) | VARCHAR(1) | mc varchar(1) | 1 |

## `pedidoDigit` (arreglo) · cada logo por digitalizar, que va a `pvpeddigit`

`pvpeddigit` tiene sólo `cve_sucursal`, `serie`, `folio` y `logo`: **no tiene num_part**.
El SP agrupa por `logo`, así que el mismo logo dos veces deja un solo renglón.
El cobro va en la partida `DIGITALIZACIO` de `pedidoPartidas`.
**El SP descarta el renglón** si no trae `refLogo` (con su alta) ni `logo`.

| Llave | Qué es | Oblig. | SP | Destino (tamaño real) | Máx. |
|---|---|---|---|---|---|
| `num_part` | La partida DIGITALIZACIO que cobra la digitalización. | opc.: el SP la lee pero **no la guarda** | VARCHAR(3) | — | 3 |
| 🔑 `refLogo` | El logo nuevo de este JSON. | **SÍ** si el logo es nuevo (va esto o `logo`) | VARCHAR(10) | se cambia por la clave nueva → pvpeddigit.logo | **10** ⚠ |
| 🔑 `logo` | Un logo existente, o el original que se recodifica (el SP lo cambia por la clave nueva). | **SÍ** si el logo ya existe (va esto o `refLogo`) | VARCHAR(20) | pvpeddigit.logo varchar(20) | 20 |

---

## Riesgos de corte o de pérdida que se encontraron

1. **`general.agente`**: el SP lo lee como VARCHAR(45), pero `pvpedidos.agente` es
   **varchar(15)**. Un agente de más de 15 caracteres hace fallar el INSERT y revierte
   todo el pedido. `pvcatlogotipos.agente` sí admite 45.
2. **`refLogo`** (en logotipos, pedidoLogos y pedidoDigit): el SP lo lee como VARCHAR(10)
   y lo corta en silencio. Si dos refs coinciden en sus primeros 10 caracteres, chocan en la
   llave primaria de `@mapLogos`. La plataforma genera refs de exactamente 10 (`N7BB975A50`):
   no se debe alargar.
3. **`logotipos.codigoDigit`**: el SP lo lee como CHAR(1), aunque la columna admite 15.
   Un valor más largo se corta a 1 carácter.
4. **`cveIva`** (varchar(2)) y **`cveEntrega`** (char(2)): se leen con `JSON_VALUE`, sin
   ancho del SP. Un valor de más de 2 caracteres hace fallar el pedido.
5. **`num_part` de `pedidoDigit`** no tiene columna. La liga entre la digitalización y su
   cobro sólo existe en el pedido (la partida DIGITALIZACIO, con cantidad = número de logos).
