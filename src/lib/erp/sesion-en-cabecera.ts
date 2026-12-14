import { createMiddleware } from "@tanstack/react-start";

import { firmaDeLaSesion } from "./identidad";
import { CABECERA_DE_SESION } from "./sesion-firmada";

/* LA SESIÓN VIAJA EN CADA FUNCIÓN DE SERVIDOR (seguridad, 2026-12-14).
 *
 * Middleware GLOBAL de funciones (`src/start.ts`), parte de navegador: pone la
 * sesión firmada por el bridge en `X-Unitam-Sesion`. El servidor la exige en
 * todo lo que no sea público (`server/plataforma/contexto.ts`,
 * `FUNCIONES_PUBLICAS`). Sin sesión no se manda nada: el celular del cliente
 * (página del QR) y la pantalla de acceso llaman sólo funciones públicas. */
export const adjuntarSesion = createMiddleware({ type: "function" }).client(async ({ next }) => {
  let firma = "";
  try {
    firma = firmaDeLaSesion();
  } catch {
    firma = "";
  }
  return next({ headers: firma ? { [CABECERA_DE_SESION]: firma } : {} });
});
