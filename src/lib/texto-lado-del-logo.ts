/* LA CLAVE DEL TEXTO SIGUE A SU LADO DEL LOGOTIPO (Diego, 2026-11-24, ola 24
 * vuelta 2; reproducido en producción con ERP vivo).
 *
 * QUÉ ESTABA MAL. En la prenda del texto sólo había zona tocable ARRIBA del
 * logotipo (la clave «ARRIBA DEL LOGO»); para llegar abajo se arrastraba el
 * texto y cambiaban `lado`/`separacionCm`, pero la CLAVE ERP seguía siendo la
 * de «arriba del logo»: Bordados recibía una posición que dice ARRIBA y una
 * observación que dice abajo.
 *
 * QUÉ HACE. Dadas las posiciones de texto válidas de un pecho (ya filtradas por
 * la clave del texto, R5) y el lado deseado respecto al logotipo, elige la
 * clave del ERP para ese lado:
 *   1. la que NOMBRA ese lado respecto al logotipo («ARRIBA DEL LOGO»,
 *      «ABAJO DEL LOGOTIPO», «ABAJO A 0.5CM DE SEPARACIÓN DEL LOGOTIPO») → exacta;
 *   2. la que dice ese lado sin nombrar al logotipo («TEXTO LADO IZQUIERDO ARRIBA»);
 *   3. la genérica del pecho («BORDAR TEXTO 1 Y TEXTO 2 LADO IZQUIERDO»).
 * Nunca una que nombra el lado CONTRARIO. Si sólo hay genérica, no es exacta:
 * la pantalla lo dice y el lado viaja en la observación («abajo del logotipo, a
 * 5 cm», `texto-separacion.ts`). Sin ninguna: `null` (la pantalla lo dice; no
 * se inventa clave).
 *
 * Caso real (erp-posiciones-por-prenda, camisa PT_CAMISA, pecho izquierdo):
 * con LG007A (2 renglones) hay 0806LF «…ARRIBA DEL LOGO» y 0806HQ genérica; no
 * hay «abajo del logo» de dos textos → abajo = 0806HQ, no exacta.
 * Con LG006A: arriba 0803O5 (sin logo) / abajo 0801DH (exacta).
 *
 * Puro. Eval: `evals/datos/reglas-texto-lado-del-logo.ts`. */

export type LadoDelLogo = "arriba" | "abajo";

export type ZonaConLado = {
  clave: string;
  descripcion: string;
  /** Relación leída por `relacionConLogo` (texto-reparto): arriba | abajo | separacion05 | ninguna. */
  relacion?: string;
  ocupada?: boolean;
};

const normal = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

/** El lado que la posición NOMBRA respecto al logotipo; `null` si no nombra ninguno. */
export function ladoQueNombraElLogo(z: ZonaConLado): LadoDelLogo | null {
  if (z.relacion === "arriba") return "arriba";
  if (z.relacion === "abajo") return "abajo";
  const d = normal(z.descripcion);
  if (!/LOGO/.test(d)) return null;
  if (/\bARRIBA\b/.test(d)) return "arriba";
  if (/\b(ABAJO|DEBAJO)\b/.test(d)) return "abajo";
  return null;
}

/** El lado que la posición dice sin nombrar al logotipo («TEXTO LADO IZQUIERDO ARRIBA»). */
function ladoSuelto(z: ZonaConLado): LadoDelLogo | null {
  const d = normal(z.descripcion)
    .replace(/(HACIA|PARA|P\/) ?(ARRIBA|ABAJO)/g, " ")
    .replace(/\b(ARRIBA|ABAJO|DEBAJO) DE LA (BOLSA|BATA|COSTURA|PRETINA|BASTILLA)\b/g, " ");
  if (/\bARRIBA\b/.test(d)) return "arriba";
  if (/\b(ABAJO|DEBAJO)\b/.test(d)) return "abajo";
  return null;
}

/** 0 = nombra el lado respecto al logo; 1 = dice el lado; 2 = genérica;
 *  `null` = dice el lado contrario (no sirve). */
function rango(z: ZonaConLado, lado: LadoDelLogo): 0 | 1 | 2 | null {
  const delLogo = ladoQueNombraElLogo(z);
  if (delLogo) return delLogo === lado ? 0 : null;
  if (/LOGO/.test(normal(z.descripcion))) return 2; // «A 0.5 CM DEL LOGOTIPO» sin lado
  const suelto = ladoSuelto(z);
  if (suelto) return suelto === lado ? 1 : null;
  return 2;
}

export type ClaveDelLado<Z> = {
  zona: Z;
  /** `true` si la descripción ERP nombra ESE lado respecto al logotipo. */
  exacta: boolean;
};

/** La clave para poner el texto `lado` del logotipo, entre las posiciones de
 *  UN pecho. `actual` (la clave donde ya está el texto) gana el empate y nunca
 *  cuenta como ocupada. */
export function claveDelLado<Z extends ZonaConLado>(
  zonas: readonly Z[],
  lado: LadoDelLogo,
  actual: string | null = null,
): ClaveDelLado<Z> | null {
  let mejor: { z: Z; r: 0 | 1 | 2 } | null = null;
  for (const z of zonas) {
    if (z.ocupada && z.clave !== actual) continue;
    const r = rango(z, lado);
    if (r == null) continue;
    if (!mejor || r < mejor.r || (r === mejor.r && z.clave === actual)) mejor = { z, r };
  }
  return mejor ? { zona: mejor.z, exacta: mejor.r === 0 } : null;
}

/** Lo que la pantalla dice cuando el lado no tiene clave exacta en el ERP. */
export function avisoDelLado(
  lado: LadoDelLogo,
  sel: ClaveDelLado<ZonaConLado> | null,
): string | null {
  const donde = lado === "arriba" ? "arriba del logotipo" : "abajo del logotipo";
  if (!sel) return `El ERP no tiene posición de texto ${donde} en este pecho para esta clave.`;
  if (sel.exacta) return null;
  return `El ERP no tiene posición «${donde}» para esta clave: va en ${sel.zona.clave} y Bordados lee «${donde}» en la observación.`;
}
