# Túnel del ERP — de Vercel al bridge en la PC de UNITAM

Contrato: `docs/erp/api-v1-contrato.md`. Cliente del lado de Vercel:
`src/server/erp/cliente-api.server.ts` (funciones en `src/server/erp/{clientes,catalogo,salud}.ts`).
Prueba sin red: `npx tsx evals/datos/reglas-erp-proxy.ts`.

```
tablet ──sesión──▶ función de servidor en Vercel (guarda ERP_API_KEY)
       ──https + Bearer unt_… + CF-Access-Client-Id/Secret──▶ Cloudflare (Access valida el service token)
       ──túnel SALIENTE (cloudflared en la PC)──▶ http://127.0.0.1:8787/api/v1/* (bridge) ──VPN──▶ SQL
```

La PC **no abre puertos**: `cloudflared` sale hacia Cloudflare y por ahí entra el tráfico.
El bridge sigue escuchando sólo en `127.0.0.1`. Dos candados en serie: Cloudflare Access
(service token) frena a cualquiera que no sea Vercel antes de tocar la PC, y la API key del
bridge decide scopes, sucursal y límite por minuto.

> Nada de este documento lleva secretos reales. `<…>` es un valor que tú pones.

## 0 · Requisitos

- PC de UNITAM con Windows, encendida en horario de tienda, con la VPN al `SERVERDB` conectada
  y el bridge corriendo (`bridge/README.md`; `npm run erp:bridge`, puerto 8787).
- Una cuenta de Cloudflare con un dominio propio de UNITAM administrado ahí (p. ej.
  `<dominio-unitam>`). El hostname del túnel será `erp-api.<dominio-unitam>`.
- Acceso de administrador a Vercel (proyecto de PV-NT) para las variables de entorno.

## 1 · Instalar cloudflared como servicio de Windows

En PowerShell **como administrador**:

```powershell
winget install --id Cloudflare.cloudflared
cloudflared --version
cloudflared tunnel login          # abre el navegador; elige <dominio-unitam>
```

`login` deja `cert.pem` en `%USERPROFILE%\.cloudflared\`. Ese archivo administra túneles:
no lo copies a otro lado ni lo subas al repo.

## 2 · Crear el túnel con nombre y su hostname

```powershell
cloudflared tunnel create unitam-erp-bridge
# imprime el UUID del túnel y crea %USERPROFILE%\.cloudflared\<UUID>.json (credencial del túnel)
cloudflared tunnel route dns unitam-erp-bridge erp-api.<dominio-unitam>
```

Crea `C:\ProgramData\cloudflared\config.yml` (el servicio corre como SYSTEM y lee de ahí;
copia también `<UUID>.json` a esa carpeta):

```yaml
tunnel: <UUID>
credentials-file: C:\ProgramData\cloudflared\<UUID>.json
ingress:
  - hostname: erp-api.<dominio-unitam>
    path: ^/api/v1/
    service: http://127.0.0.1:8787
    originRequest:
      connectTimeout: 10s
  - service: http_status:404 # todo lo demás (incluido /erp/*) no sale a internet
```

Sólo `/api/v1/*` se publica: el alias `/erp/*` queda para la red de la tienda.

Instalar y arrancar el servicio:

```powershell
cloudflared --config C:\ProgramData\cloudflared\config.yml service install
sc.exe config cloudflared start= delayed-auto
sc.exe failure cloudflared reset= 86400 actions= restart/5000/restart/30000/restart/60000
Start-Service cloudflared
cloudflared tunnel info unitam-erp-bridge   # debe listar conexiones activas
```

El bridge también debe arrancar solo con Windows (tarea programada «Al iniciar» que corra
`npm run erp:bridge` en la carpeta del repo, con la VPN). Sin bridge, el túnel contesta 502.

## 3 · Cloudflare Access con service token para Vercel

En Cloudflare Zero Trust:

1. **Access → Service Auth → Service Tokens → Create**: nombre `vercel-pv-nt`, duración 1 año.
   Copia **Client ID** y **Client Secret** (el secreto se muestra una sola vez).
2. **Access → Applications → Add → Self-hosted**: dominio `erp-api.<dominio-unitam>`, ruta
   `api/v1/*`.
3. Política con acción **Service Auth** e _Include → Service Token → vercel-pv-nt_. Ninguna
   otra política (ni correo, ni «Everyone»).

Desde ahí, una petición sin `CF-Access-Client-Id` / `CF-Access-Client-Secret` válidos se
queda en Cloudflare y nunca llega a la PC.

## 4 · Emitir la API key del bridge

En la PC del bridge (necesita `ERP_BRIDGE_PEPPER` en `.env.local`, ver `.env.example`):

```powershell
npm run erp:keys -- crear --nombre vercel-prod `
  --scopes salud:leer,clientes:buscar,clientes:leer,listas:leer,precios:leer,catalogo:leer,existencias:leer,sucursales:leer,hilos:leer `
  --dias 90 --rpm 120
```

Agrega `--sucursal <CLAVE>` si la key debe quedar amarrada a una sola sucursal (la
sucursal la decide la key, nunca la URL). El secreto `unt_…` se imprime **una vez**: va
directo a Vercel, no a un archivo, chat ni correo. Agrega scopes (`posiciones:leer`,
`logotipos:leer`, …) sólo cuando haya una función de servidor que los use.

## 5 · Variables en Vercel

Vercel → proyecto → Settings → Environment Variables → **Production** (y Preview sólo si se
quiere probar contra el ERP real), tipo _Sensitive_:

| Variable                  | Valor                              |
| ------------------------- | ---------------------------------- |
| `ERP_API_URL`             | `https://erp-api.<dominio-unitam>` |
| `ERP_API_KEY`             | el `unt_…` del paso 4              |
| `CF_ACCESS_CLIENT_ID`     | Client ID del paso 3               |
| `CF_ACCESS_CLIENT_SECRET` | Client Secret del paso 3           |

Ninguna lleva prefijo `VITE_`. `ERP_API_URL` exige `https` (http sólo a `127.0.0.1`), y
el par `CF_ACCESS_*` va completo o no va; si no, las funciones contestan
`SERVICIO_NO_CONFIGURADO` sin llamar. Redespliega para que tomen efecto.

**Región y duración de las funciones.** Se dejan los valores del proyecto: región `iad1`
(Washington; Vercel no tiene región en México y `iad1` queda a ~50–60 ms de Tampico y cerca
de los demás servicios del proyecto) y Fluid Compute con su `maxDuration` por omisión
(300 s), que cubre de sobra el tope más largo del cliente (artículo, 45 s). Por eso no hay
`vercel.json` ni cambio en `vite.config.ts`. Si se mueve la región, se hace en Settings →
Functions, para todo el proyecto.

## 6 · Probar con curl

Desde cualquier equipo (PowerShell; los valores se pegan en la sesión, no en un archivo):

```powershell
$h = @("-H", "Authorization: Bearer $env:ERP_API_KEY",
       "-H", "CF-Access-Client-Id: $env:CF_ACCESS_CLIENT_ID",
       "-H", "CF-Access-Client-Secret: $env:CF_ACCESS_CLIENT_SECRET")
curl.exe -s @h https://erp-api.<dominio-unitam>/api/v1/salud
curl.exe -s @h "https://erp-api.<dominio-unitam>/api/v1/clientes?q=uni"
curl.exe -s -o NUL -w "%{http_code}`n" https://erp-api.<dominio-unitam>/api/v1/salud   # sin cabeceras: 403 de Access
```

Esperado: `{ "datos": …, "origen": "vivo", "al": … }`; sin cabeceras, Access responde 403
sin tocar la PC; con Access y sin key, el bridge responde 401. Luego, en la app desplegada,
la función `salud` (`src/server/erp/salud.ts`) debe devolver `origen: "vivo"`.

Depurar del lado de Vercel: cada llamada deja una línea `{"evento":"erp-api","ruta":…,
"status":…,"fallo":…,"intentos":…,"ms":…}` en los logs de la función, sin host, key ni
query. El error que ve la pantalla trae `ref <requestId>` para encontrar esa línea.

## 7 · Rotación

- **API key (cada 90 días o si se filtra):** `npm run erp:keys -- rotar <id>` emite la nueva y
  deja la vieja válida hasta la fecha que imprime. Pega la nueva en `ERP_API_KEY`, redespliega,
  verifica `salud`, y después `npm run erp:keys -- revocar <id-viejo>`. Si se filtró, revoca
  de inmediato (habrá unos minutos de «no autorizado» hasta redesplegar).
- **Service token de Access (anual):** crea uno nuevo, agrégalo a la política junto al viejo,
  cambia `CF_ACCESS_*` en Vercel, redespliega, y quita el viejo de la política y bórralo.
- **Credencial del túnel:** si la PC se reinstala o se pierde, `cloudflared tunnel delete
unitam-erp-bridge` desde otro equipo con `cert.pem`, y repetir el paso 2.

## 8 · Si la VPN o la PC se caen

| Falla                     | Qué pasa                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| VPN caída, bridge vivo    | El bridge sirve el último **snapshot** (`origen: "snapshot"`, aviso `X-Erp-Aviso`); clientes nunca: dan 503.        |
| Bridge caído, túnel vivo  | Cloudflare responde 502 → la función contesta «El ERP no responde» (`INTERNO`, con referencia).                     |
| PC apagada / sin internet | El túnel no tiene conexiones → 502/530 → el mismo mensaje. Vercel reintenta UNA vez sólo si falló la red.           |
| Key vencida o revocada    | 401 → `SERVICIO_NO_CONFIGURADO` «la conexión con el ERP no está autorizada»: es tarea de Sistemas, no de mostrador. |
| Demasiadas consultas      | 429 del bridge → `DEMASIADAS_PETICIONES` con los segundos de `Retry-After`.                                         |

En la tablet, la copia local del bridge (`src/lib/erp/bridge-cliente.ts`) sigue mostrando
la última respuesta buena con su edad en el pie; el pedido no se bloquea por catálogo, pero
los precios y existencias se marcan «sin verificar» hasta que el ERP vuelva.
