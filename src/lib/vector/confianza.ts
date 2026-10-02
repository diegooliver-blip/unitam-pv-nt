/* La confianza del vectorizado · medida, no estimada a ojo.
 *
 * QUÉ CONTESTA. "¿Este vector es el logotipo del cliente?", con un número de 0
 * a 1 que sale de comparar el vector RASTERIZADO contra el recorte que entró al
 * compilador —la misma referencia que usa la compuerta de fidelidad— en seis
 * pruebas independientes, cada una con su número:
 *
 *   color     IoU por color, manda la capa PEOR (la de la compuerta).
 *   pixeles   de todos los píxeles que son logotipo en alguno de los dos lados,
 *             cuántos tienen el mismo color en los dos.
 *   contorno  distancia de Chamfer entre las orillas: el percentil 95 de lo que
 *             se movió cada orilla, contra una tolerancia de 0.4 % del lado.
 *   colores   de los colores que el original trae con área real, cuántos
 *             siguen en el vector; y qué parte del original quedó sin un color
 *             que lo represente.
 *   piezas    de las piezas conexas del original —cada letra, cada punto de
 *             la «i», cada hueco de la «o»—, cuántas siguen en el vector. Y
 *             cuántas piezas aparecieron que el original no tenía.
 *   nodos     ruido del contorno: vértices en zigzag (escalera de píxeles que
 *             la simplificación no alcanzó a quitar) y exceso de nodos.
 *
 * CÓMO SE JUNTAN. Media GEOMÉTRICA ponderada, no promedio: un componente malo
 * tiene que hundir el total, no promediarse con cinco buenos. Y dos topes
 * duros: si se perdió una pieza (una letra) la confianza no pasa de 0.75, y si
 * se perdió un color, no pasa de 0.70. Un vector al que le falta una letra con
 * 90 % sería peor que no tener cifra.
 *
 * LOS UMBRALES DEL VEREDICTO se calibraron contra el banco de logotipos de
 * prueba y el de fotos malas (`evals/datos/reglas-vector-confianza.ts`), y ahí
 * mismo se comprueba que un vector roto de verdad cae: capa perdida, letra
 * perdida, orilla corrida, trazo de una foto borrosa.
 *
 * MÓDULO PURO. Recibe los dos lados ya en píxeles. El lado del navegador
 * (rasterizar el SVG) está en `medirConfianzaEnNavegador`, al final. */

import {
  medirFidelidad,
  medirIouPorColor,
  sinLaOrilla,
  type ImagenComparable,
} from "@/lib/compuerta-fidelidad";
import { distanciaRgb, type Rgb } from "@/lib/logo-compilador";
import { UMBRAL_DE_ALFA, type Fidelidad } from "@/lib/arte-vectorial";
import type { Mascara } from "@/lib/mascara";
import { META_DE_NODOS } from "@/lib/vector/post-proceso";
import type { Compilado } from "@/lib/vector/compilar";

/* ── 1. El contrato que consume la pantalla ─────────────────────────────── */

export type VeredictoDeConfianza = "alta" | "media" | "baja";

export type ComponenteDeConfianza =
  "color" | "pixeles" | "contorno" | "colores" | "piezas" | "nodos";

export type ConfianzaDelVectorizado = {
  /** 0 a 1. */
  confianza: number;
  /** Cada componente, 0 a 1. */
  desglose: Readonly<Record<ComponenteDeConfianza, number>>;
  veredicto: VeredictoDeConfianza;
  /** En palabras de mostrador, con la cifra que lo justifica. */
  motivos: readonly string[];
  /** Las medidas crudas de las que salió cada componente, para auditarlo. */
  medidas: {
    iouPeorCapa: number | null;
    coincidenciaDePixeles: number;
    chamferP95Px: number | null;
    hausdorffPx: number | null;
    toleranciaDeContornoPx: number;
    coloresEsperados: number;
    coloresConservados: number;
    fraccionSinColor: number;
    piezasOriginal: number;
    piezasConservadas: number;
    piezasNuevas: number;
    nodos: number;
    fraccionEnZigzag: number;
    fidelidad: Fidelidad;
  };
};

/* ── 2. Los umbrales con nombre ─────────────────────────────────────────── */

export const PESOS: Readonly<Record<ComponenteDeConfianza, number>> = {
  color: 0.25,
  pixeles: 0.1,
  contorno: 0.25,
  colores: 0.15,
  piezas: 0.15,
  nodos: 0.1,
};

/** Desde aquí, "alta": se puede aprobar mirándolo una vez. */
export const CONFIANZA_ALTA = 0.85;
/** Desde aquí, "media": hay que mirarlo contra el original antes de aprobar. */
export const CONFIANZA_MEDIA = 0.65;
/** Tope cuando se perdió una pieza (letra, punto, hueco). */
export const TOPE_SI_FALTA_UNA_PIEZA = 0.75;
/** Tope cuando se perdió un color. */
export const TOPE_SI_FALTA_UN_COLOR = 0.7;
/** Tolerancia del contorno: 0.4 % del lado mayor (0.4 mm en un logotipo de
 *  10 cm), nunca menos de 1.5 px, que es el redondeo inevitable del raster. */
export const TOLERANCIA_DE_CONTORNO = 0.004;
/** Un color con menos de esta parte de la silueta no se exige. */
export const AREA_MINIMA_DE_COLOR = 0.003;
/** Una pieza con menos de esta parte de la silueta (o de 6 px) es polvo. */
export const AREA_MINIMA_DE_PIEZA = 0.0005;
/** Un píxel del original más lejos que esto de todo color del vector no está
 *  representado por ninguno. */
export const DISTANCIA_SIN_COLOR = 60;
/** Debajo de esta nitidez (`nitidezDe`) la foto está demasiado desenfocada
 *  para confiar en el vector: tope en "baja". Medido 2026-09-30 sobre
 *  reglas-vector-confianza: la foto útil más borrosa («foto:borrosa») da 0.21,
 *  las demás fotos 0.38–0.73, el arte digital 0.8–1; la «muy borrosa» que el
 *  pre-análisis rechaza da 0.12. 0.16 queda en medio de 0.12 y 0.21. */
export const NITIDEZ_MINIMA = 0.16;

/* ── 3. Etiquetas por color ─────────────────────────────────────────────── */

function etiquetar(
  img: ImagenComparable,
  paleta: readonly Rgb[],
  mascara: Mascara | undefined,
  /** Extremos extra para decidir qué es mezcla (el color del fondo quitado). */
  extremos: readonly Rgb[] = [],
): { etiqueta: Int8Array; lejos: Uint8Array } {
  const puntas = [...paleta, ...extremos];
  const total = img.width * img.height;
  const etiqueta = new Int8Array(total).fill(-1);
  const lejos = new Uint8Array(total);
  for (let p = 0; p < total; p += 1) {
    if (mascara && mascara[p] !== true) continue;
    if ((img.data[p * 4 + 3] ?? 0) < UMBRAL_DE_ALFA) continue;
    const px: Rgb = {
      r: img.data[p * 4] ?? 0,
      g: img.data[p * 4 + 1] ?? 0,
      b: img.data[p * 4 + 2] ?? 0,
    };
    let mejor = -1;
    let mejorD = Number.POSITIVE_INFINITY;
    for (let c = 0; c < paleta.length; c += 1) {
      const d = distanciaRgb(px, paleta[c]!);
      if (d < mejorD) {
        mejorD = d;
        mejor = c;
      }
    }
    etiqueta[p] = mejor;
    /* Lejos de todo color Y que no sea mezcla de dos: un píxel a medio camino
     * entre el azul y el blanco es desenfoque de la orilla, no un color que el
     * vector haya perdido. */
    if (mejorD > DISTANCIA_SIN_COLOR) {
      let mezcla = false;
      for (let a = 0; a < puntas.length && !mezcla; a += 1)
        for (let b = a + 1; b < puntas.length && !mezcla; b += 1) {
          const A = puntas[a]!;
          const B = puntas[b]!;
          const ab = [B.r - A.r, B.g - A.g, B.b - A.b];
          const l2 = ab[0]! ** 2 + ab[1]! ** 2 + ab[2]! ** 2;
          if (l2 === 0) continue;
          const t = ((px.r - A.r) * ab[0]! + (px.g - A.g) * ab[1]! + (px.b - A.b) * ab[2]!) / l2;
          if (t <= 0 || t >= 1) continue;
          if (
            distanciaRgb(px, { r: A.r + t * ab[0]!, g: A.g + t * ab[1]!, b: A.b + t * ab[2]! }) < 30
          )
            mezcla = true;
        }
      if (!mezcla) lejos[p] = 1;
    }
  }
  return { etiqueta, lejos };
}

/* ── 4. Orillas y distancias ────────────────────────────────────────────── */

function orillas(etiqueta: Int8Array, ancho: number, alto: number): Uint8Array {
  const o = new Uint8Array(ancho * alto);
  for (let y = 0; y < alto; y += 1)
    for (let x = 0; x < ancho; x += 1) {
      const p = y * ancho + x;
      const e = etiqueta[p]!;
      if (e < 0) continue;
      if (
        x === 0 ||
        y === 0 ||
        x === ancho - 1 ||
        y === alto - 1 ||
        etiqueta[p - 1] !== e ||
        etiqueta[p + 1] !== e ||
        etiqueta[p - ancho] !== e ||
        etiqueta[p + ancho] !== e
      )
        o[p] = 1;
    }
  return o;
}

/** Transformada de distancia de Chamfer (3-4, dos pasadas) a la orilla más
 *  cercana, en píxeles. */
function distanciaA(orilla: Uint8Array, ancho: number, alto: number): Float32Array {
  const INF = 1e9;
  const d = new Float32Array(ancho * alto);
  for (let p = 0; p < d.length; p += 1) d[p] = orilla[p] ? 0 : INF;
  for (let y = 0; y < alto; y += 1)
    for (let x = 0; x < ancho; x += 1) {
      const p = y * ancho + x;
      let v = d[p]!;
      if (x > 0) v = Math.min(v, d[p - 1]! + 3);
      if (y > 0) {
        v = Math.min(v, d[p - ancho]! + 3);
        if (x > 0) v = Math.min(v, d[p - ancho - 1]! + 4);
        if (x < ancho - 1) v = Math.min(v, d[p - ancho + 1]! + 4);
      }
      d[p] = v;
    }
  for (let y = alto - 1; y >= 0; y -= 1)
    for (let x = ancho - 1; x >= 0; x -= 1) {
      const p = y * ancho + x;
      let v = d[p]!;
      if (x < ancho - 1) v = Math.min(v, d[p + 1]! + 3);
      if (y < alto - 1) {
        v = Math.min(v, d[p + ancho]! + 3);
        if (x < ancho - 1) v = Math.min(v, d[p + ancho + 1]! + 4);
        if (x > 0) v = Math.min(v, d[p + ancho - 1]! + 4);
      }
      d[p] = v;
    }
  const tope = Math.hypot(ancho, alto);
  for (let p = 0; p < d.length; p += 1) d[p] = Math.min(tope, d[p]! / 3);
  return d;
}

/* ── 5. Piezas conexas ──────────────────────────────────────────────────── */

type Pieza = { etiqueta: number; pixeles: number[] };

/** Piezas 4-conexas por etiqueta. Con `huecos`, además, las piezas de fondo que
 *  NO tocan la orilla: el hueco de la «o», el ojo de la «e». */
function piezasDe(etiqueta: Int8Array, ancho: number, alto: number, minimo: number): Pieza[] {
  const N = ancho * alto;
  const visto = new Uint8Array(N);
  const piezas: Pieza[] = [];
  const pila: number[] = [];
  for (let s = 0; s < N; s += 1) {
    if (visto[s]) continue;
    const e = etiqueta[s]!;
    visto[s] = 1;
    pila.push(s);
    const pixeles: number[] = [];
    let tocaOrilla = false;
    while (pila.length) {
      const p = pila.pop()!;
      pixeles.push(p);
      const x = p % ancho;
      const y = (p - x) / ancho;
      if (x === 0 || y === 0 || x === ancho - 1 || y === alto - 1) tocaOrilla = true;
      for (const q of [x > 0 ? p - 1 : -1, x < ancho - 1 ? p + 1 : -1, p - ancho, p + ancho]) {
        if (q < 0 || q >= N || visto[q] || etiqueta[q] !== e) continue;
        visto[q] = 1;
        pila.push(q);
      }
    }
    if (pixeles.length < minimo) continue;
    if (e < 0 && tocaOrilla) continue; // el fondo de afuera no es pieza
    /* Una pieza tiene cuerpo. El filo de un píxel entre dos colores —la
     * rampa del antialias, que cae en un tercer color— es largo pero no tiene
     * un solo píxel interior: no es una letra que se pueda perder. */
    let interior = 0;
    for (const p of pixeles) {
      const x = p % ancho;
      if (x === 0 || x === ancho - 1 || p < ancho || p >= N - ancho) continue;
      if (
        etiqueta[p - 1] === e &&
        etiqueta[p + 1] === e &&
        etiqueta[p - ancho] === e &&
        etiqueta[p + ancho] === e
      )
        interior += 1;
    }
    if (interior < Math.max(2, 0.1 * pixeles.length)) continue;
    piezas.push({ etiqueta: e, pixeles });
  }
  return piezas;
}

/* ── 6. El ruido de nodos, leído del SVG ────────────────────────────────── */

const NUMERO = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;

/** Vértices en zigzag: el giro cambia de sentido entre dos tramos cortos (menos
 *  de medio milímetro) y los dos giros pasan de 30°. Es la escalera de píxeles
 *  que sobrevivió a la simplificación. Lee `M`, `L` y `C` (de una curva sólo
 *  cuenta su nodo final: los controles no son vértices). */
export function ruidoDeNodos(svg: string): { nodos: number; enZigzag: number } {
  const ds = svg.match(/\sd="([^"]*)"/g) ?? [];
  let nodos = 0;
  let enZigzag = 0;
  for (const bruto of ds) {
    const d = bruto.slice(4, -1);
    const anillos: { x: number; y: number }[][] = [];
    let actual: { x: number; y: number }[] = [];
    for (const parte of d.match(/[A-Za-z][^A-Za-z]*/g) ?? []) {
      const c = parte[0];
      const n = (parte.slice(1).match(NUMERO) ?? []).map(Number);
      if (c === "M" || c === "L") {
        for (let i = 0; i + 1 < n.length; i += 2) actual.push({ x: n[i]!, y: n[i + 1]! });
      } else if (c === "C") {
        for (let i = 0; i + 5 < n.length; i += 6) actual.push({ x: n[i + 4]!, y: n[i + 5]! });
      } else if (c === "Z" || c === "z") {
        if (actual.length >= 3) anillos.push(actual);
        actual = [];
      }
    }
    if (actual.length >= 3) anillos.push(actual);
    for (const a of anillos) {
      const n = a.length;
      nodos += n;
      let giroPrevio = 0;
      for (let i = 0; i < n + 1; i += 1) {
        const p0 = a[(i - 1 + n) % n]!;
        const p1 = a[i % n]!;
        const p2 = a[(i + 1) % n]!;
        const l1 = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        const l2 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        if (l1 === 0 || l2 === 0) continue;
        const cruz = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
        const giro = Math.asin(Math.max(-1, Math.min(1, cruz / (l1 * l2))));
        const fuerte = Math.abs(giro) > Math.PI / 6;
        if (
          i > 0 &&
          fuerte &&
          Math.abs(giroPrevio) > Math.PI / 6 &&
          Math.sign(giro) !== Math.sign(giroPrevio) &&
          l1 < 0.5 &&
          l2 < 0.5
        )
          enZigzag += 1;
        giroPrevio = giro;
      }
    }
  }
  return { nodos, enZigzag };
}

/* ── 7. La medición ─────────────────────────────────────────────────────── */

export type EntradaDeConfianza = {
  /** El recorte que entró a `compilarVector`, tal cual (el `01-recorte`). */
  original: ImagenComparable;
  /** El SVG rasterizado a la caja del arte: `tamanoDeComparacion(encaje)`.
   *  Si llega de otro tamaño se remuestrea a ése, pero entonces el encuadre
   *  tiene que ser el mismo (el SVG estirado a la caja del arte). */
  salida: ImagenComparable;
  compilado: Pick<Compilado, "trazo" | "encaje" | "resultado" | "mascara">;
};

/** El tamaño en píxeles al que hay que rasterizar el SVG para compararlo: la
 *  caja del arte dentro del recorte. El SVG va ceñido a esa caja, así que a
 *  ese tamaño los dos lados quedan alineados píxel a píxel. */
export function tamanoDeComparacion(encaje: NonNullable<Compilado["encaje"]>): {
  ancho: number;
  alto: number;
} {
  return {
    ancho: Math.max(1, Math.round(encaje.cajaPx.ancho)),
    alto: Math.max(1, Math.round(encaje.cajaPx.alto)),
  };
}

function recortar(
  img: ImagenComparable,
  x0: number,
  y0: number,
  ancho: number,
  alto: number,
): ImagenComparable {
  const data = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y += 1)
    for (let x = 0; x < ancho; x += 1) {
      const sx = x + x0;
      const sy = y + y0;
      if (sx < 0 || sy < 0 || sx >= img.width || sy >= img.height) continue;
      const s = (sy * img.width + sx) * 4;
      const d = (y * ancho + x) * 4;
      data[d] = img.data[s] ?? 0;
      data[d + 1] = img.data[s + 1] ?? 0;
      data[d + 2] = img.data[s + 2] ?? 0;
      data[d + 3] = img.data[s + 3] ?? 0;
    }
  return { data, width: ancho, height: alto };
}

const acotar01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const pct = (v: number): string => `${Math.round(v * 100)} %`;

const SIN_VECTOR = (motivo: string, fidelidad: Fidelidad): ConfianzaDelVectorizado => ({
  confianza: 0,
  desglose: { color: 0, pixeles: 0, contorno: 0, colores: 0, piezas: 0, nodos: 0 },
  veredicto: "baja",
  motivos: [motivo],
  medidas: {
    iouPeorCapa: null,
    coincidenciaDePixeles: 0,
    chamferP95Px: null,
    hausdorffPx: null,
    toleranciaDeContornoPx: 0,
    coloresEsperados: 0,
    coloresConservados: 0,
    fraccionSinColor: 0,
    piezasOriginal: 0,
    piezasConservadas: 0,
    piezasNuevas: 0,
    nodos: 0,
    fraccionEnZigzag: 0,
    fidelidad,
  },
});

/* ── Nitidez de la foto de entrada ─────────────────────────────────────────
 *
 * UNA FOTO MUY BORROSA NO DA UN VECTOR CONFIABLE, aunque el aplanado de
 * textura (`suavizado.ts`) lo deje limpio. La confianza compara el vector
 * contra la foto; si la foto ya perdió las letras, el vector que también las
 * perdió "coincide" y salía al 100 % (reglas-vector-confianza, caso «foto muy
 * borrosa, sin pre-análisis», 2026-09-30). Aquí se mide la nitidez del recorte
 * ORIGINAL, sin suavizar: el escalón de luz más empinado entre dos píxeles
 * vecinos (percentil 99.5) dividido entre el contraste del recorte (p98 − p2).
 * Una orilla nítida sube casi todo el contraste en uno o dos píxeles; una
 * desenfocada lo reparte en muchos. Es adimensional: no depende del tamaño ni
 * del contraste de la foto. */
export function nitidezDe(img: ImagenComparable): number {
  const { data, width: W, height: H } = img;
  const L = new Float32Array(W * H);
  for (let p = 0; p < W * H; p += 1)
    L[p] = 0.299 * data[p * 4]! + 0.587 * data[p * 4 + 1]! + 0.114 * data[p * 4 + 2]!;
  const hl = new Uint32Array(256);
  const hg = new Uint32Array(256);
  let n = 0;
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const p = y * W + x;
      hl[Math.min(255, Math.round(L[p]!))]! += 1;
      if (x + 1 >= W || y + 1 >= H) continue;
      const g = Math.max(Math.abs(L[p + 1]! - L[p]!), Math.abs(L[p + W]! - L[p]!));
      hg[Math.min(255, Math.round(g))]! += 1;
      n += 1;
    }
  const pct = (h: Uint32Array, total: number, q: number) => {
    let a = 0;
    for (let i = 0; i < 256; i += 1) {
      a += h[i]!;
      if (a >= q * total) return i;
    }
    return 255;
  };
  const contraste = pct(hl, W * H, 0.98) - pct(hl, W * H, 0.02);
  if (n === 0 || contraste < 16) return 1;
  return Math.min(1, pct(hg, n, 0.995) / contraste);
}

/** LA CONFIANZA DEL VECTORIZADO. */
export function medirConfianzaDelVectorizado(e: EntradaDeConfianza): ConfianzaDelVectorizado {
  const { compilado } = e;
  const sinFidelidad: Fidelidad = {
    texto: { estado: "no-concluyente", motivo: "No hubo vector que comparar." },
    iouPorColor: null,
    perceptual: null,
    veredicto: "descartado",
    motivo: "No hubo vector que comparar.",
  };
  if (!compilado.resultado || !compilado.encaje) {
    return SIN_VECTOR(
      "No salió vector: no hay nada que medir. Diseño tiene que trazarlo.",
      sinFidelidad,
    );
  }
  const paleta = compilado.trazo.paleta;
  const { ancho, alto } = tamanoDeComparacion(compilado.encaje);
  const x0 = Math.round(compilado.encaje.cajaPx.x);
  const y0 = Math.round(compilado.encaje.cajaPx.y);

  /* Los dos lados, alineados sobre la caja del arte. */
  const original = recortar(e.original, x0, y0, ancho, alto);
  const nitidez = nitidezDe(original);
  let mascara: Mascara | undefined;
  if (compilado.mascara) {
    mascara = new Array<boolean>(ancho * alto);
    for (let y = 0; y < alto; y += 1)
      for (let x = 0; x < ancho; x += 1) {
        const sx = x + x0;
        const sy = y + y0;
        mascara[y * ancho + x] =
          sx >= 0 && sy >= 0 && sx < e.original.width && sy < e.original.height
            ? compilado.mascara[sy * e.original.width + sx] === true
            : false;
      }
  }
  const salida =
    e.salida.width === ancho && e.salida.height === alto
      ? e.salida
      : recortarEscalado(e.salida, ancho, alto);

  const fidelidad = medirFidelidad({
    original,
    salida,
    paleta,
    ...(mascara ? { mascara } : {}),
  }).fidelidad;

  /* La franja de un píxel sobre la orilla de la máscara no se juzga (ver
   * `sinLaOrilla`), y se quita de los dos lados por igual. */
  const juicio = mascara ? sinLaOrilla(mascara, ancho, alto) : undefined;
  let fondo: Rgb[] = [];
  if (mascara) {
    let fr = 0;
    let fg = 0;
    let fb = 0;
    let fn = 0;
    for (let p = 0; p < ancho * alto; p += 1) {
      if (mascara[p] === true) continue;
      fr += original.data[p * 4] ?? 0;
      fg += original.data[p * 4 + 1] ?? 0;
      fb += original.data[p * 4 + 2] ?? 0;
      fn += 1;
    }
    if (fn > 0) fondo = [{ r: fr / fn, g: fg / fn, b: fb / fn }];
  }
  const A = etiquetar(original, paleta, juicio, fondo);
  const B = etiquetar(salida, paleta, juicio);
  const N = ancho * alto;
  let silA = 0;
  let union = 0;
  let iguales = 0;
  let sinColor = 0;
  let interiorA = 0;
  const areaA = paleta.map(() => 0);
  const areaB = paleta.map(() => 0);
  const oA = orillas(A.etiqueta, ancho, alto);
  for (let p = 0; p < N; p += 1) {
    const a = A.etiqueta[p]!;
    const b = B.etiqueta[p]!;
    if (a >= 0) {
      silA += 1;
      areaA[a]! += 1;
      if (!oA[p]) {
        interiorA += 1;
        if (A.lejos[p]) sinColor += 1;
      }
    }
    if (b >= 0) areaB[b]! += 1;
    if (a >= 0 || b >= 0) {
      union += 1;
      if (a === b) iguales += 1;
    }
  }
  if (silA === 0)
    return SIN_VECTOR("El recorte no tiene logotipo dentro de la caja del arte.", fidelidad);

  /* color · la compuerta, capa peor. */
  const { peor } = medirIouPorColor(original, salida, paleta, mascara);
  const sColor = peor === null ? 0 : acotar01((peor - 0.6) / 0.35);

  /* pixeles */
  const coincidencia = union ? iguales / union : 0;
  const sPixeles = acotar01((coincidencia - 0.6) / 0.35);

  /* contorno · Chamfer simétrico, percentil 95. */
  const oB = orillas(B.etiqueta, ancho, alto);
  const dA = distanciaA(oA, ancho, alto);
  const dB = distanciaA(oB, ancho, alto);
  const distancias: number[] = [];
  let hausdorff = 0;
  for (let p = 0; p < N; p += 1) {
    if (oA[p]) {
      distancias.push(dB[p]!);
      hausdorff = Math.max(hausdorff, dB[p]!);
    }
    if (oB[p]) {
      distancias.push(dA[p]!);
      hausdorff = Math.max(hausdorff, dA[p]!);
    }
  }
  distancias.sort((a, b) => a - b);
  const p95 = distancias.length ? distancias[Math.floor(distancias.length * 0.95)]! : null;
  const tolerancia = Math.max(1.5, TOLERANCIA_DE_CONTORNO * Math.max(ancho, alto));
  const sContorno =
    p95 === null ? 0 : acotar01(1 - Math.max(0, p95 - tolerancia) / (2 * tolerancia));

  /* colores */
  let esperados = 0;
  let conservados = 0;
  const perdidos: number[] = [];
  paleta.forEach((_, i) => {
    if (areaA[i]! < AREA_MINIMA_DE_COLOR * silA) return;
    esperados += 1;
    if (areaB[i]! >= 0.3 * areaA[i]!) conservados += 1;
    else perdidos.push(i);
  });
  const fraccionSinColor = interiorA ? sinColor / interiorA : 0;
  const sColores =
    (esperados ? conservados / esperados : 1) *
    acotar01(1 - Math.max(0, fraccionSinColor - 0.02) / 0.08);

  /* piezas · letras, puntos y huecos. */
  const minimo = Math.max(6, Math.round(AREA_MINIMA_DE_PIEZA * silA));
  const piezasA = piezasDe(A.etiqueta, ancho, alto, minimo);
  const piezasB = piezasDe(B.etiqueta, ancho, alto, minimo);
  let piezasConservadas = 0;
  for (const pz of piezasA) {
    let igual = 0;
    for (const p of pz.pixeles) if (B.etiqueta[p] === pz.etiqueta) igual += 1;
    if (igual >= 0.5 * pz.pixeles.length) piezasConservadas += 1;
  }
  let piezasNuevas = 0;
  for (const pz of piezasB) {
    let igual = 0;
    for (const p of pz.pixeles) if (A.etiqueta[p] === pz.etiqueta) igual += 1;
    if (igual < 0.3 * pz.pixeles.length) piezasNuevas += 1;
  }
  const faltanPiezas = piezasA.length - piezasConservadas;
  const sPiezas =
    (piezasA.length ? piezasConservadas / piezasA.length : 1) *
    (1 - Math.min(0.5, (0.5 * piezasNuevas) / Math.max(1, piezasA.length)));

  /* nodos */
  const ruido = ruidoDeNodos(compilado.resultado.svg);
  const nodos = compilado.resultado.nodos;
  const fraccionZigzag = ruido.nodos ? ruido.enZigzag / ruido.nodos : 0;
  const sNodos =
    acotar01(1 - fraccionZigzag / 0.25) *
    (nodos > 3 * META_DE_NODOS ? Math.sqrt((3 * META_DE_NODOS) / nodos) : 1);

  const desglose: Record<ComponenteDeConfianza, number> = {
    color: sColor,
    pixeles: sPixeles,
    contorno: sContorno,
    colores: sColores,
    piezas: sPiezas,
    nodos: sNodos,
  };

  let log = 0;
  for (const k of Object.keys(PESOS) as ComponenteDeConfianza[])
    log += PESOS[k] * Math.log(Math.max(0.01, desglose[k]));
  let confianza = Math.exp(log);
  if (faltanPiezas > 0) confianza = Math.min(confianza, TOPE_SI_FALTA_UNA_PIEZA);
  if (perdidos.length > 0 || fraccionSinColor > 0.1)
    confianza = Math.min(confianza, TOPE_SI_FALTA_UN_COLOR);
  if (fidelidad.veredicto === "descartado") confianza = Math.min(confianza, CONFIANZA_MEDIA - 0.01);
  /* Foto desenfocada: el vector puede coincidir con ella y aun así no ser el
   * logotipo. Ver `nitidezDe` y `NITIDEZ_MINIMA`. */
  if (nitidez < NITIDEZ_MINIMA) confianza = Math.min(confianza, CONFIANZA_MEDIA - 0.01);
  confianza = acotar01(confianza);

  const motivos: string[] = [];
  if (nitidez < NITIDEZ_MINIMA)
    motivos.push(
      `La foto está desenfocada (nitidez ${nitidez.toFixed(2)}, mínimo ${NITIDEZ_MINIMA}): el vector copia la foto, no necesariamente el logotipo. Pide una foto enfocada o que Diseño lo revise.`,
    );
  if (peor !== null && sColor < 0.85)
    motivos.push(`El color que peor coincide traslapa ${pct(peor)} con el original.`);
  if (sPixeles < 0.85)
    motivos.push(`Sólo ${pct(coincidencia)} de los píxeles del logotipo quedaron del mismo color.`);
  if (p95 !== null && sContorno < 0.85)
    motivos.push(
      `Las orillas se movieron hasta ${p95.toFixed(1)} px (percentil 95), y la tolerancia es ${tolerancia.toFixed(1)} px.`,
    );
  if (perdidos.length > 0)
    motivos.push(
      `Se perdió ${perdidos.length === 1 ? "un color" : `${perdidos.length} colores`} del original (${perdidos.map((i) => aHex(paleta[i]!)).join(", ")}).`,
    );
  if (fraccionSinColor > 0.02)
    motivos.push(`${pct(fraccionSinColor)} del logotipo trae un color que el vector no tiene.`);
  if (faltanPiezas > 0)
    motivos.push(
      `Faltan ${faltanPiezas} de ${piezasA.length} piezas del original (una letra, un punto o un hueco).`,
    );
  if (piezasNuevas > 0)
    motivos.push(`Aparecieron ${piezasNuevas} pieza(s) que el original no tiene.`);
  if (sNodos < 0.85)
    motivos.push(
      `${pct(fraccionZigzag)} de los nodos están en zigzag (escalera de píxeles)${nodos > 3 * META_DE_NODOS ? ` y el contorno lleva ${nodos} nodos` : ""}.`,
    );

  const veredicto: VeredictoDeConfianza =
    confianza >= CONFIANZA_ALTA ? "alta" : confianza >= CONFIANZA_MEDIA ? "media" : "baja";
  if (motivos.length === 0)
    motivos.push(
      `Coincide con el original en color (${pct(peor ?? 0)}), orillas (${(p95 ?? 0).toFixed(1)} px) y piezas (${piezasConservadas} de ${piezasA.length}).`,
    );

  return {
    confianza,
    desglose,
    veredicto,
    motivos,
    medidas: {
      iouPeorCapa: peor,
      coincidenciaDePixeles: coincidencia,
      chamferP95Px: p95,
      hausdorffPx: distancias.length ? hausdorff : null,
      toleranciaDeContornoPx: tolerancia,
      coloresEsperados: esperados,
      coloresConservados: conservados,
      fraccionSinColor,
      piezasOriginal: piezasA.length,
      piezasConservadas,
      piezasNuevas,
      nodos,
      fraccionEnZigzag: fraccionZigzag,
      fidelidad,
    },
  };
}

const aHex = (c: Rgb): string =>
  `#${[c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

function recortarEscalado(img: ImagenComparable, ancho: number, alto: number): ImagenComparable {
  const data = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y += 1) {
    const sy = Math.min(img.height - 1, Math.floor((y * img.height) / alto));
    for (let x = 0; x < ancho; x += 1) {
      const sx = Math.min(img.width - 1, Math.floor((x * img.width) / ancho));
      const s = (sy * img.width + sx) * 4;
      const d = (y * ancho + x) * 4;
      data[d] = img.data[s] ?? 0;
      data[d + 1] = img.data[s + 1] ?? 0;
      data[d + 2] = img.data[s + 2] ?? 0;
      data[d + 3] = img.data[s + 3] ?? 0;
    }
  }
  return { data, width: ancho, height: alto };
}

/* ── 8. El lado del navegador ───────────────────────────────────────────── */

/** Para la pantalla: rasteriza el SVG a la caja del arte y mide. Una llamada.
 *  Rechaza con el mensaje de `rasterizar.ts` si no hay navegador. */
export async function medirConfianzaEnNavegador(
  original: ImagenComparable,
  compilado: EntradaDeConfianza["compilado"],
): Promise<ConfianzaDelVectorizado> {
  if (!compilado.resultado || !compilado.encaje) {
    return medirConfianzaDelVectorizado({ original, salida: original, compilado });
  }
  const { rasterizarSvg } = await import("@/lib/vector/rasterizar");
  const { ancho, alto } = tamanoDeComparacion(compilado.encaje);
  const salida = await rasterizarSvg(compilado.resultado.svg, ancho, alto);
  return medirConfianzaDelVectorizado({ original, salida, compilado });
}
