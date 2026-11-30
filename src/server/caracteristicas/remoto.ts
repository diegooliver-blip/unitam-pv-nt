/* LO PUBLICADO EN EL PANEL, TAMBIÉN EN EL SERVIDOR DE IIS (v44 P7, 2026-11-30).
 *
 * El panel /interno/caracteristicas publica en Redis (Vercel) o en disco. El
 * servidor de IIS no tiene Redis y su disco no es el de Vercel: sin esto, las
 * tablets que abren por IIS nunca verían una característica publicada. Igual
 * que el relevo del QR (`src/lib/relay-logo.ts`, `baseRemota`): en la
 * compilación de IIS (`VITE_URL_PUBLICA` https definida, fuera de Vercel), si el
 * almacén local no trae nada, se le pide a la dirección pública de servidor a
 * servidor.
 *
 *  · Tope corto (`TOPE_REMOTO_MS`): la tablet no espera al servidor público.
 *  · Caché en memoria (`CACHE_REMOTO_MS`) de la última respuesta buena.
 *  · Sin recursión: la petición reenviada lleva `x-unitam-relevo: 1` y quien la
 *    recibe NO vuelve a reenviar; tampoco se reenvía a la misma máquina.
 *  · Si falla, se contesta lo local (vacío) sin romper. */

export const CABECERA_RELEVO = "x-unitam-relevo";
export const TOPE_REMOTO_MS = 2_500;
export const CACHE_REMOTO_MS = 60_000;

export type CuerpoDeVigentes = { version: number; almacen: string; publicadas: unknown[] };

const enVercel = () => typeof process !== "undefined" && Boolean(process.env?.["VERCEL"]);

/** La dirección pública a la que se le pregunta, o null (Vercel, sin variable,
 *  o no https). `CARACTERISTICAS_REMOTO_URL` del proceso gana sobre la del build. */
export function baseRemotaDeCaracteristicas(): string | null {
  if (enVercel()) return null;
  const v =
    (typeof process !== "undefined" ? process.env?.["CARACTERISTICAS_REMOTO_URL"]?.trim() : "") ||
    ((import.meta.env?.["VITE_URL_PUBLICA"] as string | undefined)?.trim() ?? "");
  return /^https:\/\//.test(v) ? v.replace(/\/+$/, "") : null;
}

let cache: { en: number; base: string; cuerpo: CuerpoDeVigentes } | null = null;

/** Sólo para las evals. */
export function _olvidarCacheRemota(): void {
  cache = null;
}

/** Lo publicado según la dirección pública, o null si no contestó a tiempo. */
export async function vigentesRemotas(
  base: string,
  opciones: { fetch?: typeof fetch; ahora?: () => number; topeMs?: number } = {},
): Promise<CuerpoDeVigentes | null> {
  const ahora = opciones.ahora ?? Date.now;
  if (cache && cache.base === base && ahora() - cache.en < CACHE_REMOTO_MS) return cache.cuerpo;
  const pedir = opciones.fetch ?? fetch;
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), opciones.topeMs ?? TOPE_REMOTO_MS);
  try {
    const r = await pedir(`${base}/api/caracteristicas-de-prenda`, {
      headers: { [CABECERA_RELEVO]: "1", accept: "application/json" },
      signal: control.signal,
    });
    if (!r.ok) return null;
    const c = (await r.json()) as Partial<CuerpoDeVigentes> & { ok?: boolean };
    if (!c || c.ok === false || !Array.isArray(c.publicadas)) return null;
    const cuerpo: CuerpoDeVigentes = {
      version: Number(c.version ?? 0) || 0,
      almacen: `remoto:${String(c.almacen ?? "?")}`,
      publicadas: c.publicadas,
    };
    cache = { en: ahora(), base, cuerpo };
    return cuerpo;
  } catch (e) {
    console.warn(
      `[caracteristicas] la dirección pública no contestó (${e instanceof Error ? e.name : String(e)}).`,
    );
    return null;
  } finally {
    clearTimeout(reloj);
  }
}

/** Lo local, o —si viene vacío, no es Redis y hay dirección pública distinta
 *  de esta máquina y la petición no es ya un relevo— lo de la dirección pública. */
export async function conRespaldoRemoto(
  local: CuerpoDeVigentes,
  peticion: { url: string; headers: Headers },
  opciones: {
    base?: string | null;
    fetch?: typeof fetch;
    ahora?: () => number;
    topeMs?: number;
  } = {},
): Promise<CuerpoDeVigentes> {
  if (local.almacen === "redis" || local.publicadas.length > 0) return local;
  if (peticion.headers.get(CABECERA_RELEVO)) return local;
  const base = opciones.base === undefined ? baseRemotaDeCaracteristicas() : opciones.base;
  if (!base) return local;
  try {
    if (new URL(base).host === new URL(peticion.url).host) return local;
  } catch {
    return local;
  }
  const remoto = await vigentesRemotas(base, opciones);
  return remoto ?? local;
}
