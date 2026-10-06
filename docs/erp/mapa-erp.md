# Mapa del ERP de UNITAM (v41, 2026-10-04)

Fase 0 del prompt v41. Leído del **código del ERP** —checkout SVN `UnitamCode` rev **3956**
(`C:\Users\SISTEMAS 11\Documents\NT-ventas`, fuera de este repo, nunca commiteado)— y de los datos ya
exportados en `datos-reales/`. **Este archivo no contiene credenciales y nunca debe contenerlas.**

Estado de la conexión ese día: VPN activa; SVN `172.16.0.17:8443` responde; **SQL Server responde en
`172.16.0.12:1433`** (en `172.16.0.17` el 1433 está cerrado). La credencial de SQL todavía no estaba en
`.env.local`, así que **nada de aquí se leyó de tablas en vivo**: lo que requiere SQL dice
«NO VERIFICADO: requiere SQL» y trae su consulta de solo lectura.

## 1. Resumen por frente

| Frente                           | Lo que dice el código del ERP                                                                                                                                                                                                                                                                                                                                                 | Estado                                                                                       |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| R1 SVN                           | Checkout de solo lectura al día (rev 3956). `framework.config` y la librería `Framework.*` **no están** en SVN (los `.config` se ignoran): la cadena de conexión «UNITAM» y la «inst librería» no se pueden leer de aquí                                                                                                                                                      | VERIFICADO (ausencia)                                                                        |
| R2 Clientes                      | `spu_pvuClientes_Sel(@pCUSTNMBR varchar(15))`; el buscador del pedido usa `spu_pvuClientes_Lkp`, que además trae `ListaPrecio` (preferida) y `DistribuidorED`. Distribuidor = `CUSTPRIORITY 20`, Mayoreo = `19`                                                                                                                                                               | VERIFICADO en código                                                                         |
| R2 Listas por cliente            | Las banderas NO filtran el combo en la UI del ERP: el candado está en `spu_Pedidos_Ins_Upd` al guardar. DISTRIBUID solo prioridad 20; MAYOREO 19 o 20; PLATINO solo FORTLAUDER y PRUEBAS; MENUDEO, MED MAYORE y APROMOCION libres. `fncClasifCli` puede reclasificar la prioridad por subtotal (no está en el checkout)                                                       | VERIFICADO en código / reclasificación NO VERIFICADA                                         |
| H8 Lista del bordado             | El logo toma la lista preferida del cliente o MENUDEO, sin mirar la de la prenda (`UscLogotipoEdit.cs:808-834`)                                                                                                                                                                                                                                                               | VERIFICADO en código                                                                         |
| R3 Sucursales                    | `spu_pvCatSucursal_Lkp` sin parámetros: `cve_sucursal`, `sucursal` **y `PassOrig` (contraseña en claro, igual en todas)**. NORTE (serie `N-`) y PRUEBAS (`PB`) existen                                                                                                                                                                                                        | VERIFICADO en código — **el bridge descarta `PassOrig` en cuanto llega**                     |
| R4 Productos                     | `spu_Productos_Pedidos_Grd @Modulo=0`: una fila por modelo de 13 con descripción, `ITMCLSCD`, `ITEMTYPE`, precio máximo, descontinuado, género, color y `PermiteMC`; filtra `PT_%`, `ITEMTYPE IN (1,2,5)`, sin PT_ESCOLAR ni PT_CONCEPT, precio > 0                                                                                                                           | VERIFICADO en código                                                                         |
| R5 Descontinuados                | Pedidos: `IV00101.ITEMTYPE = 2`; el modelo es descontinuado si TODAS sus tallas lo son; se esconden salvo «Incluir descontinuados». Planeación usa otra bandera (Extender `CLASIFARTICULO` campo 111 = 2) que puede no coincidir                                                                                                                                              | VERIFICADO en código / lista y 5 ejemplos: NO VERIFICADO (la exportación no trae `ITEMTYPE`) |
| R6 Existencia y precio por talla | El pedido NO usa `spu_ConsultaArticulo`: usa `spu_PedidoPartida_Sel`. `spu_ConsultaArticulo(@Articulo, @Sucursal)` (no existe `@pSucursal`): modelo+color, una fila por talla; tienda = 0 si la sucursal está en conteo físico; almacén = `'ALM PT'`. **Cada talla trae TODAS las listas**; ninguna lista está atada a una talla. Precio de `IV00108` por SKU-15 × `PRCLEVEL` | VERIFICADO en código                                                                         |
| R7 Corte de manga                | **No hay tabla 0/1 por modelo en el checkout.** `PermiteMC` (0/1/2) es un `CASE` en `spu_Productos_Pedidos_Grd.sql:24-30` (ya modelado en `src/lib/erp/corte-de-manga.ts`); `pvuTiposPrendaDetalle` (tipo 98/99 = no se corta). El ERP **no cobra** el corte: pone un tope por modelo                                                                                         | VERIFICADO en código / tabla en servidor: NO VERIFICADO                                      |
| R8 Familias                      | Catálogo oficial `UNITA..IV40400` (`ITMCLSCD` → `ITMCLSDC`). «Oberol» es **`PT_OVEROL`** (prefijo `OV`, 186 modelos); PT_PIN y PT_BOLSAS existen en el ERP y no en la plataforma                                                                                                                                                                                              | VERIFICADO en código y datos / nombres oficiales: NO VERIFICADO                              |
| R9 FAST                          | No existe «FAST» a secas: es **SuperFast**, `pvPedidos.paquete` ('S'/'N'), solo en sucursales con `pvcatsucursal.SuperFast`, recargo `pvPrecioSF` y topes diarios `pvTopeSF`                                                                                                                                                                                                  | VERIFICADO en código                                                                         |
| R9 Usuarios                      | Usuarios y vendedores en `pvCatUsuarios` (vendedor = `agente='S'`). En el pedido `@pAgente` = vendedor (`pvPedidos.agente`) y `@pCve_Usuario` = quien captura (`qgenera`)                                                                                                                                                                                                     | VERIFICADO en código                                                                         |

## 2. Valores fijos del piloto (decididos por Diego)

Viven en `src/lib/erp/hardcodes.ts`: sucursal de consulta `NORTE`; sucursales visibles NORTE y PRUEBAS;
quien atiende JBARRIOS o PRUEBAS; conexión «UNITAM»; **OVEROL sin corte de manga**.

**Ojo: el ERP SÍ permite corte de manga en `PT_OVEROL`** (no está en las exclusiones del `CASE` y sí en
`AceptaMangaCorta`, `PedidoItem.cs:618-624`). La plataforma aplica la regla de Diego como excepción
deliberada, documentada en el módulo.

## 3. Alertas de seguridad (para Sistemas)

1. `spu_pvCatSucursal_Lkp` devuelve una contraseña en claro (`PassOrig`). El bridge la descarta.
2. Los `appsettings*.json` de `UNITAM.Autorizaciones.LogoRender` en el SVN traen credenciales en claro
   (base de Azure y usuario `sa`). No se copiaron ni se usan. Recomendación: rotarlas y sacarlas del SVN.

## 4. Dudas que solo Diego puede cerrar

1. **Credencial de SQL** de solo lectura en `.env.local` (`UNITAM_SQL_*`).
2. **¿Dónde corre el bridge** en el piloto (este equipo con VPN, o un servidor interno)?
3. **Quien atiende**: ¿es el agente (`@pAgente`, vendedor) o el usuario que captura (`@pCve_Usuario`)? ¿JBARRIOS es vendedor?
4. **OVEROL**: el ERP lo permite cortar; ¿confirmas que la plataforma lo prohíba?
5. **Corte de manga**: el ERP no lo cobra; la plataforma cobraba $120 marcado DEMO. ¿Se quita el cargo?
6. **SuperFast** es lo que llamas «pedido FAST»? ¿El contador cuenta pedidos con `paquete='S'`?
7. **«inst librería»**: ¿es el nombre de instancia de SQL Server o la librería `Framework.*` del ERP?
8. **Descontinuados**: ¿`ITEMTYPE = 2` (el del pedido) o la bandera de Planeación?
9. **Listas**: ¿la plataforma debe imitar el candado del ERP (prioridad 19/20) o mostrar solo la lista preferida del cliente?

## 5. Detalle por frente

Abajo, el detalle de cada frente con su evidencia archivo:línea, las consultas SQL de solo lectura para
verificar y las dudas de cada uno.

---

### v41 · R2 (clientes y listas) y R9 (SuperFast, conexión, usuarios)

Fuente: checkout SVN `NT-ventas` rev 3956, solo lectura. Rutas relativas a `NT-ventas/`.
Las líneas de `spu_Pedidos_Ins_Upd.sql` son del archivo convertido de UTF-16 (`iconv`), y pueden
diferir unas decenas de líneas de las que cita `contrato-pedido-nt.md`.

Formato: **dato → fuente → estado**.

---

#### R2 · Clientes y listas de precios

### R2.1 `Spu_PvuClientes_Sel`: sí está en BD/

- Contra lo que dice el encargo, el SP **sí está** en `BD/Stored Procedures/spu_pvuClientes_Sel.sql` (ASCII, no UTF-16).
  → `spu_pvuClientes_Sel.sql:1-28` → VERIFICADO en código (lo que corre en producción puede ser otra versión: ver SQL §1)
- **Firma**: un parámetro, `@pCUSTNMBR varchar(15)`.
  → `spu_pvuClientes_Sel.sql:7`; C# `Unitam.DataEntities/Clientes/Spu_PvuClientes_Sel.cs:14` (`AddParameter("pCUSTNMBR")`) → VERIFICADO
- **Columnas**: `CUSTNAME, CUSTNMBR, txrgnnum (RFC), slprsnid (agente GP), pymtrmid (plazo), hold, cntcprsn (contacto), C_USOCFDI (= pvcatclientes.pagina), regimen (ISNULL(pvcatclientes.regimen,0)), Distribuidor bit, Mayoreo bit`.
  FROM `unita..rm00101 r1 LEFT JOIN pvcatclientes d ON d.id_cte = r1.CUSTNMBR`.
  → `spu_pvuClientes_Sel.sql:12-26` → VERIFICADO
- **Uso en C#**: `BuscadorClientesRepository.ObtenerCliente(idCliente)` mapea Nombre, ID, Contacto, Plazo, RFC, Correo1/2, IdUsoCFDI, RegimenFiscal, Distribuidor y Mayoreo. Correo1/2 **no los devuelve** `_Sel`, así que llegan vacíos.
  → `Unitam.Repositories/Clientes/BuscadorClientesRepository.cs:69-91` → VERIFICADO
- **El buscador** (el combo de cliente del pedido) usa otro SP: `spu_pvuClientes_Lkp(@pTextoBusqueda varchar(100), @pSucursal varchar(20)='')`. Filtra `hold = 0` y busca con LIKE en CUSTNAME o CUSTNMBR. Devuelve además: Sucursal (SALSTERR), Usuario (USERDEF1), domicilio (ADDRESS1-3, CITY, STATE, ZIP, COUNTRY), RMARACC, Correo1/2 (`RM00106`, EMAIL_TYPE 1 y 2), **`ListaPrecio` (= pvcatclientes.ListaPrecio)**, Nomina (COMMENT1), PHONE1, regimen y `DistribuidorED`. Si el cliente es de otra sucursal, salen vacíos slprsnid, Sucursal y Usuario.
  → `spu_pvuClientes_Lkp.sql:5-57`; C# `BuscadorClientesRepository.cs:14-58` → VERIFICADO

### R2.2 Banderas del cliente

| Bandera                    | Regla exacta                                                                                                                                             | Fuente                                                                                   | Estado     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------- |
| `Distribuidor` (en `_Sel`) | `RM00101.CUSTPRIORITY = 20`                                                                                                                              | `spu_pvuClientes_Sel.sql:21`                                                             | VERIFICADO |
| `Mayoreo` (en `_Sel`)      | `CUSTPRIORITY = 19` **solamente**                                                                                                                        | `spu_pvuClientes_Sel.sql:22`                                                             | VERIFICADO |
| `Distribuidor` (en `_Lkp`) | `CUSTPRIORITY = 20`; en TORREON y CTORREON2 además exige un RFC autorizado en `pvDistRFCs` ⨝ `pvDistribuidor` con `qAutoriza='X'`                        | `spu_pvuClientes_Lkp.sql:39-43`                                                          | VERIFICADO |
| `Mayoreo` (en `_Lkp`)      | `CUSTPRIORITY IN (19, 20)`: el distribuidor también cuenta como mayoreo                                                                                  | `spu_pvuClientes_Lkp.sql:44`                                                             | VERIFICADO |
| `DistribuidorED`           | el cliente existe en `pvDistribuidor.idCliente`                                                                                                          | `spu_pvuClientes_Lkp.sql:46`                                                             | VERIFICADO |
| `ListaPrecio`              | `pvcatclientes.ListaPrecio`: la lista **preferida** del cliente. Se captura en el alta de cliente con un combo que llena `spu_ListaPrecio_Lkp(sucursal)` | `spu_pvuClientes_Lkp.sql:35`; `Unitam.Core/Clientes/Models/EditorClientes.cs:62,289,394` | VERIFICADO |

- **Ojo, inconsistencia del ERP**: `Mayoreo` vale distinto según el SP. `_Sel` (y también `spu_Pedidos_Sel.sql:110-111`, `spu_Cotizaciones_Sel.sql:51-52` y `spu_Clientes_Grd.sql:20-21`) usa solo 19; `_Lkp` usa 19 o 20. La regla que manda al guardar es la del SP de pedido (§R2.4), y ahí 19 y 20 pueden usar MAYOREO. → VERIFICADO en código.
- **`CUSTPRIORITY` 0**: el ERP lo trata como cliente de menudeo. Solo aparece en un bloque comentado (`@Distr = 0 and @RFC <> 'XAXX010101000'`, `spu_Pedidos_Ins_Upd.sql:900-902`, dentro de `/* */`). Qué otros valores existen en producción → NO VERIFICADO: requiere SQL.

### R2.3 Qué hace la UI de pedidos con `item.Distribuidor` e `item.Mayoreo`

- **En pedidos NO habilitan ni filtran listas.** En `OnClienteSelected` solo:
  - pintan el RFC en azul (distribuidor), verde (mayoreo) o negro (menudeo);
  - habilitan `simpleButton2`, que abre `UscVentasRFC` (las ventas del RFC, en CxC). Para un cliente de menudeo con RFC genérico `XAXX010101000`, el botón queda deshabilitado.
    → `Unitam.UI/Pedidos/UscPedidosEdit.cs:1384-1450`, `:2708-2714`; `UscPedidosEdit.Designer.cs:1013-1021` → VERIFICADO
- **`DistribuidorED`** bloquea el Envío Directo («El cliente seleccionado es Distribuidor.»), salvo en la sucursal CATALOGO.
  → `UscPedidosEdit.cs:3253-3257` → VERIFICADO (ya está en `reglas-del-erp.md:24`)
- **El combo de listas de la prenda** (`UscSelectorProducto`) muestra **todas** las listas que devuelve `spu_PedidoPartida_Sel` para el SKU. Solo se deshabilita si el pedido ya está impreso o es de prendas dañadas. No mira al cliente.
  → `Unitam.UI/Pedidos/UscSelectorProducto.cs:117-133,241,251` → VERIFICADO
  - El modelo `Core.SelectorProductos.Models.SelectorProductos` (de donde salen `ListasPrecios` y `ListaSeleccionada`) **no está en el checkout**: no aparece ni en el árbol ni en `.svn/pristine`. Que la lista inicial sea `PrecioMayor` se deduce de `ProductosPedido.ObtenerListasPrecio` (`Unitam.Repositories/Pedidos/ProductosPedido.cs:123-142`). → NO VERIFICADO del todo: falta ese archivo.
- **En cotizaciones** existe la intención de quitar DISTRIBUID y MAYOREO si el cliente no lo es, pero el código hace `Find` y no quita nada (código muerto).
  → `Unitam.Core/Cotizaciones/Models/SelectorProductos.cs:113-121` → VERIFICADO
- **En venta de mostrador (facturas)** sí se valida en el cliente: «El cliente no es Distribuidor, no puede usar la escala Distribuidor» y lo mismo para Mayoreo. Los SKU `OV*` están exentos.
  → `Unitam.UI/Facturas/UscVentaMostrador.cs:674-688` → VERIFICADO

### R2.4 La regla real de qué listas puede usar cada cliente: la impone el servidor

La UI deja elegir cualquier lista. **El candado está en `spu_Pedidos_Ins_Upd`**:

1. `@Distr = RM00101.CUSTPRIORITY`, y luego `@Distr = dbo.fncClasifCli(@pCve_Cte, @pSubtotal, @Distr).TipoCliente`. **La clasificación puede depender del subtotal del pedido**: la función no está en el checkout.
   → `spu_Pedidos_Ins_Upd.sql:180-182` → VERIFICADO el llamado; NO VERIFICADO: el cuerpo de `fncClasifCli` requiere SQL
2. En TORREON y CTORREON2, un 20 sin RFC autorizado en `pvDistRFCs` baja a 19. En CATALOGO, todo cliente es 20.
   → `:184-191` → VERIFICADO
3. **DISTRIBUID** solo con `@Distr = 20`. **MAYOREO** solo con `@Distr IN (19, 20)`. Se valida por separado en **partidas** (`:439-450`), **logotipos** (`:701-713`) y **cintas** (`:826-838`). Quedan exentos los SKU `OV*` (solo en partidas), los pedidos ya facturados y los de prendas dañadas.
   → VERIFICADO
4. **PLATINO** solo en las sucursales FORTLAUDER y PRUEBAS, para partidas (`:373-380`) y logos (`:725-731`). El mínimo de 50 prendas y los $43,000 acumulados de Fort Lauderdale están **comentados** (`:382-424`).
   → VERIFICADO
5. **MENUDEO, MED MAYORE y APROMOCION no tienen candado por cliente** en el SP de pedido.
   → VERIFICADO (por ausencia en `spu_Pedidos_Ins_Upd.sql`)
6. **Qué listas tiene un SKU en una sucursal**: las que tienen `IV00108.UOMPRICE > 0`. PLATINO y FLDISTRIBU solo aparecen si la sucursal está en `pvListaPrecioPla`. Los SKU `PROP*` solo traen MENUDEO. Si hay un respeto de precios vigente (`PVRESPPRECIOS`/`pvRespPreciosDet`), salen de ahí. La lista por omisión (`PrecioMayor`) es **la de UOMPRICE más alto**, que en la práctica es MENUDEO.
   → `BD/Stored Procedures/spu_PedidoPartida_Sel.sql:62-112` → VERIFICADO
7. El precio DISTRIBUID lleva además un `Porc` de `pvDescPrendasD` por grupo (`ITMCLSCD`) y clave.
   → `spu_PedidoPartida_Sel.sql:85,90-91` → VERIFICADO (los montos de `Porc` requieren SQL)
8. En la cabecera (`pvPedidos.cve_lp`), el SP **siempre guarda `'MENUDEO'`**. La lista real va por partida, logo y cinta.
   → `spu_Pedidos_Ins_Upd.sql:988` (VALUES, `cve_lp`) → VERIFICADO

**Regla para la plataforma** (VERIFICADA en código salvo `fncClasifCli`): ofrecer MENUDEO, MED MAYORE y APROMOCION a todos; MAYOREO solo si CUSTPRIORITY ∈ {19, 20}; DISTRIBUID solo si es 20, con el ajuste de TORREON y CATALOGO; PLATINO y FLDISTRIBU solo en sucursales de `pvListaPrecioPla` (PLATINO, además, solo en FORTLAUDER y PRUEBAS). Siempre sujeto a que el SKU tenga precio > 0 en esa lista. Al elegir el logo se preselecciona `pvcatclientes.ListaPrecio` si el logo la tiene. **v42 (2026-10-05, definiciones vivas):** `fncClasifCli` solo SUBE (20 y XAXX se quedan; acumulado 6 meses + subtotal ≥ 50 000 → 20, ≥ 35 000 o ya 19 → 19); `spu_ListaPrecio_Lkp:6-7` deja a OUTLET solo APROMOCION y MENUDEO; el `_Sel` vivo trae 11 columnas (sin ListaPrecio ni dirección): `GET /erp/cliente/:clave` lo combina con la fila del `_Lkp` de la misma clave. Regla en `src/lib/erp/listas-del-cliente.ts`.

### R2.5 Catálogo de listas (PRCLEVEL de GP, `IV00108`)

PRCLEVEL en GP mide **10 caracteres**: los IDs reales vienen truncados.

| ID real en GP                                          | Nombre en `src/lib/precios.ts` | Fuente                                                                                                                                                                                                                                                                                       | Estado                                                                     |
| ------------------------------------------------------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `MENUDEO`                                              | MENUDEO                        | `Unitam.Repositories/Precios/PreciosRepository.cs:58`                                                                                                                                                                                                                                        | VERIFICADO                                                                 |
| `MED MAYORE`                                           | MEDIO MAYOREO                  | `PreciosRepository.cs:59`                                                                                                                                                                                                                                                                    | VERIFICADO                                                                 |
| `MAYOREO`                                              | MAYOREO                        | `:60`                                                                                                                                                                                                                                                                                        | VERIFICADO                                                                 |
| `FLDISTRIBU` (sin espacio)                             | FL DISTRIBUIDOR                | `:61`; `spu_PedidoPartida_Sel.sql:94`; `spu_ListaPrecio_Lkp.sql:13`                                                                                                                                                                                                                          | VERIFICADO                                                                 |
| `DISTRIBUID`                                           | DISTRIBUIDOR                   | `:62`; `ValidarPaqueteria.cs:40`                                                                                                                                                                                                                                                             | VERIFICADO                                                                 |
| `APROMOCION`                                           | APROMOCION                     | `:63`                                                                                                                                                                                                                                                                                        | VERIFICADO                                                                 |
| `PLATINO`                                              | PLATINO                        | `:64`                                                                                                                                                                                                                                                                                        | VERIFICADO                                                                 |
| `MENUD CALZ`, `DISTR CALZ`, `MAYOR CALZ`, `MAYOREO PL` | — (no están)                   | calzado y «PL», en código comentado: `Unitam.Repositories/Cambios/FacturaEncabezadoRepository.cs:151-165`, `Unitam.UI/Cambios/UscGridMercanciaLleva.cs:651`; `spu_NivelLista.sql:15` excluye `%CALZ`; `spu_Pedidos_Ins_Upd.sql:262` trata `MAYOREO PL` como lista inexistente (`ExisteLP=0`) | VERIFICADO que existen en código; NO VERIFICADO que sigan vivas en IV00108 |

- Las tablas auxiliares son `pvOrdenLista` (orden de despliegue: `spu_NivelLista.sql:14`) y `pvListaPrecioPla` (sucursales con PLATINO y FLDISTRIBU). En OUTLET solo hay APROMOCION y MENUDEO (`spu_ListaPrecio_Lkp.sql:6-7`). → VERIFICADO
- **Hueco en la plataforma**: `ALIAS` en `src/lib/precios.ts:7863-7869` traduce `"FL DISTRIBUID"`, pero el ID real es `FLDISTRIBU`. Ese ID cae en el _fallback_ MENUDEO (`listaValida`, `:7874-7879`) **en silencio**. Además, al mandar el pedido al NT, la plataforma tiene que escribir los IDs de 10 caracteres (`DISTRIBUID`, `MED MAYORE`, `FLDISTRIBU`), no los nombres del Excel: el SP compara literal (`ListaPrecios = 'DISTRIBUID'`). → VERIFICADO contra los dos códigos.

### R2.6 H8: ¿la lista del bordado puede ser distinta a la de la prenda? **Sí.**

- Cada logotipo lleva su propio `ListaPrecios`, y se escoge **sin mirar la lista de la prenda**: `pvcatclientes.ListaPrecio` si el logo tiene esa lista; si no, MENUDEO. En prendas dañadas es siempre DISTRIBUID.
  → `Unitam.UI/Pedidos/UscLogotipoEdit.cs:808-834` → VERIFICADO
  - Ejemplo: una prenda a MAYOREO con un cliente sin lista preferida lleva el logo a MENUDEO.
- Las cintas siguen la misma regla (`Unitam.UI/Pedidos/UscCintasEdit.cs:161-164`) → VERIFICADO
- El SP guarda y valida la lista por logo (`#Logotipos.ListaPrecios`, `spu_Pedidos_Ins_Upd.sql:701-731`) y la registra en `#NivelPrecio` como `'LOGOS'` (`:768-771`) → VERIFICADO
- El precio del logo sale de `spu_LogotiposListaPrecios_Sel(@pITEMNMBR = clave de tamaño LGxxxx, @pPrendasD, fechas)`, que lee `IV00108` (MXP) del SKU del tamaño. Con prendas dañadas, DISTRIBUID se sustituye por `pvDescPrendasD.Porc` del grupo `'LOGOS'`.
  → `spu_LogotiposListaPrecios_Sel.sql:5-48` → VERIFICADO
- La única regla que amarra listas entre partidas: **no se pueden mezclar partidas DISTRIBUID con otras listas**. Mira solo las prendas, no los logos.
  → `UscPedidosEdit.cs:1928-1934` → VERIFICADO
- Si todo el pedido es DISTRIBUID, es obligatoria una partida de flete.
  → `Unitam.Core/Pedidos/Models/ValidarPaqueteria.cs:40-50` → VERIFICADO

---

#### R9 · SuperFast, la «inst librería» y los usuarios

### R9.1 Qué es un pedido SuperFast

- **Columna**: `pvPedidos.paquete` (`'S'`/`'N'`). Se escribe con `@pSuperFast varchar(2) = 'N'` en el INSERT y en el UPDATE. No existe una columna «superfast»: los SELECT la renombran (`ped.paquete AS SuperFast`).
  → `spu_Pedidos_Ins_Upd.sql:63,971/985,1046`; `spu_ConsultaPedido.sql:71`; `spu_GenerarFactPed.sql:62` → VERIFICADO
- **No es un tipo de pedido ni un servicio aparte**: es una bandera del pedido completo. La activa un _toggle_ en la edición del pedido, y solo si la sucursal tiene `pvcatsucursal.SuperFast <> 0` (`Spu_SucursalLib`).
  → `BD/Stored Procedures/Spu_SucursalLib.sql:3`; `Unitam.Repositories/Sucursales/SucursalesComboRepository.cs:137`; `Unitam.UI/Cotizaciones/UscCotizacionesEdit.cs:150,998-1037` (en pedidos es el mismo patrón) → VERIFICADO
- **Qué cambia en el precio**:
  - **Logos**: `UOMPRICE + pvPrecioSF.Precio` según el `IdTamano` del tamaño (`pvcatborimp`). Solo aplica si el tamaño está activo, no es `D`/`P`, no es LG020A y no es IdTamano 1; los IdTamano 5 y 6 aplican siempre.
    → `spu_Pedidos_Precios_Logos_SuperFast.sql:22-31` → VERIFICADO
  - **Digitalización** (`DIGITALIZA`): `MENUDEO + pvPrecioSF.Precio WHERE IdTamano = 9`.
    → `spu_Pedidos_ObtenerListaPreciosSF.sql:23-29`; `Unitam.Core/Pedidos/Models/EditorPedido.cs:3201-3212`; `CambioListaPrecio.cs:205-217` → VERIFICADO
  - **Servicios**: `spu_Productos_ListaPrecios_Lkp` recibe `SuperFast` (`ServiciosRepository.cs:20`) → VERIFICADO
  - **Prendas: sin recargo** (no se encontró ruta de precio de prenda con SF) → VERIFICADO por ausencia
  - El SP rechaza el guardado con «Favor de actualizar SuperFast» si algún logo SF trae el precio de lista sin recargo.
    → `spu_Pedidos_Ins_Upd.sql:775-793` → VERIFICADO
- **Incompatibilidades**: no puede ser prendas dañadas y SuperFast a la vez (`:368-371`). Las demás exclusiones (cintas, manga, tamaño no permitido, PROPCLI salvo EJERCITO, RENO y NORTE) ya están en `reglas-del-erp.md:26`. → VERIFICADO
- **Paquetería**: si es SuperFast y pesa entre 2 y 5 kg, el tipo de servicio es 1 (dos días) y no 3 (terrestre).
  → `Unitam.Core/GuiasPedidos/Models/SelectorTipoServicio.cs:11-27` → VERIFICADO
- **Logotipo**: al facturar, `pvcatlogotipos.cve_clase` toma el valor de la bandera del pedido (`'S'`/`'N'`). De ahí sale el «SuperFast» de los reportes de logotipos (`ReporteLogotipoRepository.cs:97`). → `spu_GenerarFactPed.sql:642` → VERIFICADO
- **Rareza**: `ImpresionPedidosRepository.cs:888` lee `SuperFast` de la columna `Ord_Compra`. Parece un error del ERP o un alias del SP. → NO VERIFICADO: requiere ver el SP del reporte

### R9.2 Cómo se cuenta (topes diarios)

- **Tablas**:
  - `pvTopeSF(Fecha, Tipo, Tope, Acumulado)`, con Tipo `B` (bordado) e `I` (impresión). Lo restante es `Tope − Acumulado`, y **a partir de las 16:00 es 0** para el día de hoy.
    → `Spu_TopeSF.sql:11-13`; `Spu_SuperFastInfo.sql:12-19` → VERIFICADO
  - `pvTopeSFDet(Pedido, Fecha, Ctd, Aplica)`: lo que aparta cada pedido y para qué día (`Aplica = 1` es que entra en la fecha asignada).
    → `Spu_SuperFastInfo.sql:24-33` → VERIFICADO
- **Del lado C#**: se suman las piezas con bordado (tipos 1, 2, 5, 7) contra el tope BT y las impresiones (3, 8) contra IT. → `EditorPedido.cs:3088-3099` → VERIFICADO (ya en `reglas-del-erp.md:27`)
- **Al facturar**: `spValidaSF @Sucursal, @Pedido, 'FA', ...`; si la fecha SF no es hoy, el mensaje avisa «SuperFast se procesará hasta el día …».
  → `spu_GenerarFactPed.sql:618-635` → VERIFICADO el llamado; **`spValidaSF` no está en el checkout**: NO VERIFICADO (quién escribe `pvTopeSFDet` y suma `Acumulado`)
- **«Pedidos FAST»**: en el código solo existe «SuperFast». No se encontró ningún «FAST» a secas. → VERIFICADO por ausencia (grep)

### R9.3 La «inst librería» de SQL Server

- **El acceso a datos es una librería externa `Framework.*`** (`Framework.Data.Db`, `Framework.Data.Query.StoredProcedure`, `Framework.Messaging.Mail`): cada SP es una clase `StoredProcedure`, y cada repositorio hereda de `UNITAMDatabaseRepository` (`GetDataTable`/`GetDataSet`). Ni `Framework` ni la clase `UNITAMDatabaseRepository` vienen en el checkout.
  → p. ej. `Unitam.DataEntities/Clientes/Spu_PvuClientes_Sel.cs:1,10`; `BuscadorClientesRepository.cs:1,12` → VERIFICADO el uso; NO VERIFICADO el nombre de la conexión
- **No hay `connectionString` del ERP en el repo**: el SVN tiene `.config` en `global-ignores` (`.svn/wc.db`), y faltan los `.csproj` de UI, Core y Repositories. La instancia y la base («UNITAM», `USE UNITAM` en `spu_PedidoPartida_Sel.sql:1`, y GP en la base `UNITA`, `unita..rm00101`) solo se deducen de los SP. → VERIFICADO que no está; la cadena real requiere la PC de un usuario o Sistemas
- **Contexto (no es el ERP de escritorio)**: el API `UNITAM.Autorizaciones.LogoRender` usa `ConnectionStrings:default` contra Azure SQL (`dbUnitamAZ`) y un `default_Dev` local.
  → `UNITAM.Autorizaciones.LogoRender/UNITAM.Autorizaciones.LogoRender.API/appsettings*.json:2-4` → VERIFICADO
  - **Alerta de seguridad**: esos JSON traen usuario y contraseña en texto plano dentro del SVN. No se copian aquí.
- Según la memoria del proyecto, el servidor del ERP es `172.16.0.12` (SERVERDB) por VPN. Qué es exactamente «inst librería» (¿nombre de instancia? ¿la librería `Framework`?) → **duda para Diego**

### R9.4 Usuarios, vendedores y quién atiende

- **Tabla de usuarios**: `pvCatUsuarios` (`cve_usuario`, `Nombre`, `status 'S'`, `agente 'S'`, `num_nomina`, `correo`, `cve_puesto`, `Cedis`). La sucursal del usuario está en `pvcatusu_suc(cve_usuario, cve_sucursal)` y el perfil en `pvuUsuariosPerfiles(cve_usuario, IdGrupoUsuarios)`.
  → `spu_pvuUsuarios_Sel.sql:12-17`; `spu_Agentes_Sucursal_Lkp.sql:9-47`; `spu_Pedidos_Ins_Upd.sql:125-127` → VERIFICADO
- **El vendedor (agente) también es un `pvCatUsuarios`** con `agente='S'`. El combo «Agente» del pedido sale de `spu_Agentes_Sucursal_Lkp(@pCve_Sucursal)`, con `item.ID = cve_usuario`.
  → `Unitam.Repositories/Agentes/ComboAgentesRepository.cs:69-87`; `EditorPedido.cs:663,1515` → VERIFICADO
- **Agente por omisión**: el `slprsnid` del cliente en GP (`RM00101`), si coincide con un agente de la sucursal.
  → `UscPedidosEdit.cs:1434-1437`; `EditorPedido.cs:2769-2777` → VERIFICADO
- **Parámetros del SP de pedido**:
  - `@pAgente varchar(15)`, el vendedor, se guarda en `pvPedidos.agente`; si viene vacío: «Favor de seleccionar el agente». En MATRIZ, los agentes `MATRIZ13/19/4/6` o `DIST*` disparan la asignación.
    → `spu_Pedidos_Ins_Upd.sql:16,433-437,985,1457` → VERIFICADO
  - `@pCve_Usuario varchar(15)`, **el usuario que captura** (la sesión del ERP, no un combo), se guarda en `pvPedidos.qgenera` al crear, en `qmodifica` al editar y en `pvHistPedidos.Usuario`.
    → `:17,986,1044,1056-1057`; C# `EditorPedido.cs:2317-2320` (`item.IdUsuario = usuario.ID`); `PedidosCRUDRepository.cs:25,31` → VERIFICADO
  - **«Quien atiende» es `@pAgente`** si se refiere al vendedor del mostrador. Si es quien teclea, es `@pCve_Usuario`. **Duda para Diego.**
- **JBARRIOS**:
  - es un usuario con perfil 1 en un script comentado (`BD/Tables/script seguridad.sql:16`);
  - **se excluye del combo de agentes en toda sucursal salvo MATRIZ y PRUEBAS** (lo mismo `DISTPEDIDOS`) → `spu_Agentes_Sucursal_Lkp.sql:22-33` → VERIFICADO.
  - Por lo tanto, JBARRIOS como `@pAgente` solo aparece en el combo de PRUEBAS y MATRIZ. El SP no lo bloquea si llega por API → VERIFICADO por ausencia.
- **PRUEBAS** como sucursal: está exenta del candado de PLATINO (`spu_Pedidos_Ins_Upd.sql:373`) y es la única, junto con MATRIZ, que ve agentes «ocultos». Existe un usuario `PRUEBAS` en `pvCatUsuarios` → NO VERIFICADO: requiere SQL

---

#### Consultas SQL de solo lectura para verificar

```sql
-- 1. Versión viva de los SP citados (comparar con el checkout)
EXEC sp_helptext 'spu_pvuClientes_Sel';
EXEC sp_helptext 'spu_pvuClientes_Lkp';
EXEC sp_helptext 'spu_Pedidos_Ins_Upd';
EXEC sp_helptext 'dbo.fncClasifCli';        -- no está en el checkout
EXEC sp_helptext 'spValidaSF';              -- no está en el checkout
EXEC sp_helptext 'spu_PedidoPartida_Sel';

-- 2. Valores reales de CUSTPRIORITY
SELECT CUSTPRIORITY, COUNT(*) n FROM UNITA..RM00101 GROUP BY CUSTPRIORITY ORDER BY CUSTPRIORITY;

-- 3. Catálogo real de listas
SELECT PRCLEVEL, COUNT(*) skus, SUM(CASE WHEN UOMPRICE > 0 THEN 1 ELSE 0 END) con_precio
FROM UNITA..IV00108 WHERE CURNCYID = 'MXP' GROUP BY PRCLEVEL ORDER BY PRCLEVEL;
SELECT * FROM pvOrdenLista ORDER BY Orden;
SELECT * FROM pvListaPrecioPla;

-- 4. Listas preferidas de clientes en uso
SELECT ListaPrecio, COUNT(*) n FROM pvcatclientes GROUP BY ListaPrecio ORDER BY n DESC;

-- 5. H8: pedidos reales con el logo en otra lista que la prenda (ajustar nombres de tablas de detalle tras sp_helptext)
-- SELECT TOP 50 ... FROM pvpeddet p JOIN <tabla de logos del pedido> l ON ... WHERE p.ListaPrecios <> l.ListaPrecios;

-- 6. SuperFast
SELECT cve_sucursal, SuperFast FROM pvcatsucursal WHERE SuperFast <> 0 ORDER BY 1;
SELECT * FROM pvPrecioSF ORDER BY IdTamano;
SELECT TOP 20 * FROM pvTopeSF ORDER BY Fecha DESC;
SELECT TOP 20 * FROM pvTopeSFDet ORDER BY Fecha DESC;
SELECT paquete, COUNT(*) n FROM pvPedidos WHERE fechagen >= DATEADD(MONTH, -6, GETDATE()) GROUP BY paquete;

-- 7. Usuarios
SELECT cve_usuario, nombre, status, agente, cve_puesto FROM pvCatUsuarios WHERE cve_usuario IN ('JBARRIOS', 'PRUEBAS', 'DISTPEDIDOS');
SELECT * FROM pvcatusu_suc WHERE cve_usuario IN ('JBARRIOS', 'PRUEBAS') OR cve_sucursal = 'PRUEBAS';
SELECT TOP 20 serie, folio, agente, qgenera, qmodifica, paquete FROM pvPedidos WHERE cve_sucursal = 'PRUEBAS' ORDER BY fechagen DESC;

-- 8. Instancia
SELECT @@SERVERNAME AS servidor, SERVERPROPERTY('InstanceName') AS instancia, DB_NAME() AS base;
```

#### Dudas para Diego

1. ¿Qué es exactamente la «inst librería»? ¿El nombre de la instancia de SQL Server, o la librería `Framework.*` con que el ERP se conecta? En el repo no hay `.config` (SVN los ignora): ¿de qué PC o carpeta se toma el `.config` real del ERP?
2. «Quien atiende»: ¿es el **agente/vendedor** (`@pAgente` → `pvPedidos.agente`) o el **usuario que captura** (`@pCve_Usuario` → `qgenera`)? ¿La plataforma manda los dos, por ejemplo usuario = PRUEBAS y agente = JBARRIOS?
3. ¿JBARRIOS será el agente de prueba? Hoy solo aparece en el combo de MATRIZ y PRUEBAS.
4. `Mayoreo` difiere entre `_Sel` (solo 19) y `_Lkp` (19 o 20), y `fncClasifCli` puede reclasificar por subtotal: ¿la plataforma replica el SP de guardado, que es la regla dura?
5. ¿Las listas de calzado (`MENUD CALZ`, `DISTR CALZ`, `MAYOR CALZ`) y `MAYOREO PL` siguen vivas? La plataforma no las tiene.
6. ¿La plataforma debe ofrecer SuperFast (bandera `paquete`, con recargo `pvPrecioSF` en logos y digitalización y topes diarios), o el «express» de la tablet sigue siendo un cargo de demostración?
7. Seguridad: `UNITAM.Autorizaciones.LogoRender.API/appsettings*.json` tiene credenciales de Azure SQL y de `sa` en texto plano dentro del SVN. ¿Se avisa a Sistemas para rotarlas?

---

### v41 · R3 Sucursales · R4 Productos · R5 Descontinuados · R8 Familias

Fuente: checkout SVN rev 3956 en `C:\Users\SISTEMAS 11\Documents\NT-ventas` (abreviado `NT/`).
SP en `NT/BD/Stored Procedures/`. Ojo: los SP leídos aquí están en **ASCII/ANSI**, no UTF-16
(`file` lo confirma); leerlos con `iconv -f UTF-16` los convierte en basura CJK. Solo lectura;
no se ejecutó nada contra SQL.

Formato: dato → fuente → estado.

---

#### R3 · Sucursales

| Dato                                                                                                                                                                                                                                                               | Fuente                                                                                                                                         | Estado                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Firma: `spu_pvCatSucursal_Lkp` **sin parámetros**                                                                                                                                                                                                                  | `spu_pvCatSucursal_Lkp.sql:5-6`                                                                                                                | VERIFICADO en código             |
| Columnas: `cve_sucursal`, `sucursal` y una tercera columna constante `PassOrig` (una contraseña en claro, idéntica para todas las filas — **no se copia aquí**; no consumirla)                                                                                     | `spu_pvCatSucursal_Lkp.sql:9-13`                                                                                                               | VERIFICADO en código             |
| Tabla: `pvCatSucursal`, orden `sucursal`, **sin filtro** (trae activas e inactivas, PRUEBAS incluida)                                                                                                                                                              | `spu_pvCatSucursal_Lkp.sql:12-13`                                                                                                              | VERIFICADO en código             |
| Clave primaria de negocio: `cve_sucursal` (varchar(15)); es la que viaja a `spu_CatSucursal_Sel @pCve_Sucursal`                                                                                                                                                    | `spu_CatSucursal_Sel.sql:7,26`                                                                                                                 | VERIFICADO en código             |
| Otras columnas de `pvCatSucursal`: `TaxSchid` (esquema de impuesto → IVA), `clase` (cliente mostrador), `Cuenta_Ventas`, `Cuenta_CostoVentas`, `manejadescto`, `TarjetaCredito`, `chequera_gp`, `ChequeraChequesGP`, `almacengp`, `Timbrar`; además `alm_transito` | `spu_CatSucursal_Sel.sql:13-23`; `spu_PedidoPartida_Sel.sql:57`                                                                                | VERIFICADO en código             |
| Nombre visible: `pvcatSucNva.Nombre` (no `pvCatSucursal.sucursal`) cuando se listan por usuario; filtra por `pvCatUsu_Suc`                                                                                                                                         | `spu_pvCatSucursal_Nombre_Lkp.sql:16-21`                                                                                                       | VERIFICADO en código             |
| IVA por sucursal: `TXDTLPCT` del `TaxSchid` de la sucursal                                                                                                                                                                                                         | `spu_PedidoPartida_Sel.sql:57` (`@ivaSuc = tx.TXDTLPCT/100`)                                                                                   | VERIFICADO en código             |
| **NORTE**: se identifica solo por la cadena literal `cve_sucursal = 'NORTE'`. No hay bandera. El ERP la usa para no avisar «Propiedad de Cliente» (junto con EJERCITO y RENO)                                                                                      | `NT/Unitam.Core/Pedidos/Models/EditorPedido.cs:3103`; además hardcodeada como default en `NT/Unitam.Core/Cambios/Models/ArticulosLlevaM.cs:11` | VERIFICADO en código             |
| **PRUEBAS**: cadena literal `"PRUEBAS"`, constante `ImportadorPedido.SucursalPruebas`; autorizada permanentemente para importar OC junto a FORTLAUDER; requiere alta en `pvListaPrecioPla` y en `spu_Pedidos_Ins_Upd`                                              | `NT/Unitam.Core/Pedidos/Models/ImportadorPedido.cs:24-35`                                                                                      | VERIFICADO en código             |
| PRUEBAS **no** se excluye de la impresión de pedidos (los filtros `!= "PRUEBAS"` están comentados)                                                                                                                                                                 | `NT/Unitam.Core/ImpresionPedidos/Models/ImpresionPedidosEditor.cs:92,96,100`                                                                   | VERIFICADO en código             |
| Plataforma: `SUCURSALES` (102 claves) sale de **renglones de pedidos** (clave + serie + renglones), no de `pvCatSucursal`. NORTE = serie `N-`, 59 040 renglones; PRUEBAS = serie `PB`, 11 renglones                                                                | `src/lib/datos-reales.ts:8-519` (NORTE :25, PRUEBAS :515); `datos-reales/erp/sucursales.csv:385,425`                                           | VERIFICADO en datos exportados   |
| `datos-reales/erp/sucursales.csv` tiene 674 claves (origen/destino), incluye sub-claves `NORTEN1..3`, `NORTEX1`, `TAMPICONORTE5..8` que **no** son NORTE                                                                                                           | `sucursales.csv:385-389,534-537`                                                                                                               | VERIFICADO en datos exportados   |
| Si las 102 claves de la plataforma existen tal cual en `pvCatSucursal` y cuáles están dadas de baja                                                                                                                                                                | —                                                                                                                                              | NO VERIFICADO: requiere SQL (Q1) |
| `SUCURSALES_FRONTERA` (IVA 8 %) se mantiene como lista a mano; el ERP la deriva de `TaxSchid`                                                                                                                                                                      | `src/lib/datos-reales.ts:521-535` vs `spu_PedidoPartida_Sel.sql:57`                                                                            | NO VERIFICADO: requiere SQL (Q2) |

#### R4 · Productos — `spu_Productos_Pedidos_Grd @Modulo = 0`

| Dato                                                                                                                                                                                                                                                                                                                                                                                                                    | Fuente                                                                | Estado               |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------- |
| Firma: `@Modulo int = 0`; ramas 0, 2 (solo PROPCLI) y else (añade `Tela`)                                                                                                                                                                                                                                                                                                                                               | `spu_Productos_Pedidos_Grd.sql:9-11,14,46,66`                         | VERIFICADO en código |
| El editor de pedidos carga `@Modulo=0` (catálogo) y `@Modulo=2` (propiedad de cliente)                                                                                                                                                                                                                                                                                                                                  | `NT/Unitam.Core/Pedidos/Models/EditorPedido.cs:660-661`               | VERIFICADO en código |
| Columnas (rama 0): `SKUaux` = `LEFT(ITEMNMBR,13)` (modelo sin talla); `DescripcionAux` = `ITEMDESC` sin los 3 últimos caracteres (la talla); `Clasificacion` = `MAX(ITMCLSCD)`; `Tipo` = `MAX(ITEMTYPE)`; `Precio` = `MAX(IV00108.UOMPRICE)` (de cualquier nivel de precio); `Descontinuado` (bit); `Genero` (pos. 13: D=Dama, C=Caballero, otro=Unisex); `Color` = `sol_gck00160.DSCRIPTN` por pos. 11-12; `PermiteMC` | `spu_Productos_Pedidos_Grd.sql:16-30`                                 | VERIFICADO en código |
| Anatomía del SKU usada: modelo = pos 1-13, tela = pos 8-10 (`SOL_GCK00140.TELAPROC`), color = pos 11-12, género = pos 13, talla = pos 14-15                                                                                                                                                                                                                                                                             | `spu_Productos_Pedidos_Grd.sql:16,22,33,80`                           | VERIFICADO en código |
| Filtros: `ITMCLSCD LIKE 'PT_%'`; `ITEMTYPE IN (1,2,5)`; excluye `PT_ESCOLAR` y `PT_CONCEPT` (salvo `FOTOBOPROPCLIST`); `LEN(ITEMNMBR) > 10`; `HAVING MAX(UOMPRICE) > 0 OR ...PROPCLI`                                                                                                                                                                                                                                   | `spu_Productos_Pedidos_Grd.sql:34-41`                                 | VERIFICADO en código |
| `PermiteMC` (manga corta) = 0 para PT_CHAMARR, PT_PLAYERA, PT_GORRA, PT_PANTALN, PT_PIN, PT_CONCEPT, PT_CALZADO, PT_ACCESOR, PT_BOLSAS; FORT LAUDER en camisa/blusa; FILIPINA en restaurante; 4 SKU fijos; tipo prenda 98/99; =2 para blusa LINEA ORO                                                                                                                                                                   | `spu_Productos_Pedidos_Grd.sql:24-30`                                 | VERIFICADO en código |
| **Sí marca descontinuados**: `Descontinuado = (MIN(ITEMTYPE) = 2)` por modelo de 13 — un modelo cuenta como descontinuado solo si **todas** sus tallas son tipo 2. Los descontinuados **sí vienen** en el resultado (ITEMTYPE 2 está en el `IN`)                                                                                                                                                                        | `spu_Productos_Pedidos_Grd.sql:21,35`                                 | VERIFICADO en código |
| Repositorio que lo lee: mapea `SKUaux, DescripcionAux, Clasificacion, Descontinuado, Genero, Color, PermiteMC, Tela`; con `modulo == 5` descarta descontinuados ya en el repositorio                                                                                                                                                                                                                                    | `NT/Unitam.Repositories/Pedidos/CatalogoProductosRepository.cs:14-36` | VERIFICADO en código |
| No hay columna de modelo distinta del SKU de 13 ni campo de familia aparte de `ITMCLSCD`                                                                                                                                                                                                                                                                                                                                | mismo SP                                                              | VERIFICADO en código |
| La plataforma (`PRENDAS`, `precios.ts`) no guarda `Tipo`/`Descontinuado`                                                                                                                                                                                                                                                                                                                                                | `src/lib/precios-mantenimiento.ts:457` (hueco declarado)              | VERIFICADO en código |

#### R5 · Descontinuados

El ERP tiene **dos** marcas distintas:

| Dato                                                                                                                                                                                                                                                                                                                                                                        | Fuente                                                                                                                                                                               | Estado                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| **Marca 1 (la que usa el pedido): `IV00101.ITEMTYPE = 2`** («Discontinued» de GP). Tipos admitidos en pedido: 1 (Sales Inventory), 2 (Discontinued), 5 (Kit). No se usa `INACTIVE` en ningún SP de productos de pedido                                                                                                                                                      | `spu_Productos_Pedidos_Grd.sql:21,35`; `spu_PedidoPartida_Sel.sql:129-130` (`EstatusProducto = ITEMTYPE`, `Descontinuado = ITEMTYPE = 2`)                                            | VERIFICADO en código                         |
| UI: en el selector de producto, el combo **oculta** descontinuados salvo que la colaboradora marque «Incluir Descontinuados» (`uiIncluirDescontinuado`)                                                                                                                                                                                                                     | `NT/Unitam.Core/Pedidos/Models/EditorPedido.cs:183-230`; `NT/Unitam.UI/Pedidos/UscSelectorProducto.cs:91,415`; Designer `:657`                                                       | VERIFICADO en código                         |
| A nivel talla: una talla descontinuada **con existencia 0** (almacén + tienda + traspasos) no llega al pedido; con existencia sí                                                                                                                                                                                                                                            | `NT/Unitam.Repositories/Pedidos/ProductosPedido.cs:163,177`; mensaje explicativo `:63-87`                                                                                            | VERIFICADO en código                         |
| Grid de tallas: descontinuada solo pasa si `ExistenciaAlmacen >= cantidad`                                                                                                                                                                                                                                                                                                  | `NT/Unitam.Core/Pedidos/Models/TallaPropertyDescriptor.cs:88`                                                                                                                        | VERIFICADO en código                         |
| **Marca 2 (planeación, no pedido): Extender de GP** ventana `CLASIFARTICULO` (`EXT01100`), campo 111 con `Total = 2` en `EXT01103` = descontinuado; fecha de aprobación de baja = `EXT01102` campo 145 (`DATE1 <> '19000101'`); fecha de promoción = campo 146. Usado por el reporte `Spu_PlaDescontinuados` (meses descontinuado, existencias ALM PT / tiendas / C-OUTLET) | `Spu_PlaDescontinuados.sql:10,14-18`                                                                                                                                                 | VERIFICADO en código                         |
| No hay catálogo/tabla propia de descontinuados de UNITAM fuera de esas dos marcas (búsqueda de `Descontinuad` en todo el C#)                                                                                                                                                                                                                                                | grep `NT/**/*.cs`                                                                                                                                                                    | VERIFICADO en código (ausencia por búsqueda) |
| **Cuántos y cuáles están descontinuados hoy**                                                                                                                                                                                                                                                                                                                               | `datos-reales/importar/tallas-por-modelo.csv` se exportó **sin `ITEMTYPE`** (columnas `modelo,talla,clase`; `scripts/exportar-del-erp.ps1:86-91`). Ninguna exportación trae la marca | NO VERIFICADO: requiere SQL (Q3, Q4, Q5)     |

#### R8 · Familias / clasificaciones

| Dato                                                                                                                                                                                                                                                                                                                                                                                                                      | Fuente                                                                                          | Estado                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Catálogo oficial de familias = **`UNITA.dbo.IV40400`** (Item Class Setup de GP): `ITMCLSCD` (clave) + `ITMCLSDC` (descripción oficial), filtrado `LIKE 'PT_%'`                                                                                                                                                                                                                                                            | `Spu_Clase.sql:5`; `spu_FamiliasDisponibles_Grd.sql:9-16`                                       | VERIFICADO en código                           |
| `spu_FamiliasDisponibles_Grd` excluye PT_CONCEPT, PT_PIN, PT_ESCOLAR, PT_BOLSAS                                                                                                                                                                                                                                                                                                                                           | `spu_FamiliasDisponibles_Grd.sql:13-16`                                                         | VERIFICADO en código                           |
| Tabla propia UNITAM `pvFamiliasData (ITMCLSCD, FamiliaData)` + `pvFamiliasCategoriasData`, `pvClustersFamiliasData`, `pvModelosDataClustersFamiliasData` (agrupación analítica sobre ITMCLSCD)                                                                                                                                                                                                                            | `spu_pvFamiliasData_Grd.sql:9-12` y SP hermanos                                                 | VERIFICADO en código (contenido NO VERIFICADO) |
| Relación producto→familia: `IV00101.ITMCLSCD` por artículo (talla); el SP de pedido toma `MAX(ITMCLSCD)` por modelo de 13                                                                                                                                                                                                                                                                                                 | `spu_Productos_Pedidos_Grd.sql:18`                                                              | VERIFICADO en código                           |
| Clases presentes en el export (modelos de 13 distintos): PT_CAMISA 662, PT_ESCOLAR 435, PT_BLUSA 377, PT_PLAYERA 370, PT_PANTALN 312, PT_HOSPITA 220, PT_RESTAUR 186, PT_OVEROL 186, PT_BATA 106, PT_GORRA 86, PT_ACCESOR 79, PT_CHAMARR 70, PT_CONCEPT 62, PT_CALZADO 49, PT_PIN 44, PT_BERMUDA 15, PT_BOLSAS 2 (17 clases; 27 596 artículos)                                                                            | `datos-reales/importar/tallas-por-modelo.csv`                                                   | VERIFICADO en datos exportados                 |
| **Nombres oficiales (`ITMCLSDC`)** de cada clase                                                                                                                                                                                                                                                                                                                                                                          | —                                                                                               | NO VERIFICADO: requiere SQL (Q6)               |
| **OVEROL**: la clave real es `PT_OVEROL` (con V; «OBEROL» no aparece en ningún lado). Identificación robusta = `ITMCLSCD = 'PT_OVEROL'` (trim). En el export, **los 186 modelos PT_OVEROL empiezan con `OV`** y **ningún modelo `OV…` tiene otra clase** (1 995/1 995 artículos; prefijos OVIG, OVIS, OVIM, OVMU, OVER). En `precios.ts` los 10 PT_OVEROL dicen «OVEROL» en la descripción y ninguna otra clase la dice   | `tallas-por-modelo.csv`; `src/lib/precios.ts:2501-2742`                                         | VERIFICADO en datos exportados                 |
| Recomendación: clase primero; prefijo `OV` solo como respaldo; descripción **no** (texto libre, con dobles espacios y truncado por talla)                                                                                                                                                                                                                                                                                 | —                                                                                               | criterio, no dato                              |
| Plataforma: `NOMBRE_CLASE` cubre 13 clases (PT_PLAYERA, CAMISA, BLUSA, PANTALN, BERMUDA, CHAMARR, BATA, HOSPITA, RESTAUR, OVEROL, GORRA, CALZADO, ACCESOR) + `CLASE_PENDIENTE`. Coincide con las 17 del ERP menos ESCOLAR y CONCEPT (que el SP de pedido excluye) y PIN y BOLSAS (que el SP sí ofrece en @Modulo=0 pero la plataforma no tiene). Etiquetas («Playeras y polos», etc.) son de la plataforma, no `ITMCLSDC` | `src/lib/catalogo-oficial.ts:267-283` vs `spu_Productos_Pedidos_Grd.sql:34-36`                  | VERIFICADO en código                           |
| `familia.ts`: familia = `ITMCLSCD` normalizado (trim + mayúsculas), compatibilidad por igualdad de cadena — consistente con el ERP                                                                                                                                                                                                                                                                                        | `src/lib/erp/familia.ts:8-40`; ERP `PedidoItemPersonalizacion.cs:32-37`, `EditorPedido.cs:1941` | VERIFICADO en código                           |
| `precios.ts` mezcla clases no-ERP: `LOGOS` (25) y `CINTAS` (240) junto a las PT_                                                                                                                                                                                                                                                                                                                                          | `src/lib/precios.ts` (conteo de `clase:`)                                                       | VERIFICADO en código                           |

---

#### Consultas SQL de solo lectura para verificar

```sql
-- Q1 · sucursales (sin la columna PassOrig del SP)
SELECT s.cve_sucursal, s.sucursal, n.Nombre, s.TaxSchid, s.almacengp, s.Timbrar
FROM pvCatSucursal s LEFT JOIN pvcatSucNva n ON n.cve_sucursal = s.cve_sucursal
ORDER BY s.cve_sucursal;

-- Q2 · IVA real por sucursal (para validar SUCURSALES_FRONTERA)
SELECT s.cve_sucursal, s.TaxSchid, tx.TXDTLPCT
FROM pvCatSucursal s
LEFT JOIN UNITA..TX00201 tx ON tx.TXDTLID = s.TaxSchid   -- confirmar el join exacto en spu_PedidoPartida_Sel.sql:57-60
ORDER BY tx.TXDTLPCT, s.cve_sucursal;

-- Q3 · conteo de descontinuados como los ve el pedido (modelo de 13, MIN(ITEMTYPE)=2)
SELECT COUNT(*) AS modelos, SUM(d) AS descontinuados FROM (
  SELECT LEFT(ITEMNMBR,13) m, CASE WHEN MIN(ITEMTYPE)=2 THEN 1 ELSE 0 END d
  FROM UNITA..IV00101
  WHERE ITMCLSCD LIKE 'PT[_]%' AND ITEMTYPE IN (1,2,5) AND LEN(RTRIM(ITEMNMBR)) > 10
    AND RTRIM(ITMCLSCD) NOT IN ('PT_ESCOLAR','PT_CONCEPT')
  GROUP BY LEFT(ITEMNMBR,13)) x;

-- Q4 · 5 ejemplos + desglose por clase
SELECT TOP 5 LEFT(ITEMNMBR,13) modelo, MAX(RTRIM(ITMCLSCD)) clase, MAX(ITEMDESC) descr
FROM UNITA..IV00101 WHERE ITMCLSCD LIKE 'PT[_]%' AND ITEMTYPE IN (1,2,5)
GROUP BY LEFT(ITEMNMBR,13) HAVING MIN(ITEMTYPE) = 2 ORDER BY 1;
SELECT RTRIM(ITMCLSCD) clase, ITEMTYPE, COUNT(*) n FROM UNITA..IV00101
WHERE ITMCLSCD LIKE 'PT[_]%' GROUP BY RTRIM(ITMCLSCD), ITEMTYPE ORDER BY 1,2;

-- Q5 · tallas sueltas descontinuadas (para re-exportar tallas-por-modelo.csv con tipo)
SELECT LEFT(RTRIM(ITEMNMBR),13) modelo, SUBSTRING(RTRIM(ITEMNMBR),14,2) talla,
       RTRIM(ITMCLSCD) clase, ITEMTYPE tipo
FROM UNITA..IV00101 WHERE LEN(RTRIM(ITEMNMBR)) = 15 AND RTRIM(ITMCLSCD) LIKE 'PT[_]%';

-- Q5b · segunda marca (Extender CLASIFARTICULO, la de planeación)
SELECT b.Extender_Key_Values_1 sku, d.DATE1 fecha_aprobacion
FROM UNITA..EXT01100 b
JOIN UNITA..EXT01103 c ON c.Extender_Record_ID=b.Extender_Record_ID AND c.Field_ID=111 AND c.Total=2
LEFT JOIN UNITA..EXT01102 d ON d.Extender_Record_ID=b.Extender_Record_ID AND d.Field_ID=145
WHERE b.Extender_Window_ID='CLASIFARTICULO';

-- Q6 · nombres oficiales de familias
SELECT RTRIM(ITMCLSCD) clave, RTRIM(ITMCLSDC) nombre FROM UNITA.dbo.IV40400
WHERE ITMCLSCD LIKE 'PT[_]%' ORDER BY 1;
SELECT ITMCLSCD, FamiliaData FROM pvFamiliasData ORDER BY 1;

-- Q7 · robustez OVEROL (debe dar 0 filas)
SELECT LEFT(ITEMNMBR,13) modelo, RTRIM(ITMCLSCD) clase FROM UNITA..IV00101
WHERE (LEFT(ITEMNMBR,2)='OV' AND RTRIM(ITMCLSCD)<>'PT_OVEROL')
   OR (RTRIM(ITMCLSCD)='PT_OVEROL' AND LEFT(ITEMNMBR,2)<>'OV')
GROUP BY LEFT(ITEMNMBR,13), RTRIM(ITMCLSCD);
```

Atajo: añadir `ITEMTYPE AS tipo` a la consulta `tallas-por-modelo.csv` de
`scripts/exportar-del-erp.ps1:86-91` cerraría R5 en la próxima exportación sin consulta nueva.

#### Dudas para Diego

1. ¿La plataforma debe ocultar los descontinuados como el ERP (con casilla «Incluir descontinuados») o
   ofrecerlos solo si hay existencia? El ERP hace las dos cosas: modelo oculto por defecto, talla
   ofrecida si tiene existencia (`ProductosPedido.cs:177`). La plataforma no tiene existencias.
2. ¿Cuál marca manda: `ITEMTYPE = 2` (la del pedido) o el Extender `CLASIFARTICULO` campo 111 (la de
   planeación)? Pueden no coincidir.
3. PT_PIN y PT_BOLSAS los ofrece el pedido del ERP (`@Modulo=0`) pero no están en `NOMBRE_CLASE`. ¿Se dejan fuera a propósito?
4. ¿La lista de sucursales de la plataforma debe salir de `pvCatSucursal` (Q1) en lugar de los
   renglones de pedidos? Y ¿PRUEBAS debe aparecer en el selector de producción?
5. ¿El IVA fronterizo se recalcula desde `TaxSchid` (Q2) en vez de la lista a mano?
6. Seguridad: `spu_pvCatSucursal_Lkp` devuelve una contraseña constante en claro en cada fila
   (`PassOrig`). La plataforma no debe llamar a ese SP tal cual; conviene una vista sin esa columna.

---

### v41 · R6 (spu_ConsultaArticulo / precio por talla) y R7 (corte de manga)

Checkout NT-ventas SVN rev 3956. Solo lectura. Nada ejecutado contra SQL.
Formato: dato → fuente → estado.

Ojo de encoding: `spu_ConsultaArticulo.sql` es ASCII (no UTF-16); `spu_PedidoPartida_Sel.sql`
y `spu_Productos_Pedidos_Grd.sql` sí son UTF-16LE. Detectar por BOM `FF FE`.

---

#### R6 · spu_ConsultaArticulo

### Firma y granularidad

- Firma: `spu_ConsultaArticulo(@Articulo VarChar(20), @Sucursal VarChar(20))`. **No existe `@pSucursal`** ni otros parámetros → `BD/Stored Procedures/spu_ConsultaArticulo.sql:4-7` → VERIFICADO en código.
- Granularidad: SKU de 15 = modelo+color (13) + talla (2). Filtra `SUBSTRING(ITEMNMBR,1,13) = SUBSTRING(@Articulo,1,13)` y expone `SUBSTRING(ITEMNMBR,14,2) Talla` → `:42, :58` → VERIFICADO. Una llamada = un modelo×color×sucursal; filas = tallas. El color va dentro del SKU (pos. 11-12), no es columna.
- Almacenes por sucursal: `@Almacen = almacengp`, `@Transito = alm_transito`, `@Muestras = alm_muestras` de `pvcatsucursal` → `:16` → VERIFICADO.
- IVA por sucursal: `@IVAC = 1 + TXDTLPCT/100` desde `UNITA..TX00201` vía `pvcatsucursal.TaxSchid` → `:18-19` → VERIFICADO (confirma 16 %/8 % por sucursal; la tasa concreta por sucursal NO VERIFICADO: requiere SQL).

### Result sets (4)

1. Existencia por talla → `:42-59`, todo `QTYONHND - ATYALLOC` de `UNITA..IV00102` → VERIFICADO:
   - `ExiTienda` = almacén de la sucursal (`a.LOCNCODE = @Almacen`), **forzado a 0** si el SKU está en `#ValidaExi_1` (artículos de `iv10301` de una sucursal en `pvConteExist` = conteo físico en curso) → `:21-27, :43`.
   - `ExiAlmacen` = `LOCNCODE = 'ALM PT'` (literal) → `:44, :51`.
   - `Transito` (`@Transito`), `Muestras` (`@Muestras`) → `:48-49, :52-53`.
   - `Maximo = ORDRPNTQTY` (punto de reorden de la sucursal), `Tipo = ITEMTYPE`, `orden` de `pvTallasOrder`.
   - `Fecha`/`Programada` = producción planeada (`dbo.fncPlaneado`) → `:39-40, :45-46`.
   - Riesgo: son `INNER JOIN` a ALM PT, tránsito y muestras: un SKU sin renglón `IV00102` en alguno de esos tres **desaparece** de la consulta → `:51-53` → VERIFICADO en código; impacto real NO VERIFICADO: requiere SQL.
   - No hay clamp a 0: puede devolver negativos (a diferencia de spu_PedidoPartida_Sel).
2. Precio por talla × lista → `:61-79` → VERIFICADO:
   - Fuente `UNITA..IV00108` (`PRCLEVEL`, `UOMPRICE`), agrupado por talla × lista con `MAX(UOMPRICE) * @IVAC` → **precio con IVA**.
   - **No filtra `UOFM`, `CURNCYID` ni `TOQTY`**: si hay varios renglones por lista toma el MAX → `:73` → VERIFICADO; si existen varios UOFM en datos reales → NO VERIFICADO: requiere SQL.
   - Listas de calzado se renombran: `MENUD CALZ→MENUDEO`, `MAYOR CALZ→MAYOREO`, `DISTR CALZ→DISTRIBUID`, `MEDMA CALZ→MED MAYORE` → `:72`.
   - Excluye `MAYOREO PL` siempre; solo listas presentes en `pvOrdenLista` (INNER JOIN), ordenadas por `pvOrdenLista.Orden` → `:75, :77`.
   - Sucursal `OUTLET`: precio fijo **65** para toda talla/lista (la fórmula 60 % off quedó comentada) y solo listas no mayoristas → `:61-70`.
   - Respuesta a «¿qué lista corresponde a cada talla?»: ninguna; cada talla trae **todas** las listas. El precio sale de IV00108 por `ITEMNMBR` de 15 (o sea, por talla) × `PRCLEVEL`. No hay "tramos": el ERP guarda un precio por SKU-talla.
3. `ITEMDESC` del artículo → `:82`.
4. Detalle de OPs planeadas (`fncPlaneadoDetallado`) → `:84-86`.

### ¿Lo usa el pedido? — NO

- El editor de pedidos **no llama a spu_ConsultaArticulo**. Carga tallas, existencia y precios con `spu_PedidoPartida_Sel` → `Unitam.Repositories/Pedidos/ProductosPedido.cs:35-45` → VERIFICADO.
- spu_ConsultaArticulo lo usan pantallas de consulta: `UscConsultaArticulo` (y la abre `Facturas/UscVentaMostrador.cs:123`), `Precios`, `ExistenciaxSuc`, `Validaciones`, `PedidosxCompletar`, `CatProductoHilos`. `UscSelectorProducto.cs:459` solo usa el repo `Articulos.ConsultaArticulo` para `GdaArtPlaneacion` (venta perdida) → VERIFICADO.
- **Hueco del checkout**: `Unitam.Core/Articulos` y `Unitam.Repositories/Articulos` **no están en rev 3956**; tampoco `Core/SelectorProductos`. El mapeo C# → spu_ConsultaArticulo no se puede citar → NO VERIFICADO (falta código, no SQL).

### Lo que de verdad usa el pedido: spu_PedidoPartida_Sel

Firma `(@pCve_Sucursal, @pITEMNMBR, @pFechaGen, @pFechaVigencia, @pPedido)` → `spu_PedidoPartida_Sel.sql:6-13` → VERIFICADO. 4 tablas + 1:

- T1 producto (clasificación, color, género, `Id_TipoPrenda` de `pvuTiposPrendaDetalle`) → `:71-79`.
- T2 precios: `lpListaDePrecio = PRCLEVEL`, `lpSKU` (15), `lpPrecio = UOMPRICE` **sin IVA**, `Porc` (desc. prendas dañadas, solo `DISTRIBUID`, `pvDescPrendasD`), `PrecioMayor` (lista default = la de UOMPRICE más alto), `IvaSuc` → `:81-96`. Solo `UOMPRICE > 0`. `PLATINO` y `FLDISTRIBU` **solo** si la sucursal está en `pvListaPrecioPla` → `:94-95`. **Respetar precio**: si la fecha de vigencia ≠ elaboración y hay campaña en `PVRESPPRECIOS`, los precios salen de `pvRespPreciosDet` (congelados) → `:26-31, :97-112`. No filtra UOFM.
- El C# toma el precio por `lista AND lpSKU` (SKU con talla), `rows[0]`; con IVA = `precio*IvaSuc + precio` → `ProductosPedido.cs:197-238`. Lista por defecto = `PrecioMayor` o la 1.ª → `:126-136`.
- T3 inventario por talla: `Almacen` (ALM PT), `Tienda` (almacén de sucursal; **0 si la sucursal no está en `Spu_SucursalLib`**, 0 si en conteo `pvConteExist`), `Transito`, `Maximo`, `Peso`, `Traspasos` del pedido, `Clase` (`pvValidaExiClase`), `Alma` (blusa/camisa Vestir-Ejec/Casual sin mezclilla). Todo con clamp `<=0 → 0` → `:127-167`. Descontinuadas sin existencia se ocultan → `ProductosPedido.cs:177-181`.
- T4 OPs planeadas → `:171-173`; T5 `@respetarprecio`.

### Contra la plataforma

| Tema                          | ERP                                                                        | Plataforma                                                         | Estado                                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Precio                        | por SKU-15 (talla) × PRCLEVEL, sin IVA en pedido                           | `precios.ts`: tramos por talla desde `ListadePrecios OFICIAL.xlsx` | Equivalente si el Excel = IV00108; los "tramos" son compresión nuestra. Igualdad NO VERIFICADO: requiere SQL |
| Nombres de lista              | `DISTRIBUID`, `MED MAYORE`, `FLDISTRIBU`, `PLATINO`, `MAYOREO PL`, `*CALZ` | `DISTRIBUIDOR`, `MEDIO MAYOREO`, `FL DISTRIBUIDOR`…                | Hay que mapear a PRCLEVEL (15 chars truncados) al hablar con el NT                                           |
| PLATINO/FL DISTRIBUIDOR       | solo sucursales en `pvListaPrecioPla`                                      | ofrecidas sin filtro (no verificado en pantalla)                   | Regla nueva a modelar                                                                                        |
| Respetar precio (campañas)    | `PVRESPPRECIOS`/`pvRespPreciosDet`                                         | no modelado                                                        | Hueco                                                                                                        |
| Tienda solo en sucursal libre | `Spu_SucursalLib` en el SP                                                 | `existencia.ts` `sucursalEsLibre` → null                           | Ya modelado; el SP lo confirma                                                                               |
| Conteo físico anula tienda    | `pvConteExist`                                                             | no modelado                                                        | Regla nueva                                                                                                  |
| Existencia                    | disponible = QTYONHND − ATYALLOC                                           | `contrato-existencia.md` ya lo dice                                | Coincide                                                                                                     |

---

#### R7 · Corte de manga

### No hay tabla 0/1 por modelo en el código

- `PermiteMC` (0/1/2) **no es columna**: es un `CASE` calculado en `spu_Productos_Pedidos_Grd.sql:24-30`, solo en `@Modulo = 0` (el que usa el pedido: `EditorPedido.cs:660`). Llave = **SKU de 13 (modelo+color)**, agrupado además por SKU-10. → VERIFICADO. Ya está en `src/lib/erp/corte-de-manga.ts`.
  - 2 = `PT_BLUSA` con `%LINEA%ORO%` en descripción.
  - 0 = `PT_CAMISA/PT_BLUSA` `%FORT LAUDER%`; `PT_RESTAUR` `%FILIPINA%`; clases `PT_CHAMARR, PT_PLAYERA, PT_GORRA, PT_PANTALN, PT_PIN, PT_CONCEPT, PT_CALZADO, PT_ACCESOR, PT_BOLSAS`; 4 SKU-13 fijos; y **SKU-10 presente en `pvuTiposPrendaDetalle` con `Id_TipoPrenda IN (98,99)`**.
  - ELSE 1.
- La única parte **de datos** (mantenible sin tocar el SP) es `pvuTiposPrendaDetalle(SKU [10], Id_TipoPrenda)` con tipos 98/99 → `:29`. Qué son 98/99 (nombre en `pvuTiposPrenda.Descripcion`) → NO VERIFICADO: requiere SQL.
- Si en SQL Server existe hoy una tabla con 0/1 (la que Diego menciona), **no está en este checkout**: búsqueda de `manga|PermiteMC|CorteManga|auxiliar_sucursal|OVEROL` en los 1611 SP + 226 scripts de `BD/Tables` no la encuentra. El SP es de 04/09/2025; la versión productiva puede diferir → NO VERIFICADO: requiere SQL.

### Bandera por SUCURSAL (nueva para la plataforma)

- `pvcatsucursal.auxiliar_sucursal` (int) con lógica **invertida**: `CorteManga = 1` cuando `auxiliar_sucursal = 0` → `spu_ConfigMCSucursal_Grd.sql:9`; `_Upd` invierte el bit, escribe y deja historial en `pvuHistConfigMCSucursal(CveSucursal, auxiliar_sucursal, Usuario, Fecha)` → `spu_ConfigMCSucursal_Upd.sql:12-14` → VERIFICADO. Solo lista sucursales `SuperFast = 1 AND Timbrar <> 0`. Pantalla: `Unitam.UI/ImpresionPedidos/UscConfigMCSucursal.cs`.
- Efecto: en impresión, pedido con 1-49 nombres y `auxiliar_sucursal = 0` → va como **arreglo** (`ImpresionPedidosRepository.cs:188-191`); `Usp_ObtienePedidosMcImp.sql:160` borra los de `mc<50 AND auxiliar_sucursal=1`; `spArreglosProd.sql:56,63` cuenta "CORTE MANGAS" solo de sucursales con `auxiliar_sucursal = 0`. Semántica de negocio exacta (¿quién corta, taller o sucursal?) → NO VERIFICADO: requiere Diego.
- No afecta si se _puede_ pedir el corte; afecta a dónde se produce.

### Cómo lo usa la UI del pedido → VERIFICADO

- Segundo filtro en C#: `AceptaMangaCorta` = clase ∈ `PT_CAMISA, PT_BLUSA, PT_OVEROL, PT_BATA, PT_HOSPITA, PT_RESTAUR` → `PedidoItem.cs:618-624`.
- Al agregar partida con "todo manga corta" activo: `PermiteMC == 1` → corta; `== 2` → MessageBox «En este producto, los cortes de manga no quedan bien y no se hará un seguimiento si se hace una solicitud de rechazo…»; si acepta, `PermiteMC = 1` en memoria → `EditorPedido.cs:1518-1556`.
- Grid avanzado: la celda Manga Corta no se edita si `PermiteMC != 1` → `UscGridPedidosAdv.cs:407, 517`.
- Persistencia: cabecera `@pMangaCorta char(1)` 'S'/'N' (`spu_Pedidos_Ins_Upd.sql:31, :1029` → `mc`); por nombre/partida `#PartidasNombres.MangaCorta` → `mc` (`:1273-1300`); bordado sin nombre con MC genera un nombre fijo **"MANGA CORTA"** (`EditorPedido.cs:2150-2193`).
- Tope, no cargo: `ValidarArreglos()` suma `MCMangas` por SKU-13 y, si pasa `tope = TopeSF("A")` (`CargarPedidoRepository.ObtenerLogosSF`), marca `CodEspecial = "<SKU13> por corte de mangas"` y el pedido no pasa: «El código …, debe solicitar código especial para producción a Planeación». Excluye SKU-10 `PLCSCR0A37` y `PLCCRMLA37` → `EditorPedido.cs:3251-3298`, `UscPedidosEdit.cs:2000` → VERIFICADO. Coincide con `corte-de-manga.ts` (no se cobra). Valor del tope → NO VERIFICADO: requiere SQL.
- Peso de envío: prenda con MC pesa `Peso`; sin MC `Peso*1.6` → `PedidoItem.cs:313-346`.

### OBEROL

- No hay "OBEROL" en el código; la clase es **`PT_OVEROL`** → VERIFICADO.
- `PT_OVEROL` no está en las exclusiones del CASE → `PermiteMC = 1` (salvo `pvuTiposPrendaDetalle` 98/99) y **sí** está en `AceptaMangaCorta` → el overol **acepta corte de manga** → VERIFICADO en código.
- `PT_OVEROL` también: admite bordado con aplicación (`spu_RegionesPrendaPosic_Sel.sql:49`) y en facturación cuenta como `PT_CALZADO` para la regla de flete (`spu_GenerarFactPed.sql:191`: subtotal ≤ 15 000 **o** lleva overol/calzado).
- Rutas de producción `OVEROL`, `OVEROL 2`, `OVEROL 3` son locales (`spu_RutasLocalesYMaquiladoras_Lkp.sql:33`).

---

#### Consultas SQL de solo lectura para verificar

```sql
-- R7.1 ¿Existe una tabla 0/1 de corte de manga en producción?
SELECT t.name tabla, c.name columna, ty.name tipo
FROM sys.columns c JOIN sys.tables t ON t.object_id=c.object_id JOIN sys.types ty ON ty.user_type_id=c.user_type_id
WHERE c.name LIKE '%manga%' OR c.name LIKE '%corte%' OR c.name LIKE '%MC' OR c.name LIKE '%PermiteMC%' OR t.name LIKE '%manga%';

-- R7.2 ¿El SP productivo es igual al del checkout?
SELECT OBJECT_DEFINITION(OBJECT_ID('dbo.spu_Productos_Pedidos_Grd'));
SELECT name FROM sys.procedures WHERE OBJECT_DEFINITION(object_id) LIKE '%PermiteMC%' OR OBJECT_DEFINITION(object_id) LIKE '%CorteManga%';

-- R7.3 Qué son los tipos 98/99 y cuántos SKU-10 caen ahí
SELECT Id_TipoPrenda, Descripcion, Id_Clase, Grupo, Estatus FROM pvuTiposPrenda WHERE Id_TipoPrenda IN (98,99);
SELECT Id_TipoPrenda, COUNT(*) FROM pvuTiposPrendaDetalle WHERE Id_TipoPrenda IN (98,99) GROUP BY Id_TipoPrenda;

-- R7.4 Bandera por sucursal
SELECT cve_sucursal, auxiliar_sucursal, SuperFast, Timbrar FROM pvcatsucursal ORDER BY cve_sucursal;
SELECT TOP 50 * FROM pvuHistConfigMCSucursal ORDER BY Fecha DESC;

-- R7.5 Overoles y su PermiteMC efectivo
EXEC spu_Productos_Pedidos_Grd 0;  -- filtrar Clasificacion='PT_OVEROL' en el resultado

-- R6.1 ¿Hay más de un UOFM/moneda por SKU×lista en IV00108?
SELECT ITEMNMBR, PRCLEVEL, COUNT(*) n FROM UNITA..IV00108
GROUP BY ITEMNMBR, PRCLEVEL HAVING COUNT(*) > 1;
SELECT DISTINCT UOFM, CURNCYID FROM UNITA..IV00108;

-- R6.2 Catálogo real de listas y su orden
SELECT * FROM pvOrdenLista ORDER BY Orden;
SELECT DISTINCT PRCLEVEL FROM UNITA..IV00108;
SELECT * FROM pvListaPrecioPla;   -- sucursales con PLATINO / FLDISTRIBU

-- R6.3 Comparar un modelo contra precios.ts (sin IVA)
EXEC spu_PedidoPartida_Sel '<SUCURSAL>', '<SKU13>';
EXEC spu_ConsultaArticulo '<SKU13>', '<SUCURSAL>';

-- R6.4 IVA por sucursal
SELECT a.cve_sucursal, b.TXDTLPCT FROM pvcatsucursal a JOIN UNITA..TX00201 b ON b.TAXDTLID = a.TaxSchid;

-- R7.6 Tope de arreglos SuperFast (ver ObtenerLogosSF: buscar el SP que usa)
SELECT name FROM sys.procedures WHERE name LIKE '%LogosSF%' OR name LIKE '%TopeSF%';

-- R6.5 Campañas de respetar precio vigentes
SELECT * FROM PVRESPPRECIOS WHERE FechaFin >= DATEADD(month,-3,GETDATE());
```

#### Dudas para Diego

1. ¿Cuál es la "tabla 0/1 de corte de manga" que mencionas? En el código rev 3956 el 0/1/2 es un CASE en `spu_Productos_Pedidos_Grd`, y lo único que vive en tabla es `pvuTiposPrendaDetalle` tipos 98/99. ¿Se creó después en el servidor?
2. `pvcatsucursal.auxiliar_sucursal`: con `CorteManga = 1` (auxiliar 0), ¿el corte lo hace el taller central como arreglo, o la sucursal? ¿La plataforma debe mostrar algo distinto según sucursal?
3. Pasado un tope de piezas con manga corta por modelo (`TopeSF("A")`), el ERP exige pedir «código especial» a Planeación (`EditorPedido.cs:3290`). ¿Cuál es ese tope hoy y la plataforma debe frenar igual? ¿El corte se cobra al cliente en algún caso? (el ERP no lo cobra; la plataforma lo muestra como DEMO).
4. Para el overol (`PT_OVEROL`): el código lo deja cortar. ¿Es correcto en la práctica o hay overoles que no se deben cortar (p. ej. tipos 98/99)?
5. ¿PLATINO y FL DISTRIBUIDOR deben ocultarse en sucursales fuera de `pvListaPrecioPla` también en la plataforma?
6. ¿Las campañas de "respetar precio" (`PVRESPPRECIOS`) siguen en uso? Afectan el precio de pedidos con vigencia distinta a la fecha de elaboración.
7. ¿Nos pueden pasar `Unitam.Core/Articulos`, `Unitam.Repositories/Articulos` y `Unitam.Core/SelectorProductos`? No están en el checkout rev 3956.

---

### v42 · R10 Tipos de prenda, vistas y posiciones del bordado (2026-10-05)

Tres SP que pidió Diego. **Leídos EN VIVO** (VPN, credencial de sesión): firma de
`sys.parameters`, definición revisada por la guarda de solo lectura (`bridge/guarda.ts`:
no escriben) y ejecutados con los ejemplos de Diego. En la lista blanca de `bridge/sql.ts`.

| SP                                | Firma (sys.parameters)                                                                                                                                           | Columnas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | En vivo (ejemplo)                                                                                                | Endpoint                                                  |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `Spu_Tipos_Productos_Pedidos_Grd` | sin parámetros: **devuelve todo, se filtra después**                                                                                                             | `Id_TipoPrenda` int, `Descripcion`, `Id_Clase`, `SKU` (SKU padre de 10)                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 799 filas, 117 tipos distintos. `CACSMC0A22` → 13 «Casual» `PT_CAMISA`                                           | `GET /erp/tipos-prenda`, `GET /erp/tipo-prenda/:sku`      |
| `Spu_VistasClase_Lkp`             | `@pClase varchar(50)`, `@pIdTipoPrenda int`, `@pGirado int`, `@pBordado3D int`                                                                                   | `Id_VistaTipoPrenda`, `Id_Clase`, `Descripcion`, `NombreArchivoVista`, `Id_TipoPrenda`                                                                                                                                                                                                                                                                                                                                                                                                                                           | `PT_CAMISA,13,0,0` → 2 filas: 24 «Vista Frente» `vista_frente_camisa`, 25 «Vista Espalda» `vista_espalda_camisa` | `GET /erp/vistas`                                         |
| `Spu_RegionesPrendaPosic_Sel`     | `@pVista_Nombre varchar(50)`, `@pClase varchar(50)`, `@pIdTipoPrenda int`, `@pTipoMediano int`, `@pIdTipoLogo int`, **`@pGirado varchar(1)`**, `@pBordado3D int` | rs0 regiones: `Id_Region`, `Id_Clase`, `PoscTop`, `PoscLeft` (px en la imagen de la vista), `NombreRegion` · rs1 posiciones: `Id_PosicionPrenda`, `Lin`, `SubLin`, `ClavePosic`, `descr`, `Id_Region`, `Id_Clase`, `Id_TipoPrenda`, `TipoPrenda`, `EnListado` (null\|int), `Girado` (null\|bit) · rs2 medidas: `Id_TipoPrenda`, `Id_Clase`, `ClavePosic`, `Lin`, `SubLin`, `C_Diametro`, `V_Diametro` (null\|str), `Estatus`, `Girado` (bit), `Talla`, `Ancho`, `Alto`, `Diametro` (cm; rectángulo **o** diámetro, lo otro null) | `vista_frente_camisa, PT_CAMISA, 13, 0, 6, '2', 2` → 12 / 156 / 13 632 filas; 150 claves de posición             | `GET /erp/posiciones` → `{regiones, posiciones, medidas}` |

Hallazgos:

- **SKU padre repetido**: `PLCGTPMA44` aparece dos veces en `Spu_Tipos_Productos_Pedidos_Grd`
  (7 «Polo Caballero» y 5 «Polo Dama»). `/erp/tipo-prenda/:sku` devuelve el primero y declara
  los demás en `otrasCoincidencias`; no se elige en silencio. Duda para Diego/Matías: cómo
  desempata el ERP.
- El ejecutor (`EjecutorSql.ejecutar`) ya devolvía **todos** los result sets
  (`r.recordsets`); el adaptador reconoce cada tabla por una columna propia
  (`NombreRegion`, `Id_PosicionPrenda`, `Talla`), no por su orden.
- `descr` de posiciones trae espacios a la derecha: el bridge hace trim.

**PROVISIONAL — confirmar con Matías**: qué significan `@pGirado`, `@pBordado3D`,
`@pTipoMediano` y `@pIdTipoLogo` y cuándo cambian. Mientras, los defaults son los del ejemplo
de Diego y viven en `src/lib/erp/hardcodes.ts` (`VISTAS_*_POR_OMISION`,
`POSICIONES_*_POR_OMISION`): vistas `girado=0`, `bordado3d=0`; posiciones `tipoMediano=0`,
`idTipoLogo=6`, `girado='2'`, `bordado3d=2`.

### v42 · R11 «Las 5 más usadas» por región: es la marca `EnListado`, no un TOP 5 (2026-10-05)

**No existe un SP ni una consulta que calcule un TOP 5 por uso.** Se buscó en el checkout
(`NT-ventas`, C# y `BD/`: `TOP 5`, `Take(5)`, `usos`, `mas usad`, `DECLARE @ClavePosic/@posc`)
y en las definiciones vivas de `sys.sql_modules` (TOP 5 / TOP(5) / usos + posiciones; procs con
`Posic`/`Region` en el nombre): cero coincidencias. Lo que el NT llama «5» es otra cosa:

- **El tope de 5**: `Unitam.UI/Posiciones/UscPosicionesEdit.cs:72` fija
  `bo.NumPosicionesPrincipales = 5`; `:1165-1175` (`ValidaPosicionesPrincipales`) cancela la
  casilla con «Solo puede marcar 5 posiciones como principales.» La lista que se cuenta es la de
  una región (`PosicionEditRepository.cs:126-161`, `spu_PosicionesPorRegion_Sel` con
  `@pIdGrupo`, `@pIdTipoPrenda`, `@pIdRegion`; columna `Principal = CAST(EnListado AS BIT)`).
- **Quién las marca**: a mano, en la pantalla de alta de posiciones (la de «agregar
  posiciones»: botón Nuevo, `UscPosicionesEdit.cs:62-63`). `uiBarBtnMarcaPrincipal`
  (`:1121-1160`) → `PosicionEditEditor.MarcarPosicionesPrincipal` (`PosicionEditEditor.cs:372-375`)
  → `PosicionEditRepository.GuardarPosicionesPrincipales` (`:304-319`) →
  `spu_PosicionesPrincipales_Upd` (escribe `pvuPosicionPrenda.EnListado`; **escritura, no entra
  al bridge**). El alta misma es `spu_GuardaPosicion` (`@pClavePosc`, `@pIdLinea`,
  `@pIdSubLinea`…: clave de posición, línea y sublínea), también escritura.
- **Dónde llega a ventas**: `spu_RegionesPrendaPosic_Sel` ya devuelve `EnListado` en rs1
  (`ManualMedidasRepository.cs:82`), y `UscImagenPrendaPosicion.cs:236/333/349/368/442` lo copia
  a cada `TileMenuItem` del punto de la región. **Eslabón sin verificar**: el control
  `UI.Controls.Prenda.Tile/TileMenuItem` no está en el checkout (no hay fuente), así que no se
  pudo leer cómo usa `EnListado` al pintar el menú. Confirmar con Matías.

**Cálculo equivalente, sin SQL nuevo**: de `GET /erp/posiciones`, por `idRegion`, quedarse con
`enListado` verdadero y deduplicar por `lin + subLin + clave` (el ERP repite la misma clave con
dos `Id_PosicionPrenda`: 0801WJ = 493 y 511 en la manga izquierda). Una región sin ninguna
marcada (cuellos, puños, bajo de bolsa, inferior derecho) no tiene «principales»: qué mostrar
ahí es decisión de Diego, no del ERP. Es el orden por uso real lo que **no** está en el ERP;
`num_usos` de `catalogo_posiciones.csv` sigue siendo la única cifra de uso (y escalonada).

En vivo, `vista_frente_camisa, PT_CAMISA, 13, 0, 6, '2', 2` (156 posiciones, 39 con
`EnListado=1`, el resto null), principales por región:

| Región                                                               |       Total | Principales (lin+sublin+clave)                  |
| -------------------------------------------------------------------- | ----------: | ----------------------------------------------- |
| 61 Manga Izquierda                                                   |          19 | 0801WJ (×2 ids), 08011M, 08011N, 0803P3, 0803P4 |
| 62 Manga Derecha                                                     |          19 | 0803P5, 0801YZ, 08015M, 08015N, 0803P6          |
| 78 Arriba de la Bolsa Izquierdo                                      |          24 | 0801TA, 0803O0, 0803O1, 08011K, 08011L          |
| 79 Arriba de la Bolsa Derecho                                        |          20 | 0801MF, 08039D, 0803O3, 0803O2                  |
| 82 Bolsa Izquierdo                                                   |           9 | 0803Q3, 0803Q4, 08033N, 0801D6                  |
| 83 Bolsa Derecho                                                     |           8 | 0803MB, 0803BF, 0801NA, 0803DI, 0801W3          |
| 73/74 Cuello, 80/81 Puño, 84 Bajo de la Bolsa Izq., 86 Inferior Der. | 3/3/6/8/2/4 | ninguna                                         |

### v42 · R12 ¿Cadena de conexión por sucursal desde `spu_pvCatSucursal_Lkp`? → NO (2026-10-05)

Se pidió revisar si el NT arma, con lo que devuelve `spu_pvCatSucursal_Lkp`, la cadena de
conexión de cada sucursal (servidor/instancia/base/usuario/`PassOrig`) y consulta ahí.
**Leído del código y verificado en vivo: el NT no lo hace.**

| Eslabón                    | Qué dice                                                                                                                                                                                   | Dónde                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Definición del SP          | `select cve_sucursal, sucursal, '…' PassOrig from pvCatSucursal`: `PassOrig` es un **literal fijo**, igual en todas las filas                                                              | `BD/Stored Procedures/spu_pvCatSucursal_Lkp.sql:9-13`                                                                                          |
| Repositorio                | Lee solo `cve_sucursal`, `sucursal`, `PassOrig`; ni servidor, ni instancia, ni base, ni usuario                                                                                            | `Unitam.Repositories/Sucursales/SucursalesComboRepository.cs:17-27`                                                                            |
| Conexión                   | Hereda de `UNITAMDatabaseRepository` (librería externa `Framework.Data.Db`, fuera del checkout): **una sola** conexión, la central                                                         | `SucursalesComboRepository.cs:12`                                                                                                              |
| DTO                        | `ComboSucursal.PassOrig` es un `string` suelto; sin campos de conexión                                                                                                                     | `Unitam.Core/Sucursales/DTO/ComboSucursal.cs:9-18`                                                                                             |
| Uso real de `PassOrig` (1) | Se copia al editor del pedido al cargar la sucursal                                                                                                                                        | `Unitam.Core/Pedidos/Models/EditorPedido.cs:677-678`                                                                                           |
| Uso real de `PassOrig` (2) | Se compara con lo que teclea la colaboradora en `uitxPassword`: si coincide, el pedido **se guarda sin partida de paquetería** (autorización de flete)                                     | `EditorPedido.cs:2556-2561`; `Unitam.UI/Pedidos/UscPedidosEdit.cs:1559`; `Unitam.Core/Pedidos/Models/ValidarPaqueteria.cs:47,59,69,79,124,141` |
| Otras conexiones del NT    | `Unitam.Utils/ColorDetector/DalColor.cs:18` (cadena fija a la central, catálogo de hilos) y `OPENQUERY` al servidor del WMS en SP de surtido; ningún SP del pedido usa nombres de 4 partes | `BD/Stored Procedures/*.sql`                                                                                                                   |

**En vivo (2026-10-05, VPN, solo lectura, SP de la lista blanca):** 1 result set, 111 filas,
columnas exactamente `cve_sucursal`, `sucursal`, `PassOrig`. NORTE → `TAM NORTE`; PRUEBAS →
`PRUEBAS`. `PassOrig` tiene **1 valor distinto** en las 111 filas (el literal del `.sql`); no
se imprime en reportes ni logs. **No hay servidor, instancia ni base por sucursal**, así que
no existe una instancia de NORTE a la cual probar el puerto. La central (SERVERDB, TCP 1433)
sí responde desde la PC de desarrollo.

**Consultas del pedido que irían a la sucursal: ninguna.** Clientes (`spu_pvuClientes_*`),
productos (`spu_Productos_Pedidos_Grd`), existencias y precio (`spu_ConsultaArticulo`,
`spu_PedidoPartida_Sel`), posiciones (`Spu_RegionesPrendaPosic_Sel`) y el guardado van todos
contra la base `UNITAM` central; la sucursal viaja como **parámetro** (`@pSucursal`,
`@Sucursal`, `@pCve_Sucursal`), no como conexión.

**Decisión:** no se implementa pool por sucursal ni `ERP_BRIDGE_POR_SUCURSAL` /
`ERP_BRIDGE_SUCURSAL`: replicaría algo que el NT no hace. Sí se endureció el bridge: al leer
`PassOrig` la registra en memoria (`registrarSecreto`, `bridge/config.ts`), `sanearMensaje`
la tacha de cualquier error y las respuestas 500/502 del servicio pasan por `sanearMensaje`.
Pruebas en `evals/datos/reglas-bridge-erp.ts`.

**Hueco declarado:** `Framework.Data.Db` / `UNITAMDatabaseRepository` y el `.config` de la
aplicación no vienen en el checkout. Si esa librería cambiara de base según la sucursal, se
vería ahí; todo lo que sí está apunta a una sola conexión central.

## R11-bis · «Las 5 más usadas» = el grid de «agregar posiciones» (corrige R11)

Diego (2026-10-05): las 5 de «+posiciones» salen del SQL de «agregar posiciones», con clave de posición, línea y
sublínea. Es `spu_Posiciones_Grd @pGrupos XML` (en la base; no estaba en el checkout `BD/`): su result set 0 lista el
catálogo de posiciones de la clase (`pvcatloxlin`: posc, cve_linea, cve_sublinea, descr) con
`Agregado = COUNT(*) FROM pvuPosicionPrenda WHERE ClavePosic = posc AND Lin = linea AND SubLin = sublinea` — en
cuántas prendas está dada de alta esa posición. Solo lectura (sólo escribe `#Grupos`; guarda OK).
Bridge: `GET /erp/posiciones-agregadas?clase=PT_CAMISA` (el XML lo arma el bridge con una clase validada `PT_*`).
Plataforma: `porMasUsadas` en `src/lib/erp/posiciones-del-erp.ts` ordena las posiciones de cada región (de
`Spu_RegionesPrendaPosic_Sel`) por `Agregado` desc; empates: `EnListado`, luego el orden del ERP; se enseñan 5.
R11 (la marca `EnListado` como «las 5») queda sólo como desempate. En vivo, camisa 13, vista frente: Manga derecha
0803P5 (17), 08015M (9), 08015N (9), 0803P6 (9), 0801YZ (8); Cuello izquierdo 0803Q1 (12), 08078T (11), 08038P (9).

#### R13 · Historial de compras del cliente (v45, 2026-10-06) — leído en vivo

| SP | Firma (sys.parameters) | Lo que usa el bridge | Guarda |
| --- | --- | --- | --- |
| `Spu_Pedidos_Lkp` | `@TextoBusqueda varchar(30)` (NULL = todos), `@Cliente varchar(20)`, `@Usuario varchar(20)` | `ID` (serie 2 + folio 15), `Fecha`, `Total`. Trae `RFC` y `Cliente`: NO se copian. Filtra por las sucursales del usuario (`pvcatusu_suc`). NT: `BuscadorPedidosRepository.cs:17-20` | solo lectura (escribe sólo `#tmpPedidos`) |
| `spu_pvCatSucursal_Usuario_Lkp` | `@pCve_Usuario varchar(15)` | `serie` → `cve_sucursal` (`pvcatsucfolio` tipo 'P'); 105 filas para `JBARRIOS` | solo lectura |
| `spu_Pedidos_Sel` | `@pCve_Sucursal varchar(15)`, `@pSerie varchar(2)`, `@pFolio varchar(15)` | 13 result sets; usa rs0 (status, Estatus, total, fechagen), rs1 `pvPedNombre`, rs2 `pvPedMod`, rs3 `pvPedNomMod` (`kit` = num_part de la partida), rs4 `pvPedKitLog` (logo, cve_posic, cve_linea, cve_sublinea, cve_logotipo, ValidarNombres). rs0 trae RFC, dirección y correos: NO se copian. NT: `Unitam.DataEntities/Pedidos/Spu_Pedidos_Sel.cs` | solo lectura; llama a `spu_PesoComplemento` (también pasa) |

Medido en vivo: Lkp ≈ 0.45 s, Sel ≈ 0.15-0.7 s. `spu_ConsultaPedido` NO sirve: ejecuta
`spActualizaAsig` (escribe).
