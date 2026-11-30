import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { puertaDelPuente } from "./server/erp/puente";
import { RUTA_RELEVO_BUZON, relevoDelBuzon } from "./server/pedidos/relevo-buzon";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

/* v45 · El modelo de la búsqueda semántica se carga con la PRIMERA petición
 * (~1 s, en segundo plano), no con la primera búsqueda: así la colaboradora
 * nunca ve la búsqueda de texto sola por un arranque. En Vercel no corre
 * (`semanticaHabilitada`). */
let semanticaCalentada = false;
function calentarSemantica(): void {
  if (semanticaCalentada) return;
  semanticaCalentada = true;
  void import("./server/catalogo/busqueda-semantica.server")
    .then((m) => m.calentarBusquedaSemantica())
    .catch(() => {});
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    calentarSemantica();
    try {
      /* El bridge recoge el buzón por aquí, con su llave (relevo-buzon.ts). */
      if (new URL(request.url).pathname === RUTA_RELEVO_BUZON) return await relevoDelBuzon(request);
      /* El QR desde cualquier red: otro servidor (IIS) recoge aquí lo que subió
       * el celular a la dirección pública (relay-logo.ts, 2026-11-25). */
      if (new URL(request.url).pathname === "/api/relevo-logo") {
        const { relevoPorApi } = await import("./lib/relay-logo");
        return await relevoPorApi(request);
      }
      /* Características de prenda publicadas en el panel interno: lectura
       * pública de sólo lectura para el estudio (v44 P7, caracteristicas/api.ts). */
      if (new URL(request.url).pathname === "/api/caracteristicas-de-prenda") {
        const { apiCaracteristicas } = await import("./server/caracteristicas/api");
        return await apiCaracteristicas(request);
      }
      /* El puente remoto al ERP: otra laptop lee el ERP por aquí (puente.ts). */
      const delPuente = await puertaDelPuente(request);
      if (delPuente) return delPuente;
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
