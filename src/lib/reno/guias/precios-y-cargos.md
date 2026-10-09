# Precios y cargos

## No hay un precio por prenda

El precio es **lista × modelo × talla**. Hay siete listas reales: MENUDEO, MEDIO
MAYOREO, MAYOREO, DISTRIBUIDOR, FL DISTRIBUIDOR, PLATINO y APROMOCIÓN, y cada
cliente trae la suya. Un modelo puede no venderse en una lista: eso no es cero,
es "no se vende ahí".

## Tramos por talla

La lista oficial da topes de tramo, no un precio por talla. Ver `tallas.md`.

## IVA

16 % fijo para todas las sucursales desde el 2026-10-06 (orden de Diego). El ERP
tiene dos tasas (16 % y 8 % en región fronteriza), pero ya no deciden el cobro.

## Cargos derivados

No son banderas guardadas: se derivan del pedido cada vez.

- **Recorte de manga** larga a corta: gratis siempre, sin costo (Diego
  2026-10-08). Se anota para producción y nunca suma al total.
- **Digitalización**: una vez por logotipo + técnica + tamaño en todo el
  pedido, no por prenda. La generan un arte nuevo del cliente o un cambio de
  técnica de un logotipo (también bordado → estampado). Un cambio de tamaño de
  un logotipo del catálogo se confirma con Diseño y no suma mientras tanto. El
  monto es el del artículo de la técnica en la lista oficial, más IVA; el
  cierre lo enseña en su propia partida «Digitalizaciones».
- **Pedido Fast**: se marca por partida y se anota para producción, sin costo
  por ahora: no existe su artículo en el ERP, así que no suma al total.

## Ningún monto lo calcula el chat

Todo número de dinero que RENO dice sale de `cotizar`, que corre en el servidor
con el mismo motor que el paso de cierre. Si un precio se editara en el
navegador, la cotización del servidor lo corrige y lo reporta.
