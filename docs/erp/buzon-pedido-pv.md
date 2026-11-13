# Buzón del pedido al punto de venta (demo, 2026-10-24)

Orden de Diego: «que LEVANTAR PEDIDO sea un trigger para que reciba el JSON de ese pedido,
como un webhook, y automáticamente lo mande al NT». La laptop de Diego no alcanza el bridge
(127.0.0.1:8787 en la PC de Sistemas), así que el pedido viaja por un buzón en Redis (Upstash,
la misma conexión del relevo del QR).

## Flujo

1. **Levantar el pedido** (`confirmar` en `src/lib/pedido-erp.tsx`). Si el servidor contesta
   `SERVICIO_NO_CONFIGURADO` (sin Supabase, orden de no conectarlo todavía), el pedido pasa al
   comprobante con un folio provisional `EV…` y su llave de idempotencia. Con Supabase, igual
   que antes.
2. **Comprobante** → `EnvioAlPuntoDeVenta.tsx` arma el MISMO cuerpo de `POST /erp/pedido-pv`
   (`{ idempotencia, json, imagenes[].jpg }`). Con bridge a la mano (`VITE_ERP_BRIDGE_URL`) lo
   manda directo, como siempre; sin él, lo deja en el buzón con `encolarPedidoPv`
   (`src/server/pedidos/buzon-pv.ts`) y pregunta `estadoPedidoPv` cada 2.5 s.
3. **Bridge** (`bridge/buzon.ts`, arranca solo con `npm run erp:bridge`): cada 3 s hace `LMOVE`
   de la cola a `pvbuzon:procesando` (2026-11-13: con `RPOP` un fallo a media vuelta perdía
   el id), marca `tomado`, pasa el cuerpo por el MISMO `crearEnvioPedidoPv().manejar`
   (Zod, sólo PRUEBAS, montos contra IV00108, posiciones, `Usp_InsPedidoPv`, JPG,
   idempotencia) y escribe `enviado` (serie/folio/claves) o `error` (causa real); sólo
   entonces lo quita de `procesando`. Al arrancar y cada minuto, el rescate devuelve a la cola
   lo que se quedó en `procesando` (en cola, o `tomado` de más de 10 min).
4. **Tablet**: «Pedido enviado al punto de venta · esperando folio…» → «Pedido PB #####», o el
   error. A los 60 s sin respuesta: «quedó en cola: se enviará en cuanto el enlace con el ERP
   esté encendido» y sigue preguntando cada 10 s.

Los montos nunca se confían: la función de servidor sólo guarda; el bridge recalcula.
Tope: 4 000 000 caracteres por envío. Límite: 20 envíos/min y 120 consultas/min por IP
(`src/server/plataforma/limites.ts`).

## Llaves en Redis (`src/lib/erp/pedido-pv/buzon.ts`)

| llave | tipo | qué |
|---|---|---|
| `pvbuzon:cola` | lista | ids en cola (LPUSH tablet en MULTI con el registro, LMOVE bridge) |
| `pvbuzon:procesando` | lista | ids que el bridge sacó y no ha terminado; el rescate los devuelve |
| `pvbuzon:recientes` | lista | últimos 200 ids, para el script |
| `pvbuzon:envio:<llave>` | texto | registro (estado, cuerpo, resultado), TTL 7 días |

Estados: `en-cola` → `tomado` → `enviado` \| `ensayo` \| `error`. Un `tomado` colgado más de
10 min se reintenta (por el rescate, o porque el reintento de la tablet lo vuelve a encolar,
igual que un `en-cola` de más de 10 min); un `error` se puede volver a encolar con la misma
llave; un `enviado` no. Si el EXEC del SP se corta a media ejecución (el SP hace COMMIT antes
de devolver el folio y no guarda la llave), el bridge anota la llave como **dudosa** y no la
vuelve a ejecutar: pide buscar el pedido en el punto de venta (`tipo: "dudoso"`).

## Variables

- **Vercel** (función de servidor): `KV_REST_API_URL`, `KV_REST_API_TOKEN` (ya están por el relevo del QR).
- **Vercel**: `BUZON_PV_LLAVE` (sensible, 2026-10-25) — la llave del relevo.
- **Bridge** (`.env.local` de la PC de Sistemas): `BUZON_PV_LLAVE`, la misma. Las credenciales
  de Redis están marcadas como sensibles en Vercel y no se pueden bajar, así que el bridge NO
  las usa: pregunta a `POST https://unitam-pv-nt.vercel.app/api/buzon-pv` con
  `Authorization: Bearer <llave>` (`src/server/pedidos/relevo-buzon.ts`, enganchado en
  `src/server.ts`). Esa puerta sólo hace `lmove`/`rpush`/`rpop` en `pvbuzon:cola`, `lrange`/`lrem` en
  `pvbuzon:procesando` y `get`/`set pvbuzon:envio:<id>`. **Orden de despliegue:** primero la
  plataforma (el relevo con `lmove`), después reiniciar el bridge; al revés, la bitácora dice
  «el relevo no conoce lmove».
  `BUZON_PV_URL` cambia la dirección (por omisión, producción). Si algún día el bridge tiene
  `KV_REST_API_URL`/`TOKEN`, va directo a Redis. Sin ninguna de las dos cosas, la bitácora
  dice `[buzon] APAGADO`.
- `npm run pedido:buzon` sí necesita `KV_REST_API_*` (lee Redis directo); sin ellas, el estado
  de cada envío se ve en la bitácora del bridge (`[buzon] <id>: enviado · PB …`).
- `ERP_BUZON_ENSAYO=1` (bridge): todo el camino validado menos el EXEC del SP y la subida del
  JPG; el envío queda `ensayo` con serie `ENSAYO` folio 0. Con `ERP_BRIDGE_SIMULADO=1` además
  no hay SQL: los precios se toman del propio JSON (sólo prueba el relevo, y lo declara).

## Revisar y apagar

- `npm run pedido:buzon [N]` — últimos N envíos con estado (sin datos del cliente).
- `npm run datos:probar:buzon` — espejo de la lógica y de un ciclo del sondeo.
- **Apagar**: quitar `BUZON_PV_LLAVE` (y `KV_REST_API_*`) del `.env.local` del bridge y reiniciarlo (matar el
  proceso del 8787; el supervisor lo relanza en ~30 s). La tablet seguirá encolando; nada
  sale al ERP hasta que el sondeo vuelva.
