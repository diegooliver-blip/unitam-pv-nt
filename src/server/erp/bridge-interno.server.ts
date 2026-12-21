import type { z } from "zod";

import { CABECERA_DE_SESION } from "@/lib/erp/sesion-firmada";

/* DEL SERVIDOR AL BRIDGE LOCAL · sólo lectura, con la sesión de la tablet
 * (comentario 13 de sucursal, 2026-12-21).
 *
 * El servidor de IIS no tiene `ERP_API_URL`/`ERP_API_KEY` (el sitio va en modo
 * directo): `llamarApi` lanzaba SERVICIO_NO_CONFIGURADO, la prioridad del
 * cliente caía a la copia del 27-oct y el pedido se bloqueaba por una lista que
 * la pantalla —que sí le pregunta al bridge— acababa de ofrecer.
 *
 * Aquí el servidor pregunta lo MISMO que la tablet, por el mismo alias de sólo
 * lectura (`GET /erp/v1/*`, `bridge/servidor.ts`), con la misma cabecera de
 * sesión. El camino es el de `sesion-del-bridge.server.ts`:
 * `ERP_BRIDGE_URL_INTERNA` o `VITE_ERP_BRIDGE_URL` del proceso. Sin camino, sin
 * sesión o sin respuesta LANZA: quien llama lo trata como «el ERP no contestó»
 * y el origen queda en copia, declarado. */

export type DependenciasDelBridgeInterno = {
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
};

const RUTA_SANA = /^\/[A-Za-z0-9/_\-.%]*$/;

/** La base del bridge alcanzable desde este proceso, o `null`. */
export function baseDelBridgeInterno(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const directa = (env["ERP_BRIDGE_URL_INTERNA"] ?? env["VITE_ERP_BRIDGE_URL"] ?? "").trim();
  return /^https?:\/\//.test(directa) ? directa.replace(/\/+$/, "") : null;
}

/** ¿Este servidor tiene la API v1 con llave (`llamarApi`)? */
export function hayApiConLlave(env: Record<string, string | undefined> = process.env): boolean {
  return !!(env["ERP_API_URL"] ?? "").trim() && !!(env["ERP_API_KEY"] ?? "").trim();
}

export class BridgeInternoSinRespuesta extends Error {}

/** `GET {bridge}/erp/v1{ruta}` con la sesión de la tablet. `null` sólo en un
 *  404 con `nullSi404`; cualquier otra falla lanza. Sólo vale lo VIVO: un
 *  `snapshot` del bridge no es respuesta del ERP. */
export async function leerDelBridgeInterno<S extends z.ZodType>(
  ruta: string,
  op: {
    query?: Record<string, string | undefined | null>;
    esquema: S;
    timeoutMs: number;
    nullSi404?: boolean;
    firma: string | null | undefined;
  },
  dep: DependenciasDelBridgeInterno = {},
): Promise<z.output<S> | null> {
  const base = baseDelBridgeInterno(dep.env ?? process.env);
  const firma = (op.firma ?? "").trim();
  if (!base || !firma || !RUTA_SANA.test(ruta) || ruta.includes(".."))
    throw new BridgeInternoSinRespuesta("sin camino al bridge");
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(op.query ?? {})) if (v) qs.set(k, v);
  const r = await (dep.fetch ?? fetch)(`${base}/erp/v1${ruta}${qs.size ? `?${qs}` : ""}`, {
    headers: { [CABECERA_DE_SESION]: firma, accept: "application/json" },
    signal: AbortSignal.timeout(op.timeoutMs),
  });
  if (r.status === 404 && op.nullSi404) return null;
  if (!r.ok) throw new BridgeInternoSinRespuesta(`bridge ${r.status}`);
  const cuerpo = (await r.json()) as unknown;
  const v = op.esquema.safeParse(cuerpo);
  if (!v.success) throw new BridgeInternoSinRespuesta("forma inesperada");
  if ((v.data as { origen?: string }).origen === "snapshot")
    throw new BridgeInternoSinRespuesta("el bridge contestó con su copia");
  return v.data;
}
