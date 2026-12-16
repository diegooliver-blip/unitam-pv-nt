import { articuloErp, NOMBRE_CLASE, type Prenda } from "@/lib/catalogo-oficial";
import { paraComparar } from "@/lib/busqueda-rapida";

/* BÚSQUEDA QUE ENTIENDE CÓMO SE HABLA EN MOSTRADOR (v45, Diego 2026-11-30:
 * «integra Hugging Face si es útil, que se sienta una página construida con
 * experiencia»). Lógica pura: sin React, sin red, sin modelo. El modelo de
 * embeddings vive en el servidor (`src/server/catalogo/`) y aquí sólo llegan
 * sus puntajes por SKU.
 *
 * Tres capas, y la de hoy sigue mandando:
 *  1. TEXTO (la búsqueda de siempre, `coincideTexto`): SKU, descripción, color,
 *     material, manga; palabra por palabra; «manga larga» = ML. Lo que encuentra
 *     va PRIMERO, siempre.
 *  2. ERRORES DE DEDO y ABREVIATURAS DEL ERP (`consultaCorregida`,
 *     `textoDeLaPrenda`): «plaera» → playera por distancia de edición contra el
 *     vocabulario del catálogo; «pantalon» encuentra «PANT IND», «reflejante»
 *     encuentra «C/CINT REF». Corre en la tablet: funciona aun sin servidor.
 *  3. SIGNIFICADO (`ordenarHibrido`): «uniforme de cocina» no trae ninguna
 *     palabra del ERP, pero el embedding de la consulta queda cerca de
 *     FILIPINA, MANDIL y GORRO CHEF. Rescata lo que el texto no encuentra y
 *     ordena lo que sí, sin sacar nunca de arriba una coincidencia de texto.
 *
 * `docs/busqueda-semantica.md` tiene el modelo, la licencia y lo medido. */

export type PrendaBuscable = Pick<
  Prenda,
  "sku" | "descripcion" | "color" | "material" | "manga" | "clase" | "genero"
>;

/* ── 1 · LA BÚSQUEDA DE HOY, TAL CUAL ──────────────────────────────────────
 * Copiada sin cambios de `Paso2Prendas.tsx` (hasta v44) para que la medición
 * «antes» sea exactamente lo que había y la pantalla la siga usando. `t` ya
 * viene con `paraComparar`. */
/** El material de la tarjeta SIN la tela del ERP. La tela de IV00101 se enseña,
 *  pero no se busca: el ERP llama «POLO COLORES 100% ALGODÓN» a la tela de las
 *  camisas y blusas Oxford, y con ella «polo» traía 19 camisas antes que las
 *  playeras polo (medido el 4-dic-2026 con el catálogo de una tarjeta por artículo). */
function materialBuscable(p: PrendaBuscable): string {
  const tela = articuloErp(p.sku)?.tela ?? "";
  return tela && p.material === tela ? "" : p.material;
}

export function coincideTexto(m: PrendaBuscable, t: string, extra = ""): boolean {
  if (!t) return true;
  /* REV-4 (bitácora de ingenieros, 2026-12-04): «blusa casual poly rosa» no
   * encontraba BLCSMLPK1687D porque la tarjeta guardaba la descripción sin el
   * color. Entra a lo buscable la descripción COMPLETA del artículo en el ERP
   * (IV00101.ITEMDESC, que trae el color) y su color (sol_gck00160). */
  const erp = articuloErp(m.sku);
  const campos = [
    m.sku,
    m.descripcion,
    m.color,
    materialBuscable(m),
    m.manga,
    erp?.descripcion ?? "",
    erp?.color ?? "",
    extra,
  ].map(paraComparar);
  /* PALABRA POR PALABRA (entrenamiento de pedidos, 2026-10-27): «polo vino»
   * no encontraba nada porque el ERP escribe «…CAB-VINO-CH»; cada palabra
   * basta con que esté en algún campo. La frase completa sigue primero. */
  const palabras = t.split(/\s+/).filter(Boolean);
  if (palabras.length > 1 && palabras.every((w) => campos.some((c) => c.includes(w)))) return true;
  return (
    campos.some((c) => c.includes(t)) ||
    // El ERP escribe la manga como ML o MC dentro de la descripción, y el
    // vendedor la pide como "manga larga". Se aceptan las dos formas.
    (/manga\s*larga|^ml$/.test(t) &&
      (/larga/i.test(m.manga) || /\bML\b|M\/LARGA|MANGA LARGA/i.test(m.descripcion))) ||
    (/manga\s*corta|^mc$/.test(t) &&
      (/corta/i.test(m.manga) || /\bMC\b|M\/CORTA|MANGA CORTA/i.test(m.descripcion)))
  );
}

/* ── 2 · ABREVIATURAS DEL ERP Y ERRORES DE DEDO ───────────────────────────
 * Las abreviaturas son las que el ERP ya escribe en sus descripciones
 * (catálogo de 593 modelos): se despliegan para que la consulta en palabras
 * completas las encuentre y para que el modelo de embeddings lea español, no
 * claves. No agregan datos: dicen lo mismo con todas sus letras. */
const ABREVIATURAS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bC\.\s?RECTO\b/g, "CORTE RECTO"],
  [/\bC\/CINTA? REF\b|\bC\/CINT\.? REF\b/g, "CON CINTA REFLEJANTE"],
  [/\bS\/CINTA? REF\b|\bS\/CINT\.? REF\b/g, "SIN CINTA REFLEJANTE"],
  [/\bC\/RED\b/g, "CUELLO REDONDO"],
  [/\bBOT\.? OCULT\b/g, "BOTONES OCULTOS"],
  [/\bS\/LOG\b/g, "SIN LOGOTIPO"],
  [/\bC\//g, "CON "],
  [/\bS\//g, "SIN "],
  [/\bP\//g, "PARA "],
  [/\bPLAY\b/g, "PLAYERA"],
  [/\bPANT\b/g, "PANTALÓN"],
  [/\bIND\b/g, "INDUSTRIAL"],
  [/\bGAB\b/g, "GABARDINA"],
  [/\bEJEC\b/g, "EJECUTIVA"],
  [/\bML\b/g, "MANGA LARGA"],
  [/\bMC\b/g, "MANGA CORTA"],
  [/\bCAB\b\.?/g, "CABALLERO"],
  [/\bLAB\b/g, "LABORATORIO"],
  [/\bDRA\b/g, "DOCTORA"],
  [/\bDR\b/g, "DOCTOR"],
  [/\bBOL\b/g, "BOLSA"],
  [/\b(\d)BOL\b/g, "$1 BOLSAS"],
  [/\bLAT\b/g, "LATERAL"],
  [/\bALG\b/g, "ALGODÓN"],
  [/\bPOL\b/g, "POLIÉSTER"],
  [/\bINT\b/g, "INTERIOR"],
  [/\bREF\b/g, "REFLEJANTE"],
  [/\bMOD\b/g, "MODELO"],
  [/\bTAP\b/g, "TAPA"],
];

/** La descripción del ERP con sus abreviaturas desplegadas. */
export function desplegarAbreviaturas(descripcion: string): string {
  let s = ` ${descripcion.toUpperCase()} `;
  for (const [re, por] of ABREVIATURAS) s = s.replace(re, por);
  return s.replace(/[-]+/g, " ").replace(/\s+/g, " ").trim();
}

/** ¿La descripción es sólo el modelo (sin nombre en el ERP ni en la lista)? */
const esSoloModelo = (p: PrendaBuscable) => p.descripcion.trim().toUpperCase() === p.sku;

/** Lo que el buscador y el modelo leen de una prenda: el nombre desplegado,
 *  su familia (`NOMBRE_CLASE`), género, color, material y manga. Sólo campos
 *  que ya existen; lo vacío no se rellena. */
export function textoDeLaPrenda(p: PrendaBuscable): string {
  const familia = NOMBRE_CLASE[p.clase] ?? "";
  const partes = [
    esSoloModelo(p) ? "" : desplegarAbreviaturas(p.descripcion),
    familia && familia !== NOMBRE_CLASE["SIN_CLASE"] ? familia : "",
    p.genero && p.genero !== "NA" ? p.genero : "",
    p.color,
    materialBuscable(p) ? desplegarAbreviaturas(materialBuscable(p)) : "",
    p.manga ? `manga ${p.manga}` : "",
  ];
  return partes.filter(Boolean).join(" · ").replace(/\s+/g, " ").trim();
}

/** Palabras de mostrador que el ERP no usa nunca, a la palabra que sí usa.
 *  Pocas y obvias; lo demás lo resuelve el significado (capa 3). */
export const SINONIMOS: Readonly<Record<string, string>> = {
  cachucha: "gorra",
  delantal: "mandil",
  short: "bermuda",
  shorts: "bermuda",
  capucha: "gorro",
  pijama: "quirurgico",
  scrub: "quirurgico",
  jeans: "mezclilla",
  cocina: "cocina restaurante",
};

/** Palabras que no buscan nada por sí solas. */
const VACIAS = new Set([
  "de",
  "del",
  "la",
  "el",
  "los",
  "las",
  "con",
  "para",
  "y",
  "en",
  "un",
  "una",
  "tipo",
  "a",
  "sin",
  "uniforme",
  "uniformes",
]);

/** El vocabulario del catálogo para corregir errores de dedo: cada palabra de
 *  4 letras o más del texto desplegado, sin acentos, con cuántas veces sale. */
export function vocabularioDe(prendas: readonly PrendaBuscable[]): Map<string, number> {
  const v = new Map<string, number>();
  const mete = (w: string) => {
    if (w.length >= 4 && /^[a-zñ]+$/.test(w)) v.set(w, (v.get(w) ?? 0) + 1);
  };
  for (const p of prendas)
    for (const w of paraComparar(`${textoDeLaPrenda(p)} ${p.descripcion}`).split(/[^a-zñ0-9]+/))
      mete(w);
  for (const w of Object.values(SINONIMOS)) mete(w);
  return v;
}

/** Distancia de Damerau-Levenshtein (con transposición), cortada en `tope`. */
export function distanciaEdicion(a: string, b: string, tope = 3): number {
  if (Math.abs(a.length - b.length) > tope) return tope + 1;
  const n = a.length;
  const m = b.length;
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= n; i++) {
    let mejorFila = Infinity;
    for (let j = 1; j <= m; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
      mejorFila = Math.min(mejorFila, v);
    }
    if (mejorFila > tope) return tope + 1;
  }
  return d[n]![m]!;
}

export type Correccion = { de: string; a: string };

/** Corrige palabra por palabra lo que NO está en el catálogo. Una palabra que
 *  ya es parte de alguna del vocabulario («cami» mientras se escribe
 *  «camisa») no se toca: sigue siendo búsqueda de texto. Tolerancia: 1 error
 *  hasta 5 letras, 2 desde 6. Empate: la palabra más frecuente. */
export function consultaCorregida(
  t: string,
  vocabulario: ReadonlyMap<string, number>,
  sinonimos: Readonly<Record<string, string>> = SINONIMOS,
): { texto: string; cambios: Correccion[] } {
  const cambios: Correccion[] = [];
  const palabras = t.split(/\s+/).filter(Boolean);
  const llaves = [...vocabulario.keys()];
  const fuera = palabras.map((w) => {
    const sin = sinonimos[w];
    if (sin) {
      if (sin !== w) cambios.push({ de: w, a: sin });
      return sin;
    }
    if (w.length < 4 || !/^[a-zñ]+$/.test(w) || VACIAS.has(w)) return w;
    if (vocabulario.has(w) || llaves.some((k) => k.includes(w))) return w;
    /* Plurales: «botas» es «bota», no «batas». No es error: no se avisa. */
    for (const singular of [w.slice(0, -1), w.slice(0, -2)])
      if (/e?s$/.test(w) && singular.length >= 3 && llaves.some((k) => k.includes(singular)))
        return singular;
    const tope = w.length <= 5 ? 1 : 2;
    let mejor: string | null = null;
    let dMejor = tope + 1;
    let fMejor = 0;
    for (const k of llaves) {
      const dd = distanciaEdicion(w, k, tope);
      const f = vocabulario.get(k) ?? 0;
      if (dd < dMejor || (dd === dMejor && f > fMejor)) {
        mejor = k;
        dMejor = dd;
        fMejor = f;
      }
    }
    if (mejor && dMejor <= tope) {
      cambios.push({ de: w, a: mejor });
      return mejor;
    }
    return w;
  });
  return { texto: fuera.join(" "), cambios };
}

/** Las palabras de la consulta que sí buscan algo (sin «de», «para»…). */
export const palabrasUtiles = (t: string): string[] =>
  t.split(/\s+/).filter((w) => w && !VACIAS.has(w));

/** Qué tanto de la consulta trae la prenda: la fracción de palabras útiles que
 *  aparece en sus campos de hoy o en su texto desplegado (0..1). */
export function cobertura(
  m: PrendaBuscable,
  palabras: readonly string[],
  desplegado: string,
): number {
  if (palabras.length === 0) return 0;
  const campos = [m.sku, m.descripcion, m.color, m.material, m.manga, desplegado].map(paraComparar);
  return palabras.filter((w) => campos.some((c) => c.includes(w))).length / palabras.length;
}

/* ── 3 · TEXTO + SIGNIFICADO ──────────────────────────────────────────────── */

/** Puntaje de similitud (coseno, -1..1) por SKU, como lo devuelve el servidor. */
export type PuntajesSemanticos = ReadonlyMap<string, number>;

/** Lo que el texto sabe de cada prenda para esta consulta. */
export type SenalesDeTexto = {
  /** La búsqueda de hoy la encuentra (capa 1). */
  exacta: boolean;
  /** La encuentra con errores de dedo corregidos y abreviaturas desplegadas. */
  amplia: boolean;
  /** Fracción de palabras útiles que trae (0..1). */
  cobertura: number;
};

/** Cuánto por debajo de la mejor puede quedar una rescatada sólo por significado. */
export const MARGEN_RESCATE = 0.05;
/** Similitud mínima para rescatar lo que el texto no encontró. */
export const MINIMO_RESCATE = 0.8;
/** Cuántas rescatadas sólo por significado, como mucho. */
export const MAXIMO_RESCATE = 36;
/** Cuánto pesa la cobertura de palabras contra el significado. */
export const PESO_COBERTURA = 0.04;

/** El orden híbrido, sobre `todas` en el orden de hoy (se cobra, foto, lo que
 *  suele comprar, lo más vendido).
 *
 *  1. Las que encuentra la búsqueda de hoy van PRIMERO, siempre. Entre ellas
 *     sube la que trae más palabras de la consulta; con 2 palabras útiles o
 *     más, el significado desempata por escalones de 0.02 (dentro del mismo
 *     escalón queda el orden de hoy). Con una sola palabra («polo») no se toca
 *     el orden de hoy: ahí manda lo más vendido.
 *  2. Detrás, las que encuentra el texto amplio (dedo, abreviaturas) y las que
 *     sólo el significado encuentra (mínimo y margen), de la más parecida a la
 *     menos; la cobertura de palabras suma `PESO_COBERTURA`.
 *  Sin puntajes (modelo apagado, servidor lento, Vercel): 1 y luego las
 *  amplias en el orden de hoy. Nunca se cae a una lista vacía por el modelo. */
export function ordenarHibrido<T extends { sku: string }>(
  todas: readonly T[],
  senales: (x: T) => SenalesDeTexto,
  puntajes: PuntajesSemanticos | null,
  palabras: number,
): { lista: T[]; exactas: number; rescatadas: number } {
  const info = todas.map((x, i) => ({ x, i, s: senales(x) }));
  const hay = Boolean(puntajes && puntajes.size > 0);
  const p = (sku: string) => puntajes?.get(sku) ?? -1;
  const escalon = (sku: string) => (hay && palabras >= 2 ? Math.round(p(sku) / 0.02) : 0);
  const exactas = info
    .filter((e) => e.s.exacta)
    .sort(
      (a, b) => b.s.cobertura - a.s.cobertura || escalon(b.x.sku) - escalon(a.x.sku) || a.i - b.i,
    );
  const resto = info.filter((e) => !e.s.exacta);
  let segunda: typeof info;
  let rescatadas = 0;
  if (!hay) {
    segunda = resto
      .filter((e) => e.s.amplia)
      .sort((a, b) => b.s.cobertura - a.s.cobertura || a.i - b.i);
  } else {
    let mejor = -1;
    for (const e of resto) mejor = Math.max(mejor, p(e.x.sku));
    const corte = Math.max(MINIMO_RESCATE, mejor - MARGEN_RESCATE);
    const nota = (e: (typeof info)[number]) => p(e.x.sku) + PESO_COBERTURA * e.s.cobertura;
    const amplias = resto.filter((e) => e.s.amplia);
    const solo = resto
      .filter((e) => !e.s.amplia && p(e.x.sku) >= corte)
      .sort((a, b) => p(b.x.sku) - p(a.x.sku))
      .slice(0, MAXIMO_RESCATE);
    rescatadas = solo.length;
    segunda = [...amplias, ...solo].sort((a, b) => nota(b) - nota(a) || a.i - b.i);
  }
  return {
    lista: [...exactas, ...segunda].map((e) => e.x),
    exactas: exactas.length,
    rescatadas,
  };
}

/** El prefijo que pide el modelo E5 (`query: ` / `passage: `). */
export const PREFIJOS_E5 = { consulta: "query: ", pasaje: "passage: " } as const;

export type ResultadoHibrido<T> = {
  lista: T[];
  /** Cuántas encontró la búsqueda de hoy (van primero). */
  exactas: number;
  /** Cuántas encontró sólo el significado. */
  rescatadas: number;
  /** Los errores de dedo que se corrigieron, para decirlo en pantalla. */
  cambios: Correccion[];
};

/** Lo que se le manda al modelo: la consulta con los sinónimos de mostrador,
 *  SIN las correcciones de dedo (medido: «uniforme medico» no es «medio»; el
 *  modelo entiende el error de dedo mejor que la distancia de edición). */
export const consultaParaElModelo = (
  t: string,
  sinonimos: Readonly<Record<string, string>> = SINONIMOS,
): string =>
  t
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => sinonimos[w] ?? w)
    .join(" ");

/** Todo junto: `todas` ya viene filtrada (género, lista…) y en el orden de hoy;
 *  `t` con `paraComparar`. `desplegado` es `textoDeLaPrenda` (memorizado). */
export function buscarHibrido<T extends PrendaBuscable>(
  todas: readonly T[],
  t: string,
  vocabulario: ReadonlyMap<string, number>,
  desplegado: (x: T) => string,
  puntajes: PuntajesSemanticos | null,
  sinonimos: Readonly<Record<string, string>> = SINONIMOS,
): ResultadoHibrido<T> {
  const corr = consultaCorregida(t, vocabulario, sinonimos);
  const originales = palabrasUtiles(t);
  const corregidas = palabrasUtiles(corr.texto);
  const r = ordenarHibrido(
    todas,
    (x) => {
      const d = desplegado(x);
      const cOrig = cobertura(x, originales, d);
      const cCorr = corregidas.length ? cobertura(x, corregidas, d) : 0;
      return {
        exacta: coincideTexto(x, t),
        amplia: corregidas.length > 0 && cCorr === 1,
        cobertura: Math.max(cOrig, cCorr),
      };
    },
    puntajes,
    corregidas.length,
  );
  return { ...r, cambios: corr.cambios };
}
