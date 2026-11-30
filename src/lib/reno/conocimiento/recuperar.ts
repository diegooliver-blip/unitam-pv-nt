import type { Trozo } from "./trocear";

/* RECUPERAR · la R del RAG de RENO (v45).
 *
 * Búsqueda HÍBRIDA sobre los trozos de `conocimiento/`, lo DEFINIDO por Diego,
 * el glosario y las guías de RENO:
 *  · léxica (BM25 con raíces de 6 letras, sin acentos): encuentra claves
 *    exactas — «Spu_ExistenciaxSuc», «IV00108», «R26» — que un modelo de
 *    embeddings podado parte en pedazos;
 *  · densa (coseno contra el índice de `npm run reno:indice`): encuentra la
 *    misma idea dicha con otras palabras («no me deja levantar» ≈ «bloquea el
 *    pedido»). Si el modelo no cargó, se sigue sólo con la léxica: nunca se
 *    queda RENO sin poder buscar.
 *
 * RESPALDO: un fragmento sólo cuenta si de verdad habla de lo preguntado
 * (cobertura de las palabras de la pregunta o coseno alto). Si ninguno pasa,
 * la respuesta es `respaldo: false` y RENO dice «no lo sé», no rellena.
 *
 * Puro: sin fs ni red. El índice llega ya leído; el vector de la pregunta, ya
 * calculado (o null). */

export type IndiceEnDisco = {
  /** Nombre del modelo con que se calcularon los vectores; null = sólo léxico. */
  modelo: string | null;
  dimension: number;
  creado: string;
  /** Huella de los textos: si una fuente cambió y no se regeneró, se nota. */
  huella: string;
  trozos: Trozo[];
  /** int8 por trozo (una escala por trozo), en base64. Vacío sin modelo. */
  escalas: number[];
  vectores: string;
};

export type Fragmento = {
  fuente: string;
  archivo: string;
  linea: number;
  seccion: string;
  texto: string;
  puntaje: number;
  /** Peso (idf) de las palabras de la pregunta que aparecen en el fragmento, 0–1. */
  cobertura: number;
  coseno: number | null;
};

export type Recuperacion = {
  respaldo: boolean;
  modo: "hibrido" | "lexico";
  fragmentos: Fragmento[];
};

/* ── Texto → raíces ──────────────────────────────────────────────────────── */

const VACIAS = new Set(
  (
    "que qué por para con sin los las del una uno unos unas como cómo cual cuál " +
    "cuando cuándo donde dónde este esta esto estos estas ese esa eso hay muy mas más " +
    "pero sus son ser fue era está esta están estan tiene tienen tengo puedo puede " +
    "pueden hacer hace se le lo la el en de y o a al mi me te tu tú su nos ya si sí no " +
    "cliente señora senor señor oye pues entonces bueno algo todo todos toda todas " +
    "cuanto cuanta cuantos cuantas cual cuales quiere quieren dice pasa pasar sale " +
    "pide piden pido pedir pesos peso"
  ).split(" "),
);

export const normalizar = (t: string): string =>
  t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function raices(t: string): string[] {
  /* «3 mil» y «$3,000» son el mismo número: 3000. */
  return normalizar(t)
    .replace(/(\d+)\s*mil\b/g, "$1000")
    .replace(/(\d),(\d{3})\b/g, "$1$2")
    .split(/[^a-z0-9ñ_]+/)
    .filter((w) => w.length >= 3 && !VACIAS.has(w))
    .map((w) => (w.length > 6 && !/\d/.test(w) ? w.slice(0, 6) : w));
}

/* ── El índice en memoria ────────────────────────────────────────────────── */

export type IndiceEnMemoria = {
  trozos: Trozo[];
  modelo: string | null;
  dimension: number;
  /** Vectores normalizados, uno por trozo (vacío sin modelo). */
  matriz: Float32Array;
  /** BM25 */
  tf: Array<Map<string, number>>;
  largos: number[];
  promedio: number;
  df: Map<string, number>;
};

function base64ABytes(b64: string): Int8Array {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Int8Array(u.buffer);
}

export function cargarIndice(d: IndiceEnDisco): IndiceEnMemoria {
  const tf = d.trozos.map((t) => {
    const m = new Map<string, number>();
    for (const r of raices(`${t.seccion} ${t.texto}`)) m.set(r, (m.get(r) ?? 0) + 1);
    return m;
  });
  const largos = tf.map((m) => [...m.values()].reduce((a, b) => a + b, 0));
  const df = new Map<string, number>();
  for (const m of tf) for (const r of m.keys()) df.set(r, (df.get(r) ?? 0) + 1);
  let matriz = new Float32Array(0);
  if (d.modelo && d.vectores && d.dimension > 0) {
    const bytes = base64ABytes(d.vectores);
    matriz = new Float32Array(bytes.length);
    for (let i = 0; i < d.trozos.length; i++) {
      const e = d.escalas[i] ?? 0;
      let n = 0;
      for (let k = 0; k < d.dimension; k++) {
        const v = bytes[i * d.dimension + k]! * e;
        matriz[i * d.dimension + k] = v;
        n += v * v;
      }
      n = Math.sqrt(n) || 1;
      for (let k = 0; k < d.dimension; k++) matriz[i * d.dimension + k]! /= n;
    }
  }
  return {
    trozos: d.trozos,
    modelo: d.modelo,
    dimension: d.dimension,
    matriz,
    tf,
    largos,
    promedio: largos.reduce((a, b) => a + b, 0) / Math.max(1, largos.length),
    df,
  };
}

/* ── Buscar ──────────────────────────────────────────────────────────────── */

/** Umbrales calibrados con `evals/reno/rag.ts` (preguntas de mostrador contra
 *  preguntas ajenas: «capital de Francia», «receta de enchiladas»). */
export const UMBRAL_COBERTURA = 0.5;
export const UMBRAL_COSENO = 0.86;
export const K_POR_OMISION = 4;

export type OpcionesDeBusqueda = {
  k?: number;
  /** Vector de la pregunta ya normalizado (prefijo «query: »), o null. */
  vector?: Float32Array | null;
  /** Limita a archivos que empiezan con alguno de estos prefijos. */
  soloDe?: readonly string[];
};

export function buscar(
  indice: IndiceEnMemoria,
  pregunta: string,
  op: OpcionesDeBusqueda = {},
): Recuperacion {
  const k = Math.max(1, Math.min(8, op.k ?? K_POR_OMISION));
  const q = [...new Set(raices(pregunta))];
  const N = indice.trozos.length;
  const k1 = 1.4;
  const b = 0.7;
  const usarDensa = !!op.vector && indice.matriz.length > 0;

  const idfDe = (r: string) => {
    const df = indice.df.get(r) ?? 0;
    return Math.log(1 + (N - df + 0.5) / (df + 0.5));
  };
  /* La cobertura pesa cada palabra por lo rara que es: «anticipo» cuenta más
   * que «pedido», que sale en medio índice. */
  const pesoTotal = q.reduce((a, r) => a + idfDe(r), 0) || 1;
  const filas: Array<{
    i: number;
    bm25: number;
    cob: number;
    presentes: number;
    cos: number | null;
  }> = [];
  for (let i = 0; i < N; i++) {
    const t = indice.trozos[i]!;
    if (op.soloDe && !op.soloDe.some((p) => t.archivo.startsWith(p))) continue;
    const tf = indice.tf[i]!;
    let s = 0;
    let presentes = 0;
    let peso = 0;
    for (const r of q) {
      const f = tf.get(r) ?? 0;
      if (f === 0) continue;
      presentes++;
      const idf = idfDe(r);
      peso += idf;
      s += (idf * f * (k1 + 1)) / (f + k1 * (1 - b + (b * indice.largos[i]!) / indice.promedio));
    }
    let cos: number | null = null;
    if (usarDensa) {
      const v = op.vector!;
      const base = i * indice.dimension;
      let c = 0;
      for (let d = 0; d < indice.dimension; d++) c += indice.matriz[base + d]! * v[d]!;
      cos = c;
    }
    filas.push({ i, bm25: s, cob: peso / pesoTotal, presentes, cos });
  }

  const maxBm = filas.reduce((m, f) => Math.max(m, f.bm25), 0) || 1;
  const puntuadas = filas
    .map((f) => {
      const lex = f.bm25 / maxBm;
      /* e5 da cosenos entre ~0.70 (nada que ver) y ~0.92 (lo mismo). */
      const den = f.cos == null ? 0 : Math.max(0, Math.min(1, (f.cos - 0.72) / 0.2));
      return { ...f, puntaje: usarDensa ? 0.5 * lex + 0.5 * den : lex };
    })
    .filter((f) => f.puntaje > 0)
    .sort((x, y) => y.puntaje - x.puntaje)
    .slice(0, k);

  const presentesDe = new Map(puntuadas.map((f) => [f.i, f.presentes]));
  const fragmentos: Fragmento[] = puntuadas.map((f) => {
    const t = indice.trozos[f.i]!;
    return {
      fuente: t.fuente,
      archivo: t.archivo,
      linea: t.linea,
      seccion: t.seccion,
      texto: t.texto,
      puntaje: Math.round(f.puntaje * 1000) / 1000,
      cobertura: Math.round(f.cob * 100) / 100,
      coseno: f.cos == null ? null : Math.round(f.cos * 1000) / 1000,
    };
  });

  const conRespaldo = fragmentos.filter(
    (f, j) =>
      /* Al menos dos palabras de la pregunta: una sola coincidencia
       * («capital» ~ «Capitalizar») no es respaldo. */
      ((presentesDe.get(puntuadas[j]!.i) ?? 0) >= Math.min(2, q.length) &&
        f.cobertura >= UMBRAL_COBERTURA) ||
      (f.coseno != null && f.coseno >= UMBRAL_COSENO),
  );
  return {
    respaldo: conRespaldo.length > 0,
    modo: usarDensa ? "hibrido" : "lexico",
    fragmentos: conRespaldo.length > 0 ? conRespaldo : fragmentos.slice(0, 0),
  };
}

/** La oración (o renglón) del fragmento que más palabras de la pregunta trae:
 *  lo que RENO cita textual cuando contesta sin modelo de lenguaje. */
export function mejorPasaje(texto: string, pregunta: string, max = 320): string {
  const q = new Set(raices(pregunta));
  /* El markdown viene cortado a ~90 columnas: se reúne cada párrafo o viñeta
   * antes de partir en oraciones, para no citar media frase. */
  const parrafos: string[] = [];
  for (const l of texto.split("\n")) {
    /* Un bloque «> …» de varias líneas es un solo párrafo. */
    const sigueCita = /^\s*>/.test(l) && /^>/.test(parrafos[parrafos.length - 1] ?? "");
    const nuevo = !sigueCita && (/^\s*([-*] |\d+\. |\||#|>)/.test(l) || l.trim() === "");
    if (nuevo || parrafos.length === 0) parrafos.push(l.trim());
    else parrafos[parrafos.length - 1] += ` ${l.trim().replace(/^>\s*/, "")}`;
  }
  const piezas = parrafos
    /* Un renglón de tabla es una regla entera: no se parte. */
    .flatMap((p) => (p.startsWith("|") ? [p] : p.split(/(?<=[.;?!])\s+(?=[A-ZÁÉÍÓÚÑ¿«(*])/)))
    .map((s) =>
      s
        .replace(/^[-*|#>\s]+/, "")
        .replace(/\s*\|\s*/g, " · ")
        .replace(/\*\*/g, "")
        .trim(),
    )
    .filter((s) => s.length > 15);
  let mejor = piezas[0] ?? texto;
  let puntos = -1;
  for (const p of piezas) {
    const n = raices(p).filter((r) => q.has(r)).length;
    if (n > puntos) {
      puntos = n;
      mejor = p;
    }
  }
  return mejor.length > max ? `${mejor.slice(0, max - 1)}…` : mejor;
}
