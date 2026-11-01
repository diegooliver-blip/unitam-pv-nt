// ¿Hay Supabase configurado? — separado de `client.ts` a propósito.
//
// `client.ts` arrastra `@supabase/supabase-js` (≈200 KB de JS). El middleware
// global de autenticación (`auth-attacher.ts`) corre en el navegador en CADA
// llamada al servidor y lo primero que pregunta es esto; si la pregunta viviera
// junto al cliente, todo el SDK entraría a la carga inicial de la app aunque el
// entorno no tenga Supabase. Aquí sólo se leen las variables; el cliente se
// importa diferido, sólo cuando sí hay configuración.

export function leerEntorno() {
  // Use import.meta.env for client-side (Vite build-time replacement)
  // Fall back to process.env for SSR (server-side rendering)
  const SUPABASE_URL = import.meta.env["VITE_SUPABASE_URL"] || process.env["SUPABASE_URL"];
  const SUPABASE_PUBLISHABLE_KEY =
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] || process.env["SUPABASE_PUBLISHABLE_KEY"];
  return { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY };
}

/** ¿Hay Supabase configurado? Pregunta SIN construir el cliente: construirlo
 *  sin variables escribe un `console.error` y lanza, y quien solo quiere saber
 *  si hay sesión que adjuntar (el middleware de autenticación, en cada llamada
 *  al servidor) no tiene por qué hacer ruido en un entorno que a propósito no
 *  tiene Supabase (`AUTH_MODO=registrar`, desarrollo, CI). */
export function supabaseConfigurado(): boolean {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = leerEntorno();
  return Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
}
