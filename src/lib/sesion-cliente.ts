import { createMiddleware } from "@tanstack/react-start";

import { leerError } from "@/server/plataforma/errores";

/* Del lado del navegador: si una función de servidor contesta 401
 * `NO_AUTENTICADO` (sólo pasa con AUTH_MODO=obligatorio, o con un PIN malo en
 * la propia pantalla de entrar), se lleva a la colaboradora a `/entrar` y se
 * recuerda a dónde volver. No aplica en `/entrar` (ahí el error se muestra) ni
 * en `/subir/*` (el celular del cliente no tiene cuenta).
 *
 * Registrado en `src/start.ts` como middleware global de funciones. */
export const RUTA_DE_ENTRAR = "/entrar";

export function destinoAlPerderSesion(ruta: string, busqueda: string): string | null {
  if (ruta.startsWith(RUTA_DE_ENTRAR) || ruta.startsWith("/subir")) return null;
  const volver = `${ruta}${busqueda}`;
  return `${RUTA_DE_ENTRAR}?volver=${encodeURIComponent(volver)}`;
}

export const irAEntrarSinSesion = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    try {
      return await next();
    } catch (e) {
      if (typeof window !== "undefined" && leerError(e)?.codigo === "NO_AUTENTICADO") {
        const destino = destinoAlPerderSesion(window.location.pathname, window.location.search);
        if (destino) window.location.assign(destino);
      }
      throw e;
    }
  },
);
