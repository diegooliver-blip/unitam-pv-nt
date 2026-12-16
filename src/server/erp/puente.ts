import { createHash, timingSafeEqual } from "node:crypto";
import { gzipSync } from "node:zlib";

import { almacenDeLimites, ipDelCliente, type ReglaDeLimite } from "@/server/plataforma/limites";
import { clienteRedis, conTope, credencialesRedis } from "@/server/plataforma/redis";

import { enmascararRfcDeLaLista, esListaDeClientes } from "@/lib/erp/rfc-enmascarado";
import {
  anunciaSesionEnCabecera,
  CABECERA_CLIENTE_DEL_PUENTE,
  CABECERA_ESTADO_DEL_PUENTE,
  CABECERA_LLAVE_DEL_PUENTE,
  CABECERA_SESION,
  caminoDelPuentePermitido,
  caminoPublicoDelPuente,
  edadDelLatidoS,
  ESTADO_SIN_SESION,
  formaDeSesion,
  RUTA_SESION_VIGENTE,
  vencimientoDeSesion,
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
 * (lecturas y el flete; el pedido va por el buzón). La entra `src/server.ts`.
 *
 * LA PUERTA PIDE SESIÓN (seguridad, 2026-12-14). Hasta hoy no le pedía nada al
 * visitante y ella misma ponía la llave: `GET /api/puente/erp/clientes?q=mar`
 * sin sesión devolvía 50 clientes con RFC completo. Ahora:
 *   · PÚBLICOS (`caminoPublicoDelPuente`): iniciar sesión, capacidades, salud,
 *     ping y las imágenes que carga un `<img>`. Con límite de frecuencia por IP
 *     (y por usuario al iniciar sesión).
 *   · PROTEGIDOS (todo lo demás): sin `X-Unitam-Sesion` → 401 sin tocar Redis
 *     ni el túnel. Con ella, se valida y se reenvía al bridge tal cual.
 *       – bridge NUEVO (anuncia `sesionEnCabecera`): se le pregunta
 *         `GET /erp/sesion/vigente`; él comprueba la firma con su secreto.
 *       – bridge VIEJO: aquí sólo se puede comprobar la FORMA y el vencimiento
 *         (`formaDeSesion`); el secreto no sale de la PC del ERP. ES DEFENSA
 *         PARCIAL: cierra el paso al curioso y al rastreador, no a quien arme
 *         una firma con forma buena. Queda aviso en la bitácora hasta que el
 *         bridge se actualice.
 *   · La LISTA de clientes sale con el RFC enmascarado; el completo sólo está
 *     en la ficha del cliente elegido. */

/** Lo único que esta puerta le pide a Redis. */
export interface RedisDelPuente {
  get<T = string>(llave: string): Promise<T | null>;
  set(llave: string, valor: string, op: { ex: number }): Promise<unknown>;
  /** Opcionales: la cuenta compartida de intentos de inicio de sesión. */
  incr?(llave: string): Promise<unknown>;
  expire?(llave: string, segundos: number): Promise<unknown>;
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

/* ── La sesión del visitante ───────────────────────────────────────────── */

/** Cada cuánto se le vuelve a preguntar al bridge si ya sabe validar la sesión. */
const MEMORIA_CAPACIDADES_MS = 3 * 60_000;
/** Una sesión que el bridge dio por buena no se vuelve a preguntar en esto. */
const MEMORIA_SESION_BUENA_MS = 2 * 60_000;
const MEMORIA_SESION_MALA_MS = 30_000;
const MAX_SESIONES_EN_MEMORIA = 2_000;
const TIEMPO_SESION_MS = 8_000;
const AVISO_BRIDGE_VIEJO_MS = 10 * 60_000;

let capacidadDelBridge: { url: string; nuevo: boolean; t: number } | null = null;
const sesionesVistas = new Map<string, { vale: boolean; hasta: number }>();
let ultimoAvisoDeBridgeViejo = 0;

/** Sólo para pruebas. */
export const olvidarSesionesDelPuente = () => {
  capacidadDelBridge = null;
  sesionesVistas.clear();
  ultimoAvisoDeBridgeViejo = 0;
};

/** La firma no se guarda como llave: su huella. */
const huella = (firma: string) => createHash("sha256").update(firma).digest("base64url");

function recordarSesion(h: string, vale: boolean, hasta: number) {
  if (sesionesVistas.size >= MAX_SESIONES_EN_MEMORIA) {
    /* Tope de entradas: se suelta lo más viejo (orden de inserción). Soltar es
     * volver a preguntarle al bridge, nunca dar por buena una sesión. */
    for (const k of sesionesVistas.keys()) {
      sesionesVistas.delete(k);
      if (sesionesVistas.size < MAX_SESIONES_EN_MEMORIA * 0.9) break;
    }
  }
  sesionesVistas.set(h, { vale, hasta });
}

export type VeredictoDeSesion =
  /** `bridge` = el bridge comprobó la firma; `forma` = sólo forma y vencimiento. */
  { pasa: true; por: "bridge" | "forma" } | { pasa: false; motivo: string };

/** Valida la sesión de una petición protegida contra el bridge de `url`.
 *  Nunca es más laxa que el bridge: si no se le pudo preguntar, la petición
 *  sigue con la cabecera y él decide. */
export async function validarSesionEnLaPuerta(
  firma: string,
  url: string,
  d: { fetch: typeof fetch; llave: string; ahora: () => number },
): Promise<VeredictoDeSesion> {
  const forma = formaDeSesion(firma, d.ahora());
  if (forma !== "ok") return { pasa: false, motivo: forma };
  const cabeceras = { [CABECERA_LLAVE_DEL_PUENTE]: d.llave, accept: "application/json" };

  let nuevo: boolean | null = null;
  if (
    capacidadDelBridge &&
    capacidadDelBridge.url === url &&
    d.ahora() - capacidadDelBridge.t < MEMORIA_CAPACIDADES_MS
  )
    nuevo = capacidadDelBridge.nuevo;
  else {
    try {
      const c = await d.fetch(url + "/erp/capacidades", {
        headers: cabeceras,
        signal: AbortSignal.timeout(TIEMPO_SESION_MS),
      });
      /* El cuerpo se lee aunque sea 503 (el ERP no contestó lo del envío). */
      const cuerpo: unknown = await c.json().catch(() => null);
      if (cuerpo !== null) {
        nuevo = anunciaSesionEnCabecera(cuerpo);
        capacidadDelBridge = { url, nuevo, t: d.ahora() };
      }
    } catch (e) {
      console.warn(`[puente] capacidades: ${e instanceof Error ? e.name : "error"}`);
    }
  }

  if (nuevo) {
    const h = huella(firma);
    const vista = sesionesVistas.get(h);
    if (vista && vista.hasta > d.ahora())
      return vista.vale ? { pasa: true, por: "bridge" } : { pasa: false, motivo: "rechazada" };
    try {
      const v = await d.fetch(url + RUTA_SESION_VIGENTE, {
        headers: { ...cabeceras, [CABECERA_SESION]: firma },
        signal: AbortSignal.timeout(TIEMPO_SESION_MS),
      });
      if (v.status === 401 || v.status === 403) {
        recordarSesion(h, false, d.ahora() + MEMORIA_SESION_MALA_MS);
        return { pasa: false, motivo: "rechazada" };
      }
      if (v.ok) {
        const vence = vencimientoDeSesion(firma) ?? d.ahora();
        recordarSesion(h, true, Math.min(vence, d.ahora() + MEMORIA_SESION_BUENA_MS));
        return { pasa: true, por: "bridge" };
      }
      /* Ni 200 ni 401 (404: volvió un bridge de antes; 5xx): se olvida lo que
       * se sabía de él y decide el bridge al recibir la petición. */
      capacidadDelBridge = null;
    } catch (e) {
      console.warn(`[puente] sesión vigente: ${e instanceof Error ? e.name : "error"}`);
    }
    return { pasa: true, por: "forma" };
  }

  if (nuevo === false && d.ahora() - ultimoAvisoDeBridgeViejo > AVISO_BRIDGE_VIEJO_MS) {
    ultimoAvisoDeBridgeViejo = d.ahora();
    console.warn(
      "[puente] ADVERTENCIA: el bridge no anuncia `sesionEnCabecera`; la sesión sólo se valida " +
        "por su forma y vencimiento (defensa parcial). Actualizar el bridge.",
    );
  }
  return { pasa: true, por: "forma" };
}

/* ── Límites de frecuencia de la puerta ────────────────────────────────────
 * Los públicos no piden sesión, así que se cuentan por IP (primer salto de
 * `x-forwarded-for`, que Vercel reescribe: `plataforma/limites.ts`). La cuenta
 * vive en la memoria de cada instancia (tope «por instancia»); la del inicio de
 * sesión ADEMÁS se lleva en Redis —la misma para todas las instancias— y
 * también por usuario, para que repartir intentos entre IPs no sirva.
 * Todas las tablets de una sucursal salen por la misma IP: los topes son por
 * sucursal, no por aparato. */
const MINUTO = 60_000;
export const LIMITES_DE_LA_PUERTA = {
  /* Entrar son 2 llamadas (lista de sucursales + entrar); ocho tablets al
   * abrir la sucursal, con algún error de dedo: 40/min por IP. */
  iniciarSesionPorIp: { maximo: 40, ventanaMs: MINUTO },
  /* Una persona: 10 intentos por minuto, venga de donde venga. */
  iniciarSesionPorUsuario: { maximo: 10, ventanaMs: MINUTO },
  /* Salud (cada 15 s por tablet si está caído), capacidades y ping. */
  publicos: { maximo: 300, ventanaMs: MINUTO },
  /* El buscador de logotipos pide decenas de miniaturas juntas. */
  imagenes: { maximo: 1_200, ventanaMs: MINUTO },
  /* Como `buscarClientesDelERP`: recorrer el padrón cuesta horas. */
  listaDeClientes: { maximo: 90, ventanaMs: MINUTO },
} as const satisfies Record<string, ReglaDeLimite>;

/** `null` = pasa; si no, los segundos que hay que esperar. */
async function topeDeLaPuerta(
  clave: string,
  regla: ReglaDeLimite,
  ahora: number,
  redis: RedisDelPuente | null = null,
): Promise<number | null> {
  const d = await almacenDeLimites().consumir(`puente|${clave}`, regla, ahora);
  if (!d.permitido) return Math.max(1, Math.ceil(d.reintentarEnMs / 1000));
  if (!redis?.incr) return null;
  /* Ventana fija compartida. Si Redis falla, vale la cuenta de la instancia. */
  try {
    const ventanaS = Math.ceil(regla.ventanaMs / 1000);
    const llave = `pvpuente:tope:${clave}:${Math.floor(ahora / regla.ventanaMs)}`;
    const n = Number(await conTope(redis.incr(llave), "tope de la puerta", 1_500));
    if (n === 1 && redis.expire)
      void redis.expire(llave, ventanaS * 2).catch(() => {
        /* la llave lleva la ventana en el nombre: sin TTL sólo ocupa sitio */
      });
    if (Number.isFinite(n) && n > regla.maximo)
      return Math.max(1, ventanaS - Math.floor((ahora % regla.ventanaMs) / 1000));
  } catch (e) {
    console.warn(`[puente] ${e instanceof Error ? e.message : String(e)}`);
  }
  return null;
}

const demasiadas = (esperaS: number) =>
  json(
    429,
    { ok: false, error: "demasiadas peticiones; espera un momento" },
    { "retry-after": String(esperaS), [CABECERA_ESTADO_DEL_PUENTE]: "ok" },
  );
const sinSesion = (motivo: string) =>
  json(
    401,
    { ok: false, error: "sesión ausente o vencida; inicia sesión de nuevo", motivo },
    { [CABECERA_ESTADO_DEL_PUENTE]: ESTADO_SIN_SESION },
  );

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
  const publico = caminoPublicoDelPuente(request.method, camino);
  const firma = publico ? "" : (request.headers.get(CABECERA_SESION) ?? "").trim();
  const ipLimite = ipDelCliente(request.headers);
  /* Protegido sin sesión (o con una torcida o vencida): 401 aquí mismo, sin
   * leer Redis ni tocar el túnel. */
  if (!publico) {
    const forma = formaDeSesion(firma, ahora());
    if (forma !== "ok") return sinSesion(forma);
    if (esListaDeClientes(camino)) {
      const espera = await topeDeLaPuerta(
        `clientes|${ipLimite}`,
        LIMITES_DE_LA_PUERTA.listaDeClientes,
        ahora(),
      );
      if (espera !== null) return demasiadas(espera);
    }
  } else if (!/\/iniciar-sesion\/?$/.test(camino)) {
    const imagen = /\/imagen\/?$/.test(camino);
    const espera = await topeDeLaPuerta(
      `${imagen ? "imagen" : "publico"}|${ipLimite}`,
      imagen ? LIMITES_DE_LA_PUERTA.imagenes : LIMITES_DE_LA_PUERTA.publicos,
      ahora(),
    );
    if (espera !== null) return demasiadas(espera);
  }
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
  /* Iniciar sesión: tope por IP y por usuario, compartido entre instancias. */
  if (publico && request.method === "POST") {
    let usuario = "";
    try {
      const u2 = (JSON.parse(cuerpo ?? "") as { usuario?: unknown } | null)?.usuario;
      /* Igual que el bridge (`String(usuario)`): un arreglo o un número no se
       * saltan el tope por venir con otra forma. */
      if (u2 != null && (typeof u2 !== "object" || Array.isArray(u2)))
        usuario = String(u2).trim().toUpperCase().slice(0, 15);
    } catch {
      /* cuerpo torcido: lo rechaza el bridge; aquí cuenta sólo la IP */
    }
    const espera =
      (await topeDeLaPuerta(
        `sesion-ip|${ipLimite}`,
        LIMITES_DE_LA_PUERTA.iniciarSesionPorIp,
        ahora(),
        redis,
      )) ??
      (usuario
        ? await topeDeLaPuerta(
            `sesion-u|${huella(usuario)}`,
            LIMITES_DE_LA_PUERTA.iniciarSesionPorUsuario,
            ahora(),
            redis,
          )
        : null);
    if (espera !== null) return demasiadas(espera);
  }
  /* Protegido: la sesión se valida (el bridge nuevo la comprueba; con uno
   * viejo ya pasó la forma) y viaja al bridge tal cual. */
  let bridgeValida = false;
  if (!publico) {
    const v = await validarSesionEnLaPuerta(firma, r.url, { fetch: f, llave, ahora });
    if (!v.pasa) return sinSesion(v.motivo);
    bridgeValida = v.por === "bridge";
  }
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "?";
  let res: Response;
  try {
    res = await f(r.url + camino + u.search, {
      method: request.method,
      headers: conLlave({
        accept: request.headers.get("accept") ?? "application/json",
        [CABECERA_CLIENTE_DEL_PUENTE]: ip,
        ...(firma ? { [CABECERA_SESION]: firma } : {}),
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
  if (!publico) {
    /* Lo protegido es de quien inició sesión: nunca a una caché compartida. */
    const cc = salida.get("cache-control") ?? "no-store";
    if (!salida.has("cache-control")) salida.set("cache-control", "no-store");
    else if (!/no-store/i.test(cc))
      salida.set(
        "cache-control",
        `private, ${cc.replace(/\b(public|private|s-maxage=\d+)\b\s*,?\s*/gi, "")}`.replace(
          /,\s*$/,
          "",
        ),
      );
    salida.set("vary", CABECERA_SESION);
    /* El bridge que valida la sesión la rechazó (venció entre la pregunta y la
     * petición, o cambió su secreto): se olvida y se le dice al navegador. */
    if (res.status === 401 && bridgeValida) {
      sesionesVistas.delete(huella(firma));
      salida.set(CABECERA_ESTADO_DEL_PUENTE, ESTADO_SIN_SESION);
    }
  }
  /* `fetch` ya descomprimió: se vuelve a comprimir para no rozar el tope de
   * respuesta de la función (las posiciones de una camisa pesan megas). */
  let bytes = Buffer.from(await res.arrayBuffer());
  /* La LISTA de clientes nunca sale con el RFC completo. Si el cuerpo no se
   * deja leer, no pasa: mejor sin lista que con el padrón fiscal. */
  if (esListaDeClientes(camino) && res.status !== 304 && bytes.length > 0) {
    let limpio: unknown = null;
    try {
      limpio = enmascararRfcDeLaLista(JSON.parse(bytes.toString("utf8")));
    } catch {
      limpio = null;
    }
    if (limpio === null) {
      console.warn("[puente] la lista de clientes no se pudo leer para enmascarar el RFC");
      return json(
        502,
        { ok: false, error: "respuesta del ERP ilegible" },
        { [CABECERA_ESTADO_DEL_PUENTE]: "ok" },
      );
    }
    bytes = Buffer.from(JSON.stringify(limpio), "utf8");
    salida.delete("etag");
  }
  const gzip = /\bgzip\b/.test(request.headers.get("accept-encoding") ?? "") && bytes.length > 1024;
  if (gzip) {
    salida.set("content-encoding", "gzip");
    salida.append("vary", "Accept-Encoding");
  }
  return new Response(res.status === 304 ? null : gzip ? gzipSync(bytes, { level: 6 }) : bytes, {
    status: res.status,
    headers: salida,
  });
}
