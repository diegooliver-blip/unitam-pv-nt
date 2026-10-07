import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { aplicarCabecerasDeSeguridad } from "./lib/cabeceras-seguridad";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { irAEntrarSinSesion } from "@/lib/sesion-cliente";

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
});

/* Funciones de servidor: `attachSupabaseAuth` pone el bearer en el navegador;
 * `contextoDePlataforma` lo VERIFICA en el servidor, asigna el request id,
 * aplica el límite de frecuencia, escribe la línea de log y tipa los errores.
 * El CSRF de arriba frena a navegadores de otros sitios, no a scripts: la
 * autenticación es la de `contextoDePlataforma` (ver AUTH_MODO allí). */
export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth, irAEntrarSinSesion, contextoDePlataforma],
  requestMiddleware: [securityHeadersMiddleware, errorMiddleware, csrfMiddleware],
}));
