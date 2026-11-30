/* LAS CARACTERÍSTICAS VIGENTES DE UN MODELO, en el navegador (v44 P7).
 *
 * El estudio las va a pedir aquí (otra ola lo conecta): semilla del repo
 * (`caracteristicas-de-prenda.json`) + lo publicado en el panel interno
 * (`GET /api/caracteristicas-de-prenda`), combinados por id y versión
 * (`combinarCaracteristicas`). Lo publicado aplica SIN volver a desplegar.
 *
 * Caché corta (5 min) de la colección COMPLETA, no por SKU: una sola petición
 * sirve a todas las prendas del pedido. Peticiones simultáneas se suben a la
 * que ya va en camino. Si el servidor no contesta, se usa lo último que llegó
 * o, si nunca llegó nada, sólo la semilla — y el resultado lo declara
 * (`fuente: "semilla"`), no en silencio. */
import {
  CARACTERISTICAS_REGISTRADAS,
  caracteristicasDelModelo,
  type Caracteristica,
} from "./motor";
import { combinarCaracteristicas, type CaracteristicaPublicada } from "./publicadas";

export const RUTA_CARACTERISTICAS = "/api/caracteristicas-de-prenda";
export const CACHE_CARACTERISTICAS_MS = 5 * 60_000;
const TOPE_MS = 6_000;

export type RespuestaDeCaracteristicas = {
  ok: boolean;
  version: number;
  almacen?: string;
  publicadas: CaracteristicaPublicada[];
};

export type VigentesDelModelo = {
  caracteristicas: Caracteristica[];
  /** «publicado»: llegó del servidor (o de la caché); «semilla»: sólo el JSON. */
  fuente: "publicado" | "semilla";
  /** Versión publicada con la que se combinó (0 = ninguna). */
  version: number;
};

type Opciones = {
  fetch?: typeof fetch;
  ahora?: () => number;
  /** Base absoluta (pruebas fuera del navegador). */
  base?: string;
  semilla?: readonly Caracteristica[];
};

let cache: { en: number; datos: RespuestaDeCaracteristicas } | null = null;
let enVuelo: Promise<RespuestaDeCaracteristicas | null> | null = null;
/** Tras una falla, 30 s sin volver a preguntar (no se cuelga cada prenda 6 s). */
let falloEn = -Infinity;
const PAUSA_TRAS_FALLA_MS = 30_000;

/** Para las pruebas y para «Publicar» en el panel: la siguiente lectura va al servidor. */
export function olvidarCaracteristicasVigentes(): void {
  cache = null;
  enVuelo = null;
  falloEn = -Infinity;
}

async function pedir(o: Opciones): Promise<RespuestaDeCaracteristicas | null> {
  const f = o.fetch ?? (typeof fetch === "undefined" ? null : fetch);
  if (!f) return null;
  const control = typeof AbortController === "undefined" ? null : new AbortController();
  const reloj = control ? setTimeout(() => control.abort(), TOPE_MS) : undefined;
  try {
    const r = await f(`${o.base ?? ""}${RUTA_CARACTERISTICAS}`, {
      signal: control?.signal ?? null,
      headers: { accept: "application/json" },
    });
    if (!r.ok) return null;
    const j = (await r.json()) as RespuestaDeCaracteristicas;
    return j && Array.isArray(j.publicadas) ? j : null;
  } catch {
    return null;
  } finally {
    if (reloj) clearTimeout(reloj);
  }
}

/** Lo publicado, con caché de 5 min. `null` si nunca llegó nada. */
export async function caracteristicasPublicadas(
  o: Opciones = {},
): Promise<RespuestaDeCaracteristicas | null> {
  const ahora = (o.ahora ?? Date.now)();
  if (cache && ahora - cache.en < CACHE_CARACTERISTICAS_MS) return cache.datos;
  if (ahora - falloEn < PAUSA_TRAS_FALLA_MS) return cache?.datos ?? null;
  if (!enVuelo)
    enVuelo = pedir(o).finally(() => {
      enVuelo = null;
    });
  const r = await enVuelo;
  if (r) {
    cache = { en: (o.ahora ?? Date.now)(), datos: r };
    return r;
  }
  falloEn = (o.ahora ?? Date.now)();
  if (!cache) console.warn("[caracteristicas] el servidor no contestó; sólo la semilla del repo.");
  return cache?.datos ?? null;
}

/** Las características vigentes de este SKU (13 o con talla): semilla +
 *  publicado, combinadas por id y versión, filtradas por modelo. */
export async function caracteristicasVigentes(
  sku: string,
  o: Opciones = {},
): Promise<VigentesDelModelo> {
  const semilla = o.semilla ?? CARACTERISTICAS_REGISTRADAS;
  const pub = await caracteristicasPublicadas(o);
  const todas = combinarCaracteristicas(semilla, pub?.publicadas ?? []);
  return {
    caracteristicas: caracteristicasDelModelo(sku, todas),
    fuente: pub ? "publicado" : "semilla",
    version: pub?.version ?? 0,
  };
}
