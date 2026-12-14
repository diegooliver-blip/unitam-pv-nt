import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { aplicarCabecerasDeSeguridad } from "./lib/cabeceras-seguridad";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { adjuntarSesion } from "@/lib/erp/sesion-en-cabecera";
import { origenDelSitio } from "@/lib/csrf-detras-de-proxy";

/* CSP, Permissions-Policy e higiene sobre CADA respuesta que sale de la app.
 * Va el primero de la cadena a propósito: así también firma la página de error
 * que devuelve `errorMiddleware`, que es justo la respuesta que uno se olvida
 * de proteger. El porqué de cada directiva vive en `lib/cabeceras-seguridad.ts`
 * y en `docs/CSP-Y-PERMISOS.md`. */
const securityHeadersMiddleware = createMiddleware({ type: "request" }).server(async ({ next }) => {
  const resultado = await next();
  aplicarCabecerasDeSeguridad(resultado.response);
  return resultado;
});

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
  /* Detrás de IIS por http://IP no llega `Sec-Fetch-Site` y Node ve
   * 127.0.0.1: el Origin/Referer de la red interna vale (`csrf-detras-de-proxy.ts`,
   * 2026-11-25: el QR daba 403 en todas las sucursales). */
  origin: (valor, ctx) => origenDelSitio(valor, ctx.request),
});

/* Funciones de servidor: `attachSupabaseAuth` pone el bearer en el navegador;
 * `contextoDePlataforma` lo VERIFICA en el servidor, asigna el request id,
 * aplica el límite de frecuencia, escribe la línea de log y tipa los errores.
 * El CSRF de arriba frena a navegadores de otros sitios, no a scripts: la
 * autenticación es la de `contextoDePlataforma` (ver AUTH_MODO allí).
 * `adjuntarSesion` pone la sesión firmada del bridge en `X-Unitam-Sesion`
 * (2026-12-14): sin ella sólo contestan las funciones públicas. */
export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth, adjuntarSesion, contextoDePlataforma],
  requestMiddleware: [securityHeadersMiddleware, errorMiddleware, csrfMiddleware],
}));
