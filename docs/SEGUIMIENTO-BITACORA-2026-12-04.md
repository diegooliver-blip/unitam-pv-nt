# Seguimiento a la «Bitácora de pruebas funcionales» · UNITAM PV-NT

Para: Sistemas · 4-dic-2026 · Versión: carpeta `INSTALADORES V9` (segunda entrega del día)

Gracias por la bitácora. Se atendieron las 6 pruebas y 17 de las 21 observaciones. Quedan 4 puntos por decidir
con Diego y **una acción de su lado: instalar el procedimiento `Usp_InsPedidoPv` v4.7** (carpeta `sql\`).

## Pruebas

| # | Hallazgo | Estado | Qué se hizo |
|---|---|---|---|
| 1 | CIE-01 · `xsurtir = 0` | **Listo, falta instalar** | `Usp_InsPedidoPv` v4.7: `xsurtir = cantidad − surtida`; `cant_almpt / cant_plan / cant_aprod` con el reparto de `spu_Pedidos_Ins_Upd` (:1137-1199); `Id_Prospecto = 0`; `EquipoGen`; `PesoCalculado` desde `IV00101.ITEMSHWT`. Validado sin ejecutar (PARSEONLY y NOEXEC). **No lo instalamos nosotros.** |
| 2 | PRE-01 · tarjetas sin color | **Hecho** | Una tarjeta por artículo de 13; ya no existen tarjetas de modelo de 10. Cada tarjeta anuncia y cobra el precio de su artículo. El servidor rechaza claves de menos de 13. Caso BAISTCBA68: sólo queda BAISTCBA6840U a $344.83. |
| 3 | CAT-01 · descontinuados | **Hecho** | «Descontinuado · quedan N» visible en la talla y el mensaje del ERP al topar la cantidad. Sin respuesta del ERP, el catálogo dice «sin verificar». La validación al guardar va en la v4.7 (mismo mensaje que el escritorio, :583-599). |
| 4 | CIE-02 · «Pedido levantado» sin llegar al ERP | **Hecho** | El bridge revisa el pedido **antes de cobrar y de firmar** (`POST /erp/pedido-pv/revisar`, no escribe). Si lo rechaza, se frena ahí con las causas y «Volver al carrito a corregir». Si el rechazo llega después: «Pedido NO registrado en el punto de venta», sin palomita, con «Corregir pedido». «Reintentar» sólo sale cuando sirve. |
| 5 | BOR-03 · impreso grande | **Parcial** | La etiqueta de «Más opciones» ya usa el tamaño que se cobra. El botón dice «Generar mi diseño personalizado» si no hay bordado. **El Extra Grande (más de 28 cm) sigue pidiéndose fuera de la plataforma**; quedó documentado. |
| 6 | BOR-01 · técnica por tipo de prenda | **Hecho** | Regla de `spu_ValTipoLogoXTipoPrenda` leída de la base: el estudio sólo ofrece las técnicas que la prenda acepta y muestra «El modelo no acepta este tipo de logotipo». La técnica de un logotipo existente sale de `pvcatlogotipos.tipo_Logo` (ya no cobra el cambio de técnica falso). |

## Observaciones de sucursal

| Núm. | Estado | Qué se hizo |
|---|---|---|
| REV-1 | Por decidir | Capturar a mano lo que se toma de tienda: lo decide Diego. |
| REV-2 | **Hecho** | Talla vigente sin existencia se levanta y avisa «se surte de producción». «Sólo cotización» queda para las clases de `pvValidaExiClase` (hoy chamarras, gorras, calzado). No reprodujimos lo de «no dejó agregar logotipo». |
| REV-3 | **Hecho** | PB10 ya se puede usar: el bloqueo por «sin imagen» quedó sólo para recodificar. |
| REV-4 | **Hecho** | La búsqueda incluye color y descripción completa del ERP: «blusa casual poly rosa» encuentra BLCSMLPK1687D; por SKU también. |
| REV-5 | Informativo | Digitalización suelta: viaja como partida `DIGITALIZACIO` + un renglón en `pvpeddigit` por logotipo. Falta la prueba con un pedido real. |
| REV-6 | **Hecho** | El logotipo existente entra con su medida: `pvlogoobserv2.AnchoX/AltoY` → sus observaciones → `pvcatlogotipos`. PB326 = 8.0 × 4.5 (de `pvcatlogotipos`; no tiene renglón en `pvlogoobserv2`). |
| REV-7 | **Hecho** | Con su medida real, la validación por talla ya lo detiene (rojo, no deja generar ni levantar). Clave y posición completas en el menú. |
| SUC-1 | Parcial | Cada celda ya trae su talla; quedó fijo el renglón «¿Qué tallas y cuántas?». |
| SUC-2 | Ya existía | Es el icono de cámara junto al buscador (foto, PDF, Word, Excel o desde el celular por QR). |
| NV-1 | **Hecho** | «Las prendas propiedad del cliente no se copian», sin motivos falsos. |
| NV-2 | **Hecho** | «Entra 1 prenda» / «Entran 2 prendas (5 piezas)». |
| NV-3 | Ya resuelto | Desde el 2-dic se copia desde «Historial de pedidos» y queda en elegir prendas. |
| NV-4 | **Hecho** | Al copiar se traen las observaciones del pedido y de cada logotipo. |
| NV-5 | **Hecho** | Flechas en la barra de familias. |
| NV-6 | **Hecho** | Las tallas de un modelo las decide el ERP: PAVSSP0B0642D talla 26 ya no frena. |
| NV-7 | **Hecho** | «1 prenda · 3 pzas». |
| NV-8 | **Hecho** | «Vaciar pedido» pide confirmación; «Deshacer» se conserva. |
| NV-9 | **Hecho** | La línea repetida ahora va rotulada «Así se ve con esta letra» y no parece campo. |
| NV-10 | **Hecho** | Los botones de posición del texto llevan su descripción. |
| NV-11 | **Hecho** | Sin contador «/50». Se muestra la guía de `pvcatLetrasDetalle`; manda la medida («Cabe»), que es lo que hoy valida `Usp_ObtieneCaracteresTextosPrendas`. |
| NV-12 | **Hecho** | Cada botón de letra dice su nombre. |

## Por decidir con Diego (no se tocaron)

- Fecha de entrega de 6 días hábiles + 5 de temporada también en pedidos sin bordado.
- Inicio de sesión: hoy `qgenera` = JBARRIOS. `EquipoGen` llevará el nombre del servidor que atiende a la tablet.
- Capturar lo que se toma de tienda (REV-1).
- Base de datos propia del sitio en IIS (hoy el registro del sitio vive en memoria; el pedido sí queda en el ERP).

## Diferencias que encontramos contra la bitácora

- Tarjetas sin color: eran **193**, no 212 (212 son los productos de la Lista OFICIAL). Hoy son 0; el catálogo
  tiene 606 artículos.
- La validación de descontinuado en `spu_Pedidos_Ins_Upd` vivo está en :583-599.
- La columna es `pvlogoobserv2.AltoY` (no «AnchoY»).
- `spu_ValTipoLogoXTipoPrenda` deja pasar Bordado en los tipos 98/99/102/103/111 si la clave empieza con «LG», y
  prohíbe Impreso también en cuatro SKU `JQHS…6301C/D`.
- Hoy hay 13 pedidos / 42 partidas con `Id_Origen = 6` y `xsurtir = 0`, todos en PRUEBAS/PB (la consulta está en
  el instructivo del procedimiento). No se corrigieron.

## Cómo se probó y qué falta probar

- Reglas: cada cambio tiene su comprobación automática (medida del logotipo, una tarjeta por artículo, cierre,
  estado de talla, pedido al ERP, textos, copiar pedido).
- Pantalla: 18 casos sobre esta misma carpeta detrás de un IIS simulado, con el ERP en vivo (sólo lectura).
- **Falta:** instalar en el IIS real; instalar la v4.7 y repetir la prueba 1 (2 piezas → `xsurtir = 2`); probar en
  pantalla Fort Lauder con bordado, PB326 en manga XS y un descontinuado con existencia. No se levantó ningún
  pedido en estas pruebas.
