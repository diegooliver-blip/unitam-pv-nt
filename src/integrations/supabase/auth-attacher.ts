// Integración de Supabase para UNITAM PV-NT.
import { createMiddleware } from "@tanstack/react-start";
import { supabaseConfigurado } from "./configurado";

/* Adjunta el bearer de Supabase a cada llamada de función de servidor.
 *
 * Se registra como `functionMiddleware` global en `src/start.ts`; sin eso el
 * navegador nunca manda el token en los RPC.
 *
 * ── SIN SUPABASE CONFIGURADO, NO SE ADJUNTA NADA Y SE SIGUE ────────────────
 *
 * EL DEFECTO QUE ESTO CIERRA, y es de los caros. `supabase` es un Proxy que
 * construye el cliente al primer acceso, y `createSupabaseClient` LANZA si
 * faltan `SUPABASE_URL` o `SUPABASE_PUBLISHABLE_KEY`. Como este middleware es
 * GLOBAL, ese throw se llevaba por delante TODA función de servidor del
 * sistema: el relevo del logotipo por QR, el cerebro de RENO y el cotizador.
 *
 * Lo que se veía en mostrador: el cliente escanea el código, elige su foto, y
 * el celular contesta «No se pudo leer la imagen. Intenta con otra.» —un
 * mensaje que culpa al archivo— mientras la tablet se queda esperando para
 * siempre, porque su sondeo se traga el mismo error con un `.catch` vacío. Dos
 * pantallas mintiendo por una variable de entorno que falta.
 *
 * Adjuntar un token es opcional por definición: cuando no hay sesión no se
 * manda ninguno y la llamada sigue —eso ya lo hacía—. Que TAMPOCO haya un
 * Supabase configurado es el mismo caso: no hay token que adjuntar. Lo
 * correcto es seguir sin cabecera, no tumbar la petición.
 *
 * ESTO NO DEBILITA NADA. Con Supabase configurado el comportamiento es
 * idéntico: se lee la sesión y se manda el bearer. Lo único que cambia es que
 * la ausencia de configuración deja de ser un error fatal de todo el sistema y
 * pasa a ser lo que es: que no hay sesión. El hueco de entorno se sigue
 * anunciando —`client.ts` escribe el `console.error`, y el build avisa de la
 * CSP—, pero avisar no es lo mismo que romper.
 */
export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    let token: string | undefined;
    /* Sin configuración no se toca el cliente: no hay sesión posible, y
     * tocarlo escribiría un error de consola en cada llamada al servidor. */
    if (!supabaseConfigurado()) return next({ headers: {} });
    try {
      /* Diferido: el SDK (≈200 KB) sólo se descarga cuando sí hay Supabase
       * configurado; sin él, ni entra a la carga inicial. */
      const { supabase } = await import("./client");
      const { data } = await supabase.auth.getSession();
      token = data.session?.access_token;
    } catch {
      /* Sin Supabase configurado no hay sesión que leer. Se sigue sin token:
       * es el mismo camino que un usuario sin sesión. */
      token = undefined;
    }
    return next({
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  },
);
