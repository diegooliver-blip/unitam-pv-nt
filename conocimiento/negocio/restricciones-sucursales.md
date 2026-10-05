# Restricciones por sucursal

Leído el 2026-10-05: código NT-ventas y base viva (SELECT/EXEC de solo lectura; los tres
SP nuevos pasan `revisarSoloLectura`). Módulo: `src/lib/erp/sucursales-del-erp.ts`.
Eval: `evals/datos/reglas-restricciones-sucursales.ts` (19/19).

| Regla | Fuente | Antes | Ahora | UI |
|---|---|---|---|---|
| IVA = `TXDTLPCT` del `TaxSchid` de la sucursal | `spu_PedidoPartida_Sel` vivo: `@ivaSuc = tx.TXDTLPCT/100 … join unita..TX00201 tx on tx.TAXDTLID = suc.TaxSchid` | Lista a mano `SUCURSALES_FRONTERA` (13, inferida del nombre) | Tabla del ERP: 98 al 16 % (IVA16VENTAS), 11 al 8 % (IVA08VENTAS + TAPACHULA «IVA08VENTAS SUR»), 2 sin esquema (COATZA2, RENO2) | El % que ya se muestra (Paso1/BloqueCliente/totales) sale de la misma función que el servidor |
| Diferencias contra la lista a mano | Misma consulta | CABOS y FORTLAUDER al 8 %; MATAMOROS y NOGALES (no existen) al 8 %; TJOTAY y TAPACHULA al 16 % | CABOS y FORTLAUDER **16 %**; TJOTAY y TAPACHULA **8 %** | — |
| Sucursal sin esquema | `left outer join` → `@ivaSuc` NULL | 16 % sin marcar | 16 % con `inferida: true` y aviso «confirma la tasa» | Aviso en el punto de elegir sucursal |
| Piloto | `hardcodes.ts`; pvcatsucursal | NORTE/PRUEBAS | Ambas 16 %, almacén `C-NORTE` / `C-PRUEBA`, SuperFast 1; PRUEBAS `Timbrar = 0` | Pendiente: mostrar discreto en el armazón (no hecho) |
| Listas por sucursal | `spu_ListaPrecio_Lkp` vivo | Sólo «por cliente» | OUTLET → sólo APROMOCION, MENUDEO; sucursales en `pvListaPrecioPla` (FORTLAUDER, NLGUADALUPE, PRUEBAS) → todas; resto → sin PLATINO ni FLDISTRIBU. `listasDeLaSucursal()` | Integración pendiente: `listas-del-cliente.ts` debe intersectar con `listasDeLaSucursal(sucursal, …)` |
| PLATINO al guardar | `spu_Pedidos_Ins_Upd :373-380, :725-731` (mapa-erp R2) | Documentado | `AUTORIZACIONES_POR_SUCURSAL.platino` = FORTLAUDER, PRUEBAS (NLGUADALUPE ve FLDISTRIBU/PLATINO en el combo pero el SP lo rechaza) | — |
| Distribuidor con RFC autorizado | `spu_pvuClientes_Lkp.sql:39-43` | Documentado | `AUTORIZACIONES_POR_SUCURSAL.distribuidorConRfc` = TORREON, CTORREON2 | — |
| Paquetería obligatoria | `ValidarPaqueteria.cs:32-36` | No modelado | `validarPaqueteria()` → «Elige la paquetería» | Junto al botón de cerrar |
| Partida de flete o autorización | `ValidarPaqueteria.cs:77+`, `EditorPedido.cs:2556-2575` | No modelado | Sin flete gratis ni flete sin cobro, exige partida de paquetería, **o** contraseña de sucursal, o uno de 4 RFC fijos del NT | «Agrega la partida de flete o pide autorización» |
| DHL con flete gratis | `ValidarPaqueteria.cs:57-63` | No modelado | Bloquea DHL (id 2) si es flete gratis sin partida | Inline en el combo |
| Contraseña de sucursal (`PassOrig`) | `EditorPedido.cs:678, 2558`; `spu_pvCatSucursal_Lkp` | El bridge la descarta | `POST /erp/autorizar-flete {sucursal, contrasena}` → `{autorizado}`; compara en el bridge con `timingSafeEqual`, `registrarSecreto`, sin caché ni log. Nunca sale el valor | Campo de contraseña en el aviso de flete (pendiente de UI) |
| Catálogo de paqueterías | `spu_PvuPaqueterias_Lkp` vivo (solo lectura) | — | 0 Estafeta Pruebas, 1 Estafeta, 2 DHL, 3 Entrega Local (omisión, `EditorPedido.cs:681`), 4 Inbox, 5 Vencedor | — |
| Plazo de entrega (`@pCve_Entrega`) | `Spu_PlazoEntregaPedido_Lkp(@pCve_Sucursal)` vivo | — | NORTE: 01 inmediata 2 d, 02 logo autorizado 5 d, 03 no autorizado 7 d, 04 producción 21 d, 06 recodificado 4 d. PRUEBAS: 01 (2 d), 02 (4 d) | — |
| 3D gorra NORTE | — | — | **NO VERIFICADO** en esta pasada | — |

## Pendiente

- Sumar `spu_PvuPaqueterias_Lkp`, `Spu_PlazoEntregaPedido_Lkp` y `spu_ListaPrecio_Lkp` a
  `SP_PERMITIDOS` con su GET (ya pasan la guarda; hoy van como snapshot en el módulo).
- `evals/datos/reglas-iva-frontera.ts` codifica la lista a mano (3 aserciones sobre CABOS
  al 8 %): queda obsoleta por diseño; reescribirla contra `tasaIvaDeSucursal`.
- `datos-reales.ts` (generado) sigue exportando `ivaDeSucursal`; ya nadie en `src/` lo llama.
