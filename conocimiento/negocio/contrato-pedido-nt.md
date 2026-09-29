# Lo que necesitamos para mandar un pedido al NT

Hermano de `contrato-logotipo-nt.md`. Aquel pide **una puerta para dar de alta un logotipo**;
este pide **la puerta del pedido**: lo mínimo para que un pedido levantado en la tablet quede
en el NT con su serie y su folio, sin que nadie lo vuelva a capturar.

Todo lo de aquí está leído del código de la plataforma (`src/lib/erp/pedido-nt/`,
`src/server/pedidos/enviar-nt.ts`) y del T-SQL del propio NT
(`NT-ventas/BD/Stored Procedures/spu_Pedidos_Ins_Upd.sql`, verificado línea por línea el
2026-09-29). Lo que no está en ninguno de los dos queda **PENDIENTE**, con su motivo.

---

## 0. Qué queremos probar, en una frase

Que un pedido de prueba levantado en la tablet —con montos recalculados por el servidor y, si
lleva bordado, con sus logotipos ya dados de alta— **regrese del NT con serie y folio**.

Del lado de la plataforma ya está hecho: el pedido se guarda en el servidor, se arma con los
51 parámetros de `spu_Pedidos_Ins_Upd` con su tipo y largo reales, y se valida contra las
reglas que el SP aplicaría (IVA en cero, cliente vacío, agente vacío, serie sin folio). **Lo
que falta es a dónde mandarlo, y los catálogos de §4.**

---

## 1. Qué es y en qué orden viaja

**Un solo `exec`.** El NT no tiene procedimientos de detalle aparte: partidas, logotipos por
renglón, nombres, cintas y digitalizaciones viajan como XML dentro del mismo
`spu_Pedidos_Ins_Upd` (`.sql:53-58`), y el SP los inserta él mismo en `pvPedMod` (1136),
`pvPedNombre` (1170), `pvPedNomMod` (1211), `pvPedKitLog` (1238-1257), `pvPedCintas` (1263) y
`pvpeddigit` (1411). **Los pagos no viajan**: el SP solo recibe `@pMontoApartado` (`:22`).

**El NT pone el folio.** Un alta nueva manda `pSerie` y `pFolio` en `null` (`:860`); el SP saca
la serie y el consecutivo de `pvCatSucFolio` (`:876-885`) y los devuelve en su resultado
(`:1582-1593`: `cve_sucursal, serie, folio, status, Estatus, asignar`). La plataforma **nunca**
inventa uno: su propio folio (`folioPvNt`) viaja fuera de los parámetros, solo para amarrar los
dos.

**El orden** (`enviar-nt.ts:72-116`), después de `levantarPedido` y con la misma llave de
idempotencia:

1. **Leer el pedido guardado por llave** (`repos.pedidos.porLlave`). Montos, partidas y
   bordados son los del servidor, no los de la tablet. De la tablet solo entra el alta de cada
   logotipo y a qué bordados corresponde; una referencia que no está en el pedido guardado se
   ignora.
2. **Dar de alta cada logotipo nuevo**, uno por uno y no en paralelo, por la puerta de
   `contrato-logotipo-nt.md` (`Spu_SolLogInsertaNvoLog`), y juntar las `cveLogotipo` que
   devuelva el NT.
3. **Armar el pedido con esas claves y mandarlo** (`armarPedidoNT` → `PuertoPedidoNT.alta`).

Un logotipo sin clave bloquea el pedido: `pvPedKitLog.logo` es la `cve_logo` del catálogo
(`:1238-1257`), así que primero el alta y luego el pedido (`contrato.ts:322-331`).

Sin `NT_PEDIDO_*` el puerto es el simulado: valida, enseña el cuerpo tal como se mandaría y
contesta «no conectado». Con `NT_PEDIDO_*` el puerto real **se niega a mandar un pedido con
pendientes** (`puerto.ts:106-115`).

---

## 2. El endpoint que pedimos — alta de un pedido

Uno solo, JSON (no hay binarios: el arte ya subió con el alta del logotipo):

    POST  /pedidos/alta
    Content-Type: application/json
    Authorization: <token de servicio>        (o "<esquema> <token>" si se define esquema)
    Idempotency-Key: <uuid del pedido>         mismo pedido, misma llave

**Cuerpo** (`puerto.ts:34-38`, `cuerpoDelPedido`):

```json
{
  "version": 1,
  "folioPvNt": "<folio de la plataforma>",
  "parametros": {
    "pSerie": null,
    "pFolio": null,
    "pCve_Sucursal": "...",
    "...": "los 51 de §3, con el nombre exacto del parámetro del SP"
  }
}
```

Los valores son `string | number | null`. Los XML van como texto. La fachada hace un solo
`exec spu_Pedidos_Ins_Upd` con esos parámetros, dentro de una transacción.

**Respuesta esperada** (lo que devuelve el SP en `:1582-1593`):

```json
{ "serie": "PB", "folio": "000000000000123", "status": "..." }
```

`serie` de 1 a 2 caracteres y `folio` de 1 a 15, no vacíos; si no, la plataforma la trata como
respuesta inválida (`puerto.ts:161-178`). `status` es opcional.

**Errores:** cualquier HTTP no 2xx, con `{ "mensaje": "..." }`. Los `raiserror` del SP («No
tiene monto de IVA», «El cliente no exite», «Favor de seleccionar el agente», …) deben llegar
en `mensaje` tal cual: se enseñan en mostrador. Tiempo límite de la plataforma: 20 s
(`TIEMPO_LIMITE_PEDIDO_MS`).

**Idempotencia:** el SP no la tiene. La fachada debe guardar la `Idempotency-Key` y, si llega
repetida, devolver la misma serie y folio en vez de dar otro alta.

**Variables en el servidor de la plataforma** (`configDePedidoDesde`, `puerto.ts:190-205`):

    NT_PEDIDO_URL       https://...   (http o https)
    NT_PEDIDO_TOKEN     token de servicio, no usuario de persona
    NT_PEDIDO_ESQUEMA   opcional: "Bearer", ... ; vacío = el token solo

URL y token van en pareja: uno sin el otro es configuración rota y el servidor no arranca la
puerta.

---

## 3. Los 51 parámetros

Tipo y largo de `spu_Pedidos_Ins_Upd.sql:11-64`; orden de `PedidosCRUDRepository.cs:16-106`.
«Se llena de» es lo que hace hoy `armar.ts`. `montos.*` = `registro.calculado.montos`, lo que
recalculó el servidor; nunca `registro.solicitud`.

| n   | Parámetro             | Tipo SQL            | Se llena de / PENDIENTE: motivo                                                                                                                              | Cita                                                   |
| --- | --------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| 1   | `pSerie`              | `varchar(2)` null   | `null`: alta nueva, la pone el SP                                                                                                                            | `.sql:11`, `:860`, `:876-879`                          |
| 2   | `pFolio`              | `varchar(15)` null  | `null`: alta nueva, lo pone el SP. Serie y folio van los dos o ninguno                                                                                       | `.sql:12`, `:860`, `:881-885`                          |
| 3   | `pCve_Sucursal`       | `char(15)`          | `solicitud.sucursal`                                                                                                                                         | `.sql:13`                                              |
| 4   | `pCve_Cte`            | `varchar(15)`       | `cliente.clave` si está registrado. **PENDIENTE** si no: hay que dar de alta al cliente primero                                                              | `.sql:14`, rechazo en `:111-115`                       |
| 5   | `pProspecto`          | `int`               | `0`: la plataforma no liga prospectos                                                                                                                        | `.sql:15`, `EditorPedido.cs:1988-1991`                 |
| 6   | `pAgente`             | `varchar(15)`       | **PENDIENTE**: el NT pide `Agente.ID`, la tablet manda el nombre. Falta el catálogo de agentes por sucursal                                                  | `.sql:16`, rechazo en `:374-378`                       |
| 7   | `pCve_Usuario`        | `varchar(15)`       | **PENDIENTE**: falta el mapeo usuario de la plataforma → usuario del NT                                                                                      | `.sql:17`, `EditorPedido.cs:2281`                      |
| 8   | `pOrd_Compra`         | `varchar(50)`       | `cliente.ordenCompra`                                                                                                                                        | `.sql:18`                                              |
| 9   | `pFechaEnt`           | `datetime`          | `entrega.fechaEntrega`. **PENDIENTE** si no se capturó                                                                                                       | `.sql:19`                                              |
| 10  | `pCotizacion`         | `varchar(17)`       | `""`                                                                                                                                                         | `.sql:20`                                              |
| 11  | `pCve_Entrega`        | `char(2)`           | **PENDIENTE**: la tablet no captura `PlazoEntrega.Clave`; falta el catálogo (`spu_PlazoEntregaPedido_Lkp`)                                                   | `.sql:21`                                              |
| 12  | `pMontoApartado`      | `numeric(18,2)`     | `montos.apartado`                                                                                                                                            | `.sql:22`                                              |
| 13  | `pSurtirParcial`      | `char(1)`           | `opciones.surtirParcial` → `S`/`N`                                                                                                                           | `.sql:23`                                              |
| 14  | `pIVAIncluido`        | `char(1)`           | `ivaDesglosado ? "N" : "S"`                                                                                                                                  | `.sql:24`, `PedidosCRUDRepository.cs:32`               |
| 15  | `pPrendasDaniadas`    | `char(1)`           | `opciones.prendasDanadas` → `S`/`N`                                                                                                                          | `.sql:25`                                              |
| 16  | `pIncluirCostoLogo`   | `char(1)`           | `opciones.incluirLogo` → `S`/`N`                                                                                                                             | `.sql:26`                                              |
| 17  | `pIncluirCostoCinta`  | `char(1)` = `'N'`   | `opciones.incluirCinta` → `S`/`N`                                                                                                                            | `.sql:27`                                              |
| 18  | `pSubtotal`           | `money`             | `montos.subtotal`                                                                                                                                            | `.sql:28`                                              |
| 19  | `pIVA`                | `money`             | `montos.iva`. El SP rechaza IVA en cero                                                                                                                      | `.sql:29`, rechazo en `:105-109`                       |
| 20  | `pTotal`              | `money`             | `montos.total`                                                                                                                                               | `.sql:30`                                              |
| 21  | `pMangaCorta`         | `char(1)`           | `opciones.todoMC` → `S`/`N`                                                                                                                                  | `.sql:31`                                              |
| 22  | `pPersonalizaPeso`    | `char(1)`           | `"N"`: sin el interruptor del ERP es falso                                                                                                                   | `.sql:32`, `UscPedidosEdit.cs:1322-1329`               |
| 23  | `pFletesCalculados`   | `int`               | **PENDIENTE**: el cálculo de fletes del NT (`direccion.Fletes`) no está replicado                                                                            | `.sql:33`, `EditorPedido.cs:2006`                      |
| 24  | `pPesoCalculado`      | `numeric(10,3)`     | **PENDIENTE**: falta el peso por SKU; no está en `datos-reales`                                                                                              | `.sql:34`, `EditorPedido.cs:2007`                      |
| 25  | `pEnvioDirecto`       | `varchar(1)` = `'N'`| `"N"`: omisión del SP; la plataforma no hace envío directo                                                                                                   | `.sql:35`                                              |
| 26  | `pObservaciones`      | `varchar(max)`      | `solicitud.observaciones`                                                                                                                                    | `.sql:37`                                              |
| 27  | `pDir_entrega`        | `varchar(max)`      | **PENDIENTE**: falta el formato exacto de `direccion.ToString()`. Se arma una propuesta (calle, números, colonia, CP, municipio, estado) pero no se manda    | `.sql:38`, `EditorPedido.cs:2031`                      |
| 28  | `pCodigoPostal`       | `varchar(10)`       | Domicilio: `entrega.codigoPostal`. **PENDIENTE** en entrega en tienda (ver nota A)                                                                           | `.sql:39`                                              |
| 29  | `pCalle1`             | `varchar(30)`       | Domicilio: `entrega.calle`. **PENDIENTE** en tienda (A)                                                                                                      | `.sql:40`                                              |
| 30  | `pCalle2`             | `varchar(50)`       | **PENDIENTE**: la tablet no captura `Linea2` del domicilio                                                                                                   | `.sql:41`, `PedidosCRUDRepository.cs:49`               |
| 31  | `pNumExt`             | `varchar(10)`       | Domicilio: `entrega.numExt`. **PENDIENTE** en tienda (A)                                                                                                     | `.sql:42`                                              |
| 32  | `pNumInt`             | `varchar(10)`       | Domicilio: `entrega.numInt`. **PENDIENTE** en tienda (A)                                                                                                     | `.sql:43`                                              |
| 33  | `pCiudad`             | `varchar(50)`       | Domicilio: `entrega.municipio`. **PENDIENTE** en tienda (A)                                                                                                  | `.sql:44`                                              |
| 34  | `pColonia`            | `varchar(50)`       | Domicilio: `entrega.colonia`. **PENDIENTE** en tienda (A)                                                                                                    | `.sql:45`                                              |
| 35  | `pEstado`             | `varchar(50)`       | Domicilio: `entrega.estado`. **PENDIENTE** en tienda (A)                                                                                                     | `.sql:46`                                              |
| 36  | `pTelefono`           | `varchar(20)`       | Domicilio: `entrega.telefono`. **PENDIENTE** en tienda (A)                                                                                                   | `.sql:47`                                              |
| 37  | `pCelular`            | `varchar(20)`       | **PENDIENTE**: la tablet no distingue celular de teléfono                                                                                                    | `.sql:48`, `PedidosCRUDRepository.cs:56`               |
| 38  | `pAtencionA`          | `varchar(30)`       | Domicilio: `entrega.atencionA`. **PENDIENTE** en tienda (A)                                                                                                  | `.sql:49`                                              |
| 39  | `pId_Paqueteria`      | `tinyint`           | **PENDIENTE**: la tablet manda el nombre, el NT el ID; falta el catálogo (`spu_Pedidos_Paqueteria_Sel`)                                                      | `.sql:50`                                              |
| 40  | `pRecogeEnSucural`    | `varchar(1)`        | **PENDIENTE**: faltan los valores de `direccion.TipoEnvio` del ERP                                                                                           | `.sql:51`, `EditorPedido.cs:2033`                      |
| 41  | `pPartidas`           | `xml`               | `<Partidas><Partida .../></Partidas>`, un renglón por talla de `calculado.renglones` (ver nota B). **PENDIENTE** si un SKU no es clave(13)+talla(2), o si hay bordado (falta `CostoLogo`) | `.sql:53`, SKU en `:244-245`, `EditorPedido.cs:2066-2084` |
| 42  | `pNombres`            | `xml` null          | `null` sin texto ni manga corta. **PENDIENTE** si hay: faltan los catálogos de color y letra del NT (ids `varchar(4)`) y la regla «MANGA CORTA»          | `.sql:54`, `EditorPedido.cs:2111-2135`, `PedidosCRUDRepository.cs:74-84` |
| 43  | `pNombresPartidas`    | `xml` null          | Igual que `pNombres`; depende de él                                                                                                                          | `.sql:55`, `EditorPedido.cs:2137-2163`                 |
| 44  | `pLogotipos`          | `xml` null          | `null` sin bordado. **PENDIENTE** con bordado: el servidor no guarda precio por bordado, falta `IV00101.ITMCLSCD` por modelo, falta la clave de tamaño `LGxxxx`, y la posición debe partirse en línea+sublínea+clave de 2 | `.sql:56`, `:624-626`, `:1238-1257`, `PedidosCRUDRepository.cs:369-383`, `EditorPedido.cs:2177-2190` |
| 45  | `pCintas`             | `xml` null          | `null`. **PENDIENTE** si se marcó «incluir cinta»: la tablet no captura cintas por renglón                                                                   | `.sql:57`, `PedidosCRUDRepository.cs:92-96`            |
| 46  | `pDigitalizaciones`   | `xml` null          | `null`. **PENDIENTE** si hay arte nuevo: no se sabe si el NT exige la digitalización (SKU `DIGIT*`) amarrada al logo                                         | `.sql:58`, `:421-439`                                  |
| 47  | `pPedidoComplemento`  | `varchar(17)`       | `""`                                                                                                                                                         | `.sql:60`                                              |
| 48  | `pSucursalEnvia`      | `varchar(20)` = `''`| `""`: omisión del SP                                                                                                                                         | `.sql:61`                                              |
| 49  | `pComplementoPropCli` | `tinyint`           | `0`                                                                                                                                                          | `.sql:62`                                              |
| 50  | `pSuperFast`          | `varchar(2)` = `'N'`| `"N"`. **PENDIENTE** si una partida va «express»: no se sabe si equivale al Super Fast del NT (el express de la tablet es cargo de demostración)          | `.sql:63`, `:675-729`                                  |
| 51  | `pRecuperar`          | `varchar(2)` = `'N'`| `"N"`: omisión del SP                                                                                                                                        | `.sql:64`                                              |

**Nota A — entrega en tienda.** `EditorPedido.cs:2012-2034` copia la dirección tal cual; no
está leído qué manda el ERP en esos campos cuando no hay domicilio, así que quedan pendientes.

**Nota B — cada `<Partida>`** (`armar.ts:91-110`): `POS`, `SKU` (15), `SkuRelacionado=""`,
`TallaRelacionado`, `Tienda=0`, `Almacen=cantidad` (talla nueva: todo de almacén,
`EditorPedido.cs:2590-2591`), `ListaPrecios`, `PrecioUnitario` (del servidor), `IVA = tasa ×
cant × precio`, `Importe` (sin IVA si va desglosado, con IVA si no), `PrecioCIVA` (0 si va
desglosado; si no, redondeado a pesos — ver §5), `CostoLogo=0`, `CostoCinta=0`, `Peso=0`,
`Surtido=0`.

---

## 4. Los pendientes, por qué falta y a quién pedírselo

| Qué falta                                                             | Parámetros                                  | A quién                           | Cómo se cierra                                                                 |
| --------------------------------------------------------------------- | ------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------ |
| Catálogo de agentes por sucursal (`Agente.ID`)                        | 6                                           | Sistemas                          | Exportarlo o exponerlo; es el mismo hueco que el campo 6 del alta de logotipo  |
| Mapeo usuario de la plataforma → usuario del NT                       | 7                                           | Sistemas                          | Una tabla de equivalencia por persona                                          |
| Catálogo de plazos de entrega                                         | 11                                          | Sistemas                          | `spu_PlazoEntregaPedido_Lkp` ya existe                                         |
| Catálogo de paqueterías con su ID                                     | 39                                          | Sistemas                          | `spu_Pedidos_Paqueteria_Sel` ya existe                                         |
| Clasificación de prenda (`IV00101.ITMCLSCD`) por modelo               | 44                                          | Sistemas                          | Exportar la columna por modelo                                                 |
| Claves de tamaño de bordado (`LGxxxx`) y precio por tamaño            | 41, 44                                      | Sistemas                          | Los de `contrato-logotipo-nt.md` §4 (`spu_LogotiposListaPrecios_Sel`)          |
| Catálogos de color y letra para nombres (ids `varchar(4)`)            | 42, 43                                      | Sistemas                          | Exportarlos                                                                    |
| Peso por SKU                                                          | 24                                          | Sistemas                          | Exportarlo; entra a `datos-reales` con fuente                                  |
| Alta del cliente en el NT (clave de cliente)                          | 4                                           | Sistemas + alta de cliente        | Una puerta de alta de cliente, o solo clientes ya registrados                  |
| Formato de `direccion.ToString()`, valores de `TipoEnvio`, qué va en entrega en tienda, cálculo de fletes | 23, 27, 28-29, 31-36, 38, 40 | Leer más del ERP (nosotros), confirmar con Sistemas | `EditorPedido.cs:2006, 2012-2034`                                              |
| Captura en tablet: segunda línea de domicilio, celular aparte, cintas por renglón, fecha de entrega obligatoria | 9, 30, 37, 45        | Quien define el producto          | Decidir si se capturan                                                         |
| Precio de cada bordado guardado en el servidor (hoy solo el subtotal) | 41, 44                                      | Equipo de la plataforma           | Guardar el desglose en `calcular.ts`                                           |
| ¿«Express» es el Super Fast del NT?                                   | 50                                          | Gerencia comercial                | Decisión de negocio                                                            |
| ¿El arte nuevo exige digitalización (SKU `DIGIT*`) en el mismo pedido? | 46                                         | Gerencia comercial + Sistemas     | Decisión de negocio; `.sql:421-439` la valida                                  |

Hoy **todo pedido con bordado queda pendiente en `pLogotipos`**, aunque sus logotipos ya tengan
clave: las `cveLogotipo` se juntan pero el XML no se arma hasta que existan los tres datos de
arriba.

---

## 5. Huecos del ERP para que decida una persona

No se replican en silencio. Cada uno necesita que alguien diga «así se queda» o «se corrige».

1. **El NT ya no recalcula el precio unitario.** La línea que lo hacía está comentada:
   `.sql:239  set --PrecioUnitario = prc.UOMPRICE,`. El `update` sigue marcando `ExisteSKU`,
   pero el NT guarda el precio que le mande quien llame. La plataforma manda solo el del
   servidor, nunca el de la tablet. **Decidir:** ¿la fachada debe volver a comparar contra la
   lista de precios del NT antes de guardar?

2. **Redondeo a pesos enteros del precio con IVA.** `decimal.Round(Precio * (1 + PctIVA))` sin
   decimales. En la copia consultada está en `EditorPedido.cs:2084` (el comentario de
   `armar.ts` y el encargo citan `:2077`, que en esta copia es la línea del `if
   (this.IVADesglosado)`; mismo bloque, distinta revisión o conteo). El mismo redondeo aparece
   para logotipos (`:2199`) y cintas (`:2225`). La plataforma lo replica con `Math.round`.
   **Ojo:** `decimal.Round` de .NET redondea al par en el ,50 exacto y `Math.round` de JS
   redondea hacia arriba; en esos casos los dos dan un peso de diferencia. **Decidir:** si se
   replica el redondeo del ERP (y entonces al par) o se manda con centavos.

3. **Folio por `max + 1` sin bloqueo verificado.** `.sql:882-884` lee
   `isnull(max(consecutivo), 0) + 1` de `pvCatSucFolio` y lo escribe hasta `:923-927`, después
   del insert. En todo el SP no hay `HOLDLOCK`, `UPDLOCK` ni `BEGIN TRAN`; la transacción la
   abre el cliente de escritorio (`UscPedidosEdit.cs:1352`, `BeginTransaction()`) sin nivel de
   aislamiento visible. Dos altas simultáneas de la misma sucursal podrían leer el mismo
   consecutivo. **No verificado:** si existe un índice único sobre serie+folio en `pvPedidos`.
   **Decidir (Sistemas):** que la fachada serialice las altas por sucursal o que confirme el
   índice.

4. **Detectado al escribir este contrato: `Peso=0` fijo en cada `<Partida>`.** `armar.ts:107`
   manda `Peso: 0` en cada renglón mientras `pPesoCalculado` queda pendiente por falta del peso
   por SKU. Es el mismo dato faltante y el parámetro no lo marca. **Decidir:** si `Peso` por
   partida debe volverse pendiente también.
