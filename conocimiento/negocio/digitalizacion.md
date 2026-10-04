# Cobro de digitalización — hallazgos (v40, 2026-10-04)

Investigación hecha sobre el **código del ERP** (`C:\Users\SISTEMAS 11\Documents\NT-ventas`: SPs de
`BD/Stored Procedures/` y UI de pedidos y logotipos), la **Lista de Precios OFICIAL** y lo que Diego dictó.
La base SQL (172.16.0.12) estaba cerrada ese día: **nada aquí se leyó de tablas**. Lo que solo las tablas
pueden contestar está en §5.

Las reglas que la plataforma APLICA viven como datos en
`datos-reales/negocio/reglas-digitalizacion.json`; el motor es `src/lib/digitalizacion.ts`; las pruebas,
`evals/datos/reglas-digitalizacion-v40.ts`.

## 1. Reglas — regla → fuente → estado

| # | Regla | Fuente | Estado |
|---|---|---|---|
| 1 | La digitalización es una partida de servicio (`PT_CONCEPT`) con SKU que empieza con `DIGIT`; hay 4: `DIGITALIZACION`, `DIGITALIZAPREFE` (logo duplicado), `DIGITALIZAFOTST` (fotobotón `LGF*`), `DIGITALIZAC3DST` (gorra 3D `LG020A`) | `Unitam.UI/Pedidos/UscServicioEdit.cs:63,227,334-352`; `Spu_solLogObtieneLogos.sql:16` | VERIFICADO en código |
| 2 | **Unidad de cobro = la clave del logotipo** (`cve_logo`). El pedido exige `count(distinct logo)` = digitalizaciones cobradas | `spu_Pedidos_Ins_Upd.sql:422,437-439`; `pvpeddigit` `:1411-1417` | VERIFICADO en código |
| 3 | La técnica y el tamaño son **atributos de la clave**: otra técnica u otro tamaño es otra clave, y por lo tanto otra digitalización | `Spu_SolLogInsertaNvoLog.sql:68`; `Spu_SolLogActualizaSoliNueva.sql:46,57-59` | VERIFICADO en código (inferido del modelo de datos) |
| 4 | **H1** Cambiar la técnica de un logotipo es digitalización nueva | Diego (prompt v40) + regla 3; `reglas-de-pedido.md:67` (R48) | VERIFICADO (negocio) |
| 5 | **H2** Bordado → estampado es digitalización nueva, con el artículo de impreso | Diego (prompt v40); Lista OFICIAL `LG013A` | VERIFICADO (negocio + datos) |
| 6 | El mismo logotipo en otro tamaño es otra digitalización | `conocimiento/negocio/pendientes.md:23` (Diego, 2026-09-29) + regla 3 | VERIFICADO (negocio) |
| 7 | Logo nuevo (arte del cliente) se cobra; el buscador de digitalización solo ofrece logos nuevos y **no cobrados** | `Spu_solLogObtieneLogos.sql:21` | VERIFICADO en código |
| 8 | Una vez por pedido: 5 prendas con el mismo logo, técnica y tamaño = 1 digitalización | regla 2 | VERIFICADO en código |
| 9 | Un logo ya cobrado no se vuelve a cobrar: `cobrado='S'` se marca al facturar/asignar el pedido, no al guardarlo | `spu_GenerarFactPed.sql:642-644`; `Spu_AsignarPedido.sql:37-39` | VERIFICADO en código |
| 10 | Una recodificación (letra A–Z) copia técnica y tamaño y **nunca** aparece como cobrable | `Spu_SolLogGeneraRecodificacion.sql:55,79-104` + regla 7 | VERIFICADO en código |
| 11 | El precio es fijo por SKU × lista (`IV00108`) + recargo SuperFast; no depende de puntadas, tamaño ni técnica | `spu_Productos_ListaPrecios_Lkp.sql:35-50` | VERIFICADO en código (montos de los `DIGIT*` NO en el repo) |
| 12 | Montos en la Lista OFICIAL: `LG012A` «DIGITALIZACIÒN LOGOTIPO BORDADO» y `LG013A` «…IMPRESO», $137.93 sin IVA en las 4 listas ($160.00 con 16 %) | `src/lib/precios.ts:4580-4612` | VERIFICADO en datos |
| 13 | Descuento manual del 50 % a la 2.ª digitalización en adelante del mismo pedido (botón) | `EditorPedido.cs:2632`; `UscPedidosEdit.cs:2291-2297` | VERIFICADO en código — **no se aplica en la plataforma** (es discrecional; ver §5) |
| 14 | Cambio de colores o puntadas: **no hay regla de cobro** en el ERP | sin regla; los hilos se editan en el mismo logo o por recodificación | VERIFICADO (ausencia) |
| 15 | La clave de logotipo la asigna el NT al dar de alta la solicitud: serie de sucursal + consecutivo (`LN25336`); la letra final es recodificación | `Spu_SolLogInsertaNvoLog.sql:60-66`; `Spu_SolLogGeneraRecodificacion.sql:73-118` | VERIFICADO en código (serie `LN` inferida del índice) |

## 2. Cómo lo aplica la plataforma

- **D1 logo nuevo** → cobra (`LG012A` bordado / `LG013A` impreso).
- **D2 cambio de técnica** → cobra. La referencia es la técnica con que se eligió la clave en este pedido
  (`Eleccion.origenDeLaClave`), porque `datos-reales` no dice en qué técnica está dada de alta cada clave.
- **D3 cambio de tamaño de una clave del catálogo** → aviso «por confirmar con Diseño», sin monto, no suma.
- **D4 técnica sin artículo** (vinil, parche) → «Por cotizar», sin monto, no suma.
- Llave de deduplicación: logotipo + técnica + tamaño. El servidor recalcula con el mismo motor.

## 3. Hipótesis del prompt v40

| Hipótesis | Veredicto |
|---|---|
| H1 cambio de técnica | Confirmada (Diego + modelo de datos del ERP) |
| H2 bordado → estampado | Confirmada; artículo `LG013A` |
| Cambio de tamaño | Confirmada para arte nuevo; para clave del catálogo «por confirmar» (no sabemos su tamaño de alta) |
| Modificación del diseño | Depende: antes de la muestra se edita la misma clave (no cobra); después es recodificación (no cobrable) o logo nuevo (cobra) |
| Gorra / 3D | 3D tiene SKU propio (`DIGITALIZAC3DST`), sin monto en el repo; «Gorra» es técnica de la familia bordado |
| Logo nuevo sin digitalizar | Confirmada (caso base) |
| Colores o puntadas | Sin regla en el ERP: no se cobra |

## 4. Práctica de la industria (solo referencia de diseño)

Se cobra una vez por logo como «one-time setup / digitizing fee», en línea propia del presupuesto;
cambiar a impreso pide otro archivo; aviso en línea no bloqueante y desglose persistente. Coincide con el
ERP. Detalle y URLs: investigación I5 del 2026-10-04.

## 5. Huecos — solo Diego o el ERP (SQL) los cierran

SQL, solo lectura:
1. `SELECT ITEMNMBR, PRCLEVEL, UOMPRICE FROM UNITA..IV00108 WHERE ITEMNMBR LIKE 'DIGIT%'` — monto real de los 4 SKU. ¿`DIGITALIZACION` = $137.93?
2. `SELECT cve_logo, tipo_logo, tamano, cve_tamano, cobrado FROM pvcatlogotipos` — técnica y tamaño de cada clave: con esto la plataforma sabría si un logo del catálogo YA está digitalizado en la técnica pedida, en vez de usar la técnica con que se eligió.
3. `SELECT * FROM pvcatborimp_codigo` — técnica × tamaño → código de digitalización.
4. `SELECT Precio FROM pvPrecioSF WHERE IdTamano=9` — recargo SuperFast.

Diego:
5. **El pedido que sale al NT**: el NT reconoce la digitalización por `SKU LIKE 'DIGIT%'` (`spu_Pedidos_Ins_Upd.sql:429`). La plataforma cobra con `LG012A`/`LG013A` de la Lista OFICIAL. ¿Se mapean a `DIGITALIZACION` al enviar?
6. ¿El 50 % de la segunda digitalización se aplica siempre, a criterio, o nunca?
7. Cambio de técnica sobre un logo ya cobrado: ¿«Nuevo Duplicado» (`DIGITALIZAPREFE`) o logo nuevo (`DIGITALIZACION`)? ¿Cuestan lo mismo?
8. Cambio de tamaño de un logo del catálogo: ¿se cobra siempre? (hoy: aviso por confirmar).
9. Digitalización de vinil y parche: ¿qué artículo y qué monto?

## 6. Contradicciones que esto corrige

- `MASTER-DATOS-REALES.md` §6 decía «una vez por partida»: es **una vez por logotipo + técnica + tamaño** en el pedido.
- `06-alta-y-uso-en-pedido.md:656` («`Cobrado` no bloquea nada»): sí bloquea, en el buscador (`Spu_solLogObtieneLogos.sql:21`).
- B8 (`EsDupli` sin significado): resuelto en `Spu_solLogObtieneLogos.sql:16`.
- La plataforma juntaba dos artes distintos del cliente en una sola digitalización (todos llevan el centinela `ARTE-CLIENTE`) y no metía la técnica en la llave: corregido en `digitalizacion.ts`.
