# Restricciones de tallas e inventario

Pedido del dueño: «si no hay disponibilidad de tallas de una prenda, mencionarlo;
no pueden estar todas siempre habilitadas». Regla viva:
`src/lib/erp/estado-de-talla.ts` (`estadoDeCapturaDeTalla`, `topeDelNt`, `topar`).
Eval: `evals/datos/reglas-restricciones-tallas.ts`.

## Lo que se leyó en vivo (2026-10-05, solo SELECT)

- `Spu_LiberaExistencia` = `count(Sucursal) from pvLiberaExistencia`. **La tabla está
  vacía**: `LibExi = 0` en toda sucursal, así que los topes del NT muerden siempre.
- `pvValidaExiClase` = **PT_CHAMARR, PT_GORRA, PT_CALZADO**. Solo esas familias topan
  el almacén de una vigente (`Clase` de `spu_PedidoPartida_Sel` RS2 = 1).
- `spu_PedidoPartida_Sel` RS2 es la tabla con la que el NT topa (ProductosPedido.cs:146-180):
  `Almacen` = QTYONHND − ATYALLOC acotado a 0; `Tienda` (0 si la sucursal no está en
  `Spu_SucursalLib`); `Clase`; `Traspasos` (solo con pedido); `Fecha`/`Ctd` programada.

## Matriz

| Regla | Fuente | Antes | Ahora | Cómo se ve en la UI |
|---|---|---|---|---|
| Tienda nunca más de lo que hay | UscSelectorProducto.cs:373-378 | Sin tope (máx. 99) | El tope incluye la tienda | El campo no pasa del tope; «máx. N» junto a la talla |
| Vigente: tope de almacén solo si la clase valida | UscSelectorProducto.cs:394 + `pvValidaExiClase` (en vivo) | Toda vigente en 0 = «Agotado», deshabilitada | Chamarra/gorra/calzado: tope tienda+almacén; el resto, sin tope | Playera en 0: chip habilitado «Sobre pedido · fecha» |
| LibExi = 0 en todas | Spu_LiberaExistencia (en vivo), UscPedidosEdit.cs:2010 | Supuesto sin verificar | Confirmado: los topes aplican siempre | — |
| Descontinuada: tope tienda+almacén+traspasos | UscSelectorProducto.cs:379-392 | Tope sin traspasos | Suma traspasos (`Traspasos` RS2) | «Descontinuada · máx. N» |
| Descontinuada sin existencia no se captura | ProductosPedido.cs:177 | Igual | Igual (cuenta traspasos) | Chip tachado con «0», deshabilitado |
| Agotada (clase que valida) | UscSelectorProducto.cs:394 | Chip gris «Agotado» | Chip tachado + insignia «0» | Deshabilitado con motivo corto |
| Producción programada: ¿se pide contra ella? | `Ctd`/`Fecha` informan (Designer.cs:331-336); el NT no topa por programada | Solo leyenda en agotada | Clase que no valida: sí, sobre pedido; clase que valida: no | Fecha en la leyenda del chip |
| Tallas que el modelo no tiene | IV00101 por SKU de 15; catálogo oficial | Solo tallas con precio | Igual; en el carrito «Agregar talla» oculta además las que el NT no deja | No aparece el chip |
| Tallas extendidas con otro precio | IV00108 por SKU de 15 (lista × SKU × talla) | Precio por talla en el chip | Igual | Precio chico bajo cada talla |
| Sin precio en la lista | ProductosPedido.cs:197-215 (el NT pone 0 sin aviso) | Deshabilitada | Igual | «Sin precio en la lista X» |
| «12*polo» respeta el tope | — (captura de la plataforma) | Ponía 12 aunque hubiera 5 | `topar` al asignar | Se ponen las que caben |
| Carrito/edición de partida | mismo tope | «+» hasta 99 | «+» se apaga en el tope; «máx. N» en rojo si ya se pasó | `EditorDePartida.tsx` |
| Tarjeta del catálogo «agotada» | — | Toda talla en 0 = tarjeta gris | Solo si ninguna talla es capturable por la regla del NT | Playeras sin pieza siguen vendibles |
| Re-validación al cierre | ValidarInventario / UscSelectorProducto.cs:300 | Comparaba tienda+almacén para todas | Usa `topeDelNt`: «no alcanza» solo con tope; sobre pedido nunca bloquea | Aviso del cierre (`revalidar-existencias.ts`) |

## Huecos declarados

- Bridge viejo sin `validaExistencia` (`null`): se asume que valida (lo prudente).
- `AlmacenTienda` de la configuración del NT (ConfiguracionRepository.cs:25) no se lee:
  la plataforma no separa piezas de tienda y de almacén por renglón.
- El inventario del chip sigue viniendo de `spu_ConsultaArticulo`; `spu_PedidoPartida_Sel`
  solo aporta `Clase` y `Traspasos`. Si sus cifras de almacén difieren (asignado), manda
  el NT: pendiente comparar.
- En el cierre, una vigente sin tope y sin pieza en tienda se marca «solo-almacen» (aviso
  informativo, no bloquea).

## 2026-10-06 · Pantalla de la plataforma (decisión de Diego, no del NT)

La hoja de prenda ya no topa la vigente ni la marca «Agotado»/«Sobre pedido»/«En almacén»:
avisa (`avisosDeTalla`, R12 de `estado-de-talla.ts`). Pasarse de la existencia avisa; la
vigente en 0 se elige como **sólo cotización** y el cierre no la levanta. Las reglas del NT
de la descontinuada (R2/R3/R11) y `topeDelNt` en la re-validación del cierre no cambian.
Mayoreo por cantidad: el NT no tiene regla de piezas (`fncClasifCli` clasifica por monto);
`CANTIDAD_MAYOREO` queda PENDIENTE de Diego. El campo de cantidad sube de 99 a 999.
