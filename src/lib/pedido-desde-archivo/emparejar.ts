import {
  NOMBRE_CLASE,
  PRENDAS,
  seOfrece,
  tallasQueSeOfrecen,
  type Prenda,
} from "@/lib/catalogo-oficial";

import type { CandidatoSku, RenglonExtraido, RenglonLeido } from "./tipos";

/* v49 · EMPAREJAR UN RENGLÓN LEÍDO CON EL CATÁLOGO REAL — puro y determinista.
 *
 * Entra lo que se leyó («CAMISAS BLANCAS 5 TALLA GRANDE») y sale el renglón
 * con su talla en código del ERP, sus piezas, y los modelos del catálogo que
 * le quedan, ordenados. Sólo se elige un modelo solo cuando no hay otro que
 * le compita; lo demás lo decide la colaboradora.
 *
 * EL VOCABULARIO DE TALLAS NO SE SUPUSO: se midió sobre `PRENDAS`
 * (catalogo-oficial.ts, 593 prendas) y la tabla de tallas del ERP
 * (`TALLAS` en datos-reales.ts / MASTER-DATOS-REALES.md «Las 9 tallas»):
 *   · letras: XS, 0S, CH, 0M, 0L, XL, 2L, 3L, 4L (+ UN, unitalla).
 *     «Mediana» es 0M, «grande» es 0L, «extra grande» es XL; 0S y CH son el
 *     mismo talle con dos códigos.
 *   · números: pares del 28 al 56.
 * La creencia «dama en letras, caballero en números» NO se sostiene en los
 * datos: lo que decide es la FAMILIA. Playeras: letras para Dama y para
 * Caballero. Pantalón y bermuda: números para los dos. Blusas: siempre
 * letras. Camisas: casi todas números. Por eso el tipo de talla se deduce
 * de la familia (`tipoDeTallaDeClase`), nunca del género. */

// ── Normalización ──────────────────────────────────────────────────────

export const normalizar = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[|;,\t]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** «CAMISAS»→CAMISA, «PANTALONES»→PANTALON, «BLANCAS»→BLANCA. */
export function singular(palabra: string): string {
  if (palabra.length <= 3) return palabra;
  if (/[^AEIOU]ES$/.test(palabra) && !/(SES)$/.test(palabra)) return palabra.slice(0, -2);
  if (palabra.endsWith("S")) return palabra.slice(0, -1);
  return palabra;
}

const palabras = (s: string) => normalizar(s).split(" ").filter(Boolean).map(singular);

// ── Tallas (códigos del ERP) ───────────────────────────────────────────

const ofrecidas = PRENDAS.filter((p) => seOfrece(p) && p.cotizable);

/** Las tallas numéricas que de verdad existen en el catálogo. */
export const TALLAS_NUMERICAS: ReadonlySet<string> = new Set(
  ofrecidas.flatMap((p) => tallasQueSeOfrecen(p)).filter((t) => /^\d+$/.test(t)),
);

/** Los códigos de talla no numéricos que de verdad existen en el catálogo. */
export const TALLAS_DE_CODIGO: ReadonlySet<string> = new Set(
  ofrecidas.flatMap((p) => tallasQueSeOfrecen(p)).filter((t) => !/^\d+$/.test(t)),
);

/** Palabra de mostrador → código de talla del ERP. */
const PALABRA_A_TALLA: ReadonlyArray<[RegExp, string]> = [
  [/^(EXTRA ?CHIC[AO]|XCH|XS)$/, "XS"],
  /* 5L y 6L: tallas extendidas reales de IV00101 (blusas, batas y juegos de
   * camarista), en el catálogo desde que la corrida sale del ERP (2026-12-04). */
  [/^(6L|6XL|6XG)$/, "6L"],
  [/^(5L|5XL|5XG|XXXXXL)$/, "5L"],
  [/^(4L|4XL|4XG|XXXXL)$/, "4L"],
  [/^(3L|3XL|3XG|XXXL|XXXG|TRIPLE EXTRA GRANDE)$/, "3L"],
  [/^(2L|2XL|XXL|XXG|2XG|EEG|2EG|DOBLE EXTRA GRANDE)$/, "2L"],
  [/^(XL|XG|EG|EXTRA ?GRANDE)$/, "XL"],
  [/^(0L|L|G|GDE|GRANDE)$/, "0L"],
  [/^(0M|M|MED|MEDIANA|MEDIANO)$/, "0M"],
  [/^(CH|S|CHICA|CHICO)$/, "CH"],
  [/^0S$/, "0S"],
  [/^(UN|UNITALLA|UNICA|TALLA UNICA)$/, "UN"],
];

/** Texto de talla («grande», «G», «38», «extra grande») → código del ERP,
 * o null si no es una talla que exista. */
export function normalizarTalla(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const t = normalizar(texto)
    .replace(/^TALLA\s+/, "")
    .replace(/\.$/, "");
  if (/^\d+$/.test(t)) return TALLAS_NUMERICAS.has(String(Number(t))) ? String(Number(t)) : null;
  for (const [re, codigo] of PALABRA_A_TALLA) if (re.test(t)) return codigo;
  /* El código del ERP escrito tal cual (A1, N4… de PLCSCR0A3747U): si el
   * catálogo lo ofrece, es talla. No se le inventa palabra de mostrador. */
  if (TALLAS_DE_CODIGO.has(t)) return t;
  return null;
}

/** Mismo talle con dos códigos (MASTER-DATOS-REALES «Las 9 tallas»). */
const EQUIVALENTES: Record<string, string> = { CH: "0S", "0S": "CH" };

/** La talla pedida tal como existe en ESTA prenda, o null si no la tiene. */
export function tallaEnPrenda(talla: string, p: Pick<Prenda, "sku" | "tallas">): string | null {
  const ts = tallasQueSeOfrecen(p);
  if (ts.includes(talla)) return talla;
  const eq = EQUIVALENTES[talla];
  return eq && ts.includes(eq) ? eq : null;
}

/** Cómo se tallan las prendas de una clase, medido sobre el catálogo. */
export function tipoDeTallaDeClase(clase: string): "letras" | "numeros" | "mixta" | null {
  let l = 0;
  let n = 0;
  for (const p of ofrecidas) {
    if (p.clase !== clase) continue;
    const ts = tallasQueSeOfrecen(p);
    if (ts.length && ts.every((t) => /^\d+$/.test(t))) n++;
    else l++;
  }
  if (!l && !n) return null;
  if (n >= 0.8 * (l + n)) return "numeros";
  if (l >= 0.8 * (l + n)) return "letras";
  return "mixta";
}

/** Tabla genero × clase → cuántos modelos van en letras y cuántos en números.
 * Es la evidencia del vocabulario (la consultan las pruebas). */
export function vocabularioDeTallas(): Record<string, { letras: number; numeros: number }> {
  const r: Record<string, { letras: number; numeros: number }> = {};
  for (const p of ofrecidas) {
    const k = `${p.genero || "?"}|${p.clase}`;
    r[k] ??= { letras: 0, numeros: 0 };
    const ts = tallasQueSeOfrecen(p);
    if (ts.length && ts.every((t) => /^\d+$/.test(t))) r[k].numeros++;
    else r[k].letras++;
  }
  return r;
}

// ── Familias ───────────────────────────────────────────────────────────

type Familia = { nombre: string; claves: string[]; clases: string[]; enDescripcion: string[] };

/** Palabra de mostrador → familia. `clases` son las del catálogo
 * (NOMBRE_CLASE); `enDescripcion` atrapa lo que vive en otra clase
 * (una bata camarista está en Restaurante). */
export const FAMILIAS: readonly Familia[] = [
  { nombre: "camisa", claves: ["CAMISA"], clases: ["PT_CAMISA"], enDescripcion: ["CAMISA"] },
  { nombre: "blusa", claves: ["BLUSA"], clases: ["PT_BLUSA"], enDescripcion: ["BLUSA"] },
  {
    nombre: "playera",
    claves: ["PLAYERA", "POLO", "PLAY"],
    clases: ["PT_PLAYERA"],
    enDescripcion: ["PLAYERA", "PLAY "],
  },
  { nombre: "filipina", claves: ["FILIPINA"], clases: [], enDescripcion: ["FILIPINA"] },
  { nombre: "casaca", claves: ["CASACA"], clases: [], enDescripcion: ["CASACA"] },
  { nombre: "overol", claves: ["OVEROL"], clases: ["PT_OVEROL"], enDescripcion: ["OVEROL"] },
  {
    nombre: "pantalón",
    claves: ["PANTALON"],
    clases: ["PT_PANTALN"],
    enDescripcion: ["PANTALON"],
  },
  { nombre: "bermuda", claves: ["BERMUDA", "SHORT"], clases: ["PT_BERMUDA"], enDescripcion: [] },
  { nombre: "bata", claves: ["BATA"], clases: ["PT_BATA"], enDescripcion: ["BATA"] },
  { nombre: "mandil", claves: ["MANDIL", "DELANTAL"], clases: [], enDescripcion: ["MANDIL"] },
  { nombre: "gorra", claves: ["GORRA", "CACHUCHA"], clases: ["PT_GORRA"], enDescripcion: [] },
  {
    nombre: "chamarra",
    claves: ["CHAMARRA", "CHAQUETA"],
    clases: ["PT_CHAMARR"],
    enDescripcion: ["CHAMARRA"],
  },
  { nombre: "calzado", claves: ["ZAPATO", "CALZADO"], clases: ["PT_CALZADO"], enDescripcion: [] },
];

export function familiaDe(texto: string): Familia | null {
  const ps = new Set(palabras(texto));
  return FAMILIAS.find((f) => f.claves.some((c) => ps.has(c))) ?? null;
}

const enFamilia = (p: Prenda, f: Familia) =>
  f.clases.includes(p.clase) || f.enDescripcion.some((d) => normalizar(p.descripcion).includes(d));

// ── Colores (los del catálogo, con sus sinónimos de mostrador) ─────────

const SINONIMOS_COLOR: ReadonlyArray<[RegExp, string]> = [
  [/\bAZUL MARINO JASPE\b/, "AZUL MARINO JASPE"],
  [/\bAZUL REY JASPE\b/, "AZUL REY JASPE"],
  [/\bGRIS JASPE\b/, "GRIS JASPE"],
  [/\b(AZUL MARINO|MARINO|NAVY)\b/, "AZUL MARINO"],
  [/\bAZUL REY\b/, "AZUL REY"],
  [/\bAZUL (CELESTE|CIELO)\b|\bCELESTE\b/, "AZUL CELESTE"],
  [/\bAZUL SKY\b/, "AZUL SKY"],
  [/\bAZUL ACERO\b/, "AZUL ACERO"],
  [/\bGRIS HEATHER\b/, "GRIS HEATHER"],
  [/\bGRIS OSCURO\b/, "GRIS OSCURO"],
  [/\bGRIS GRAFITO\b|\bGRAFITO\b/, "GRIS GRAFITO"],
  [/\bVERDE OLIVO\b|\bOLIVO\b/, "VERDE OLIVO"],
  [/\bROSA CLARO\b|\bROSA CLARA\b/, "ROSA CLARO"],
  [/\bAMARILLO MANGO\b/, "AMARILLO MANGO"],
  [/\bBLANC[OA]S?\b/, "BLANCO"],
  [/\bNEGR[OA]S?\b/, "NEGRO"],
  [/\bROJ[OA]S?\b/, "ROJO"],
  [/\bVINOS?\b/, "VINO"],
  [/\bNARANJAS?\b/, "NARANJA"],
  [/\bPERLAS?\b/, "PERLA"],
  [/\bVERDES?\b/, "VERDE"],
  [/\bGRIS(ES)?\b/, "GRIS"],
  [/\bAZUL(ES)?\b/, "AZUL"],
  [/\bAMARILL[OA]S?\b/, "AMARILLO"],
  [/\bROSAS?\b/, "ROSA"],
];

/** Texto → color del catálogo (o genérico: «AZUL», «GRIS»), o null. */
export function normalizarColor(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const t = normalizar(texto);
  for (const [re, c] of SINONIMOS_COLOR) if (re.test(t)) return c;
  return null;
}

/* El color de la prenda: el del catálogo; si no viene (505 de 593 no lo
 * traen), el que dicen los otros modelos con el mismo código de color en el
 * SKU (los 2 dígitos antes de la letra final), SÓLO si todos coinciden. Ese
 * color es una inferencia: nunca basta para elegir un modelo solo. */
const colorPorCodigo: Map<string, string | null> = (() => {
  const m = new Map<string, string | null>();
  for (const p of PRENDAS) {
    if (!p.color) continue;
    const k = p.sku.slice(-3, -1);
    if (!m.has(k)) m.set(k, p.color);
    else if (m.get(k) !== p.color) m.set(k, null);
  }
  return m;
})();

function colorDePrenda(p: Prenda): { color: string; seguro: boolean } | null {
  if (p.color) return { color: p.color, seguro: true };
  const inferido = colorPorCodigo.get(p.sku.slice(-3, -1));
  return inferido ? { color: inferido, seguro: false } : null;
}

const mismoColor = (pedido: string, deLaPrenda: string): "igual" | "parecido" | "otro" => {
  const a = pedido === "AZUL MARINO" ? "MARINO" : pedido;
  const b = deLaPrenda === "AZUL MARINO" ? "MARINO" : deLaPrenda;
  if (a === b) return "igual";
  if (deLaPrenda.startsWith(`${pedido} `) || (pedido === "AZUL" && b === "MARINO"))
    return "parecido";
  return "otro";
};

// ── Género ─────────────────────────────────────────────────────────────

type Genero = RenglonLeido["genero"];

export function generoDeTexto(texto: string): Genero {
  const ps = new Set(palabras(texto));
  const has = (...w: string[]) => w.some((x) => ps.has(x));
  if (has("UNISEX")) return "unisex";
  if (has("DAMA", "MUJER", "SENORA", "SRA", "FEMENINO", "FEMENINA", "DRA")) return "dama";
  if (has("CABALLERO", "HOMBRE", "CAB", "SENOR", "SR", "MASCULINO", "CABALLERO"))
    return "caballero";
  if (has("BLUSA")) return "dama";
  return null;
}

function generoDePrenda(p: Prenda): Genero {
  if (p.genero === "Dama") return "dama";
  if (p.genero === "Caballero") return "caballero";
  if (p.genero === "Unisex") return "unisex";
  const d = ` ${normalizar(p.descripcion)} `;
  if (/ (DAMA|DRA) /.test(d)) return "dama";
  if (/ (CAB|CABALLERO|DR) /.test(d)) return "caballero";
  return null;
}

// ── Lector determinista de un renglón de texto ─────────────────────────

const SKU_EN_TEXTO = /\b[A-Z0-9]{10,14}\b/g;
const PORCATALOGO = new Map(ofrecidas.map((p) => [p.sku, p]));
const TODAS = new Map(PRENDAS.map((p) => [p.sku, p]));

export function skuEnTexto(texto: string): string | null {
  for (const m of normalizar(texto).matchAll(SKU_EN_TEXTO)) if (TODAS.has(m[0])) return m[0];
  return null;
}

/* Las palabras de talla de dos palabras van primero para que «EXTRA GRANDE»
 * no se lea como «GRANDE». */
const TALLA_EN_TEXTO =
  /\b(?:TALLA\s+)?(EXTRA ?GRANDE|EXTRA ?CHIC[AO]|DOBLE EXTRA GRANDE|TALLA UNICA|UNITALLA|XXXXL|XXXL|XXL|XXG|XXXG|[2-6]XL|[2-6]XG|[2-6]L|0[SML]|XL|XG|EG|EEG|XS|XCH|CH|GRANDE|MEDIAN[AO]|CHIC[AO]|GDE|MED)\b/;
const TALLA_LETRA_SUELTA = /(?:^|\s)(?:TALLA\s+)?([SMGL])(?=\s|$)/;

/** Lee un renglón libre («5 camisas blancas talla G», «BLUSA BLANCA MEDIANA
 * 8», «PLCSTPCJ6301C NEGRO 0M 10») sin modelo de lenguaje. Lo que no se
 * puede afirmar queda null. */
export function leerRenglonDeTexto(linea: string): RenglonExtraido & { ambiguo: string[] } {
  const original = linea.trim();
  const sku = skuEnTexto(original);
  let t = ` ${normalizar(original)} `;
  if (sku) t = t.replace(sku, " ");
  const ambiguo: string[] = [];

  // Piezas marcadas explícitamente.
  let piezas: number | null = null;
  const pz = t.match(/\b(\d{1,4})\s*(?:PZAS?|PZS?|PIEZAS?|UNIDADES|UDS?|PCS?)\b/);
  if (pz) {
    piezas = Number(pz[1]);
    t = t.replace(pz[0], " ");
  }

  // Talla con palabra o código.
  let talla: string | null = null;
  const tn = t.match(/\bTALLA\s+(\d{2})\b/);
  if (tn && normalizarTalla(tn[1])) {
    talla = normalizarTalla(tn[1]);
    t = t.replace(tn[0], " ");
  } else {
    const tw = t.match(TALLA_EN_TEXTO) ?? t.match(TALLA_LETRA_SUELTA);
    if (tw && normalizarTalla(tw[1])) {
      talla = normalizarTalla(tw[1]);
      t = t.replace(tw[0], " ");
    }
  }

  // Números sueltos: piezas o talla numérica.
  const numeros = [...t.matchAll(/(?:^|\s)(\d{1,4})(?=\s|$)/g)]
    .map((m) => m[1] ?? "")
    .filter(Boolean);
  const fam = familiaDe(original);
  const numerica = fam
    ? fam.clases.some((c) => tipoDeTallaDeClase(c) !== "letras") || fam.clases.length === 0
    : true;
  const esTallaPosible = (n: string | undefined): n is string =>
    n !== undefined && numerica && TALLAS_NUMERICAS.has(String(Number(n)));
  if (piezas === null || talla === null) {
    let resto = [...numeros];
    if (talla === null && piezas !== null) {
      const t2 = resto.find(esTallaPosible);
      if (t2) talla = String(Number(t2));
      resto = resto.filter((n) => n !== t2);
    } else if (talla !== null && piezas === null) {
      if (resto.length) piezas = Number(resto[0]);
      if (resto.length > 1)
        ambiguo.push(`Hay varios números (${resto.join(", ")}); revisa las piezas.`);
    } else if (resto.length === 1 && resto[0]) {
      if (esTallaPosible(resto[0])) ambiguo.push(`No sé si ${resto[0]} es la talla o las piezas.`);
      else piezas = Number(resto[0]);
    } else if (resto.length >= 2) {
      // El número que abre el renglón son las piezas («5 camisas 38»).
      const abre = normalizar(original).match(/^(\d{1,4})\b/)?.[1];
      const p0 = abre && resto.includes(abre) ? abre : resto.find((n) => !esTallaPosible(n));
      const t0 = resto.find((n) => n !== p0 && esTallaPosible(n));
      if (p0 && t0) {
        piezas = Number(p0);
        talla = String(Number(t0));
      } else ambiguo.push(`No sé cuál de ${resto.join(", ")} es la talla y cuál las piezas.`);
    }
  }

  return {
    textoOriginal: original,
    descripcion: sku ?? (fam ? fam.nombre.toUpperCase() : original),
    color: normalizarColor(t),
    talla,
    piezas: piezas !== null && piezas > 0 ? piezas : null,
    genero: generoDeTexto(original),
    ambiguo,
  };
}

/** ¿Este renglón habla de una prenda? (descarta encabezados y basura). */
export const pareceRenglonDePedido = (linea: string): boolean =>
  Boolean(skuEnTexto(linea) || familiaDe(linea));

// ── Emparejar con el catálogo ──────────────────────────────────────────

const MAX_CANDIDATOS = 8;
export const UMBRAL_ELEGIDO = 0.85;

const descripcionDe = (p: Prenda) =>
  p.descripcion && p.descripcion !== p.sku
    ? p.descripcion
    : `${NOMBRE_CLASE[p.clase] ?? "Prenda"} ${p.sku}`;

const redondear = (n: number) => Math.round(n * 100) / 100;

/** El renglón extraído, contra el catálogo real (sólo lo que se ofrece). */
export function emparejarRenglon(
  e: RenglonExtraido,
  id: string,
  dudasPrevias: string[] = [],
): RenglonLeido {
  const dudas = [...dudasPrevias];
  const texto = `${e.descripcion} ${e.textoOriginal}`;
  const talla = normalizarTalla(e.talla);
  if (e.talla && !talla) dudas.push(`La talla «${e.talla}» no existe en el catálogo; confírmala.`);
  const color = normalizarColor(e.color) ?? normalizarColor(texto);
  if (e.color && !color)
    dudas.push(`El color «${e.color}» no está en el catálogo; confírmalo con el cliente.`);
  const genero = e.genero ?? generoDeTexto(texto);
  const piezas =
    e.piezas !== null && Number.isInteger(e.piezas) && e.piezas > 0 && e.piezas <= 9999
      ? e.piezas
      : null;

  const base = {
    id,
    textoOriginal: e.textoOriginal,
    descripcion: e.descripcion,
    color,
    talla,
    piezas,
    genero,
  };

  // Modelo exacto escrito en el pedido.
  const sku = skuEnTexto(texto);
  if (sku) {
    const p = PORCATALOGO.get(sku);
    if (!p) {
      dudas.push(`El modelo ${sku} existe en el ERP pero hoy no se ofrece; pide otro al cliente.`);
      return { ...base, candidatos: [], elegido: null, dudas };
    }
    const enP = talla ? tallaEnPrenda(talla, p) : null;
    if (!talla) dudas.push("Falta la talla.");
    else if (!enP) dudas.push(`El modelo ${sku} no viene en talla ${talla}.`);
    if (piezas === null) dudas.push("Falta cuántas piezas.");
    const c = colorDePrenda(p);
    return {
      ...base,
      talla: enP ?? talla,
      color: c?.seguro ? c.color : color,
      candidatos: [
        {
          modelo: p.sku,
          descripcion: descripcionDe(p),
          color: c?.color ?? "",
          tallasDisponibles: tallasQueSeOfrecen(p),
          confianza: 1,
          ...(p.foto ? { foto: p.foto } : {}),
        },
      ],
      elegido: enP ? p.sku : null,
      dudas,
    };
  }

  const fam = familiaDe(texto);
  if (!fam) {
    dudas.push("No reconocí qué prenda es; búscala a mano.");
    return { ...base, candidatos: [], elegido: null, dudas };
  }
  if (!color) dudas.push("Falta el color.");
  else if (["AZUL", "GRIS", "VERDE", "ROSA", "AMARILLO"].includes(color))
    dudas.push(`¿Qué ${color.toLowerCase()}? Hay varios tonos en el catálogo.`);
  if (!talla && !e.talla) dudas.push("Falta la talla.");
  if (piezas === null) dudas.push("Falta cuántas piezas.");

  const puntuados: Array<{ p: Prenda; c: number; tallaOk: boolean }> = [];
  for (const p of ofrecidas) {
    if (!enFamilia(p, fam)) continue;
    let c = 0.5;
    const cp = colorDePrenda(p);
    if (color) {
      if (!cp) c += 0.1;
      else {
        const m = mismoColor(color, cp.color);
        if (m === "otro") continue;
        c += m === "igual" ? (cp.seguro ? 0.25 : 0.1) : 0.12;
      }
    }
    const gp = generoDePrenda(p);
    if (genero && genero !== "unisex" && gp && gp !== "unisex" && gp !== genero) continue;
    c += !genero ? 0.05 : gp === genero ? 0.12 : 0.08;
    const tallaOk = talla ? tallaEnPrenda(talla, p) !== null : false;
    if (talla) c += tallaOk ? 0.1 : -0.3;
    if (p.foto) c += 0.02;
    puntuados.push({ p, c: redondear(Math.max(0.05, Math.min(0.95, c))), tallaOk });
  }
  puntuados.sort((a, b) => b.c - a.c || a.p.sku.localeCompare(b.p.sku));

  const candidatos: CandidatoSku[] = puntuados.slice(0, MAX_CANDIDATOS).map(({ p, c }) => ({
    modelo: p.sku,
    descripcion: descripcionDe(p),
    color: colorDePrenda(p)?.color ?? "",
    tallasDisponibles: tallasQueSeOfrecen(p),
    confianza: c,
    ...(p.foto ? { foto: p.foto } : {}),
  }));

  if (!puntuados.length) {
    dudas.push(`No hay ${fam.nombre} con esas características en el catálogo; búscala a mano.`);
    return { ...base, candidatos, elegido: null, dudas };
  }

  const primero = puntuados[0]!;
  const segundo = puntuados[1];
  const claro =
    primero.c >= UMBRAL_ELEGIDO && primero.tallaOk && (!segundo || segundo.c < primero.c - 0.1);
  if (!claro) {
    const empatados = puntuados.filter((x) => x.c >= primero.c - 0.1).length;
    if (talla && !primero.tallaOk)
      dudas.push(`Ningún modelo de ${fam.nombre} que encontré viene en talla ${talla}.`);
    else if (empatados > 1)
      dudas.push(`Hay ${empatados} modelos de ${fam.nombre} que le quedan; elige el del cliente.`);
    else dudas.push("No estoy segura del modelo; confírmalo.");
  }
  const elegido = claro ? primero.p.sku : null;
  return {
    ...base,
    talla: elegido && talla ? tallaEnPrenda(talla, primero.p) : talla,
    candidatos,
    elegido,
    dudas,
  };
}

/** Texto libre (una servilleta transcrita, un PDF, una hoja) → renglones,
 * sólo con el lector determinista. Es el respaldo cuando no hay modelo de
 * lenguaje y el contraste cuando sí lo hay. */
export function leerPedidoDeTexto(texto: string): RenglonLeido[] {
  return texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && pareceRenglonDePedido(l))
    .slice(0, 200)
    .map((l, i) => {
      const { ambiguo, ...e } = leerRenglonDeTexto(l);
      return emparejarRenglon(e, `r${i + 1}`, ambiguo);
    });
}
