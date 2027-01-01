# Armar la carpeta INSTALADORES Vn para IIS · guion

Qué hacer cuando Diego dice «arma la carpeta». Junta lo aprendido de la V9 a la V12 (30-dic-2026). Detalle de cada pieza:
`instalador-iis/README.md`. **Sólo se arma cuando Diego lo pide**; mientras, los cambios se acumulan en `main`.

## Dónde estamos (30-dic-2026)

- Servidor `http://172.16.0.17:50797`: sigue sirviendo el sitio de la V12. Comprobarlo siempre antes (paso 0).
- Última carpeta: `Escritorio\INSTALADORES V12` + zip (28-dic, commit `11dd94b7`, sitio `index-CsmgBwBI.js`).
  Copia de regreso: `Escritorio\INSTALADORES V11.3 (para regresar)`.
- **La que sigue es la V13.** Lo que trae de más que la V12, con `git log --oneline 11dd94b7..HEAD`:

| Commit | Qué lleva | Sitio | Bridge | Instalador |
|---|---|---|---|---|
| `65e10126` | Cliente nuevo: «Pagar ahora» llega a «¿A nombre de quién?»; si el ERP no puede dar de alta se dice antes de cobrar | sí | **sí** | `comprobar.ps1` (avisa del permiso) |
| `32567b99` | Tienda o almacén por talla, en la ficha y en el resumen; texto bordado completo a ALM PT; «Existencias» chico | sí | no | no |

- Por eso la V13 lleva **sitio nuevo, bridge nuevo y `instalar\` del repo**: ya no es «el instalador de la V11.3 byte por
  byte». Lo que cambió ahí es una sola línea de `comprobar.ps1` (y el SQL de permisos sugeridos), no el camino de instalación.

## Pasos

0. **Mirar qué corre hoy:** `curl -s http://172.16.0.17:50797/` y buscar `index-*.js`; `curl .../erp/ping`. Un 502 = bridge
   abajo; tiempo agotado = VPN, no es el sitio.
1. **Repo listo:** `main` limpio y subido; batería sin fallas nuevas; `e2e/v123` y `e2e/v140` en verde.
   Sin `graphify-out/.rebuild.lock` y con `.output` borrado.
2. **Compilar el sitio, siempre con el script** (a mano se pierde la dirección pública del QR):
   `node instalador-iis/compilar-sitio.mjs`
3. **Compilar el bridge** (PowerShell):
   `npx esbuild bridge/servidor.ts --bundle --platform=node --format=esm --target=node22 --outfile=bridge.mjs --tsconfig=bridge/tsconfig.json --banner:js="import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);"`
4. **Armar `Escritorio\INSTALADORES V13`:**

| En la carpeta | Sale de |
|---|---|
| `sitio\server`, `sitio\public`, `sitio\nitro.json` | `.output\` recién compilado |
| `sitio\sostener-conexiones.mjs` | `instalador-iis\sitio\` |
| `bridge\dist\bridge.mjs` | paso 3 |
| `instalar\`, `INSTALAR.cmd`, `COMPROBAR.cmd`, `DIAGNOSTICO.cmd`, `REPARAR.cmd`, `config\*.ejemplo` | `instalador-iis\` |
| `node\`, `instaladores\*.msi`, `LEEME-INSTALACION.md` | carpeta anterior (V12), tal cual |
| `config\bridge.env`, `config\servidor.env` | carpeta anterior (V12), tal cual: usuario `claude_sistemas` (nunca `sa`) y `RELEVO_LLAVE_SERVIDOR`, la misma de Vercel |
| `sql\` | lo pendiente de `docs/erp/PARA-SISTEMAS-2026-12-28.md`, más `PERMISO-ALTA-DE-CLIENTES.sql` |
| `VERSION.txt` | como el de la V12: versión, `qr-publico=https://unitam-pv-nt.vercel.app`, paquete, commits de sitio y bridge |
| `PARA LA ING DULCE.txt` | el de la V12 con versión y sección «EN EL SQL» al día |

5. **Probar LA CARPETA, no el código** (en la V12 esto encontró una falla que sólo salía detrás de IIS):
   - `node instalador-iis/lanzar-carpeta.mjs "<carpeta>" "<trabajo>"`
   - `npx tsx scripts/firmar-sesion-de-prueba.ts "<trabajo>/programdata/unitam-bridge/sesion.secreto"` → `FIRMA_IIS`
   - `npx playwright test -c e2e/iis.config.ts` (4 de 4 en la V12)
   - Matar los tres procesos y borrar `bridge\dist\.snapshot` de la carpeta: son datos del ERP.
6. **Zip** de la carpeta completa (unos 245 MB). Se entrega el zip, no la carpeta suelta, por USB o canal seguro: lleva la
   contraseña del SQL.
7. **Dejar una sola carpeta de regreso** (la V12, que es lo que corre hoy) y anotar en `docs/roadmap.json` y en la memoria:
   commit, paquete y qué falta. Al quedar instalada, comprobar con el paso 0 que el paquete servido es el nuevo.

## Lo que ya salió mal, para no repetirlo

- No mandar otra versión sin ver la causa: pedir captura completa o el zip de `DIAGNOSTICO.cmd`.
- Todo cambio de `.env` viaja en el paquete y lo aplica el instalador; nunca «que lo edite Sistemas».
- Nunca `icacls /inheritance:r` con `/T`. Ningún programa nativo se llama directo en los `.ps1`; van en ASCII con BOM.
- El simulador no ejecuta INSTALAR: un paso nuevo del instalador no está probado hasta correr en un IIS real, y se dice así.
- Una función de servidor nueva no tiene `ERP_API_URL` en IIS: consulta al bridge local con la sesión (`llamarApi`).

## Lo que tiene que correr Sistemas

La lista vigente, con estado y scripts, es `docs/erp/PARA-SISTEMAS-2026-12-28.md`. Al 30-dic, en orden:

1. **URGENTE** · `docs/erp/PERMISO-ALTA-DE-CLIENTES.sql`: SELECT, INSERT y DELETE en `SEGURIDAD.dbo.pvClienteSAT` para
   `claude_sistemas`. Sin él ningún cliente nuevo se da de alta. No depende de la carpeta ni pide reiniciar nada.
2. **Cambio B de `spu_Pedidos_Ins_Upd`** (`docs/erp/FOLIO-UNICO-para-Sistemas.md`, §B): que el escritorio no repita folio.
3. **`Usp_InsSolicitudLogoPv` v1** (`docs/erp/INSTALAR-Usp_InsSolicitudLogoPv.md`) y su EXECUTE para `claude_sistemas`.

«Tienda o almacén» **no** pide nada en el SQL: la v4.9 ya instalada recibe `cant_tienda` y `cant_almpt`.

Para saber si el permiso 1 ya está: `GET /erp/salud-escritura` del bridge debe decir `puedeAltaCliente: true`. Entonces falta
un alta real en PRUEBAS, con autorización de Diego.
