# Restricciones del catálogo: familias, producto y tarjeta

Código: `src/lib/erp/restricciones-catalogo.ts`, `src/lib/erp/catalogo-vivo.ts`,
`src/components/flujo/Paso2Prendas.tsx`. Eval: `evals/datos/reglas-restricciones-catalogo.ts`.

Sondeo en vivo del 2026-10-05 con `spu_Productos_Pedidos_Grd @Modulo=0`, solo lectura:
2 898 filas, de las que 2 364 están descontinuadas y 534 vigentes. Hay 15 renglones
PROPCLI, que son los únicos con precio 0. `PT_CONCEPT` tiene 67 artículos en IV00101,
todos con ITEMTYPE 5. Con `@Modulo=2` salen 15 filas, todas PROPCLI.

| Regla | Fuente (NT) | Antes | Ahora | UI |
|---|---|---|---|---|
| Por omisión los descontinuados (`MIN(ITEMTYPE)=2`) no se ven | `EditorPedido.cs:183-230`, `UscConsultaArticulo.cs:72` | Fuera del catálogo, sin opción | Igual por omisión | — |
| La casilla «Incluir descontinuados» los muestra | `EditorPedido.cs:183`, `UscConsultaArticulo.cs:419`, `UscSelectorProductos.cs:57` | No existía | `catalogoVivo(…, incluirDescontinuados)`: siguen en el catálogo, con la marca `descontinuado` | Chip «Incluir descontinuados», solo con el ERP vivo |
| Un descontinuado se vende solo hasta la existencia de almacén | `TallaPropertyDescriptor.cs:88` | — | Lo aplica la talla (`estado-de-talla`, otro frente). La tarjeta lo avisa | Chip «Descontinuado · solo existencia» |
| Género = carácter 13 del SKU (D Dama, C Caballero, otro Unisex) | `spu_Productos_Pedidos_Grd.sql` (`Case SUBSTRING(ITEMNMBR,13,1)`) | Solo se leía en la ficha | `generoDeSku` / `generoDe`, filtro de igualdad como `MostrarGenero` | Chips Todos/Dama/Caballero/Unisex |
| Si no hay género leído, no se adivina | Regla de placeholder honesto | — | 108 de las 512 curadas (tarjetas de 10 sin campo) no entran en un filtro de género; con «Todos» sí aparecen | — |
| Color = `sol_gck00160.DSCRIPTN` por los caracteres 11-12 | SP, `left join col` | Solo en la ficha | En la tarjeta | Línea «Color · Familia» |
| PROPCLI (propiedad del cliente) no es tarjeta | SP HAVING `%PROPCLI%`, `@Modulo=2`; `EditorPedido.cs:1059`; `UscAsociarSku.cs:76` | Podía entrar como «modelo del ERP» sin precio (hasta 15 tarjetas falsas) | `motivoFueraDelCatalogo` la saca. En el NT se asocia a un SKU, flujo que aún no se replica: **hueco declarado** | — |
| PT_CONCEPT (anticipo, arreglos) no es prenda | SP `NOT IN ('PT_ESCOLAR','PT_CONCEPT')` salvo FOTOBOPROPCLIST; `PedidoItem.cs:628` (`EsPrenda`) | FOTOBOPROPCLI podía entrar como tarjeta | Fuera del catálogo. Los arreglos siguen su propio camino (`reglas-arreglos-descuentos.md`) | — |
| Sin precio en ninguna lista no se ofrece | SP `HAVING MAX(UOMPRICE) > 0` | Confiaba en el SP | Se repite la guarda con `precioMaximo <= 0` | — |
| PermiteMC: el `CASE` excluye clases y SKU; además debe cumplir `AceptaMangaCorta` | `spu_Productos_Pedidos_Grd.sql:24-30`, `PedidoItem.cs:618-624` | Solo dentro de la ficha | Se reusa `recorteDeMangaPara`, sin copiar la regla | Chip «Sin corte de manga» en tarjetas de manga larga |
| El overol nunca lleva corte | Decisión de UNITAM (`hardcodes.ts`). **El NT sí lo permite**: `AceptaMangaCorta` incluye PT_OVEROL y el SP da 1 a los 187 | Sin cambio | Sin cambio | Chip «Sin corte de manga» |
| Línea de oro (PermiteMC=2: 27 blusas) | `EditorPedido.cs:1500-1512` | En la ficha | Sin cambio | Ficha |
| Familia = nombre oficial del ERP | `spu_FamiliasDisponibles_Grd.sql:9-16` | Etiqueta «Familia · X» encima del nombre | Va en la línea secundaria, debajo del nombre | Tarjeta compacta |
| «Sin precio» aparecía dos veces (en la foto y en el renglón de precio) | — | Duplicado | Un solo chip | Tarjeta |

## Huecos declarados

- **Bordado por clase.** Cada SKU ya trae sus posiciones en `posiciones-del-erp.ts`, que
  descarta las sublíneas 05 y 09. Falta medir qué clases se quedan sin ninguna posición:
  hoy no hay chip «Sin bordado» en la tarjeta porque ese dato no está medido.
- **PROPCLI.** Falta la pantalla para asociar el SKU (`UscAsociarSku`).
- **Nombres de familia duplicados.** Hay tres `nombreDeFamilia`: `descripcion-breve.ts`,
  `erp/familia.ts` y `erp/familias-del-erp.ts`. Las tres salen de `NOMBRE_OFICIAL_ERP` y
  dan el mismo texto, salvo cómo marcan una clase vacía. No se tocaron porque las usa la
  ficha y el bordado, que son de otros frentes.
