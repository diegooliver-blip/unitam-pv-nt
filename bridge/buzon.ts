import { sanearMensaje } from "./config";
import {
  debeProcesar,
  destinoDelRescate,
  leerRegistro,
  LLAVE_COLA,
  LLAVE_PROCESO,
  llaveDeEnvio,
  RESCATE_BRIDGE_MS,
  resultadoDeSalida,
  SONDEO_BRIDGE_MS,
  TTL_ENVIO_S,
  type RegistroDelBuzon,
} from "@/lib/erp/pedido-pv/buzon";
import {
  crearEnvioPedidoPv,
  llavePrecio,
  articuloDePartida,
  JsonPedidoPvZ,
  type AccesoPedidoPv,
  type EnvioPedidoPv,
} from "./pedido-pv";
import { configImagen } from "./logotipos-imagen";
import type { AccesoAltaCliente } from "./alta-cliente";

/* EL SONDEO DEL BUZÓN (Diego, 2026-10-24) · ver docs/erp/buzon-pedido-pv.md.
 *
 * Cada ~3 s mueve un id de `pvbuzon:cola` a `pvbuzon:procesando` (LMOVE, no
 * RPOP: si algo falla a media vuelta el id no se pierde), lo marca `tomado`,
 * lo pasa por el MISMO `EnvioPedidoPv.manejar` que `POST /erp/pedido-pv`,
 * escribe el resultado (`enviado` / `error`, o `ensayo` con ERP_BUZON_ENSAYO=1)
 * y sólo entonces lo quita de `procesando`. Al arrancar y cada minuto, el
 * rescate devuelve a la cola lo que se quedó ahí (en cola, o tomado >10 min).
 *
 * Sin KV_REST_API_URL/TOKEN (o UPSTASH_REDIS_REST_*) en el entorno del bridge,
 * no arranca y lo dice en la bitácora. Uno a la vez: el SP no corre en paralelo. */

/** Lo único que el sondeo le pide a Redis. Lo cumple el cliente de Upstash
 *  (con credenciales) o el relevo de la plataforma (con BUZON_PV_LLAVE). */
export interface RedisDelBuzon {
  lmove<T = string>(
    origen: string,
    destino: string,
    desde: "left" | "right",
    hacia: "left" | "right",
  ): Promise<T | null>;
  lrange<T = string>(llave: string, inicio: number, fin: number): Promise<T[]>;
  lrem(llave: string, cuantos: number, valor: string): Promise<unknown>;
  rpush(llave: string, valor: string): Promise<unknown>;
  get<T = string>(llave: string): Promise<T | null>;
  set(llave: string, valor: string, op: { ex: number }): Promise<unknown>;
}

export const URL_RELEVO_POR_OMISION = "https://unitam-pv-nt.vercel.app/api/buzon-pv";

/** SIN CREDENCIALES DE REDIS (2026-10-25): Vercel las guarda como sensibles y
 *  no se pueden bajar. El bridge pregunta a la plataforma, que sí las tiene,
 *  con la llave compartida (`src/server/pedidos/relevo-buzon.ts`). */
export function relevoPorLaPlataforma(
  url: string,
  llave: string,
  f: typeof fetch = fetch,
): RedisDelBuzon {
  const pedir = async (cuerpo: Record<string, unknown>) => {
    const r = await f(url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${llave}` },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(20_000),
    });
    if (r.status === 400 && cuerpo["op"] !== "get" && cuerpo["op"] !== "set")
      throw new Error(
        `el relevo no conoce «${String(cuerpo["op"])}»: falta desplegar la plataforma con el buzón nuevo`,
      );
    if (!r.ok) throw new Error(`el relevo contestó HTTP ${r.status}`);
    return ((await r.json()) as { valor?: unknown }).valor ?? null;
  };
  return {
    lmove: async <T>(origen: string) => (await pedir({ op: "lmove", llave: origen })) as T | null,
    lrange: async <T>(l: string) => ((await pedir({ op: "lrange", llave: l })) ?? []) as T[],
    lrem: (l, _n, valor) => pedir({ op: "lrem", llave: l, valor }),
    rpush: (l, valor) => pedir({ op: "rpush", llave: l, valor }),
    get: async <T>(l: string) => (await pedir({ op: "get", llave: l })) as T | null,
    set: (l, valor) => pedir({ op: "set", llave: l, valor }),
  };
}

export function credencialesDelBuzon(
  env: Record<string, string | undefined> = process.env,
): { url: string; token: string } | null {
  const url = (env["KV_REST_API_URL"] ?? env["UPSTASH_REDIS_REST_URL"])?.trim();
  const token = (env["KV_REST_API_TOKEN"] ?? env["UPSTASH_REDIS_REST_TOKEN"])?.trim();
  return url && token ? { url, token } : null;
}

export const esEnsayo = (env: Record<string, string | undefined> = process.env) =>
  ["1", "true", "si", "sí"].includes((env["ERP_BUZON_ENSAYO"] ?? "").trim().toLowerCase());

/** ENSAYO: todo el camino validado (forma, sucursal, montos, posiciones)
 *  pero el SP no se ejecuta y la imagen no se sube. Con SQL, los precios y
 *  las posiciones se leen del ERP de verdad (sólo lectura). Sin SQL (bridge
 *  simulado) los precios se toman del propio JSON: sólo sirve para probar el
 *  relevo, y el resultado lo dice. */
export function accesoDeEnsayo(real: AccesoPedidoPv | null): AccesoPedidoPv {
  return {
    async precios(items) {
      if (real) return real.precios(items);
      return new Map<string, number>();
    },
    ...(real?.posicionesInvalidas
      ? { posicionesInvalidas: (x) => real.posicionesInvalidas!(x) }
      : {}),
    /* Las demás LECTURAS del envío real, para que el ensayo revise lo mismo
     * (quién levanta y en qué sucursal, listas, recargo Fast, logotipos,
     * descontinuados). `ejecutar` y `pedidosRecientes` nunca. */
    ...(real?.identidad ? { identidad: (u, s, a) => real.identidad!(u, s, a) } : {}),
    ...(real?.clasificacion ? { clasificacion: (c, s, m) => real.clasificacion!(c, s, m) } : {}),
    ...(real?.recargosFast ? { recargosFast: (x) => real.recargosFast!(x) } : {}),
    ...(real?.logotiposDelCatalogo
      ? { logotiposDelCatalogo: (x) => real.logotiposDelCatalogo!(x) }
      : {}),
    ...(real?.descontinuadosSinExistencia
      ? { descontinuadosSinExistencia: (x) => real.descontinuadosSinExistencia!(x) }
      : {}),
    async ejecutar() {
      return { serie: "ENSAYO", folio: 0, mapa: new Map<string, string>() };
    },
  };
}

/** Sin SQL: los precios del propio JSON, para que el ensayo del relevo pase
 *  la revisión de montos. NUNCA se usa fuera del ensayo simulado. */
function preciosDelJson(cuerpo: unknown): Map<string, number> {
  const m = new Map<string, number>();
  const j = JsonPedidoPvZ.safeParse((cuerpo as { json?: unknown } | null)?.json);
  if (!j.success) return m;
  for (const p of j.data.PedidoPartidas)
    m.set(llavePrecio(articuloDePartida(p), p.cve_lp), p.preciou);
  for (const k of j.data.Pedlogos) m.set(llavePrecio(k.cve_logotipo, k.cve_lp), k.preciou);
  return m;
}

export interface OpcionesDelBuzon {
  redis: RedisDelBuzon;
  /** El envío real (null = el bridge no tiene SQL de escritura). */
  envio: EnvioPedidoPv | null;
  /** El acceso real, para que el ensayo lea precios del ERP. */
  accesoReal: AccesoPedidoPv | null;
  /** Lecturas del alta del cliente nuevo para el ensayo (nunca su EXEC). */
  accesoAlta?: AccesoAltaCliente | null;
  ensayo: boolean;
  bridgeSimulado: boolean;
  /** El secreto de las sesiones firmadas: con él el ENSAYO autoriza igual que
   *  el envío real (sucursal de quien inició sesión). Sin él sólo PRUEBAS. */
  sesiones?: { secreto: string };
  log?: (m: string) => void;
}

/** Procesa UN envío de la cola. Devuelve el id procesado, o null si no había. */
export async function procesarUno(op: OpcionesDelBuzon): Promise<string | null> {
  const log = op.log ?? ((m) => console.log(m));
  /* LMOVE, no RPOP: el id queda en `procesando` hasta guardar el resultado. */
  const id = await op.redis.lmove<string>(LLAVE_COLA, LLAVE_PROCESO, "right", "left");
  if (!id) return null;
  const soltar = () => op.redis.lrem(LLAVE_PROCESO, 0, String(id));
  const llave = llaveDeEnvio(String(id));
  const reg = leerRegistro(await op.redis.get<string>(llave));
  if (!reg) {
    log(`[buzon] ${id}: el registro venció o no existe; se descarta`);
    await soltar();
    return String(id);
  }
  if (!debeProcesar(reg, Date.now())) {
    /* Terminado → fuera. Tomado reciente → se queda para el rescate. */
    if (destinoDelRescate(reg, Date.now()) !== "esperar") await soltar();
    return reg.id;
  }

  const guardar = (r: RegistroDelBuzon) =>
    op.redis.set(llave, JSON.stringify(r), { ex: TTL_ENVIO_S });
  await guardar({ ...reg, estado: "tomado", tomadoEn: new Date().toISOString() });

  let final: RegistroDelBuzon;
  try {
    let envio = op.envio;
    if (op.ensayo) {
      const acceso = accesoDeEnsayo(op.accesoReal);
      const precios = op.accesoReal ? null : preciosDelJson(reg.cuerpo);
      envio = crearEnvioPedidoPv({
        acceso: precios ? { ...acceso, precios: async () => precios } : acceso,
        imagen: () => ({ ...configImagen(process.env, true), simular: true }),
        registro: null,
        /* El alta del cliente nuevo también en ensayo: revisa, no ejecuta. */
        alta: { acceso: op.accesoAlta ?? null, real: false },
        ensayo: true,
        ...(op.sesiones ? { sesiones: op.sesiones } : {}),
      });
    }
    if (!envio) {
      final = {
        ...reg,
        estado: "error",
        terminadoEn: new Date().toISOString(),
        resultado: {
          ok: false,
          tipo: "sql",
          mensaje:
            "El enlace con el ERP está encendido pero sin conexión de escritura (modo simulado). Se reintenta al reiniciarlo con el ERP en vivo.",
        },
      };
    } else {
      const s = await envio.manejar(reg.cuerpo);
      const resultado = resultadoDeSalida(s);
      final = {
        ...reg,
        estado: resultado.ok ? (op.ensayo ? "ensayo" : "enviado") : "error",
        terminadoEn: new Date().toISOString(),
        resultado:
          resultado.ok && op.ensayo && op.bridgeSimulado
            ? { ...resultado, folioLargo: "ensayo sin SQL: precios tomados del JSON" }
            : resultado,
      };
    }
  } catch (e) {
    /* El texto del error (puede traer servidor, usuario o URL internas) se
     * queda en la bitácora local: al buzón —que vive en internet— sólo va una
     * referencia (auditoría 2026-12-14). */
    const ref = Math.random().toString(36).slice(2, 10);
    log(
      `[buzon] ${reg.id} ref=${ref}: ${sanearMensaje(e instanceof Error ? e.message : String(e), null)}`,
    );
    final = {
      ...reg,
      estado: "error",
      terminadoEn: new Date().toISOString(),
      resultado: {
        ok: false,
        tipo: "sql",
        mensaje: `No se pudo hablar con el ERP (ref ${ref}). Avisa a Sistemas con esta referencia.`,
      },
    };
  }
  await guardar(final);
  await soltar();
  const r = final.resultado;
  log(
    `[buzon] ${reg.id}: ${final.estado}` +
      (r?.ok ? ` · ${r.serie} ${r.folio}` : r ? ` · ${r.tipo}: ${r.mensaje}` : ""),
  );
  return reg.id;
}

/** El rescate de `pvbuzon:procesando`: devuelve a la cola lo que el bridge
 *  sacó y no terminó. Sólo corre cuando no hay un envío a medias (el sondeo
 *  es de uno en uno). Primero RPUSH y luego LREM: si se corta en medio, el id
 *  queda dos veces y la segunda se salta (ya terminado). */
export async function rescatar(op: OpcionesDelBuzon, ahora = Date.now()): Promise<number> {
  const log = op.log ?? ((m) => console.log(m));
  const ids = [...new Set((await op.redis.lrange<string>(LLAVE_PROCESO, 0, 199)).map(String))];
  let devueltos = 0;
  for (const id of ids) {
    const reg = leerRegistro(await op.redis.get<string>(llaveDeEnvio(id)));
    const d = destinoDelRescate(reg, ahora);
    if (d === "esperar") continue;
    if (d === "reencolar") {
      await op.redis.rpush(LLAVE_COLA, id);
      devueltos++;
      log(`[buzon] ${id}: se quedó a medias (${reg?.estado}); vuelve a la cola`);
    }
    await op.redis.lrem(LLAVE_PROCESO, 0, id);
  }
  return devueltos;
}

/** Arranca el sondeo. Devuelve con qué detenerlo, o null si no hay Redis. */
export async function arrancarSondeoDelBuzon(
  base: Omit<OpcionesDelBuzon, "redis">,
  env: Record<string, string | undefined> = process.env,
): Promise<{ detener: () => void } | null> {
  const log = base.log ?? ((m) => console.log(m));
  const cred = credencialesDelBuzon(env);
  const llaveRelevo = env["BUZON_PV_LLAVE"]?.trim();
  let redis: RedisDelBuzon;
  let via: string;
  if (cred) {
    const { Redis } = await import("@upstash/redis");
    /* UNA CREDENCIAL MALA APAGA EL BUZÓN, NO EL BRIDGE (2026-10-24): con la URL
     * entre comillas el cliente lanzaba al construirse y tumbaba todo el bridge. */
    try {
      redis = new Redis({ ...cred, automaticDeserialization: false });
    } catch (e) {
      log(
        `[buzon] APAGADO: credenciales de Redis inválidas (${e instanceof Error ? e.name : "error"}).`,
      );
      return null;
    }
    via = "Redis directo";
  } else if (llaveRelevo) {
    const url = env["BUZON_PV_URL"]?.trim() || URL_RELEVO_POR_OMISION;
    redis = relevoPorLaPlataforma(url, llaveRelevo);
    via = `relevo ${new URL(url).host}`;
  } else {
    log(
      "[buzon] APAGADO: falta BUZON_PV_LLAVE (o KV_REST_API_URL / KV_REST_API_TOKEN) en .env.local; los pedidos levantados desde fuera de esta red no llegan al ERP.",
    );
    return null;
  }
  const op: OpcionesDelBuzon = { ...base, redis };
  log(
    `[buzon] sondeo cada ${SONDEO_BRIDGE_MS / 1000} s por ${via} · ${base.ensayo ? "ENSAYO (sin EXEC ni subida de imagen)" : base.envio ? "envío REAL a la sucursal de quien inició sesión" : "sin SQL de escritura: los envíos quedarán en error"}`,
  );
  let ocupado = false;
  let ultimoError = "";
  let ultimoRescate = 0;
  const reloj = setInterval(() => {
    if (ocupado) return;
    ocupado = true;
    void (async () => {
      try {
        /* Al arrancar y cada minuto: lo que se quedó en `procesando`. */
        if (Date.now() - ultimoRescate >= RESCATE_BRIDGE_MS) {
          await rescatar(op);
          ultimoRescate = Date.now();
        }
        /* Vacía la cola de uno en uno antes de dormir otra vez. */
        while (await procesarUno(op)) {
          /* sigue */
        }
        ultimoError = "";
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg !== ultimoError) log(`[buzon] Redis no contestó: ${msg}`);
        ultimoError = msg;
      } finally {
        ocupado = false;
      }
    })();
  }, SONDEO_BRIDGE_MS);
  reloj.unref?.();
  return { detener: () => clearInterval(reloj) };
}
