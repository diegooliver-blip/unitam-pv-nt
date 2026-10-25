import { timingSafeEqual } from "node:crypto";

import { idDeEnvioValido, LLAVE_COLA, TTL_ENVIO_S } from "@/lib/erp/pedido-pv/buzon";

/* EL RELEVO DEL BUZÓN PARA EL BRIDGE (2026-10-25) · ver docs/erp/buzon-pedido-pv.md.
 *
 * Las credenciales de Redis viven sólo en Vercel (marcadas como sensibles: ni
 * la CLI las entrega). El bridge no las necesita: pregunta aquí con la llave
 * compartida `BUZON_PV_LLAVE` y esta puerta hace por él las TRES operaciones
 * que usa el sondeo, y ninguna otra:
 *
 *   rpop  pvbuzon:cola              → saca el siguiente id
 *   get   pvbuzon:envio:<id>        → lee el registro
 *   set   pvbuzon:envio:<id> valor  → guarda tomado / enviado / error
 *
 * Sin llave, con otra llave o con cualquier otra clave de Redis: 401 / 400. */

export const RUTA_RELEVO_BUZON = "/api/buzon-pv";

const PREFIJO_ENVIO = "pvbuzon:envio:";
const MAX_VALOR = 4_500_000;

function llaveValida(dada: string | null): boolean {
  const propia = process.env["BUZON_PV_LLAVE"]?.trim();
  if (!propia || !dada) return false;
  const a = Buffer.from(propia);
  const b = Buffer.from(dada.replace(/^Bearer\s+/i, "").trim());
  return a.length === b.length && timingSafeEqual(a, b);
}

const esLlaveDeEnvio = (k: unknown): k is string =>
  typeof k === "string" &&
  k.startsWith(PREFIJO_ENVIO) &&
  idDeEnvioValido(k.slice(PREFIJO_ENVIO.length));

const json = (status: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export async function relevoDelBuzon(request: Request): Promise<Response> {
  if (request.method !== "POST") return json(405, { ok: false });
  if (!llaveValida(request.headers.get("authorization"))) return json(401, { ok: false });

  const e = process.env;
  const url = (e["KV_REST_API_URL"] ?? e["UPSTASH_REDIS_REST_URL"])?.trim();
  const token = (e["KV_REST_API_TOKEN"] ?? e["UPSTASH_REDIS_REST_TOKEN"])?.trim();
  if (!url || !token) return json(503, { ok: false, error: "sin Redis" });

  let p: { op?: unknown; llave?: unknown; valor?: unknown };
  try {
    p = (await request.json()) as typeof p;
  } catch {
    return json(400, { ok: false });
  }

  const { Redis } = await import("@upstash/redis");
  const r = new Redis({ url, token, automaticDeserialization: false });

  if (p.op === "rpop" && p.llave === LLAVE_COLA)
    return json(200, { ok: true, valor: await r.rpop<string>(LLAVE_COLA) });
  if (p.op === "get" && esLlaveDeEnvio(p.llave))
    return json(200, { ok: true, valor: await r.get<string>(p.llave) });
  if (
    p.op === "set" &&
    esLlaveDeEnvio(p.llave) &&
    typeof p.valor === "string" &&
    p.valor.length <= MAX_VALOR
  ) {
    await r.set(p.llave, p.valor, { ex: TTL_ENVIO_S });
    return json(200, { ok: true });
  }
  return json(400, { ok: false });
}
