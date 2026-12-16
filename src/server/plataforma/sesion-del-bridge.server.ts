import {
  CABECERA_DE_SESION,
  FIRMA_DE_PRUEBA,
  leerSesionFirmada,
  modoDeAuth,
  validarSesion,
  type MotivoSinSesion,
  type SesionValidada,
  type VeredictoDelBridge,
} from "@/lib/erp/sesion-firmada";
import {
  CABECERA_LLAVE_DEL_PUENTE,
  leerRegistroDelPuente,
  llaveDelPuente,
  LLAVE_REDIS_DEL_PUENTE,
  registroVigente,
} from "@/lib/erp/puente-remoto";

import { clienteRedis, conTope, credencialesRedis } from "./redis";

/* ¿LA SESIÓN SIGUE VIVA? · del servidor al bridge (seguridad, 2026-12-14).
 *
 * Este servidor no tiene el secreto con que el bridge firma. Lee la forma y la
 * vigencia (`sesion-firmada.ts`) y, cuando el bridge anuncia `sesionEnCabecera`
 * en `/erp/capacidades`, le pregunta `GET /erp/sesion/vigente` con la misma
 * cabecera. Caminos al bridge, en orden:
 *   1. `ERP_BRIDGE_URL_INTERNA` o `VITE_ERP_BRIDGE_URL` del PROCESO (servidor
 *      de IIS, misma red que el bridge);
 *   2. el túnel que el bridge registró en Redis (puente remoto), con su llave.
 * Sin ninguno (o si no contesta) el veredicto es `null`: vale la forma, salvo
 * `AUTH_SESION_ESTRICTA=1`. Memoria corta por firma: 60 s lo confirmado, 20 s
 * el «no se pudo preguntar». */

const VIDA_OK_MS = 60_000;
const VIDA_SIN_RESPUESTA_MS = 20_000;
const VIDA_CAPACIDADES_MS = 60_000;
const TOPE_MS = 4_000;

type Camino = { base: string; cabeceras: Record<string, string> };

const memoria = new Map<string, { v: VeredictoDelBridge; hasta: number }>();
let capacidades: { anuncia: boolean; hasta: number; base: string } | null = null;

async function caminoAlBridge(env: Record<string, string | undefined>): Promise<Camino | null> {
  const directa = (env["ERP_BRIDGE_URL_INTERNA"] ?? env["VITE_ERP_BRIDGE_URL"] ?? "").trim();
  if (/^https?:\/\//.test(directa)) return { base: directa.replace(/\/+$/, ""), cabeceras: {} };
  const llave = llaveDelPuente(env);
  const cred = credencialesRedis(env);
  if (!llave || !cred) return null;
  try {
    const redis = await clienteRedis(cred);
    const r = leerRegistroDelPuente(
      await conTope(redis.get<string>(LLAVE_REDIS_DEL_PUENTE), "registro del puente", TOPE_MS),
    );
    if (!r || !registroVigente(r, Date.now())) return null;
    return { base: r.url, cabeceras: { [CABECERA_LLAVE_DEL_PUENTE]: llave } };
  } catch {
    return null;
  }
}

const textos = (v: unknown): string[] =>
  Array.isArray(v)
    ? v
        .map((x) =>
          typeof x === "string"
            ? x
            : x && typeof x === "object" && typeof (x as { clave?: unknown }).clave === "string"
              ? (x as { clave: string }).clave
              : "",
        )
        .filter(Boolean)
    : [];

export type Dependencias = {
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
  ahora?: () => number;
};

/** Pregunta al bridge. `null` = no se pudo preguntar. */
export async function veredictoDelBridge(
  firma: string,
  dep: Dependencias = {},
): Promise<VeredictoDelBridge> {
  const env = dep.env ?? process.env;
  const f = dep.fetch ?? fetch;
  const ahora = (dep.ahora ?? Date.now)();
  const previo = memoria.get(firma);
  if (previo && previo.hasta > ahora) return previo.v;
  const guardar = (v: VeredictoDelBridge) => {
    if (memoria.size > 5_000) memoria.clear();
    memoria.set(firma, { v, hasta: ahora + (v === null ? VIDA_SIN_RESPUESTA_MS : VIDA_OK_MS) });
    return v;
  };
  const camino = await caminoAlBridge(env);
  if (!camino) return guardar(null);
  try {
    if (!capacidades || capacidades.hasta <= ahora || capacidades.base !== camino.base) {
      const c = await f(`${camino.base}/erp/capacidades`, {
        headers: { ...camino.cabeceras, [CABECERA_DE_SESION]: firma, accept: "application/json" },
        signal: AbortSignal.timeout(TOPE_MS),
      });
      const cuerpo = c.ok ? ((await c.json().catch(() => null)) as Record<string, unknown>) : null;
      capacidades = {
        anuncia: cuerpo?.["sesionEnCabecera"] === true,
        hasta: ahora + VIDA_CAPACIDADES_MS,
        base: camino.base,
      };
    }
    if (!capacidades.anuncia) return guardar(null);
    const r = await f(`${camino.base}/erp/sesion/vigente`, {
      headers: { ...camino.cabeceras, [CABECERA_DE_SESION]: firma, accept: "application/json" },
      signal: AbortSignal.timeout(TOPE_MS),
    });
    if (r.status === 401 || r.status === 403) return guardar({ vigente: false });
    if (!r.ok) return guardar(null);
    const d = (await r.json().catch(() => null)) as Record<string, unknown> | null;
    if (!d || d["ok"] !== true || typeof d["usuario"] !== "string") return guardar(null);
    /* La sucursal con que ENTRÓ no es la lista de las suyas: quien tiene varias
     * cambia sin volver a firmar (`AtencionDeLaTablet`), y con sólo esa el
     * pedido de la otra salía «no es de la cuenta» (2026-12-15). Sin la lista
     * completa aquí no se juzga: lo hace el bridge contra el ERP al escribir. */
    const sucursales = Array.isArray(d["sucursales"])
      ? [...(typeof d["sucursal"] === "string" ? [d["sucursal"]] : []), ...textos(d["sucursales"])]
      : null;
    return guardar({ vigente: true, usuario: d["usuario"], sucursales });
  } catch {
    return guardar(null);
  }
}

/** La sesión de una petición, validada. La usan el middleware de funciones de
 *  servidor y `/api/relevo-logo`. */
export async function sesionDeLaPeticion(
  cabeceras: Headers,
  dep: Dependencias = {},
): Promise<{ ok: true; sesion: SesionValidada } | { ok: false; motivo: MotivoSinSesion }> {
  const env = dep.env ?? process.env;
  const ahora = (dep.ahora ?? Date.now)();
  const firma = (cabeceras.get(CABECERA_DE_SESION) ?? "").trim();
  const modo = modoDeAuth(env);
  let bridge: VeredictoDelBridge = null;
  /* Sólo se molesta al bridge con una firma que al menos tiene forma y no venció. */
  if (!(modo === "pruebas" && firma === FIRMA_DE_PRUEBA) && leerSesionFirmada(firma, ahora).ok)
    bridge = await veredictoDelBridge(firma, dep);
  return validarSesion({
    firma,
    ahora,
    modo,
    bridge,
    estricta: (env["AUTH_SESION_ESTRICTA"] ?? "").trim() === "1",
  });
}

/* ── CONTADORES COMPARTIDOS · Redis si lo hay, memoria de la instancia si no ── */

const cuentas = new Map<string, { n: number; hasta: number }>();

/** Suma uno a `llave` (vive `ttlS`) y devuelve el total. Con Redis el contador
 *  es de TODAS las instancias; sin Redis, de ésta (y se avisa una vez). */
export async function sumarCompartido(llave: string, ttlS: number): Promise<number> {
  const cred = credencialesRedis();
  if (cred) {
    try {
      const r = await clienteRedis(cred);
      const n = Number(await conTope(r.incr(llave), "incr", TOPE_MS));
      if (n === 1) await conTope(r.expire(llave, ttlS), "expire", TOPE_MS);
      return n;
    } catch (e) {
      console.warn(`[topes] Redis no contó ${llave.split(":")[0]}: ${String(e).slice(0, 80)}`);
    }
  }
  const ahora = Date.now();
  if (cuentas.size > 20_000) cuentas.clear();
  const c = cuentas.get(llave);
  const nuevo =
    c && c.hasta > ahora ? { n: c.n + 1, hasta: c.hasta } : { n: 1, hasta: ahora + ttlS * 1000 };
  cuentas.set(llave, nuevo);
  return nuevo.n;
}

/** Lee el contador sin sumar. */
export async function leerCompartido(llave: string): Promise<number> {
  const cred = credencialesRedis();
  if (cred) {
    try {
      const r = await clienteRedis(cred);
      return Number((await conTope(r.get<string>(llave), "get", TOPE_MS)) ?? 0) || 0;
    } catch {
      /* cae a la memoria */
    }
  }
  const c = cuentas.get(llave);
  return c && c.hasta > Date.now() ? c.n : 0;
}

/* ── El QR registrado ────────────────────────────────────────────────────── */

const TTL_QR_S = 10 * 60;
const llaveQr = (sesion: string) => `relevoqr:reg:${sesion}`;
const llaveQrPub = (sesion: string) => `relevoqr:pub:${sesion}`;
const qrEnMemoria = new Map<string, number>();

/** Lo llama la TABLET CON SESIÓN al abrir/sondear su QR: lo deja vivo 10 min. */
export async function registrarQr(sesion: string): Promise<void> {
  const ahora = Date.now();
  const previo = qrEnMemoria.get(sesion);
  /* Se renueva como mucho cada minuto: el sondeo es cada 800 ms. */
  if (previo && previo - ahora > (TTL_QR_S - 60) * 1000) return;
  if (qrEnMemoria.size > 5_000) qrEnMemoria.clear();
  qrEnMemoria.set(sesion, ahora + TTL_QR_S * 1000);
  const cred = credencialesRedis();
  if (!cred) return;
  try {
    const r = await clienteRedis(cred);
    await conTope(r.set(llaveQr(sesion), "1", { ex: TTL_QR_S }), "registro del QR", TOPE_MS);
  } catch (e) {
    qrEnMemoria.delete(sesion);
    console.warn(`[relevo] no se registró el QR: ${String(e).slice(0, 80)}`);
  }
}

export async function qrRegistrado(sesion: string): Promise<boolean> {
  if ((qrEnMemoria.get(sesion) ?? 0) > Date.now()) return true;
  const cred = credencialesRedis();
  if (!cred) return false;
  try {
    const r = await clienteRedis(cred);
    return (await conTope(r.get<string>(llaveQr(sesion)), "QR registrado", TOPE_MS)) !== null;
  } catch {
    return false;
  }
}

export const publicacionesDelQr = (sesion: string) => leerCompartido(llaveQrPub(sesion));
export const contarPublicacionDelQr = (sesion: string) =>
  sumarCompartido(llaveQrPub(sesion), TTL_QR_S);

/* ── Los fallos de clave del panel: UN contador para todos los paneles ───── */

const LLAVE_FALLOS_PANEL = "panel:fallos";

export async function panelBloqueado(): Promise<boolean> {
  const { MAX_FALLOS_DEL_PANEL } = await import("@/lib/erp/sesion-firmada");
  return (await leerCompartido(LLAVE_FALLOS_PANEL)) >= MAX_FALLOS_DEL_PANEL;
}

export async function anotarFalloDelPanel(): Promise<void> {
  const { VENTANA_FALLOS_DEL_PANEL_MS } = await import("@/lib/erp/sesion-firmada");
  await sumarCompartido(LLAVE_FALLOS_PANEL, VENTANA_FALLOS_DEL_PANEL_MS / 1000);
}
