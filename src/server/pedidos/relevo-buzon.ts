import { timingSafeEqual } from "node:crypto";

import { idDeEnvioValido, LLAVE_COLA, LLAVE_PROCESO, TTL_ENVIO_S } from "@/lib/erp/pedido-pv/buzon";
import { clienteRedis, conTope, credencialesRedis } from "@/server/plataforma/redis";

/* EL RELEVO DEL BUZÓN PARA EL BRIDGE (2026-10-25) · ver docs/erp/buzon-pedido-pv.md.
 *
 * Las credenciales de Redis viven sólo en Vercel (marcadas como sensibles: ni
 * la CLI las entrega). El bridge no las necesita: pregunta aquí con la llave
 * compartida `BUZON_PV_LLAVE` y esta puerta hace por él las operaciones que
 * usa el sondeo, y ninguna otra:
 *
 *   rpop   pvbuzon:cola                  → (bridge viejo) saca el siguiente id
 *   lmove  pvbuzon:cola → procesando     → saca el siguiente id SIN perderlo
 *   lrange pvbuzon:procesando            → lo que el bridge no terminó (rescate)
 *   lrem   pvbuzon:procesando <id>       → ya terminó (o ya volvió a la cola)
 *   rpush  pvbuzon:cola <id>             → el rescate lo devuelve, al frente
 *   get    pvbuzon:envio:<id>            → lee el registro
 *   set    pvbuzon:envio:<id> valor      → guarda tomado / enviado / error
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

  const cred = credencialesRedis();
  if (!cred) return json(503, { ok: false, error: "sin Redis" });

  let p: { op?: unknown; llave?: unknown; valor?: unknown };
  try {
    p = (await request.json()) as typeof p;
  } catch {
    return json(400, { ok: false });
  }

  const r = await clienteRedis(cred);

  /* Redis caído o lento: 502 con el motivo al log, no una excepción sin
   * respuesta que el bridge leería como «el relevo no existe». */
  try {
    if (p.op === "rpop" && p.llave === LLAVE_COLA)
      return json(200, { ok: true, valor: await conTope(r.rpop<string>(LLAVE_COLA), "rpop") });
    if (p.op === "lmove" && p.llave === LLAVE_COLA)
      return json(200, {
        ok: true,
        valor: await conTope(r.lmove<string>(LLAVE_COLA, LLAVE_PROCESO, "right", "left"), "lmove"),
      });
    if (p.op === "lrange" && p.llave === LLAVE_PROCESO)
      return json(200, {
        ok: true,
        valor: await conTope(r.lrange<string>(LLAVE_PROCESO, 0, 199), "lrange"),
      });
    if (p.op === "lrem" && p.llave === LLAVE_PROCESO && idDeEnvioValido(p.valor)) {
      await conTope(r.lrem(LLAVE_PROCESO, 0, p.valor), "lrem");
      return json(200, { ok: true });
    }
    if (p.op === "rpush" && p.llave === LLAVE_COLA && idDeEnvioValido(p.valor)) {
      await conTope(r.rpush(LLAVE_COLA, p.valor), "rpush");
      return json(200, { ok: true });
    }
    if (p.op === "get" && esLlaveDeEnvio(p.llave))
      return json(200, { ok: true, valor: await conTope(r.get<string>(p.llave), "get") });
    if (
      p.op === "set" &&
      esLlaveDeEnvio(p.llave) &&
      typeof p.valor === "string" &&
      p.valor.length <= MAX_VALOR
    ) {
      await conTope(r.set(p.llave, p.valor, { ex: TTL_ENVIO_S }), "set");
      return json(200, { ok: true });
    }
  } catch (e) {
    console.warn(`[buzon] relevo: ${e instanceof Error ? e.message : String(e)}`);
    return json(502, { ok: false, error: "Redis no contestó" });
  }
  return json(400, { ok: false });
}
