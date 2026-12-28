# Traspasos entre sucursales · diseño para el futuro (NO integrado)

Orden de Diego (2026-12-28, comentario 8): «un botón "SOLICITAR TRASPASO" que abriría una ventanita para levantar la
solicitud de traspaso y a ESA sucursal le llegaría una alarma que no se quita dentro de nuestra plataforma ("Hola
XXXX, la sucursal XXX está solicitando un traspaso, favor de revisar la solicitud en el ERP"). ESO de la comunicación
entre tiendas y la solicitud de traspaso AÚN NO se integra, sólo dejarlo indicado para el futuro.»

**Hoy:** el botón existe en cada fila de «Existencias → A nivel nacional» (`ExistenciasNacionales.tsx`), se ve como
«Próximamente» y sólo explica lo que hará. `TRASPASO_INTEGRADO = false` en `src/lib/erp/existencias-nacionales.ts`.
Nada se escribe en el ERP ni se manda a otra tienda.

## Flujo propuesto

1. **Origen (quien pide).** En la tabla nacional toca «Solicitar traspaso» en la fila de la sucursal que tiene la
   prenda. Se abre una ventanita con: prenda (modelo + color, descripción), talla(s) y piezas por talla (tope = lo
   disponible que dice `Spu_ExistenciaxSuc` para esa sucursal), pedido al que va (si ya hay folio), nota libre corta.
   Confirmar = un tap con resumen. Sin datos del cliente (sólo folio).
2. **Alta de la solicitud en el ERP.** La solicitud vive en el ERP, no en la plataforma: `pvSolTraspaso`
   (`Folio, Sucursal, Pedido, Fecha, Estatus, Solicita, SucSolicita, FecImpreso, FecSurtido, NumTransfer, Dex`) y
   `pvSolTraspasoDet` (`Folio, SKU, Cantidad, Surtido, DexDet`) — columnas leídas de INFORMATION_SCHEMA el
   2026-12-28. La escritura la hace un SP que instale Sistemas (el bridge hoy sólo lee). Hay que leer del código del
   NT cómo da de alta una solicitud (qué SP, qué `Estatus` inicial — hoy sabemos que `A` y `E1` cuentan como
   pendientes en `Spu_ExistenciaxSuc`) antes de diseñar el SP; no se supone.
3. **Aviso a la sucursal destino.** Dentro de la plataforma, a toda sesión abierta de la sucursal que surte, una
   alarma **que no se quita** hasta que la solicitud cambie de estatus en el ERP:
   «Hola {nombre de quien tiene la sesión}, la sucursal {sucursal que pide} está solicitando un traspaso, favor de
   revisar la solicitud en el ERP.» (`avisoDeTraspaso()` ya arma el texto). La alarma no se descarta con un tap:
   la apaga el ERP (lectura periódica de `pvSolTraspaso.Estatus` del folio), no la usuaria.
4. **Seguimiento en origen.** La sucursal que pidió ve el estatus de su solicitud (pendiente / impresa / surtida,
   con `FecImpreso`, `FecSurtido`, `NumTransfer`).

## Qué se lee del ERP (todo SELECT, ya disponible o trivial)

| Dato | Fuente | Estado |
|---|---|---|
| Disponible por sucursal y SKU | `Spu_ExistenciaxSuc` → `/existencias/:sku13` | Ya se lee |
| Teléfonos de la sucursal | `pvcatsucursal.telefono1/2` → `/sucursales/contacto` | Ya se lee |
| Ciudad y estado | `pvcatsucursal.ciudadyedo` → `/sucursales/ubicacion` | Ruta nueva 2026-12-28 |
| Solicitudes pendientes de mi sucursal | `pvSolTraspaso` + `pvSolTraspasoDet` por `Sucursal` y `Estatus` | Falta la ruta (SELECT) |
| Quién está en la sucursal destino | sesiones abiertas de la plataforma | Falta el canal |

## Qué falta para integrarlo

- **SP de alta de solicitud** instalado por Sistemas (la plataforma no escribe tablas del ERP directo).
- **Canal entre tiendas:** las sesiones de la sucursal destino tienen que enterarse sin recargar (sondeo al bridge
  cada N s o un canal push). Mismo servidor que hoy guarda el QR (Redis); sin Supabase por orden.
- **Tiempo del traspaso:** no existe en el ERP (ver `docs/erp/propuesta-sistemas-entrega.md` §2,
  `pvTiempoTraspaso`). Mientras no exista, no se promete fecha.
- Decidir quién puede pedir (¿cualquier vendedora o sólo encargada?) — pregunta abierta para Diego.
