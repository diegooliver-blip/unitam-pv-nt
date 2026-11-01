import { timingSafeEqual } from "node:crypto";
import { gzipSync } from "node:zlib";

import { clienteRedis, conTope, credencialesRedis } from "@/server/plataforma/redis";

import {
  CABECERA_CLIENTE_DEL_PUENTE,
  CABECERA_ESTADO_DEL_PUENTE,
  CABECERA_LLAVE_DEL_PUENTE,
  caminoDelPuentePermitido,
  edadDelLatidoS,
  leerRegistroDelPuente,
  llaveDelPuente,
  LLAVE_REDIS_DEL_PUENTE,
  registroTrasLatido,
  registroVigente,
  RUTA_DEL_PUENTE,
  RUTA_PING_DEL_PUENTE,
  RUTA_RED_DEL_PUENTE,
  RUTA_REGISTRO_DEL_PUENTE,
  RUTA_SALUD_DEL_PUENTE,
  TTL_DEL_PUENTE_S,
  urlDeTunelValida,
  type RegistroDelPuente,
} from "@/lib/erp/puente-remoto";

/* LA PUERTA DEL PUENTE REMOTO EN VERCEL (2026-10-28) · `docs/erp/puente-remoto.md`.
 *
 *   POST /api/puente/registro   el bridge anuncia la URL de su túnel (llave)
 *   GET  /api/puente/salud      ¿hay túnel vigente?, edad del latido, ¿SQL?
 *   *    /api/puente/erp/…      reenvía al túnel vigente con la llave
 *
 * La URL del túnel y la llave NUNCA salen de aquí: el navegador sólo ve
 * `/api/puente/…` de su mismo origen (la CSP no cambia). El reenvío sólo va a
 * `*.trycloudflare.com` y sólo con los caminos de `caminoDelPuentePermitido`
 * (lecturas y el flete; el pedido va por el buzón). La entra `src/server.ts`. */

/** Lo único que esta puerta le pide a Redis. */
export interface RedisDelPuente {
  get<T = string>(llave: string): Promise<T | null>;
  set(llave: string, valor: string, op: { ex: number }): Promise<unknown>;
}

export type OpcionesDeLaPuerta = {
  env?: Record<string, string | undefined>;
  /** Inyectable para pruebas; por omisión Upstash con `KV_REST_API_*`. */
  redis?: RedisDelPuente | null;
  fetch?: typeof fetch;
  ahora?: () => number;
};

/** Tope de una lectura reenviada: el artículo tarda hasta 45 s en el bridge. */
const TIEMPO_REENVIO_MS = 50_000;
const TIEMPO_PING_MS = 10_000;
const TIEMPO_SALUD_MS = 12_000;
/** El registro se relee de Redis como mucho cada tantos ms por instancia. */
const MEMORIA_REGISTRO_MS = 10_000;
const MAX_CUERPO_POST = 2_048;
/** Cabeceras del bridge que sí viajan a la laptop. */
const CABECERAS_DE_VUELTA = [
  "content-type",
  "cache-control",
  "etag",
  "retry-after",
  "x-erp-aviso",
  "x-erp-al",
];

const json = (status: number, cuerpo: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...extra },
  });

function igual(propia: string, dada: string | null): boolean {
  if (!dada) return false;
  const a = Buffer.from(propia);
  const b = Buffer.from(dada.replace(/^Bearer\s+/i, "").trim());
  return a.length === b.length && timingSafeEqual(a, b);
}

async function redisPorOmision(
  env: Record<string, string | undefined>,
): Promise<RedisDelPuente | null> {
  const cred = credencialesRedis(env);
  return cred ? clienteRedis(cred) : null;
}

let enMemoria: { r: RegistroDelPuente | null; t: number } | null = null;

/** Sólo para pruebas. */
export const olvidarRegistroDelPuente = () => {
  enMemoria = null;
};

/** La puerta completa. `null` = la ruta no es del puente (sigue la app). */
export async function puertaDelPuente(
  request: Request,
  op: OpcionesDeLaPuerta = {},
): Promise<Response | null> {
  const u = new URL(request.url);
  if (u.pathname !== RUTA_DEL_PUENTE && !u.pathname.startsWith(`${RUTA_DEL_PUENTE}/`)) return null;
  const env = op.env ?? process.env;
  const ahora = op.ahora ?? Date.now;
  const f = op.fetch ?? fetch;
  const llave = llaveDelPuente(env);
  if (!llave)
    return json(
      503,
      { ok: false, error: "puente sin configurar" },
      { [CABECERA_ESTADO_DEL_PUENTE]: "sin-tunel" },
    );
  const redis = op.redis === undefined ? await redisPorOmision(env) : op.redis;
  if (!redis)
    return json(
      503,
      { ok: false, error: "sin Redis" },
      { [CABECERA_ESTADO_DEL_PUENTE]: "sin-tunel" },
    );

  const leer = async (fresco = false): Promise<RegistroDelPuente | null> => {
    if (!fresco && enMemoria && ahora() - enMemoria.t < MEMORIA_REGISTRO_MS) return enMemoria.r;
    let crudo: string | null;
    try {
      crudo = await conTope(redis.get<string>(LLAVE_REDIS_DEL_PUENTE), "get del registro");
    } catch (e) {
      /* Redis lento o caído: el motivo al log y, si la instancia aún recuerda
       * un túnel vigente, se sigue con él en vez de declararlo caído. */
      console.warn(`[puente] ${e instanceof Error ? e.message : String(e)}`);
      const previo = enMemoria?.r ?? null;
      return registroVigente(previo, ahora()) ? previo : null;
    }
    const r = leerRegistroDelPuente(crudo);
    const vigente = registroVigente(r, ahora()) ? r : null;
    enMemoria = { r: vigente, t: ahora() };
    return vigente;
  };
  const conLlave = (extra: Record<string, string> = {}) => ({
    [CABECERA_LLAVE_DEL_PUENTE]: llave,
    ...extra,
  });

  /* ── Registro (el bridge, con la llave) ── */
  if (u.pathname === RUTA_REGISTRO_DEL_PUENTE) {
    if (request.method !== "POST") return json(405, { ok: false });
    if (!igual(llave, request.headers.get("authorization"))) return json(401, { ok: false });
    let url: unknown;
    try {
      url = ((await request.json()) as { url?: unknown }).url;
    } catch {
      return json(400, { ok: false });
    }
    if (!urlDeTunelValida(url)) return json(400, { ok: false, error: "URL de túnel no válida" });
    /* Antes de guardarla, se prueba desde internet: túnel + puerta + llave. */
    try {
      const p = await f(url + RUTA_PING_DEL_PUENTE, {
        headers: conLlave(),
        signal: AbortSignal.timeout(TIEMPO_PING_MS),
      });
      if (!p.ok) return json(409, { ok: false, error: `el túnel contestó HTTP ${p.status}` });
    } catch (e) {
      return json(409, {
        ok: false,
        error: `el túnel no contesta todavía (${e instanceof Error ? e.name : "error"})`,
      });
    }
    let nuevo: RegistroDelPuente;
    try {
      const previo = leerRegistroDelPuente(
        await conTope(redis.get<string>(LLAVE_REDIS_DEL_PUENTE), "get del registro"),
      );
      nuevo = registroTrasLatido(previo, url, ahora());
      await conTope(
        redis.set(LLAVE_REDIS_DEL_PUENTE, JSON.stringify(nuevo), { ex: TTL_DEL_PUENTE_S }),
        "set del registro",
      );
    } catch (e) {
      console.warn(`[puente] registro: ${e instanceof Error ? e.message : String(e)}`);
      return json(503, { ok: false, error: "Redis no contestó" });
    }
    enMemoria = { r: nuevo, t: ahora() };
    return json(200, { ok: true, desde: nuevo.desde });
  }

  /* ── Salud (pública, sin la URL ni nada secreto) ── */
  if (u.pathname === RUTA_SALUD_DEL_PUENTE) {
    const r = await leer(true);
    const base = {
      tunel: !!r,
      latidoHaceS: r ? edadDelLatidoS(r, ahora()) : null,
      tunelDesde: r?.desde ?? null,
      ttlS: TTL_DEL_PUENTE_S,
    };
    if (!r) return json(200, { ...base, bridge: false, sql: false, motivo: "sin túnel vigente" });
    /* La red de la PC (VPN caída / LAN de la oficina chocando con la VPN). */
    const red = await f(r.url + RUTA_RED_DEL_PUENTE, {
      headers: conLlave(),
      signal: AbortSignal.timeout(TIEMPO_PING_MS),
    })
      .then((x) => (x.ok ? (x.json() as Promise<unknown>) : null))
      .catch((e: unknown) => {
        console.warn(`[puente] red: ${e instanceof Error ? e.name : "error"}`);
        return null;
      });
    try {
      const s = await f(r.url + "/erp/health", {
        headers: conLlave(),
        signal: AbortSignal.timeout(TIEMPO_SALUD_MS),
      });
      const cuerpo = (await s.json().catch(() => null)) as {
        sql?: unknown;
        circuito?: unknown;
        latenciaMs?: unknown;
      } | null;
      return json(200, {
        ...base,
        bridge: s.ok,
        sql: cuerpo?.sql === true,
        circuito: typeof cuerpo?.circuito === "string" ? cuerpo.circuito : null,
        latenciaSqlMs: typeof cuerpo?.latenciaMs === "number" ? cuerpo.latenciaMs : null,
        red,
        motivo: s.ok ? null : `el bridge contestó HTTP ${s.status}`,
      });
    } catch (e) {
      return json(200, {
        ...base,
        bridge: false,
        sql: false,
        red,
        motivo: `el túnel no contesta (${e instanceof Error ? e.name : "error"})`,
      });
    }
  }

  /* ── Reenvío ── */
  const camino = u.pathname.slice(RUTA_DEL_PUENTE.length);
  if (!caminoDelPuentePermitido(request.method, camino))
    return json(404, { ok: false, error: "ruta no disponible por el puente" });
  const r = await leer();
  if (!r)
    return json(
      503,
      { ok: false, error: "sin túnel vigente al ERP" },
      { [CABECERA_ESTADO_DEL_PUENTE]: "sin-tunel" },
    );
  let cuerpo: string | undefined;
  if (request.method === "POST") {
    cuerpo = await request.text();
    if (cuerpo.length > MAX_CUERPO_POST) return json(413, { ok: false });
  }
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "?";
  let res: Response;
  try {
    res = await f(r.url + camino + u.search, {
      method: request.method,
      headers: conLlave({
        accept: request.headers.get("accept") ?? "application/json",
        [CABECERA_CLIENTE_DEL_PUENTE]: ip,
        ...(cuerpo !== undefined ? { "content-type": "application/json" } : {}),
      }),
      ...(cuerpo !== undefined ? { body: cuerpo } : {}),
      signal: AbortSignal.timeout(TIEMPO_REENVIO_MS),
    });
  } catch (e) {
    /* La siguiente vez se relee Redis: quizá ya hay túnel nuevo. */
    enMemoria = null;
    console.warn(`[puente] ${camino.split("?")[0]}: ${e instanceof Error ? e.name : "error"}`);
    return json(
      502,
      { ok: false, error: "la PC del ERP no contesta por el puente" },
      { [CABECERA_ESTADO_DEL_PUENTE]: "tunel-caido" },
    );
  }
  /* El 502/530 de Cloudflare (túnel sin origen) no es del bridge. */
  if (res.status === 530 || (res.status === 502 && !res.headers.get("x-erp-al"))) {
    enMemoria = null;
    return json(
      502,
      { ok: false, error: "la PC del ERP no contesta por el puente" },
      { [CABECERA_ESTADO_DEL_PUENTE]: "tunel-caido" },
    );
  }
  const salida = new Headers();
  for (const k of CABECERAS_DE_VUELTA) {
    const v = res.headers.get(k);
    if (v) salida.set(k, v);
  }
  salida.set("x-content-type-options", "nosniff");
  salida.set(CABECERA_ESTADO_DEL_PUENTE, "ok");
  /* `fetch` ya descomprimió: se vuelve a comprimir para no rozar el tope de
   * respuesta de la función (las posiciones de una camisa pesan megas). */
  const bytes = Buffer.from(await res.arrayBuffer());
  const gzip = /\bgzip\b/.test(request.headers.get("accept-encoding") ?? "") && bytes.length > 1024;
  if (gzip) {
    salida.set("content-encoding", "gzip");
    salida.set("vary", "Accept-Encoding");
  }
  return new Response(res.status === 304 ? null : gzip ? gzipSync(bytes, { level: 6 }) : bytes, {
    status: res.status,
    headers: salida,
  });
}
