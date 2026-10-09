# Las transacciones de un pedido con alta de logotipo

Reconstrucción, desde el código del NT (`NT-ventas`, C# + `BD/Stored Procedures`), de lo que
pasa en la base cuando se levanta un pedido con logotipo nuevo. Leído el 2026-10-05, **sin
ejecutar nada contra el ERP**. Complementa `contrato-logotipo-nt.md` (los 20 parámetros del
alta) y `contrato-pedido-nt.md` (los 51 de `spu_Pedidos_Ins_Upd`); aquí no se repiten, aquí
va **el orden, las transacciones y qué ID alimenta a qué**.

«Confirmada» = leído en el código citado. «Por confirmar» = inferido o sin leer completo.

> **Hallazgo principal.** Los cinco pasos que describe Diego (solicitud → encabezado →
> partidas → personalización por partida → pagos/resumen) existen **literalmente así, en ese
> orden y en una sola transacción**, pero en el SP de **venta web**
> `spu_Pedidos_PersonalizadoWeb_Crear`. En el **mostrador de escritorio** la misma cadena se
> parte en **tres transacciones separadas** (alta del logotipo, pedido, cobro/factura).
> Las dos rutas escriben las mismas tablas.

Ojo con los números de línea: `spu_Pedidos_Ins_Upd.sql` cambió desde que se escribió
`contrato-pedido-nt.md` (allí `pvPedMod` estaba en `:1136`, hoy en `:1208`). Aquí se citan las
líneas de la copia actual. Los `.sql` vienen en UTF-16; se convirtieron a UTF-8 para leerlos y
el número de línea es el mismo.

---

## 1. Diagrama de secuencia

### 1a. Mostrador de escritorio (lo que hace hoy la colaboradora)

```
Colaboradora      AccionesLogotipos (UI)     UscPedidosEdit (UI)       UscFacturarPedido (UI)      SQL Server (UNITAM)
    |                     |                          |                          |                         |
    | tipo + tamaño ----->| Spu_SolLogObtieneTamanoLogo(@tamano,@bordado,@bordado3D) --------------------->| lee pvcatborimp + IV00108
    |                     |<-- cve_logotipo (LG001A/B/C...) ------------------------------------------------|
    | "¿Deseas realizar   |                                                                                 |
    |  la solicitud?" --->| TRAN 1  BeginTransaction (:2055)                                                |
    |                     |   Spu_SolLogInsertaNvoLog(... @cvetamano ..., @cve_logotipo OUTPUT) ----------->| pvcatsucfolio 'L', pvcatlogotipos,
    |                     |<-- cve_logo (serie L + consecutivo) ----------------------------------------------| pvcatlogstatus, pvlogoautorizacion, pvlogoobserv
    |                     |   Spu_SolLogInsertaHilos (por hilo) ------------------------------------------->| pvcatlogohil
    |                     |   POST imagen al WS "Logotipos"; Commit sólo si responde OK (:132-175)           |
    |                     | COMMIT / ROLLBACK (:2098)                                                       |
    |                                                |                                                  |
    | arma partidas y bordados ------------------->  | (el logo se elige del catálogo: Spu_PvCatLogotipos_Grd → cve_tamano)
    | Guardar ----------------------------------->   | TRAN 2  BeginTransaction (:1647)                 |
    |                                                |   spu_Pedidos_Ins_Upd (51 parámetros, XML) ----->| pvCatSucFolio 'P' → pvPedidos (encabezado)
    |                                                |                                                  |   → pvPedObserv → pvPedMod (partidas)
    |                                                |                                                  |   → pvPedNombre/pvPedNomMod → pvPedKitLog (personalización)
    |                                                |                                                  |   → pvPedCintas → pvpeddigit
    |                                                |<-- serie, folio, status, asignar ----------------| (resultado :1661-1672)
    |                                                | COMMIT (:1649) / ROLLBACK (:1656)                |
    |                                                                                                   |
    | cobrar ------------------------------------------------------------------>| spu_GenerarFactPed(@Pagos XML) -> TRAN 3 propia (:399-806)
    |                                                                           |   spgrabaventas, spgrabavtasdet, spgrabavtaspagos (por pago)
```

### 1b. Venta web (`spu_Pedidos_PersonalizadoWeb_Crear`): los cinco pasos de Diego, una sola transacción

```
Llamador (XML eConnect)  -> PedidosCRUDRepository.CrearPedidoWeb(xml, modoPrueba) (:119)
                         -> exec spu_Pedidos_PersonalizadoWeb_Crear @pXml, @pModoPruebas
   SET XACT_ABORT ON (:185)  BEGIN TRAN (:187)  BEGIN TRY
   0. ¿ya existe pvpedidos(sucursal, serie, folio)? si sí -> regresa Error 200 y no inserta (:191, :700-710)
   1. GENERA SOLICITUD DE LOGOTIPO   pvcatsucfolio 'L' (:195) -> pvcatlogotipos (:200-243)
                                     -> pvcatlogstatus (:246) -> pvlogoautorizacion (:259) -> pvlogoobserv (:280)
   2. GENERA ENCABEZADO              pvpedidos (:293-337)
   3. GENERA PARTIDAS                pvpedmod (:347-377) + partida única de DIGITALIZACION (:380-410)
   4. PERSONALIZACIÓN POR PARTIDA    pvPedKitLog logos (:413-456); textos: pvpednombre (:459), pvpednommod (:479),
                                     pvPedKitLog con LG006A (:495-534)
      (observaciones y dirección)    pvpedobserv (:537-584); pvpeddigit (:587-598)
   5. PAGOS / RESUMEN                ADDV_DATOSFISCALESWEB (:602-624); arma <Pagos> (:626-638)
                                     [spu_GenerarFactPed COMENTADO :648-649]
                                     pvcatsucfolio 'P' (:653); SELECT resumen (:677-688) y logos nuevos (:691-698)
   COMMIT (:712)   END TRY  BEGIN CATCH -> SELECT Error/Mensaje ; ROLLBACK (:714-722)
```

> **Nota 2026-10-08 — uso vivo y servicio de imagen.**
> - **En uso diario, no es código muerto.** Leído en vivo con `OBJECT_DEFINITION` (copia literal
>   en `docs/erp/spu_Pedidos_PersonalizadoWeb_Crear.vivo.sql`; las líneas `:N` de esta sección
>   coinciden con esa copia). Último pedido web WE-14554 el 2026-10-08; 15,435 pedidos desde 2019
>   (consulta de solo lectura al ERP, dato del 2026-10-08). `spu_Pedidos_PersonalizadoWeb_Crear2`
>   es una copia de depuración con los INSERT comentados y no es la ruta viva.
> - **Es la plantilla propuesta para los bloques 2.1–2.6 de `Usp_InsPedidoPv`**, con ajustes
>   (sucursal/agente y folio `'P'` del lado del SP, posición exacta sin
>   `pvcatPosicionesWebVtaLinea`, claves del folio `'L'`, tamaño Chico/Mediano/Grande, IVA 16 %,
>   mapa completo `ref_logo → cve_logo`): `docs/PETICION A SISTEMAS.md` §«2026-10-08 (3)».
> - **Servicio de imagen** (dato de Diego, 2026-10-08, **no verificado contra código**): la imagen
>   del logotipo se sube a `http://172.16.0.17/ServiciosPHP/SolicitudLogotipos.php`. Es el
>   candidato al servicio «Logotipos» de `SRest.ObtieneURl` (`AccionesLogotipos.cs:151-163`) y al
>   destino de `LOGOURL` que la aplicación web sube con la clave que regresa el SP (`:690-698`).
>   Campos, autenticación y alcance desde el bridge: **por confirmar** con Sistemas.

---

## 2. Paso por paso — mostrador de escritorio

### Paso 1 — GENERAR SOLICITUD (alta del logotipo)

| #   | Regla                                                                                                                                                                                                                                                                                       | Evidencia                                                                                | Estado         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | -------------- |
| T1  | Pantalla: `AccionesLogotipos` (Solicitud de logotipos). Acción 1 (nuevo) o 7 (recodificación) entran al mismo bloque.                                                                                                                                                                       | `Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs:2036-2038`                            | confirmada     |
| T2  | Validaciones previas: cliente obligatorio («Debe seleccionar un cliente»); para tipos 1,2,3,5,7,8 con imagen exige medidas/posiciones del Manual de Medidas y contorno marcado; tipo 4 exige color de ribete; tipo 8 exige tipo de vinil; confirmación «¿Deseas realizar la solicitud?».   | `AccionesLogotipos.cs:1960-1966`, `:1969-2005`, `:2008-2017`, `:2019-2027`, `:2032`      | confirmada     |
| T3  | **Clave de tamaño (LG001A/C/B).** Al elegir tipo y tamaño la UI llama `Spu_SolLogObtieneTamanoLogo(@tamano int = IdTamaño del combo, @bordado = primera letra del tipo — «N» si es Pin —, @bordado3D = 1/0 si gorra con posición «3D», si no 3)`. Si devuelve un solo renglón lo pone solo en `PopUpCveTamaño`; si hay varios la colaboradora elige (doble clic). | `AccionesLogotipos.cs:1331-1366`, `:1378-1384`; `LogosRepository.cs:250-266`             | confirmada     |
| T4  | El SP lee `pvcatborimp` por `tipo = @bordado AND IdTamano = @tamano AND activo = 'S'` y **sólo devuelve claves con precio vigente en pesos** (`unita..iv00108`, `curncyid='MXP'`, `uomprice > 0`). `LG020A` (gorra 3D) sólo sale con `@bordado3D = 1`. El mapeo chico/mediano/grande → `LG001A`/`LG001C`/`LG001B` es **dato de la tabla**, no código (ver `logotipo/03-dimensiones-y-clave.md` §3.1). | `BD/Stored Procedures/Spu_SolLogObtieneTamanoLogo.sql:19-35`                             | confirmada     |
| T5  | Hay **dos versiones** del SP en `BD/`: `Spu_SolLogObtieneTamanoLogo.sql` (con `activo = 'S'` y `order by 1`) y `Spu_SolLogObtieneTamañoLogo.sql` (sin filtro `activo` y, en gorra «G», sin filtro de `IdTamano`). En producción (leído en vivo con `OBJECT_DEFINITION`, 2026-10-05) **sólo existe la versión sin ñ**, idéntica a `Spu_SolLogObtieneTamanoLogo.sql` (con `activo = 'S'`); la de ñ no existe. Firma real (`sys.parameters`): `@tamano int`, `@bordado varchar(1)`, `@bordado3D int`. Pasa la guarda de solo lectura y está en la lista blanca del bridge (`GET /erp/tamano-logo`). En vivo, Bordado: chico → `LG001A`, `LG018A` (cubrebocas), `LGCBS0` (servilleta); mediano → `LG001C`, `LGMBS0`; grande → `LG001B`, `LGGBS0`; gorra chica 3D → `LG020A`. | los dos `.sql`; `Spu_SolLogObtieneTamañoLogo.cs:12`; ERP en vivo | confirmada |
| T6  | **TRAN 1**: `UNITAMTransaction` + `BeginTransaction()`; dentro, `InsertaLogotipoEncabezadoObs` → `Spu_SolLogInsertaNvoLog`. Valores: `descripcion` = textEdit2, `cve_cte` = cliente elegido, `cve_sucursal` = sucursal de la sesión, `tipologo` = **texto** del combo tipo, `tamano` = **texto** del combo tamaño («Chico», «Mediano», «Grande»), `agente`, `ancho`/`alto`, tela, artículo, `num_hilos` = conteo, `qgenera` = usuario, `observacion`, `cvetamano` = `PopUpCveTamaño` (la LG00xx de T3), `tieneImagen`, celular, correo, `opcionTamano`, `duplica`, `colorRibete`, `idTipoVinil`. | `AccionesLogotipos.cs:2040-2056`                                                          | confirmada     |
| T7  | El SP genera la clave: `pvcatsucfolio` tipo `'L'` de la sucursal → `consecutivo+1`, `UPDATE` del consecutivo, `@cve_logotipo = serie + número` (OUTPUT). Saca `codigo_digit` de `pvcatborimp_codigo(tipologo, tamano)`. Escribe `pvcatlogotipos` (con `cve_tamano = @cvetamano`, `tamano = @tamano`, `tipo_logo = @tipologo`, `status='S'`), `pvcatlogstatus`, `pvlogoautorizacion` (con el `DEX_ROW_ID` del status) y `pvlogoobserv`. **El SP no abre transacción propia**: depende de la del cliente. | `Spu_SolLogInsertaNvoLog.sql:59-66`, `:68`, `:87-97`                                      | confirmada     |
| T8  | Después, si hay hilos, `Spu_SolLogInsertaHilos` por cada hilo → `pvcatlogohil`. | `AccionesLogotipos.cs:2058-2061`; `Spu_SolLogInsertaHilos.sql:19`                        | confirmada     |
| T9  | Commit: con imagen, `GuardaImagen` hace POST multipart al WS «Logotipos» y **sólo si responde OK** hace `tran.Commit()`; sin imagen, commit directo. Cualquier excepción → `Rollback`. `GuardaImagen` es `async void`: la clave se pinta (`:2087`) antes de que el commit termine. | `AccionesLogotipos.cs:2079-2086`, `:132-175`, `:2096-2100`                               | confirmada     |
| T10 | **Lo que devuelve y alimenta al siguiente paso: `cve_logo`.** Su `cve_tamano` queda en el catálogo; el pedido no la vuelve a pedir: la toma de `Spu_PvCatLogotipos_Grd` (`cve_tamano` → `ClaveTamanio`) al elegir el logo en el bordado. | `Unitam.Repositories/Pedidos/LogotiposRepository.cs:21`, `:39`; `EditorPedido.cs:1468`  | confirmada     |

### Pasos 2-4 — ENCABEZADO, PARTIDAS, PERSONALIZACIÓN (un solo `exec`)

| #   | Regla                                                                                                                                                                                                                                                      | Evidencia                                                                                      | Estado        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------- |
| T11 | Pantalla: `UscPedidosEdit.Guardar()`. Validaciones previas en UI: datos del formulario (cliente, apartado > 0, apartado ≥ 50 % del total y ≤ total, o 100 % si envío directo $99; plazo de entrega…), paquetería obligatoria, medida posición×talla, logotipo×prenda (`ValidaLogotipoPrenda`). | `Unitam.UI/Pedidos/UscPedidosEdit.cs:1557-1592`, `:1775-1815`                                 | confirmada    |
| T12 | **TRAN 2**: `BeginTransaction()` → `EditorPedido.Save` → `PedidosCRUDRepository.Save` → **un solo** `spu_Pedidos_Ins_Upd`; `Commit` / `Rollback` + mensaje del `raiserror`. | `UscPedidosEdit.cs:1641-1658`; `EditorPedido.cs:2315-2333`; `PedidosCRUDRepository.cs:16-106` | confirmada    |
| T13 | **Sucursal**: `@pCve_Sucursal` = la de la sesión; **usuario**: `@pCve_Usuario` = `usuario.ID` de la sesión (`item.IdUsuario`). **IVA**: el SP lo saca de la sucursal: `pvCatSucursal.TaxSchid` → `UNITA..TX00201.TXDTLPCT` (`@iva100`, `@pctIVA`), y rechaza IVA en cero. **Lista de precios** del encabezado: `'MENUDEO'` fija; la de cada partida viaja en el XML. **Plazo y contacto**: `unita..rm00101` del cliente. | `EditorPedido.cs:2320`; `spu_Pedidos_Ins_Upd.sql:172-178`, `:105-109`, `:633-637`, `:988`     | confirmada    |
| T14 | `NORTE` y `PRUEBAS` en el SP: `PRUEBAS` (con `FORTLAUDER`) **se salta** el bloqueo de lista PLATINO (`:373`, `:725`); `NORTE` está en la lista de sucursales autorizadas para gorra 3D `LG020A` y posición `RN/08/01` (`:756-765`). En escritorio no hay usuario fijo «PRUEBAS»: es el de la sesión. Que el piloto use usuario `PRUEBAS` y sucursal `NORTE` es **por confirmar** con Sistemas. | `spu_Pedidos_Ins_Upd.sql:373-377`, `:725-729`, `:756-765`                                     | confirmada (SP) / por confirmar (piloto) |
| T15 | **Encabezado**: sólo si `@pSerie` y `@pFolio` vienen nulos. Serie = `pvCatSucFolio.serie` (`tipo_docto='P'`), número = `max(consecutivo)+1`, folio = número con ceros a 15. `INSERT pvPedidos` (status `'A'`, `cve_lp='MENUDEO'`, `cve_iva=@iva100`, `monto_apartado`, …) y luego `UPDATE pvCatSucFolio`. Sigue `spReferenciaBanco`, `pvHistPedidos`, `pvPedObserv`. | `spu_Pedidos_Ins_Upd.sql:932-1000`, `:1007-1014`, `:1056`, `:1080-1098`                       | confirmada    |
| T16 | **Partidas**: el XML `pPartidas` se carga a `#Partidas` (`:240`), se validan SKU, lista, precio > 0, IVA > 0, existencias (`:259-604`), se reparte tienda/almacén/planeado/producción (`:1160-1202`) e `INSERT pvPedMod` con `num_part` = POS. | `spu_Pedidos_Ins_Upd.sql:240-300`, `:1208-1233`                                               | confirmada    |
| T17 | **Personalización por partida**: el XML `pLogotipos` (un `<Item>` por bordado: `POS` = partida, `Clave` = `cve_logo` del paso 1, `Tamanio` = `LG00xx`, `Posicion`, `Linea`, `Sublinea`, `Clasificacion`, precio) → validaciones (servilletas, cubrebocas `LG018A`, escalas, IVA, SuperFast ≤ 6 000 puntadas, gorra 3D) → `INSERT pvPedKitLog` con `num_part = POS`, **`logo = Clave` (el `cve_logo`) y `cve_logotipo = Tamanio` (la LG00xx)**. | `PedidosCRUDRepository.cs:359-383`; `EditorPedido.cs:2213-2240`; `spu_Pedidos_Ins_Upd.sql:650-795`, `:1307-1330` | confirmada    |
| T18 | Resultado del SP: `cve_sucursal, serie, folio, status, Estatus, asignar`; el C# los copia al editor. | `spu_Pedidos_Ins_Upd.sql:1661-1672`; `PedidosCRUDRepository.cs:108-116`                       | confirmada    |
| T19 | **No hay `BEGIN TRAN` dentro de `spu_Pedidos_Ins_Upd`**: la atomicidad la da la transacción del cliente (T12). El folio se toma con `max+1` sin bloqueo (ver `contrato-pedido-nt.md` §5.3). | `spu_Pedidos_Ins_Upd.sql` (sin `begin tran`), `:953-955`                                      | confirmada    |

### Paso 5 — FORMAS DE PAGO / RESUMEN

| #   | Regla                                                                                                                                                                                                                         | Evidencia                                                                                     | Estado        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------- |
| T20 | El pedido de escritorio **no guarda pagos**: sólo `@pMontoApartado` → `pvPedidos.monto_apartado`.                                                                                                                              | `UscPedidosEdit.cs:1598`; `spu_Pedidos_Ins_Upd.sql:990`                                        | confirmada    |
| T21 | Los pagos se registran al **facturar el pedido** (`UscFacturarPedido`, formas de pago de `FormasPagoComboRepository`) → `FacturarPedido` → `spu_GenerarFactPed(@Sucursal, @Pedido, @Pagos XML <Pagos><Pago FormaPago Importe Referencia/></Pagos>, @UsoCFDI, @MetodoPago, @Complementos, …)`, que abre **su propia** `BEGIN TRANSACTION` y llama `spgrabaventas` (encabezado de venta), `spgrabavtasdet` (detalle), **`spgrabavtaspagos` una vez por pago**, `spGdaDatoFac33`, `spCambiaEstPed`; `COMMIT`/`ROLLBACK`. | `Unitam.UI/Facturas/UscFacturarPedido.cs:39-40`, `:365`; `Unitam.Repositories/Facturas/FacturarPedido.cs:85`; `spu_GenerarFactPed.sql:7-17`, `:298`, `:399-403`, `:491`, `:507-516`, `:549`, `:593`, `:803-806` | confirmada    |
| T22 | Qué tablas escriben `spgrabaventas` / `spgrabavtaspagos`: **por confirmar** (no están en `BD/Stored Procedures`). |                                                                                               | por confirmar |

---

## 3. Paso por paso — venta web (`spu_Pedidos_PersonalizadoWeb_Crear`)

| #   | Regla                                                                                                                                                                                                                                                                                                                  | Evidencia                                                          | Estado        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------- |
| W1  | Entrada: **un XML eConnect** (`taSopHdrIvcInsert` encabezado, `taSopLineIvcInsert` partidas con `DESIGNERDATA/VIEW/ELEMENTS/ELEMENT` por logo/texto, `taCreateSopPaymentInsertRecord` pagos) y `@pModoPruebas bit`. Lo llama `PedidosCRUDRepository.CrearPedidoWeb(xml, modoPrueba)`; **en este repo no hay pantalla que lo invoque** (el llamador es externo: Magento/servicio web). | `spu_Pedidos_PersonalizadoWeb_Crear.sql:1-4`, `:52-94`; `PedidosCRUDRepository.cs:119-125`; `Spu_Pedidos_PersonalizadoWeb_Crear.cs:9-10` | confirmada |
| W2  | Sucursal y agente fijos: `WEBVTALINEA` / `WEBVTALINEA2` (`agente` y `qgenera`). Con `@pModoPruebas = 1` la sucursal pasa a **`PRUEBAS`** y no se escriben datos fiscales. | `.sql:7`, `:15-18`, `:601`                                          | confirmada    |
| W3  | **Folios del llamador**: el folio del pedido sale del XML (`SOPNUMBE` sin «WB»), y la clave de cada logo nuevo también (`LOGO_ID`, «WL» + número); el SP sólo sube `pvcatsucfolio` 'L' al máximo recibido y 'P' al número del pedido. Idempotencia: si `pvpedidos(sucursal, serie, folio)` ya existe, regresa Error 200 sin insertar. | `.sql:21-40`, `:111-121`, `:183`, `:191-197`, `:653`, `:700-710`    | confirmada    |
| W4  | **1. Solicitud de logotipo** (sólo `LOGO_STATUS = 1`): `pvcatlogotipos` con `cve_cte` del XML, `ancho = WIDTH`, `tipo='N'`, `status='S'`, **`tamano = 'Chico'` si `pvcatPosicionesWebVtaLinea.obs` dice «chico», si no `'Grande'`** (no existe «Mediano»), **`cve_tamano = p.cve_linea`** (la LG00xx sale de `pvcatPosicionesWebVtaLinea`, no de `Spu_SolLogObtieneTamanoLogo`), `codigo_digit = p.cve_sublinea`; luego `pvcatlogstatus`, `pvlogoautorizacion` (celular/correo del encabezado), `pvlogoobserv`. | `.sql:200-290`                                                      | confirmada    |
| W5  | **2. Encabezado** `pvpedidos`: `status='B'` (asignado), `plazo='CONTADO'`, `cve_lp='MENUDEO'`, `cve_iva = '16'` si `TAXSCHID` contiene 16 si no `'8'`, `monto_apartado = facturado = total = DOCAMNT`, `fechaent = DOCDATE + 3 días`, `cve_entrega='01'`. | `.sql:293-337`                                                      | confirmada    |
| W6  | **3. Partidas** `pvpedmod`: una por `rank` (ITEMNMBR+LNITMSEQ), `num_part` = `rank` con formato `000`; `clave` = ITEMNMBR[1..13], `talla` = [14..15]; `iva = cant × precio × @PorcentajeIVA`. Las de `DIGITALIZACION` se agrupan en una sola partida. | `.sql:76-94`, `:347-410`                                            | confirmada    |
| W7  | **4. Personalización por partida** `pvPedKitLog`: un renglón por elemento imagen, `num_part` = partida de la prenda, **`logo = LOGO_ID`** (la clave del paso 1), **`cve_logotipo = w2.cve_linea`** (tamaño por `WIDTH`), posición/línea/sublínea de `pvcatPosicionesWebVtaLinea` por `ITMCLSCD` de la prenda. Textos: `pvpednombre` + `pvpednommod` y `pvPedKitLog` con `LG006A` fijo. Luego `pvpedobserv` (dirección o sucursal de recolección) y `pvpeddigit` (un renglón por logo nuevo). | `.sql:413-598`                                                      | confirmada    |
| W8  | **5. Pagos / resumen**: datos fiscales a `UNITA.dbo.ADDV_DATOSFISCALESWEB` (RFC, régimen, CP, uso CFDI, correo); arma `<Pagos>` mapeando el prefijo de `DOCNUMBR`: `TRP`→`DB`, `TCP`→`TA`, `TDP`→`TD`, `EFP`→`EF`; uso CFDI «gastos en general» → `S01`. **La llamada a `spu_GenerarFactPed` está comentada**: no se graban pagos ni factura. Devuelve un `SELECT` resumen (`FolioPedido, SeriePedido, Pedido, NombreAgente, CorreoAgente, CelularAgente, OrdenMagento, PedidoUnitam, NombreCliente, UsoCFDI, PagosXML`) y otro con los logos nuevos (`ClaveLogotipo, LOGOURL, LOGODESCRIPTION, LOGO_ID`). | `.sql:602-698`                                                      | confirmada    |
| W9  | Transacción: `SET XACT_ABORT ON`, `BEGIN TRAN` + `TRY/CATCH`; en el `CATCH` regresa `Error`/`Mensaje` con línea y `ROLLBACK`. | `.sql:185-189`, `:712-722`                                          | confirmada    |

### Defectos detectados en la ruta web (para decisión, no se replican)

1. **IVA de 8 % calculado como 80 %.** `@PorcentajeIVA = CASE WHEN cve_iva LIKE '%16%' THEN .16 ELSE .8 END` (`.sql:340`) y ese factor multiplica el IVA de cada partida (`:358`). En sucursal fronteriza la columna `pvpedmod.iva` queda diez veces arriba. Confirmada en el texto del SP; si la ruta web vende en 8 %, **por confirmar** en datos.
2. **El C# espera 3 tablas y el SP devuelve 2.** `CrearPedidoWeb` sólo llena la respuesta si `Tables.Count == 1` (duplicado) o `== 3` (factura, pedido, logos) (`PedidosCRUDRepository.cs:131-189`); con `spu_GenerarFactPed` comentado el SP regresa 2 (`.sql:677-698`) y la respuesta sale `null` aunque el pedido sí se insertó. **Por confirmar** contra la versión desplegada.
3. **Sin «Mediano».** `tamano` del logo nuevo sólo puede ser `Chico` o `Grande` (`.sql:224`) aunque `cve_tamano` sea `LG001C`.

---

## 4. Tabla resumen

| Paso | SP | Parámetros clave | Origen del valor | Devuelve | Tablas que escribe |
| ---- | -- | ---------------- | ---------------- | -------- | ------------------ |
| 1a | `Spu_SolLogObtieneTamanoLogo` | `@tamano int`, `@bordado varchar(1)`, `@bordado3D int = 3` | IdTamaño del combo; 1.ª letra del tipo («N» si Pin); posiciones con «3D» (`AccionesLogotipos.cs:1333-1357`) | `cve_logotipo` (LG001A/C/B…), `descripcion` | ninguna (lee `pvcatborimp`, `unita..iv00108`) |
| 1b | `Spu_SolLogInsertaNvoLog` | `descripcion`, `cve_cte`, `cve_sucursal`, `tipologo` (texto), `tamano` (texto), `agente`, `ancho`, `alto`, `cve_tipotela`, `art`, `num_hilos`, `qgenera`, `observacion`, **`cvetamano`**, `@cve_logotipo OUTPUT`, … (20+) | pantalla de solicitud + sesión (`AccionesLogotipos.cs:2056`) | **`cve_logo`** | `pvcatsucfolio` (L), `pvcatlogotipos`, `pvcatlogstatus`, `pvlogoautorizacion`, `pvlogoobserv` |
| 1c | `Spu_SolLogInsertaHilos` | sucursal, `cve_logo`, hilos | `boLo.tablaHilos` | — | `pvcatlogohil` |
| 1d | WS «Logotipos» (HTTP) | imagen `cve_logo.jpg`, sucursal | `pictureEdit1` | OK → `Commit` | (servidor de imágenes) |
| 2-4 | `spu_Pedidos_Ins_Upd` | 51; clave: `pCve_Sucursal`, `pCve_Cte`, `pAgente`, `pCve_Usuario`, `pIVA`, `pMontoApartado`, `pPartidas` XML, `pLogotipos` XML (`POS`, `Clave`=cve_logo, `Tamanio`=LG00xx) | sesión + editor del pedido (`EditorPedido.cs:2213-2240`, `PedidosCRUDRepository.cs:16-106`) | `serie`, `folio`, `status`, `asignar` | `pvCatSucFolio` (P), `pvPedidos`, `pvHistPedidos`, `pvPedObserv`, `pvPedMod`, `pvPedNombre`, `pvPedNomMod`, `pvPedKitLog`, `pvPedCintas`, `pvpeddigit`, `pvpedPersonalizaPeso`, `pvpedcomplemguia` |
| 5 | `spu_GenerarFactPed` | `@Sucursal`, `@Pedido` (serie+folio), `@Pagos` XML (`FormaPago`, `Importe`, `Referencia`), `@UsoCFDI`, `@MetodoPago`, `@Complementos` | pantalla Facturar pedido | ticket / factura / mensaje | vía `spgrabaventas`, `spgrabavtasdet`, `spgrabavtaspagos`, `spGdaDatoFac33` (tablas **por confirmar**); `pvpedstatus` |
| web | `spu_Pedidos_PersonalizadoWeb_Crear` | `@pXml` (eConnect), `@pModoPruebas` | llamador externo | resumen del pedido + logos nuevos | `pvcatsucfolio` (L y P), `pvcatlogotipos`, `pvcatlogstatus`, `pvlogoautorizacion`, `pvlogoobserv`, `pvpedidos`, `pvpedmod`, `pvPedKitLog`, `pvpednombre`, `pvpednommod`, `pvpedobserv`, `pvpeddigit`, `UNITA.dbo.ADDV_DATOSFISCALESWEB` |

---

## 5. Qué significa para la plataforma

- La cadena de IDs es **`cve_logo` (alta) → `pvPedKitLog.logo` por cada `num_part`**, con la
  LG00xx viajando aparte en `pvPedKitLog.cve_logotipo`. El encabezado no recibe nada del logo:
  la amarra es la partida.
- En escritorio el alta del logotipo y el pedido **no comparten transacción**: si el pedido
  falla, el logotipo queda dado de alta. Es lo mismo que hace hoy la plataforma
  (`contrato-pedido-nt.md` §1: primero altas, luego pedido).
- La ruta web sí es atómica y es la más parecida a lo que pidió Diego, pero trae sucursal y
  agente fijos (`WEBVTALINEA`/`PRUEBAS`), folios puestos por el llamador y los tres defectos de
  arriba. Usarla para `NORTE` exigiría cambiarla: **decisión de Sistemas, por confirmar**.
