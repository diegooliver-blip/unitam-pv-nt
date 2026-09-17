# CSP y permisos del navegador

Las cabeceras viven en `src/lib/cabeceras-seguridad.ts` y se aplican desde
`src/start.ts` como middleware de petición de Start — no en `vercel.json`. Motivo:
el middleware corre en `npm run dev`, en `vite preview`, en el `node-server` local
y en la función de Vercel, con el mismo valor en los cuatro. Un `vercel.json` solo
existiría en producción, que es el peor sitio para descubrir una directiva mal puesta.

## Qué permite cada directiva y qué la obliga

| Directiva         | Valor                                                                   | Lo obliga                                                                                                                                                                                                                                                                                                                                                          |
| ----------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `default-src`     | `'self'`                                                                | Base: lo que no tenga regla propia, solo de esta app.                                                                                                                                                                                                                                                                                                              |
| `script-src`      | `'self' 'unsafe-inline'`                                                | Start emite sus scripts de hidratación en línea y sin nonce (`$tsr-stream-barrier` y el estado deshidratado del router, al final del HTML servido). Llevan estado por petición: tampoco valen hashes. **No hay `'unsafe-eval'`**: ningún bundle de cliente usa `new Function(`.                                                                                    |
| `style-src`       | `'self' 'unsafe-inline' https://fonts.googleapis.com`                   | Tres cosas: el HTML de SSR trae atributos `style="color:var(--tinta)"` y similares; `react-style-singleton/dist/es2015/singleton.js:5` inyecta un `<style>` en caliente (lo arrastra `react-remove-scroll`, que usan los diálogos de Radix); y Google Fonts sirve la hoja. Tailwind v4 **no** lo necesita: compila a `/assets/styles-*.css`.                       |
| `font-src`        | `'self' https://fonts.gstatic.com`                                      | Geist y Geist Mono, enlazadas en `src/routes/__root.tsx:97-101`.                                                                                                                                                                                                                                                                                                   |
| `img-src`         | `'self' data: blob: https://azureblobunitamadmin.blob.core.windows.net` | `data:`/`blob:` son de la casa: firma del cliente (`src/components/FirmaCliente.tsx:58`), QR del pedido (`Paso3Bordado.tsx:1758`) y previsualizaciones de bordado (`src/lib/estudio-logo.ts:232`, `logo-banco.ts:200`, `logo-imagen.ts:182`) salen de un canvas. El blob de Azure es de donde baja el arte real de cada logotipo (`src/lib/logos-norte-url.ts:5`). |
| `connect-src`     | `'self' <origen de Supabase>`                                           | Único destino al que llama el navegador. El origen se lee del entorno (`VITE_SUPABASE_URL` / `SUPABASE_URL`) igual que `src/integrations/supabase/client.ts`; no se escribe el id del proyecto a mano. Si falta la variable, el servidor lo avisa por consola en vez de bloquear en silencio.                                                                      |
| `frame-ancestors` | `'none'`                                                                | La app no se embebe en ningún lado.                                                                                                                                                                                                                                                                                                                                |
| `base-uri`        | `'self'`                                                                | Nadie reescribe la base de las URLs relativas.                                                                                                                                                                                                                                                                                                                     |
| `form-action`     | `'self'`                                                                | Los formularios solo postean a esta app.                                                                                                                                                                                                                                                                                                                           |
| `object-src`      | `'none'`                                                                | Sin `<object>`, sin applets.                                                                                                                                                                                                                                                                                                                                       |

Además: `Permissions-Policy: microphone=(self), camera=(), geolocation=(), payment=()`,
`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
`X-Frame-Options: DENY` (compañero heredado de `frame-ancestors`) y
`Strict-Transport-Security: max-age=63072000; includeSubDomains`.

El micrófono queda abierto al propio origen porque RENO dicta con la Web Speech API
(`src/components/reno/Reno.tsx:151` y `:283`). Cámara, geolocalización y pagos: cerrados.

## Lo que NO se abrió, y por qué

- **OpenAI.** `src/lib/reno/cerebro.ts:33` llama a `api.openai.com`, pero dentro de un
  `createServerFn` (`cerebro.ts:671`): corre en el servidor, donde la CSP del documento
  no rige. Ponerlo en `connect-src` solo regalaría un destino de exfiltración al navegador.
- **`wss:` de Supabase.** Realtime viaja en el bundle pero no se usa (no hay una sola
  llamada a `.channel(` en `src/`). El día que se use: `wss://<proyecto>.supabase.co`.
- **`upgrade-insecure-requests`.** Las ligas de rastreo de Estafeta y Grupo Vencedor
  (`src/lib/paqueteria.ts:115,119`) son `http://` y no tienen versión segura; forzar el
  upgrade las rompería.

## Si mañana se usa un motor de voz remoto

Hoy el dictado es la Web Speech API del navegador: el audio lo maneja el propio navegador
y **no pasa por `connect-src`**, por eso RENO dicta sin que la CSP tenga un hueco de red.
Si se cambiara a un motor remoto (transcripción por API, o voz por streaming), habría que
abrir —y solo entonces—: `connect-src` con el origen del proveedor, más `wss://…` si el
audio va por WebSocket en vez de por POST; `media-src blob:` si la respuesta se reproduce
desde un `MediaSource` o un `Blob` de audio; y `worker-src 'self' blob:` si el SDK levanta
un AudioWorklet. Nada de eso está abierto ahora, y no debe abrirse "por si acaso": cada
origen en `connect-src` es una salida por donde se pueden ir datos de clientes.

## Deuda declarada: el `'unsafe-inline'` de `script-src`

Es la única directiva relajada, y se relajó por el framework, no por comodidad. Start acepta
un nonce (`router.options.ssr.nonce`, ver `@tanstack/router-core/dist/esm/ssr/ssr-server.js:286`)
alimentado desde el contexto de petición, pero conectarlo obliga a rehacer el entry de SSR
(`src/server.ts`) para generar el nonce antes de renderizar y pasárselo al handler. Es un
cambio de arquitectura de SSR, no de cabeceras.
