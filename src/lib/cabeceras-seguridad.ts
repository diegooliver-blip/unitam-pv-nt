/* Cabeceras de seguridad de UNITAM PV-NT · CSP, Permissions-Policy e higiene.
 *
 * ── POR QUÉ AQUÍ Y NO EN OTRO LADO ──────────────────────────────────────────
 *
 * Se evaluaron las tres opciones reales de este stack:
 *
 * 1. `vercel.json` con `headers`. Descartada. Nitro construye esta app con su
 *    preset de Vercel, que emite Build Output API v3 (`.vercel/output`): el
 *    enrutado sale del `config.json` que genera el preset, no del `vercel.json`
 *    del repo, así que la precedencia de `headers` depende del builder y no es
 *    verificable desde aquí. Y sobre todo: `vercel.json` no existe en `npm run
 *    dev` ni en `vite preview`. Una CSP que solo aparece en producción es una
 *    CSP que se rompe en producción — el mostrador se quedaría sin logotipos un
 *    lunes a las 9:00 sin que nadie lo hubiera visto antes.
 *
 * 2. `vercel.ts` con `@vercel/config`. Descartada por lo mismo, más un motivo
 *    extra: `@vercel/config` no está instalado y ataría el repo al proveedor.
 *
 * 3. Middleware de petición de Start (esto). Elegida. Corre dentro del handler
 *    de Nitro/h3, o sea en dev, en `vite preview`, en el `node-server` local y
 *    en la función de Vercel — la misma cabecera en los cuatro. Es el único
 *    sitio donde `curl -sI http://localhost:4174/` sirve como evidencia de lo
 *    que verá el navegador en producción.
 *
 * Límite conocido de esta opción: los archivos de `public/` y `assets/` los
 * sirve el CDN de Vercel sin pasar por la función, así que no llevan estas
 * cabeceras. No importa para lo que aquí se protege: la CSP, `frame-ancestors`
 * y `Permissions-Policy` solo tienen efecto sobre la respuesta del DOCUMENTO
 * HTML, y ese documento siempre se renderiza en el servidor, siempre por aquí.
 */

import { modoDeConexion } from "@/lib/erp/modo-de-conexion";

/** Origen del backend de Supabase, resuelto igual que en
 * `src/integrations/supabase/client.ts`: primero la variable del build de Vite,
 * luego la del servidor. No se escribe el id del proyecto a mano en ningún
 * lado; si mañana cambia el entorno, la CSP cambia con él. */
function origenSupabase(): string | undefined {
  const url = import.meta.env["VITE_SUPABASE_URL"] || process.env["SUPABASE_URL"];
  if (!url) return undefined;
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

/** El bridge del ERP (`VITE_ERP_BRIDGE_URL`, p. ej. http://127.0.0.1:8787 en la
 *  PC de la tienda con VPN). El NAVEGADOR de la tablet le habla directo
 *  (`src/lib/erp/bridge-cliente.ts`): sin su origen en `connect-src`, la CSP
 *  bloqueaba clientes, existencias e historial y la pantalla decía «ERP sin
 *  conexión» aunque el bridge estuviera arriba (encontrado 2026-10-06).
 *
 *  api v1 (2026-10-07): en modo `servidor` (`modo-de-conexion.ts`) el
 *  navegador ya no le habla al bridge —lo hacen las server fns—, así que su
 *  origen SALE de `connect-src`. Sólo el modo `directo` lo vuelve a permitir. */
function origenBridge(): string | undefined {
  const url = import.meta.env["VITE_ERP_BRIDGE_URL"] || process.env["VITE_ERP_BRIDGE_URL"];
  const modo = modoDeConexion({
    VITE_ERP_MODO: import.meta.env["VITE_ERP_MODO"] || process.env["VITE_ERP_MODO"],
    VITE_ERP_BRIDGE_URL: url,
  });
  if (!url || modo !== "directo") return undefined;
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

/** Almacén del arte de los logotipos (`src/lib/logos-norte-url.ts:5`). */
const BLOB_LOGOTIPOS = "https://azureblobunitamadmin.blob.core.windows.net";

export function politicaDeContenido(): string {
  const supabase = origenSupabase();
  const bridge = origenBridge();

  const directivas: Array<[string, Array<string>]> = [
    // Todo lo que no tenga directiva propia: solo de esta app.
    ["default-src", ["'self'"]],

    /* `'unsafe-inline'` NO es opcional aquí y no se esconde: TanStack Start
     * emite sus scripts de hidratación EN LÍNEA y sin nonce —el barrier de
     * stream, la restauración de scroll y el estado deshidratado del router—.
     * Llevan estado por petición, así que tampoco se pueden fijar por hash.
     *
     * Lo que sí se sostiene: NO hay `'unsafe-eval'`. Se verificó que ningún
     * bundle de cliente construido usa `new Function(`, así que la CSP puede
     * cerrar el eval aunque tenga que dejar abierto el inline.
     *
     * Cómo se cierra el día que se quiera: Start acepta
     * `router.options.ssr.nonce` (`@tanstack/router-core/ssr/ssr-server.js:286`)
     * alimentado desde el contexto de petición. Requiere rehacer el entry de
     * SSR (`src/server.ts`) para generar el nonce antes de renderizar y
     * pasárselo al handler. Es un cambio de arquitectura de SSR, no de
     * cabeceras, y se deja declarado en `docs/CSP-Y-PERMISOS.md`.
     *
     * `'wasm-unsafe-eval'` NO abre el eval de JavaScript: solo deja compilar
     * WebAssembly. Sin él, el navegador no arrancaba el detector de logotipos
     * (onnxruntime-web) ni vtracer, y en producción todo caía al clásico sin
     * que nadie lo viera. */
    ["script-src", ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'"]],

    /* Tres cosas obligan el `'unsafe-inline'`, comprobadas en el HTML servido y
     * en el árbol de dependencias, no supuestas:
     *  1. El HTML de SSR trae atributos `style="…"` (los tokens de la hoja:
     *     `style="color:var(--tinta)"`, la regla de la portada, etc.).
     *  2. `react-style-singleton/dist/es2015/singleton.js:5` inyecta un
     *     `<style>` en caliente — lo arrastra `react-remove-scroll`, que usan
     *     los diálogos y popovers de Radix.
     *  3. Google Fonts sirve la hoja desde `fonts.googleapis.com`.
     * Tailwind v4, en cambio, NO lo necesita: compila a `/assets/styles-*.css`,
     * un archivo enlazado y de origen propio. */
    ["style-src", ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"]],

    // Geist, Geist Mono, Playfair Display y Montserrat (`src/routes/__root.tsx`).
    ["font-src", ["'self'", "https://fonts.gstatic.com"]],

    /* `data:` y `blob:` son de la casa, no una concesión: la firma del cliente
     * (`src/components/FirmaCliente.tsx:58`), el QR del pedido
     * (`Paso3Bordado.tsx:1758`) y las previsualizaciones del bordado
     * (`src/lib/estudio-logo.ts:232`, `logo-banco.ts:200`, `logo-imagen.ts:182`)
     * salen todas de un canvas como data URL. El blob de Azure es de dónde baja
     * el arte real de cada logotipo. */
    /* El bridge sirve las imágenes de logotipos del NT (2026-10-19,
     * `bridge/logotipos-lectura.ts`). */
    ["img-src", ["'self'", "data:", "blob:", BLOB_LOGOTIPOS, ...(bridge ? [bridge] : [])]],

    /* Los orígenes a los que el NAVEGADOR llama por XHR/fetch: Supabase y el
     * bridge del ERP (sólo lectura, en la PC de la tienda).
     *
     * OpenAI no entra: `src/lib/reno/cerebro.ts:33` pega a
     * `api.openai.com`, pero lo hace dentro de un `createServerFn`
     * (`cerebro.ts:671`), o sea en el servidor, donde la CSP del documento no
     * rige. Abrirle un hueco sería regalar un destino de exfiltración a cambio
     * de nada.
     *
     * `wss:` tampoco entra: Supabase Realtime viaja en el bundle pero no se usa
     * (no hay una sola llamada a `.channel(` en `src/`). */
    ["connect-src", ["'self'", ...(supabase ? [supabase] : []), ...(bridge ? [bridge] : [])]],

    // La app no se embebe en ningún lado. Equivale a X-Frame-Options: DENY.
    ["frame-ancestors", ["'none'"]],
    // Nadie reescribe la base de las URLs relativas.
    ["base-uri", ["'self'"]],
    // Los formularios solo postean a esta app.
    ["form-action", ["'self'"]],
    // Sin Flash, sin applets, sin <object>.
    ["object-src", ["'none'"]],
  ];

  /* Nota deliberada: NO se añade `upgrade-insecure-requests`. Las ligas de
   * rastreo de Estafeta y Grupo Vencedor (`src/lib/paqueteria.ts:115,119`) son
   * `http://` y no tienen versión segura; forzar el upgrade las rompería. */

  return directivas.map(([nombre, valores]) => `${nombre} ${valores.join(" ")}`).join("; ");
}

/** Permisos de API del navegador.
 *
 * El micrófono se queda abierto para el propio origen porque el dictado usa la
 * Web Speech API (`src/lib/voz/escucha.ts`, `SpeechRecognition`). Al
 * 2026-09-28 ninguna pantalla monta ese dictado (el `Reno.tsx` que antes se
 * citaba aquí ya no existe); si se retira del todo, esto pasa a
 * `microphone=()`. Cámara,
 * geolocalización y pagos no los usa nadie en esta app, y en un mostrador con
 * datos de clientes lo que no se usa se cierra. */
export const POLITICA_DE_PERMISOS = "microphone=(self), camera=(), geolocation=(), payment=()";

let memoria: Record<string, string> | undefined;

/** Las cabeceras, calculadas en la PRIMERA petición y no al importar el módulo.
 *
 * Por qué perezosa: en Vercel las variables de entorno se inyectan en el
 * proceso de la función, y `SUPABASE_URL` puede no estar leída todavía cuando
 * se evalúa el módulo. Calcularla al primer request garantiza que la CSP ve el
 * mismo entorno que ve el cliente de Supabase. */
export function cabecerasDeSeguridad(): Record<string, string> {
  if (memoria) return memoria;

  /* Hueco declarado, no silencioso (regla de `CLAUDE.md`): si no hay origen de
   * Supabase, `connect-src` queda en `'self'` y el navegador bloquearía todas
   * las llamadas al backend. Eso no puede descubrirse mirando una pantalla en
   * blanco en el mostrador: se dice aquí, en el arranque del servidor. */
  if (!origenSupabase()) {
    console.warn(
      "[seguridad] Sin SUPABASE_URL/VITE_SUPABASE_URL: connect-src queda en 'self' y " +
        "el navegador bloqueará las llamadas a Supabase. Configura la variable en el entorno.",
    );
  }

  memoria = {
    "content-security-policy": politicaDeContenido(),
    "permissions-policy": POLITICA_DE_PERMISOS,
    // El navegador respeta el content-type declarado y no adivina.
    "x-content-type-options": "nosniff",
    // Al salir a otro sitio solo viaja el origen, y nunca de https a http.
    "referrer-policy": "strict-origin-when-cross-origin",
    // Compañero heredado de `frame-ancestors 'none'`, para navegadores viejos.
    "x-frame-options": "DENY",
    // Dos años de HTTPS obligatorio. Sobre http el navegador la ignora, así que
    // es inofensiva en local y efectiva en el dominio desplegado.
    "strict-transport-security": "max-age=63072000; includeSubDomains",
  };
  return memoria;
}

/** Escribe las cabeceras sobre una respuesta ya formada.
 *
 * Tolerante a propósito: hay respuestas (redirecciones construidas por el
 * runtime) cuyos headers vienen sellados y lanzan al escribirlos. Una cabecera
 * que no se pudo poner no puede tumbar un pedido en mostrador.
 */
export function aplicarCabecerasDeSeguridad(response: Response): Response {
  for (const [nombre, valor] of Object.entries(cabecerasDeSeguridad())) {
    try {
      response.headers.set(nombre, valor);
    } catch {
      break;
    }
  }
  return response;
}
