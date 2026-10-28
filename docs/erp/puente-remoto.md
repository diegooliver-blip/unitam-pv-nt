# Puente remoto al ERP (temporal, 2026-10-28)

Cualquier laptop, en cualquier red, hace todo el flujo contra el ERP durante las semanas de
prueba: busca clientes, ve sus logotipos y compras, precios vivos, existencias, imagen y
contorno del NT, flete. El pedido, con su alta de cliente nuevo, sigue yendo por el buzón
(`buzon-pedido-pv.md`). Es un puente: lo reemplaza la infraestructura oficial de UNITAM.

## Arquitectura

```
laptop ─▶ https://unitam-pv-nt.vercel.app/api/puente/erp/…   (mismo origen; la CSP no cambia)
          └─ Vercel (src/server/erp/puente.ts) lee de Redis la URL vigente y agrega x-puente-llave
             ─▶ https://<azar>.trycloudflare.com  (túnel rápido, sin cuenta ni dominio)
                ─▶ PC SISTEMAS11, bridge en 127.0.0.1:8788 (TODO exige la llave)
                   ─▶ SQL por la VPN
```

- **Navegador** (`src/lib/erp/ruta-al-bridge.ts`): un ping corto a `127.0.0.1:8787/erp/ping`.
  Si contesta, todo va directo como antes. Si no (otra laptop), todo va por `/api/puente`, y
  eso se recuerda 12 h en `localStorage` (`unitam:erp-ruta`) para no tocar 127.0.0.1 en cada
  carga. Lo usan el cliente del bridge, la imagen y el contorno del NT, y el flete. Para
  apagarlo: `VITE_ERP_PUENTE=0`.
- **Vercel** (`src/server/erp/puente.ts`, enganchado en `src/server.ts`):
  - `POST /api/puente/registro`: el bridge anuncia su URL con `Authorization: Bearer <llave>`.
    Vercel la prueba por internet (`/erp/puente/ping`) antes de guardarla en Redis
    (`pvpuente:vigente`, TTL 200 s). Sólo acepta `https://*.trycloudflare.com`.
  - `GET /api/puente/erp/…`: reenvía al túnel; sólo lecturas `/erp/*` y `POST /erp/autorizar-flete`.
    `pedido-pv` no pasa (404). La URL del túnel y la llave nunca llegan al navegador.
  - `GET /api/puente/salud`: pública y sin secretos (ver diagnóstico).
- **Bridge** (`bridge/puente-remoto.ts`, con `ERP_PUENTE_REMOTO=1` en `.env.local`): abre el
  8788 con la puerta de llave, lanza `cloudflared tunnel --protocol http2 --url
http://127.0.0.1:8788`, lee la URL y la anuncia; late cada 60 s. El 8787 no cambia.
- **Llave compartida**: `ERP_PUENTE_LLAVE` o, si no está, `BUZON_PV_LLAVE` (ya está en Vercel
  y en `.env.local`). Mínimo 16 caracteres.

## Cómo se recupera solo

| Falla                            | Qué pasa                                                                                                                                                                                                |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| cloudflared muere                | el bridge lo relanza (5 s, 10 s… tope 2 min); URL nueva, se anuncia sola                                                                                                                                |
| el túnel da URL pero no contesta | si no se acepta en 2 min, se mata y se relanza                                                                                                                                                          |
| 3 latidos fallidos seguidos      | se relanza cloudflared                                                                                                                                                                                  |
| el bridge muere o se cuelga      | el supervisor (`erp-siempre-conectado.ps1`) lo relanza; `taskkill /T` se lleva a cloudflared; un cloudflared huérfano se mata al arrancar (pid en `%ProgramData%\unitam-bridge\puente-cloudflared.pid`) |
| se reinicia la PC                | la tarea «UNITAM ERP siempre conectado» arranca al iniciar sesión                                                                                                                                       |
| el latido deja de llegar         | Redis caduca el registro en 200 s; la laptop ve «ERP sin conexión · el enlace con la PC del ERP está apagado; avisa a Sistemas»                                                                         |

QUIC (UDP 7844) está bloqueado en la red de UNITAM: con QUIC el túnel daba URL pero contestaba 530. Por eso va `--protocol http2` (`ERP_PUENTE_PROTOCOLO` para cambiarlo).

## Activar (una vez, en la PC SISTEMAS11, con el código ya en `main`)

1. En Vercel no hace falta nada nuevo si ya están `BUZON_PV_LLAVE` y `KV_REST_API_URL` /
   `KV_REST_API_TOKEN`. Desplegar.
2. En la carpeta del repo (no en un worktree):
   `powershell -ExecutionPolicy Bypass -File scripts\activar-puente-remoto.ps1`.
   Agrega `ERP_PUENTE_REMOTO=1` a `.env.local`, vuelve a registrar la tarea, reinicia el bridge
   (el supervisor lo relanza en 15–60 s) y espera a que `/api/puente/salud` diga `tunel: true`.

## Diagnóstico

```powershell
Invoke-RestMethod https://unitam-pv-nt.vercel.app/api/puente/salud
Get-Content $env:ProgramData\unitam-bridge\bridge.out.log -Tail 60 | Select-String "puente"
Get-Content $env:ProgramData\unitam-bridge\puente-estado.json
```

La salud trae `tunel` (hay registro vigente), `latidoHaceS`, `tunelDesde`, `bridge`
(contestó `/erp/health`), `sql`, `circuito`, y `red.veredicto`:

| `red.veredicto`      | Significa                                                  | Remedio                                    |
| -------------------- | ---------------------------------------------------------- | ------------------------------------------ |
| `ok`                 | el 1433 del SQL contesta                                   | —                                          |
| `vpn-caida`          | no hay tarjeta de VPN                                      | conectar la VPN (el supervisor lo intenta) |
| `conflicto-de-rutas` | VPN arriba **y** otra tarjeta en la red del SQL (172.16.x) | ver abajo                                  |
| `sql-inalcanzable`   | VPN arriba, sin choque, y el SQL no contesta               | reconectar la VPN; si sigue, el servidor   |

**Caso real (28-oct): Wi-Fi de la oficina + VPN.** La PC tomó 172.16.7.95/16 del Wi-Fi de
`uniformesdetampico.com` con la VPN conectada, que empuja `172.16.0.0/16` por 172.17.23.133.
Las dos rutas chocan, el 1433 de 172.16.0.12 no contesta y el bridge decía «¿VPN conectada?».
Remedio, uno de:

- en la oficina, **desconectar la VPN** (la LAN ya llega al SQL) — o desconectar el Wi-Fi y
  quedarse sólo con la VPN;
- como administrador, rutas /32 al SQL por una sola tarjeta, p. ej. por la LAN:
  `route -p add 172.16.0.12 mask 255.255.255.255 <puerta del Wi-Fi> if <índice del Wi-Fi>`
  (o por la VPN: `route add 172.16.0.12 mask 255.255.255.255 172.17.23.133`). No lo hace
  ningún script: pide admin.

Otros: «ERP sin conexión · no hay internet en este equipo» es la laptop; los demás motivos son
del lado de la PC SISTEMAS11, nunca de quien atiende.

## Límites

- La PC SISTEMAS11 debe estar encendida, con sesión iniciada y con VPN (o en la LAN sin VPN).
- trycloudflare no tiene SLA ni garantía; Cloudflare lo ofrece para pruebas.
- Cada lectura hace laptop → Vercel → Cloudflare → PC → SQL: más lenta que el directo.
- El pedido va por el buzón (cola durable, idempotente); el puente sólo lleva lecturas y el flete.
- El límite de 240 GET/min del bridge se cuenta por IP de la laptop (`x-puente-cliente`).

## Qué se reemplaza con la infraestructura oficial

Cuando haya túnel con nombre (dominio + Cloudflare Access) o servidor de UNITAM: modo `servidor`
(`VITE_ERP_MODO=servidor`, `ERP_API_URL`, `ERP_API_KEY`, ver `tunel.md` y `api-v1-contrato.md`).
Entonces se quitan `ERP_PUENTE_REMOTO` de `.env.local`, `src/server/erp/puente.ts`,
`src/lib/erp/ruta-al-bridge.ts`, `bridge/puente-remoto.ts` y la llave `pvpuente:vigente` de Redis.
