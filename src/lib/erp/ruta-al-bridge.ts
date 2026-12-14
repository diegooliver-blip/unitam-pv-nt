import { modoDeConexion } from "@/lib/erp/modo-de-conexion";
import { firmaDeLaSesion, sesionRechazada } from "@/lib/erp/identidad";
import {
  anunciaSesionEnCabecera,
  CABECERA_ESTADO_DEL_PUENTE,
  CABECERA_SESION,
  caminoPublicoDelPuente,
  ESTADO_SIN_SESION,
  motivoDeLaPuerta,
  RUTA_DEL_PUENTE,
  RUTA_SESION_VIGENTE,
  type MotivoSinErp,
} from "@/lib/erp/puente-remoto";

/* POR DÓNDE LLEGA EL NAVEGADOR AL BRIDGE (puente remoto, 2026-10-28).
 * Guía: `docs/erp/puente-remoto.md`.
 *
 * Dos caminos, el mismo bridge:
 *   · `local`  — `VITE_ERP_BRIDGE_URL` (http://127.0.0.1:8787). Sólo existe en
 *                la PC SISTEMAS11; es el más rápido y no depende de internet.
 *   · `puente` — `/api/puente/…` del mismo origen: Vercel lo reenvía al túnel
 *                vigente con la llave (`src/server/erp/puente.ts`).
 *
 * Se elige UNA vez por sesión con un ping corto al local: cualquier respuesta
 * HTTP (aunque sea 404) = el bridge está aquí. Un error de red o el tiempo
 * agotado = otra laptop → puente. Que se eligió el puente se recuerda
 * `RECORDAR_PUENTE_MS` en `localStorage`, para no volver a tocar 127.0.0.1 en
 * cada carga (Chrome puede preguntar «acceso a la red local» y dejar el fetch
 * colgado mientras nadie contesta). Si a media sesión el local deja de
 * contestar por red, se intenta el puente en la misma petición.
 *
 * Las pantallas no se enteran: `bridge-cliente.ts`, la imagen y el contorno del
 * NT piden por aquí. Si ninguno contesta se lanza `ErrorDeRuta` con el motivo
 * (sin túnel, PC del ERP sin contestar, sin internet) para que el aviso del pie
 * diga la verdad.
 *
 * LA SESIÓN VIAJA EN CADA LLAMADA (seguridad, 2026-12-14). `pedir` es el ÚNICO
 * lugar que pone la cabecera `X-Unitam-Sesion` con la firma de quien inició
 * sesión; ninguna pantalla la arma por su cuenta.
 *   · por el `puente` (mismo origen): SIEMPRE. La puerta contesta 401 sin ella,
 *     así que sin sesión ni siquiera se sale a la red.
 *   · al bridge `local` del MISMO sitio (IIS, base «/.»): siempre; no hay CORS
 *     y un bridge de antes la ignora.
 *   · al bridge `local` de otro origen (http://127.0.0.1:8787): SÓLO si sus
 *     capacidades anuncian `sesionEnCabecera`. Un bridge de antes no admite la
 *     cabecera en su CORS y el navegador tumbaría la consulta en el preflight.
 * Los caminos públicos (iniciar sesión, capacidades, salud, ping) no la llevan.
 * Un 401 por sesión vencida o ausente cierra la sesión local (`alRechazar`) y
 * la pantalla vuelve al acceso; sólo cuenta para la firma vigente (sin bucles). */

export type Ruta = "local" | "puente";

export const LLAVE_RUTA_RECORDADA = "unitam:erp-ruta";
export const RECORDAR_PUENTE_MS = 12 * 60 * 60 * 1000;
export const TIEMPO_PING_LOCAL_MS = 2_500;
/** Tope para preguntarle al bridge local sus capacidades o si la sesión vale. */
export const TIEMPO_CAPACIDADES_MS = 4_000;
/** Un bridge que hoy no admite la cabecera se vuelve a preguntar pasado esto
 *  (el día que lo actualizan, las tablets abiertas se enteran solas). */
export const REPREGUNTAR_CAPACIDADES_MS = 5 * 60_000;
/** Si la pregunta falló (red, tiempo), se reintenta mucho antes. */
export const REPREGUNTAR_TRAS_FALLA_MS = 30_000;

export class ErrorDeRuta extends Error {
  constructor(
    readonly motivo: MotivoSinErp,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorDeRuta";
  }
}

type Almacen = Pick<Storage, "getItem" | "setItem">;

export type OpcionesDeRuta = {
  /** Base del bridge local; null = no hay (sólo puente). */
  local: string | null;
  /** Base del puente (mismo origen); null = sin puente (como antes). */
  puente: string | null;
  fetch?: typeof fetch;
  almacen?: Almacen | null;
  ahora?: () => number;
  /** Para pruebas: ¿el navegador dice que está en línea? */
  enLinea?: () => boolean;
  /** La firma de la sesión vigente ("" = nadie ha entrado). Sin esta opción la
   *  ruta no sabe de sesiones (como antes del 2026-12-14). */
  sesion?: () => string;
  /** El ERP rechazó esa firma: cerrar la sesión local. */
  alRechazar?: (firma: string) => void;
};

function almacenPorOmision(): Almacen | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

const esDeRed = (e: unknown) => e instanceof TypeError;

export function crearRutaAlBridge(op: OpcionesDeRuta) {
  const local = (op.local ?? "").trim().replace(/\/+$/, "") || null;
  const puente = (op.puente ?? "").trim().replace(/\/+$/, "") || null;
  const almacen = op.almacen === undefined ? almacenPorOmision() : op.almacen;
  const ahora = op.ahora ?? Date.now;
  const enLinea =
    op.enLinea ?? (() => (typeof navigator === "undefined" ? true : navigator.onLine !== false));
  const hacer = () => op.fetch ?? (typeof fetch === "function" ? fetch : null);

  /** La ruta elegida en esta sesión (null = aún no se decide). */
  let elegida: Ruta | null = !local ? (puente ? "puente" : null) : null;
  let decidiendo: Promise<Ruta | null> | null = null;

  function recordada(): Ruta | null {
    try {
      const raw = almacen?.getItem(LLAVE_RUTA_RECORDADA);
      if (!raw) return null;
      const r = JSON.parse(raw) as { ruta?: unknown; al?: unknown };
      if (r.ruta === "puente" && typeof r.al === "number" && ahora() - r.al < RECORDAR_PUENTE_MS)
        return "puente";
    } catch {
      /* sin almacén o valor torcido: se decide de nuevo */
    }
    return null;
  }
  function recordar(r: Ruta) {
    try {
      almacen?.setItem(LLAVE_RUTA_RECORDADA, JSON.stringify({ ruta: r, al: ahora() }));
    } catch {
      /* sin almacén: se vuelve a decidir la próxima vez */
    }
  }
  function fijar(r: Ruta) {
    elegida = r;
    recordar(r);
  }

  /** Decide la ruta (una vez; las llamadas simultáneas esperan la misma). */
  async function decidir(): Promise<Ruta | null> {
    if (elegida) return elegida;
    if (!local) return null;
    if (!puente) return (elegida = "local");
    const r = recordada();
    if (r) return (elegida = r);
    const h = hacer();
    if (!h) return null;
    decidiendo ??= (async () => {
      const corte = new AbortController();
      const reloj = setTimeout(() => corte.abort(), TIEMPO_PING_LOCAL_MS);
      try {
        await h(`${local}/erp/ping`, {
          signal: corte.signal,
          headers: { accept: "application/json" },
        });
        fijar("local");
      } catch {
        fijar("puente");
      } finally {
        clearTimeout(reloj);
        decidiendo = null;
      }
      return elegida;
    })();
    return decidiendo;
  }

  const baseDe = (r: Ruta) => (r === "local" ? local : puente) as string;

  /* ── La sesión en la cabecera ── */
  const localEsDelMismoSitio = esBaseDelMismoSitio(local ?? undefined);
  let capacidad: { admite: boolean; t: number; firme: boolean } | null = null;
  let preguntando: Promise<boolean> | null = null;
  const conTope = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const h = hacer();
    if (!h) throw new Error("sin fetch");
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), TIEMPO_CAPACIDADES_MS);
    try {
      return await h(url, { ...init, signal: corte.signal });
    } finally {
      clearTimeout(reloj);
    }
  };
  /** ¿El bridge local admite `X-Unitam-Sesion`? (`GET /erp/capacidades`). */
  async function localAdmiteLaCabecera(fresco = false): Promise<boolean> {
    if (localEsDelMismoSitio) return true;
    if (capacidad && !fresco) {
      const vale = capacidad.admite
        ? true
        : ahora() - capacidad.t <
          (capacidad.firme ? REPREGUNTAR_CAPACIDADES_MS : REPREGUNTAR_TRAS_FALLA_MS);
      if (vale) return capacidad.admite;
    }
    preguntando ??= (async () => {
      try {
        const res = await conTope(`${local}/erp/capacidades`, {
          headers: { accept: "application/json" },
        });
        /* El cuerpo se lee aunque sea 503 (el ERP no contestó lo del envío). */
        const cuerpo: unknown = await res.json().catch(() => null);
        capacidad = { admite: anunciaSesionEnCabecera(cuerpo), t: ahora(), firme: cuerpo !== null };
      } catch {
        capacidad = { admite: false, t: ahora(), firme: false };
      } finally {
        preguntando = null;
      }
      return capacidad.admite;
    })();
    return preguntando;
  }
  /** ¿El bridge local dice que esta firma ya no vale? Sólo un 401 explícito
   *  cuenta: ante la duda (red, 404, 5xx) la sesión NO se cierra. */
  async function localRechazaLaSesion(firma: string): Promise<boolean> {
    try {
      const res = await conTope(local + RUTA_SESION_VIGENTE, {
        headers: { accept: "application/json", [CABECERA_SESION]: firma },
      });
      return res.status === 401;
    } catch {
      return false;
    }
  }
  const conSesion = (init: RequestInit, firma: string): RequestInit => {
    if (!firma) return init;
    const cabeceras = new Headers(init.headers);
    cabeceras.set(CABECERA_SESION, firma);
    return { ...init, headers: cabeceras };
  };

  /** Pide `camino` (p. ej. `/erp/clientes?q=x`) por la ruta vigente. Devuelve la
   *  respuesta HTTP tal cual, salvo las fallas propias del puente, que lanzan
   *  `ErrorDeRuta` con su motivo. */
  async function pedir(camino: string, init: RequestInit = {}): Promise<Response> {
    const h = hacer();
    if (!h) throw new Error("sin fetch");
    /* La firma se lee UNA vez y antes de cualquier espera: es la que se manda
     * y la que se da por rechazada (el aviso de «cerrar sesión» sale con la
     * que se está cerrando). */
    const protegido = !caminoPublicoDelPuente(init.method ?? "GET", camino);
    const firma = protegido ? (op.sesion?.() ?? "") : "";
    const r = await decidir();
    if (!r) throw new Error("sin bridge configurado");
    const porPuente = async () => {
      /* Sin sesión la puerta contesta 401: no se sale a la red para oírlo. */
      if (protegido && op.sesion && !firma)
        return new Response(JSON.stringify({ ok: false, error: "sin sesión" }), {
          status: 401,
          headers: {
            "content-type": "application/json",
            [CABECERA_ESTADO_DEL_PUENTE]: ESTADO_SIN_SESION,
          },
        });
      let res: Response;
      try {
        res = await h(baseDe("puente") + camino, conSesion(init, firma));
      } catch (e) {
        if (esDeRed(e))
          throw new ErrorDeRuta(enLinea() ? "tunel-caido" : "sin-red", "el puente no contestó");
        throw e;
      }
      if (
        res.status === 401 &&
        firma &&
        res.headers.get(CABECERA_ESTADO_DEL_PUENTE) === ESTADO_SIN_SESION
      )
        op.alRechazar?.(firma);
      if (!res.ok) {
        const m = motivoDeLaPuerta(res.status, res.headers.get(CABECERA_ESTADO_DEL_PUENTE));
        if (m && res.headers.get(CABECERA_ESTADO_DEL_PUENTE) !== "ok")
          throw new ErrorDeRuta(m, `puente HTTP ${res.status}`);
      }
      return res;
    };
    if (r === "puente") return porPuente();
    try {
      let mandada = !!firma && (await localAdmiteLaCabecera());
      let res = await h(baseDe("local") + camino, conSesion(init, mandada ? firma : ""));
      if (res.status === 401 && firma) {
        /* Sin cabecera y 401: quizá acaban de actualizar el bridge. Se le
         * vuelve a preguntar y, si ya la admite, la misma petición con ella. */
        if (!mandada && (await localAdmiteLaCabecera(true))) {
          mandada = true;
          res = await h(baseDe("local") + camino, conSesion(init, firma));
        }
        if (mandada && res.status === 401 && (await localRechazaLaSesion(firma)))
          op.alRechazar?.(firma);
      }
      return res;
    } catch (e) {
      /* Por red (el bridge local se fue) y con puente: misma petición por él. */
      if (!esDeRed(e) || !puente || init.signal?.aborted) throw e;
      const res = await porPuente();
      elegida = "puente";
      return res;
    }
  }

  return {
    pedir,
    decidir,
    /** La ruta ya decidida (o null). */
    vigente: (): Ruta | null => elegida,
    /** La base para un `<img src>` (síncrono): la de la ruta vigente; mientras
     *  no se decide, la local si hay (lo de siempre en la PC del bridge) o la
     *  recordada. */
    baseParaImagen(): string | null {
      /* Lo recordado sólo vale si el puente existe en ESTE paquete. */
      const r =
        elegida ?? (puente ? recordada() : null) ?? (local ? "local" : puente ? "puente" : null);
      return r ? baseDe(r) : null;
    },
    hayPuente: puente !== null,
  };
}

export type RutaAlBridge = ReturnType<typeof crearRutaAlBridge>;

/** ¿La base del bridge es del mismo sitio (relativa: «/.», «/», «./»)? */
export function esBaseDelMismoSitio(base: string | undefined): boolean {
  const b = (base ?? "").trim();
  return b !== "" && !/^[a-z][a-z0-9+.-]*:\/\//i.test(b);
}

/** El puente se usa sólo en el navegador y sólo si hay bridge local configurado
 *  (modo `directo`). Con `VITE_ERP_PUENTE=0` se apaga (vuelve el comportamiento
 *  de antes del 28-oct). */
export function basePuenteDelEntorno(
  env: Record<string, string | undefined>,
  hayLocal: boolean,
): string | null {
  if (!hayLocal) return null;
  /* EN EL SERVIDOR DE UNITAM NO HAY PUENTE (V8, 2026-12-03). Si el bridge va por
   * el MISMO sitio (`VITE_ERP_BRIDGE_URL="/."`, IIS lo reenvía), no existe «otra
   * laptop»: el puente de Vercel ahí contesta 503 «sin túnel». Con puente, un
   * solo ping de más de 2.5 s (la página cargando, el Wi-Fi) fijaba la tablet
   * 12 h a esa ruta muerta: todo el ERP en 503, el estudio sin puntos verdes y
   * los pedidos al buzón, aunque se recargara la página. Reproducido contra
   * 172.16.0.17:50797. Una base relativa nunca lleva puente. */
  if (esBaseDelMismoSitio(env["VITE_ERP_BRIDGE_URL"])) return null;
  const v = (env["VITE_ERP_PUENTE"] ?? "").trim().toLowerCase();
  if (v === "0" || v === "false" || v === "no") return null;
  return RUTA_DEL_PUENTE;
}

/* ── La de la app ──────────────────────────────────────────────────────── */

const ENV = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
const BASE_LOCAL: string | null =
  modoDeConexion({
    VITE_ERP_MODO: ENV["VITE_ERP_MODO"],
    VITE_ERP_BRIDGE_URL: ENV["VITE_ERP_BRIDGE_URL"],
  }) === "directo"
    ? (ENV["VITE_ERP_BRIDGE_URL"] ?? "").trim().replace(/\/+$/, "") || null
    : null;

/** La ruta de la app: la comparten el cliente del bridge, la imagen y el
 *  contorno del NT y el envío del pedido. Fuera del navegador (SSR) no hay
 *  puente: no hay origen al cual pedir `/api/puente`. */
export const rutaAlBridge: RutaAlBridge = crearRutaAlBridge({
  local: BASE_LOCAL,
  puente: typeof window === "undefined" ? null : basePuenteDelEntorno(ENV, BASE_LOCAL !== null),
  sesion: firmaDeLaSesion,
  alRechazar: sesionRechazada,
});
