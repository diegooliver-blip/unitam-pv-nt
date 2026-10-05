# Restricciones · clientes y listas de precios (v43, 2026-10-05)

Leído del código del NT (`NT-ventas`) y de las definiciones VIVAS de `sys.sql_modules`
(`spu_Pedidos_Ins_Upd`, `fncClasifCli`, `spu_ListaPrecio_Lkp`) y de la tabla
`pvListaPrecioPla` (solo SELECT). Números de línea del SP: definición viva del 2026-10-05.

| Regla | Fuente | Antes en la plataforma | Ahora | Cómo se ve en la UI |
|---|---|---|---|---|
| El combo de listas depende de la sucursal: OUTLET solo APROMOCION y MENUDEO | `spu_ListaPrecio_Lkp` :6-7 | Aplicado solo con ficha del ERP | Aplicado siempre (`listasDelEncabezado`) | Solo aparecen esas dos |
| PLATINO y FLDISTRIBU solo en sucursales de `pvListaPrecioPla` = **FORTLAUDER, NLGUADALUPE, PRUEBAS** (leída en vivo) | `spu_ListaPrecio_Lkp` :10-13 | Supuesto: FORTLAUDER y PRUEBAS (tabla sin leer) | FL DISTRIBUIDOR en las tres | Oculta fuera; pliegue «Solo en FORTLAUDER y NLGUADALUPE» |
| PLATINO al guardar: solo FORTLAUDER y PRUEBAS («no está autorizada para su sucursal») | `spu_Pedidos_Ins_Upd` :373-380 | Igual | PLATINO = intersección con `pvListaPrecioPla` (NLGUADALUPE la ve en el combo del NT pero el guardado la rechaza) | Oculta; motivo «Solo en sucursal FORTLAUDER» |
| PLATINO: mínimo 50 prendas / acumulado 43 000 / ser distribuidor FL | `spu_Pedidos_Ins_Upd` :383-418 | — | **No se aplica: el bloque está comentado** en el SP vivo | Nada |
| DISTRIBUID exige `@Distr = 20` | `spu_Pedidos_Ins_Upd` :439-444 (logos :701-731, cintas :826-838) | Solo con ficha del ERP; sin ficha se ofrecían las 7 listas | Sin ficha = prioridad 0 → nunca se ofrece | Oculta; «Requiere cliente distribuidor (prioridad 20)» |
| MAYOREO exige `@Distr` 19 o 20 | `spu_Pedidos_Ins_Upd` :446-451 | Igual que arriba | Igual que arriba | Oculta; «Requiere cliente mayoreo (prioridad 19 o 20)» |
| Excepciones de los dos candados: SKU `OV…`, prendas dañadas, pedido ya facturado | :439-451 | — | No aplican al alta en tablet (no hay prendas dañadas ni re-edición facturada) | — |
| TORREON/CTORREON2: un 20 sin RFC en `pvDistRFCs` autorizado vale 19 | :184-188 | Calculado | Igual + motivo propio | «Distribuidor sin RFC autorizado en esta sucursal» |
| CATALOGO: todo cliente es 20 | :190-191 | Calculado | Igual | Todas las listas generales |
| `fncClasifCli` solo sube: XAXX y 20 se quedan; si no, ventas 6 meses (por RFC o CPRCSTNM) + subtotal ≥ 50 000 → 20, ≥ 35 000 o ya 19 → 19 | `fncClasifCli` (viva) | Se parte de CUSTPRIORITY | Igual: nunca ofrece una lista que el ERP rechace. **Hueco declarado**: un pedido que por monto vuelve mayoreo al cliente no ve MAYOREO (falta el acumulado de ventas) | — |
| Cliente nuevo: el alta no fija prioridad (0) | `spu_GuardaCliente.sql` :96-98 | Se ofrecían las 7 listas | MENUDEO, MEDIO MAYOREO, APROMOCION | Chips solo de esas tres + pliegue «4 listas no aparecen» |
| Cliente en hold (crédito retenido) no aparece en la búsqueda | `spu_pvuClientes_Lkp.sql:50` (`where hold = 0`) | La búsqueda del bridge usa el `_Lkp` | Igual; el pedido NO tiene candado por hold (no aparece en `spu_Pedidos_Ins_Upd`) | No sale en la búsqueda |
| Alta con RFC suspendido en otra sucursal (salvo XAXX) | `spu_GuardaCliente.sql` :91-94 (error 99) | Sin cubrir | Sin cubrir: hueco (el alta del NT es otro tema) | — |
| Plazo (`pymtrmid`): CONTADO vs crédito | :626-628, :1452-1470 | Se muestra el de la ficha | Solo decide la asignación automática en MATRIZ (saldo vencido y límite de crédito); en sucursal no restringe | Texto en el expediente |
| Agente obligatorio («Favor de seleccionar el agente») | :421-425 | «Más opciones» no se cierra sin agente | Igual | Aviso en el punto de captura |
| Prendas dañadas: el cliente debe ser empleado interno (`RMARACC`) y agente activo por nómina (`COMMENT1 = num_nomina`) | :93-110 | No se ofrece | No se ofrece | — |
| RFC XAXX010101000 = mostrador; 13 = física; 12 = moral | `UscClientesEdit.cs:204-215` | Cubierto en `cliente-alta.ts` / `sat.ts` | Sin cambio | — |

## Archivos

- `src/lib/erp/listas-del-cliente.ts` — `SUCURSALES_LISTA_PLA`, `listasDelEncabezado`, `motivosDeListasOcultas`.
- `src/components/flujo/Paso1Cliente.tsx`, `src/components/momentos/BloqueCliente.tsx`,
  `src/lib/edicion-pedido.ts` (`listasParaElSelector`) — ya no caen a `LISTAS` completo.
- Eval: `evals/datos/reglas-restricciones-clientes.ts`.

## Huecos declarados

1. Acumulado de ventas de 6 meses para anticipar `fncClasifCli` (requiere SQL de `pvventas`).
2. `pvListaPrecioPla` es una foto del 2026-10-05; si se agrega sucursal, cambiar `SUCURSALES_LISTA_PLA`.
3. Bloqueo del alta por RFC suspendido (error 99 de `spu_GuardaCliente`).
