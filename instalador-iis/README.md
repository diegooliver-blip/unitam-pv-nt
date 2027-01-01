# Instalador de IIS (carpeta «INSTALADORES Vn»)

Lo que se entrega al servidor de UNITAM (IIS + URL Rewrite + ARR como proxy; la aplicación corre en Node).
Hasta la V7 estos archivos vivían sólo en la carpeta del Escritorio; desde la V8 se arman desde aquí.

## Qué hay

| Ruta                           | Qué es                                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------------------- |
| `INSTALAR.cmd`                 | Entrada del instalador (pasa los parámetros a `instalar\instalar-todo.ps1`).              |
| `COMPROBAR.cmd`                | Revisa la instalación; `-Reiniciar web|bridge|todo`.                                      |
| `DIAGNOSTICO.cmd`              | Junta bitácoras y estado en un `.zip` (claves tapadas).                                   |
| `instalar\*.ps1`               | Instalador, supervisor de Node, comprobación, desinstalar, diagnóstico (PowerShell 5.1). |
| `instalar\web.config.plantilla`| Reglas de URL Rewrite: `/erp/*` → bridge, lo demás → web.                                 |
| `config\*.ejemplo`             | Variables de la web y del bridge (sin credenciales).                                      |
| `sitio\sostener-conexiones.mjs`| Precarga de Node: la web sostiene sus conexiones más que el proxy de IIS.                 |
| `simulador-iis.mjs`            | Proxy que aplica el `web.config` y se porta como ARR, para probar la carpeta sin IIS.     |

## Armar la carpeta

Guion completo, de principio a fin: `docs/ARMAR-CARPETA-IIS.md`. `lanzar-carpeta.mjs` levanta la carpeta para probarla.

En **PowerShell**, desde la raíz del repo:

```powershell
node instalador-iis/compilar-sitio.mjs
npx esbuild bridge/servidor.ts --bundle --platform=node --format=esm --target=node22 --outfile=bridge.mjs --tsconfig=bridge/tsconfig.json --banner:js="import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);"
```

`compilar-sitio.mjs` fija las cuatro variables `VITE_*` (bridge por el mismo sitio, modo directo, sin puente y
**`VITE_URL_PUBLICA`**, la dirección pública del QR), compila y **abre el paquete para comprobar que las lleva**.
No compilar el sitio de IIS con `npm run build` a mano: la V7 y la V8 salieron así sin la dirección pública y el
QR sólo funcionaba dentro del wifi de UNITAM (4-dic-2026). `VERSION.txt` lleva la línea
`qr-publico=https://…`, que `COMPROBAR.cmd` usa para revisar que el servidor alcanza ese sitio.

La carpeta lleva: `sitio\` (`.output\server`, `.output\public`, `.output\nitro.json` y
`sitio\sostener-conexiones.mjs`), `bridge\dist\bridge.mjs`, `node\` (Node portable, el mismo de la versión
anterior), `instaladores\` (los `.msi` de URL Rewrite y ARR), `instalar\`, `config\*.ejemplo`, los tres `.cmd`,
`LEEME-INSTALACION.md` y `VERSION.txt`. De `.env` llenos sólo dos, y **nunca** en git
(`config/*.env` está ignorado): `config\bridge.env` con el usuario del SQL (V9.2) y
`config\servidor.env` con **`RELEVO_LLAVE_SERVIDOR`** (V11), la misma llave del sitio
público (Vercel); `INSTALAR` las aplica y `COMPROBAR` prueba el QR con ella. Sin esa
llave el QR del celular no funciona desde el servidor de IIS.

## Probar sin IIS

```
node instalador-iis/simulador-iis.mjs "<carpeta>" 50897 3197 http://127.0.0.1:8797
```

con la web de la carpeta en el 3197 y su bridge en el 8797 (`ERP_PUENTE_REMOTO=0`, `BUZON_PV_LLAVE` vacía,
`ERP_ALTA_CLIENTE_REAL=0`). Para que el navegador NO esté en contexto seguro (como `http://172.16.0.17:50797`),
abrirlo con `--host-resolver-rules="MAP servidor.lan 127.0.0.1"` y entrar por `http://servidor.lan:50897`.
El simulador no prueba el instalador, las tareas programadas ni HTTP.sys.

## Seguridad (V11, auditoría del 14-dic-2026)

- **`/erp/*` pide la sesión de quien entró.** El sitio manda la cabecera `X-Unitam-Sesion`
  y el bridge la exige. `INSTALAR` deja `ERP_BRIDGE_LEGADO_SIN_LLAVE=0` cuando el sitio del
  paquete ya la manda; si el sitio es un V10 viejo lo deja en `1` y lo AVISA (o se fuerza con
  `-LegadoSinSesion`). En legado cualquiera que alcance el servidor lee clientes y pedidos.
- **Nunca `sa`.** Con `sa` en `config\bridge.env` la instalación se detiene (`-PermitirSa`
  la deja pasar, anotado como riesgo). Usuarios sugeridos: `instalar\usuarios-sql-sugeridos.sql`
  (uno de lectura y otro con EXECUTE del pedido y del alta: `UNITAM_SQL_USER_ESCRITURA` y
  `UNITAM_SQL_PASSWORD_ESCRITURA`). El instalador no crea usuarios de SQL.
- **HTTPS.** Sin `-Thumbprint` la instalación sigue (un servidor interno sin certificado no
  debe quedarse sin instalar) pero avisa en rojo: usuario, contraseña y sesión viajan en
  claro. `-ExigirHttps` la detiene si falta el certificado.
- **Cifrado al SQL.** `UNITAM_SQL_ENCRYPT=true` en cuanto el SQL Server hable TLS 1.2;
  `UNITAM_SQL_TRUST_CERT=true` acepta su certificado autofirmado (cifra, no autentica).
- **El secreto de las sesiones** (`%ProgramData%\unitam-bridge\sesion.secreto`) queda sólo
  para SYSTEM y Administradores. Borrarlo cierra todas las sesiones.
