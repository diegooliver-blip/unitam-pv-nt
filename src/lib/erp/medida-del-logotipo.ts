/* LA MEDIDA REGISTRADA DE UN LOGOTIPO EXISTENTE · puro, sin dependencias.
 *
 * Bitácora de ingenieros, REV-6 (2026-12-04): al elegir un logotipo que ya
 * existe en el ERP entra con SU medida, no con el máximo de la posición
 * (PB326 de PRUEBAS = 8.0 × 4.5 cm entraba a 13 × 13 en pecho). El orden que
 * piden los ingenieros, con los nombres reales de columna (base viva,
 * INFORMATION_SCHEMA, 2026-12-04):
 *
 *   1. `pvlogoobserv2.AnchoX` / `pvlogoobserv2.AltoY` (numeric; lo mide Diseño,
 *      con `UsuarioXY`/`FechaXY`). La bitácora escribe «anchoX y AnchoY»: la
 *      segunda columna se llama `AltoY`.
 *   2. Si no hay (nulo o 0), los renglones «X» e «Y» del texto libre
 *      `pvlogoobserv2.observaciones` (la ficha de Diseño: clave, hilos,
 *      `X:(CM)7.0`, `Y:(CM)8.8`, `P:` puntadas, `R:` recortes).
 *   3. Si tampoco, `pvcatlogotipos.ancho` / `alto` (varchar: lo que capturó la
 *      sucursal al solicitar; `alto` suele decir «A PROPORCION» y entonces no
 *      hay medida completa).
 *
 * Medido en la base viva (2026-12-04): `pvlogoobserv2` tiene 651 168 renglones,
 * 637 120 con AnchoX y AltoY > 0 (97.8 %); de 682 689 logotipos, 35 114 no
 * tienen renglón en `pvlogoobserv2` (PB326 es uno: sale del paso 3) y 337 246
 * traen `ancho` y `alto` numéricos en `pvcatlogotipos`.
 * La confiabilidad del lector del paso 2 está en
 * `evals/datos/reglas-medida-del-logotipo.ts`.
 *
 * Sin medida completa (ancho Y alto > 0) en ninguna de las tres: `null`. No se
 * supone una medida: el logotipo entra como antes y la pantalla lo dice. */

export type OrigenDeLaMedida = "observ2-xy" | "observ2-texto" | "catalogo";

export type MedidaDelLogotipo = {
  anchoCm: number;
  altoCm: number;
  origen: OrigenDeLaMedida;
};

/** Un logotipo de más de 60 cm no existe (el impreso Extra Grande llega a
 *  38 × 58, `CalculaTamanoLogotipo`): un número mayor es un error de captura. */
const TOPE_CREIBLE_CM = 60;

const cm = (v: unknown): number | null => {
  if (v == null) return null;
  const s = typeof v === "number" ? String(v) : String(v).trim().replace(",", ".");
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 && n <= TOPE_CREIBLE_CM ? n : null;
};

/** El renglón «X» o «Y» de la ficha de Diseño. Formatos vistos en la base:
 *  `X:(CM)7.0` · `X:(CM) 3` · `X: 10` · `X:8.0` · `X.6.7` · `x.7` · `X:7.1CM`
 *  · `X= 7.` · `X8.5`. Tras la letra sólo puede venir separador o dígito: la
 *  clave del primer renglón (`XA2069A`, `XS667`) no es una medida, y un número
 *  de más de 60 tampoco. */
const renglon = (letra: "X" | "Y") =>
  new RegExp(
    `^[ \\t]*${letra}[ \\t]*(?:[:.=][ \\t]*(?:\\([ \\t]*CM[ \\t]*\\))?|\\([ \\t]*CM[ \\t]*\\)|[ \\t])?[ \\t]*(\\d+(?:[.,]\\d*)?)[ \\t]*(?:CM\\.?)?[ \\t]*$`,
    "im",
  );
const RENGLON_X = renglon("X");
const RENGLON_Y = renglon("Y");

/** Paso 2: X e Y dentro de `pvlogoobserv2.observaciones`. Las dos o nada. */
export function leerXYDeObservaciones(
  observaciones: string | null | undefined,
): { anchoCm: number; altoCm: number } | null {
  if (!observaciones) return null;
  const x = cm(RENGLON_X.exec(observaciones)?.[1]);
  const y = cm(RENGLON_Y.exec(observaciones)?.[1]);
  return x != null && y != null ? { anchoCm: x, altoCm: y } : null;
}

/** La medida registrada, en el orden de los ingenieros (ver cabecera). */
export function medidaDelLogotipoEnElErp(f: {
  /** `pvlogoobserv2.AnchoX` / `AltoY`. */
  anchoX?: unknown;
  altoY?: unknown;
  /** `pvlogoobserv2.observaciones`. */
  observaciones?: string | null | undefined;
  /** `pvcatlogotipos.ancho` / `alto`. */
  ancho?: unknown;
  alto?: unknown;
}): MedidaDelLogotipo | null {
  const ax = cm(f.anchoX);
  const ay = cm(f.altoY);
  if (ax != null && ay != null) return { anchoCm: ax, altoCm: ay, origen: "observ2-xy" };
  const t = leerXYDeObservaciones(f.observaciones);
  if (t) return { ...t, origen: "observ2-texto" };
  const a = cm(f.ancho);
  const h = cm(f.alto);
  if (a != null && h != null) return { anchoCm: a, altoCm: h, origen: "catalogo" };
  return null;
}

/** De dónde salió, en palabras de mostrador. */
export const ORIGEN_EN_TEXTO: Record<OrigenDeLaMedida, string> = {
  "observ2-xy": "medida de Diseño en el ERP",
  "observ2-texto": "medida de la ficha de Diseño en el ERP",
  catalogo: "medida de la solicitud en el ERP",
};
