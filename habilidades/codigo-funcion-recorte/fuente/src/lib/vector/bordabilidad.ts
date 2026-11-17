/* El chequeo de bordabilidad: ¿este arte, a ESTA medida, se puede bordar?
 *
 * QUÉ RESPONDE. Para cada regla del informe 03 (`docs/investigacion-logotipo/
 * 03-requisitos-de-bordado.md`, §3 y §4) un semáforo verde / ámbar / rojo, una
 * frase corta para el cliente y una SUGERENCIA. Nada se aplica solo y nada
 * bloquea, salvo más de 12 hilos, que es regla del ERP (`MAX_HILOS`,
 * `AccionesLogotipos.cs:46`) y ya bloqueaba antes de este archivo.
 *
 * SOBRE QUÉ MIDE. Sobre la máscara por color del logo YA LIMPIO, rasterizada
 * desde el trazo a una escala conocida en mm (la del encaje en la posición,
 * `medida.ts`). La medida sale del vector, no de la foto: el raster es sólo la
 * rejilla donde corre la transformada de distancia.
 *
 * POR QUÉ NO `grosorAproximado`. `2·área/perímetro` (`post-proceso.ts:227`) es
 * el ancho MEDIO de una figura: no ve una línea de 0.5 mm pegada a un bloque
 * de 10 mm, que es justo el caso típico (subrayado, contorno de un escudo).
 * Aquí el ancho es LOCAL: transformada de distancia euclidiana + eje central.
 *
 * CÓMO SE SEPARA LA LÍNEA FINA DE LA PUNTA DE UNA ESQUINA. Un tramo es más
 * delgado que T exactamente cuando lo borra una APERTURA morfológica con un
 * disco de diámetro T (lo que no cabe en ningún disco de diámetro T). La
 * apertura sale de dos transformadas de distancia. La esquina de un bloque
 * grueso también pierde un pellizco, pero su largo es ≈ 0.2·T; una línea fina
 * pierde todo su largo. Por eso un tramo cuenta si su largo ≥ T, o si es una
 * pieza entera (un guion suelto, un ojo de letra completo). Su ancho se lee en
 * el EJE CENTRAL (crestas de la transformada), percentil 25.
 *
 * LOS UMBRALES SON EXTERNOS. Fuente publicada de terceros, sin confirmar con
 * el área de Bordados de UNITAM (peso de hilo, agujas, telas). Cada constante
 * dice su fuente; `ESTADO_DE_LOS_UMBRALES` viaja en el resultado.
 */

import { MAX_HILOS } from "@/lib/limites-logo";
import { deltaE2000 } from "@/lib/hilos-mapa";
import type { Rgb } from "@/lib/logo-compilador";
import type { Trazo } from "@/lib/vector/trazar";
import type { Encaje } from "@/lib/vector/medida";

/* ── 1. Umbrales con nombre y fuente ─────────────────────────────────────── */

export const ESTADO_DE_LOS_UMBRALES = "externo, por confirmar con Bordados" as const;

/** B1. Bajo 1 mm sólo sobrevive como corrida (pierde el peso visual).
 *  American & Efird, *Common Embroidery Stitch Matrix*, p. 1. */
export const TRAZO_ROJO_MM = 1.0;
/** B1. Satín sano desde 1.5 mm. A&E p. 3; Graphics Pro, *Stitching Guidelines*. */
export const TRAZO_SANO_MM = 1.5;
/** B8 (informativo). Arriba de 10 mm el satín se engancha: irá en relleno.
 *  Wilcom, *Mastering basic stitch types: satin and tatami*. */
export const SATIN_MAXIMO_MM = 10;

/** B2. Dos líneas a menos de 0.5 mm se leen como una mancha.
 *  Impressions Magazine, *Preventing Embroidery Digitizing Disasters*, parte 2. */
export const SEPARACION_ROJA_MM = 0.5;
/** B2. Un ojo de letra (a, e, o) bajo 0.8 mm se cierra con hilo 40. Misma fuente. */
export const OJO_ROJO_MM = 0.8;
/** B2. Desde 1.0 mm el hueco se lee. Misma fuente (0.8–1.0 mm «in danger»). */
export const HUECO_SANO_MM = 1.0;
/** Por debajo de esto, un «hueco» que llega al exterior es la costura entre dos
 *  capas del trazo, no un hueco del arte. */
export const COSTURA_DE_CAPAS_MM = 0.15;

export type PesoDeHilo = 40 | 60;
/** B4. Altura de letra. Hilo 40: 6–7 mm legible (Madeira UK, *How to embroider
 *  small lettering*, 2021) y 4 mm piso absoluto (`bordabilidad.json`, Wilcom).
 *  Hilo 60: 3 mm con aguja 65/9 (Madeira UK / USA). Sin banda ámbar con 60: la
 *  fuente sólo da el piso. */
export const LETRA_MM: Record<PesoDeHilo, { rojo: number; sana: number }> = {
  40: { rojo: 4, sana: 7 },
  60: { rojo: 3, sana: 3 },
};
/** El peso de hilo de UNITAM no está confirmado; 40 es el caso común. */
export const HILO_POR_OMISION: PesoDeHilo = 40;

/** B5. Más de 12 hilos BLOQUEA: regla del ERP, no externa. */
export const HILOS_BLOQUEAN = MAX_HILOS;
/** B5. Más de 8 avisa (`bordabilidad.json`, externo). */
export const HILOS_AVISO = 8;

/** B7. 300 dpi a tamaño real = 11.8 px/mm: lo que piden los digitalizadores. */
export const PX_POR_MM_300_DPI = 300 / 25.4;
/** B7. PROPUESTA (informe 03 §4.7): bajo 4 px/mm no hay 3 px a través de un
 *  detalle de 0.8 mm; el chequeo dice que no puede juzgar en vez de inventar. */
export const PX_POR_MM_JUZGABLE = 4;

/** B6. PROPUESTA sin calibrar: ΔE00 entre un píxel del original y el hilo de
 *  su capa por encima del cual ese píxel «no es plano». Se excluyen orillas. */
export const DELTA_E_NO_PLANO = 8;
/** B6. Fracción de píxeles interiores no planos: arriba de esto hay degradado. */
export const FRACCION_DEGRADADO = 0.08;
/** B6. Y arriba de esto es foto (tono continuo en todo el dibujo). */
export const FRACCION_FOTO = 0.35;

/** Rejilla del raster de medida: hasta 10 px/mm (0.1 mm de resolución) y
 *  hasta 1000 px de lado, para que el chequeo cueste milisegundos. */
export const PX_POR_MM_DE_MEDIDA = 10;
export const LADO_MAXIMO_DE_MEDIDA = 1000;

/* ── 2. Tipos ────────────────────────────────────────────────────────────── */

export type Semaforo = "verde" | "ambar" | "rojo";
export type IdRegla =
  | "B1-trazo"
  | "B2-hueco"
  | "B4-letra"
  | "B5-hilos"
  | "B6-degradado"
  | "B7-resolucion"
  | "B8-satin-ancho";

export type VeredictoDeRegla = {
  regla: IdRegla;
  semaforo: Semaforo;
  /** Para el cliente, corta. */
  frase: string;
  /** Lo que se propone; nunca se aplica solo. */
  sugerencia: string | null;
  /** La medida que decidió, en mm (o px/mm en B7, hilos en B5). */
  medida: number | null;
  /** `false` cuando la resolución no alcanza para emitir veredicto fino. */
  juzgable: boolean;
  bloquea: boolean;
  fuente: string;
};

export type TramoDelgado = { anchoMm: number; largoMm: number; xMm: number; yMm: number };

export type MedidaPorColor = {
  hex: string;
  /** El tramo más delgado que cuenta (largo ≥ umbral o pieza entera); `null`
   *  si todo mide ≥ `TRAZO_SANO_MM`. */
  anchoMinimoMm: number | null;
  anchoMaximoMm: number;
  tramos: TramoDelgado[];
};

export type Renglon = { alturaMm: number; letras: number; yMm: number };

export type TamanoMinimo = {
  /** Factor sobre el tamaño actual. 1 = ya está. */
  factorSinRojo: number;
  factorTodoVerde: number;
  anchoSinRojoMm: number;
  altoSinRojoMm: number;
  anchoTodoVerdeMm: number;
  altoTodoVerdeMm: number;
  /** ¿Cabe en el tope real de la posición? `null` si no hay tope conocido. */
  cabeSinRojo: boolean | null;
  cabeTodoVerde: boolean | null;
  topeMm: { anchoMm: number; altoMm: number } | null;
};

export type ResultadoDeBordabilidad = {
  semaforo: Semaforo;
  bloquea: boolean;
  reglas: VeredictoDeRegla[];
  medidas: {
    anchoMm: number;
    altoMm: number;
    porColor: MedidaPorColor[];
    ojoMinimoMm: number | null;
    separacionMinimaMm: number | null;
    renglones: Renglon[];
    hilos: number;
    pxPorMmOriginal: number | null;
    fraccionNoPlana: number | null;
  };
  tamanoMinimo: TamanoMinimo;
  hilo: PesoDeHilo;
  estadoDeUmbrales: typeof ESTADO_DE_LOS_UMBRALES;
  ms: number;
};

export type CapaRasterizada = { hex: string; rgb: Rgb | null };
export type ImagenRgba = { data: Uint8ClampedArray; width: number; height: number };

/** Entrada en máscaras: `etiquetas[i]` = índice de capa + 1 (0 = sin tinta). */
export type EntradaDeBordabilidad = {
  ancho: number;
  alto: number;
  etiquetas: Uint8Array;
  capas: readonly CapaRasterizada[];
  mmPorPx: number;
  pxPorMmOriginal?: number | null;
  topeMm?: { anchoMm: number; altoMm: number } | null;
  hilo?: PesoDeHilo;
  /** Fracción de píxeles no planos del original (B6), si se midió. */
  fraccionNoPlana?: number | null;
};

/* ── 3. Transformada de distancia (Felzenszwalb–Huttenlocher) ────────────── */

const INF = 1e20;

function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    while (s <= z[k]!) {
      k--;
      s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1]! < q) k++;
    d[q] = (q - v[k]!) ** 2 + f[v[k]!]!;
  }
}

/** Distancia euclidiana (en px) de cada píxel al píxel `fuente` más cercano. */
export function distanciaA(fuente: Uint8Array, w: number, h: number): Float32Array {
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const g = new Float64Array(w * h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = fuente[y * w + x] ? 0 : INF;
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y]!;
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x]!;
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) out[y * w + x] = Math.sqrt(d[x]!);
  }
  return out;
}

/* ── 4. Tramos más delgados que T ────────────────────────────────────────── */

const VECINOS8 = [-1, 0, 1, 0, 0, -1, 0, 1, -1, -1, 1, 1, -1, 1, 1, -1];

function componentes(mask: Uint8Array, w: number, h: number): { id: Int32Array; areas: number[] } {
  const id = new Int32Array(w * h).fill(-1);
  const areas: number[] = [];
  const pila: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || id[i] !== -1) continue;
    const c = areas.length;
    let area = 0;
    id[i] = c;
    pila.push(i);
    while (pila.length) {
      const p = pila.pop()!;
      area++;
      const px = p % w;
      const py = (p - px) / w;
      for (let k = 0; k < 16; k += 2) {
        const qx = px + VECINOS8[k]!;
        const qy = py + VECINOS8[k + 1]!;
        if (qx < 0 || qy < 0 || qx >= w || qy >= h) continue;
        const q = qy * w + qx;
        if (mask[q] && id[q] === -1) {
          id[q] = c;
          pila.push(q);
        }
      }
    }
    areas.push(area);
  }
  return { id, areas };
}

/** Cresta de la transformada: el eje central discreto. */
function esCresta(dt: Float32Array, w: number, h: number, i: number): boolean {
  const x = i % w;
  const y = (i - x) / w;
  const v = dt[i]!;
  if (v <= 0) return false;
  const pares = [1, 0, 0, 1, 1, 1, 1, -1];
  for (let k = 0; k < 8; k += 2) {
    const ax = x + pares[k]!;
    const ay = y + pares[k + 1]!;
    const bx = x - pares[k]!;
    const by = y - pares[k + 1]!;
    const a = ax < 0 || ay < 0 || ax >= w || ay >= h ? 0 : dt[ay * w + ax]!;
    const b = bx < 0 || by < 0 || bx >= w || by >= h ? 0 : dt[by * w + bx]!;
    if (v >= a && v >= b && (v > a || v > b)) return true;
  }
  return false;
}

/** Ancho en px leído en una cresta. Un trazo de w px impar tiene una cresta
 *  con distancia (w+1)/2; uno par, DOS crestas vecinas con distancia w/2. Por
 *  eso: 2·d − 1, más 1 si un vecino directo comparte la misma distancia. */
function anchoEnCresta(dt: Float32Array, w: number, h: number, i: number): number {
  const v = dt[i]!;
  const x = i % w;
  const y = (i - x) / w;
  const en = (qx: number, qy: number) =>
    qx < 0 || qy < 0 || qx >= w || qy >= h ? 0 : dt[qy * w + qx]!;
  // Meseta A TRAVÉS del trazo: un vecino igual y el opuesto menor (a lo largo
  // del trazo los dos vecinos son iguales y no cuentan).
  const igual =
    (en(x - 1, y) === v && en(x + 1, y) < v) ||
    (en(x + 1, y) === v && en(x - 1, y) < v) ||
    (en(x, y - 1) === v && en(x, y + 1) < v) ||
    (en(x, y + 1) === v && en(x, y - 1) < v);
  return Math.max(1, 2 * v - 1 + (igual ? 1 : 0));
}

type Tramo = {
  anchoPx: number;
  largoPx: number;
  cx: number;
  cy: number;
  /** Componente de la máscara en la que vive (para saber si es pieza entera). */
  pieza: number;
  entera: boolean;
};

/** Los tramos de `mask` que no caben en un disco de diámetro `umbralPx`. */
function tramosDelgados(
  mask: Uint8Array,
  dt: Float32Array,
  w: number,
  h: number,
  umbralPx: number,
  piezas: { id: Int32Array; areas: number[] },
): Tramo[] {
  const t = umbralPx / 2;
  const erosion = new Uint8Array(w * h);
  let hay = false;
  for (let i = 0; i < w * h; i++)
    if (mask[i] && dt[i]! >= t + 0.5) {
      erosion[i] = 1;
      hay = true;
    }
  const delgado = new Uint8Array(w * h);
  const dE = hay ? distanciaA(erosion, w, h) : null;
  for (let i = 0; i < w * h; i++) if (mask[i] && (!dE || dE[i]! > t + 0.5)) delgado[i] = 1;

  const { id, areas } = componentes(delgado, w, h);
  const crestas: number[][] = areas.map(() => []);
  const sx = new Float64Array(areas.length);
  const sy = new Float64Array(areas.length);
  const maxDt = new Float64Array(areas.length);
  const primero = new Int32Array(areas.length).fill(-1);
  for (let i = 0; i < w * h; i++) {
    const c = id[i]!;
    if (c < 0) continue;
    if (primero[c] === -1) primero[c] = i;
    sx[c] = sx[c]! + (i % w);
    sy[c] = sy[c]! + Math.floor(i / w);
    if (dt[i]! > maxDt[c]!) maxDt[c] = dt[i]!;
    if (esCresta(dt, w, h, i)) crestas[c]!.push(anchoEnCresta(dt, w, h, i));
  }
  const salida: Tramo[] = [];
  for (let c = 0; c < areas.length; c++) {
    const area = areas[c]!;
    const cr = crestas[c]!.sort((a, b) => a - b);
    const anchoPx = cr.length
      ? cr[Math.floor(0.25 * (cr.length - 1))]!
      : Math.max(1, 2 * maxDt[c]! - 1);
    const largoPx = area / anchoPx;
    const pieza = piezas.id[primero[c]!]!;
    const entera = piezas.areas[pieza] === area;
    if (largoPx < umbralPx && !(entera && area >= 3)) continue;
    salida.push({
      anchoPx: entera && cr.length ? cr[cr.length - 1]! : anchoPx,
      largoPx,
      cx: sx[c]! / area,
      cy: sy[c]! / area,
      pieza,
      entera,
    });
  }
  return salida;
}

/* ── 5. Renglones de texto sin OCR ───────────────────────────────────────── */

function renglones(union: Uint8Array, w: number, h: number, mmPorPx: number): Renglon[] {
  const { id, areas } = componentes(union, w, h);
  const cajas = areas.map(() => ({ x0: w, y0: h, x1: -1, y1: -1 }));
  for (let i = 0; i < w * h; i++) {
    const c = id[i]!;
    if (c < 0) continue;
    const x = i % w;
    const y = (i - x) / w;
    const b = cajas[c]!;
    if (x < b.x0) b.x0 = x;
    if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y;
    if (y > b.y1) b.y1 = y;
  }
  const minimo = 0.5 / mmPorPx;
  const cand = cajas
    .map((b, i) => ({ ...b, h: b.y1 - b.y0 + 1, area: areas[i]! }))
    .filter((b) => b.h >= minimo && b.area >= 4);
  const n = cand.length;
  const padre = cand.map((_, i) => i);
  const raiz = (i: number): number => (padre[i] === i ? i : (padre[i] = raiz(padre[i]!)));
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const a = cand[i]!;
      const b = cand[j]!;
      const hm = Math.max(a.h, b.h);
      if (Math.abs(a.h - b.h) > 0.25 * hm) continue;
      if (Math.abs(a.y1 - b.y1) > 0.15 * hm) continue;
      const hueco = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1);
      if (hueco > 1.5 * hm || hueco < -0.5 * hm) continue;
      padre[raiz(i)] = raiz(j);
    }
  const grupos = new Map<number, typeof cand>();
  cand.forEach((c, i) => {
    const r = raiz(i);
    grupos.set(r, [...(grupos.get(r) ?? []), c]);
  });
  const salida: Renglon[] = [];
  for (const g of grupos.values()) {
    if (g.length < 3) continue;
    const alturas = g.map((c) => c.h).sort((a, b) => a - b);
    const med = alturas[Math.floor((alturas.length - 1) / 2)]!;
    salida.push({
      alturaMm: med * mmPorPx,
      letras: g.length,
      yMm: (g.reduce((s, c) => s + c.y1, 0) / g.length) * mmPorPx,
    });
  }
  return salida.sort((a, b) => a.alturaMm - b.alturaMm);
}

/* ── 6. El chequeo ───────────────────────────────────────────────────────── */

const peor = (a: Semaforo, b: Semaforo): Semaforo =>
  a === "rojo" || b === "rojo" ? "rojo" : a === "ambar" || b === "ambar" ? "ambar" : "verde";
const cm = (mm: number): string => (mm / 10).toFixed(1);
const r2 = (x: number): number => Math.round(x * 100) / 100;

export function revisarBordabilidad(e: EntradaDeBordabilidad): ResultadoDeBordabilidad {
  const t0 = Date.now();
  const { ancho: w, alto: h, etiquetas, mmPorPx: s } = e;
  const hilo = e.hilo ?? HILO_POR_OMISION;
  const pxMm = 1 / s;
  const juzgable = e.pxPorMmOriginal == null || e.pxPorMmOriginal >= PX_POR_MM_JUZGABLE;

  // Caja de la tinta = la medida actual.
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  const union = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++)
    if (etiquetas[i]) {
      union[i] = 1;
      const x = i % w;
      const y = (i - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  const anchoMm = x1 >= 0 ? (x1 - x0 + 1) * s : 0;
  const altoMm = y1 >= 0 ? (y1 - y0 + 1) * s : 0;

  /* B1 y B8, por color. */
  const porColor: MedidaPorColor[] = e.capas.map((capa, k) => {
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) if (etiquetas[i] === k + 1) mask[i] = 1;
    const fondo = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) fondo[i] = mask[i] ? 0 : 1;
    const dt = distanciaA(fondo, w, h);
    let maxDt = 0;
    for (let i = 0; i < w * h; i++) if (dt[i]! > maxDt) maxDt = dt[i]!;
    const piezas = componentes(mask, w, h);
    const tramos = tramosDelgados(mask, dt, w, h, TRAZO_SANO_MM * pxMm, piezas)
      .map((t) => ({
        anchoMm: r2(t.anchoPx * s),
        largoMm: r2(t.largoPx * s),
        xMm: r2((t.cx - x0) * s),
        yMm: r2((t.cy - y0) * s),
      }))
      .filter((t) => t.anchoMm < TRAZO_SANO_MM);
    return {
      hex: capa.hex,
      anchoMinimoMm: tramos.length ? Math.min(...tramos.map((t) => t.anchoMm)) : null,
      anchoMaximoMm: r2(Math.max(0, 2 * maxDt - 1) * s),
      tramos,
    };
  });

  /* B2: huecos de la tinta completa (todos los colores juntos). */
  const libre = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) libre[i] = union[i] ? 0 : 1;
  const dtLibre = distanciaA(union, w, h);
  const piezasLibres = componentes(libre, w, h);
  const tocaBorde = new Set<number>();
  for (let x = 0; x < w; x++) {
    for (const y of [0, h - 1]) if (libre[y * w + x]) tocaBorde.add(piezasLibres.id[y * w + x]!);
  }
  for (let y = 0; y < h; y++) {
    for (const x of [0, w - 1]) if (libre[y * w + x]) tocaBorde.add(piezasLibres.id[y * w + x]!);
  }
  let ojoMinimoMm: number | null = null;
  let separacionMinimaMm: number | null = null;
  for (const t of tramosDelgados(libre, dtLibre, w, h, HUECO_SANO_MM * pxMm, piezasLibres)) {
    const mm = t.anchoPx * s;
    if (mm >= HUECO_SANO_MM) continue;
    if (tocaBorde.has(t.pieza)) {
      if (mm < COSTURA_DE_CAPAS_MM) continue;
      separacionMinimaMm = Math.min(separacionMinimaMm ?? Infinity, r2(mm));
    } else ojoMinimoMm = Math.min(ojoMinimoMm ?? Infinity, r2(mm));
  }

  /* B4. */
  const filas = renglones(union, w, h, s);

  const reglas: VeredictoDeRegla[] = [];
  const noJuzga =
    "La foto es chica para juzgar este detalle a esta medida: pide el archivo original.";

  // B1
  const anchoMin = porColor.reduce<number | null>(
    (m, c) => (c.anchoMinimoMm == null ? m : Math.min(m ?? Infinity, c.anchoMinimoMm)),
    null,
  );
  {
    let sem: Semaforo = anchoMin == null ? "verde" : anchoMin < TRAZO_ROJO_MM ? "rojo" : "ambar";
    if (!juzgable && sem === "rojo") sem = "ambar";
    const cual = porColor.find((c) => c.anchoMinimoMm === anchoMin);
    reglas.push({
      regla: "B1-trazo",
      semaforo: sem,
      frase:
        anchoMin == null
          ? `Todas las líneas miden ${TRAZO_SANO_MM} mm o más: se bordan.`
          : `Hay una línea de ${anchoMin.toFixed(1)} mm (color ${cual?.hex ?? ""}); el bordado pide ${TRAZO_SANO_MM} mm${sem === "rojo" ? " y bajo 1 mm se pierde" : ""}.`,
      sugerencia: null,
      medida: anchoMin,
      juzgable,
      bloquea: false,
      fuente: "A&E Common Embroidery Stitch Matrix; Wilcom; Graphics Pro",
    });
    if (!juzgable && anchoMin != null) reglas[reglas.length - 1]!.frase += ` ${noJuzga}`;
  }

  // B2
  {
    const rojo =
      (ojoMinimoMm != null && ojoMinimoMm < OJO_ROJO_MM) ||
      (separacionMinimaMm != null && separacionMinimaMm < SEPARACION_ROJA_MM);
    const hay = ojoMinimoMm != null || separacionMinimaMm != null;
    let sem: Semaforo = !hay ? "verde" : rojo ? "rojo" : "ambar";
    if (!juzgable && sem === "rojo") sem = "ambar";
    const min = Math.min(ojoMinimoMm ?? Infinity, separacionMinimaMm ?? Infinity);
    reglas.push({
      regla: "B2-hueco",
      semaforo: sem,
      frase: !hay
        ? "Los huecos y los ojos de las letras miden 1 mm o más: no se cierran."
        : `${ojoMinimoMm != null ? `Un hueco interior mide ${ojoMinimoMm.toFixed(1)} mm` : `Dos partes quedan a ${separacionMinimaMm!.toFixed(1)} mm`}; con hilo bajo ${HUECO_SANO_MM} mm se cierra.${juzgable ? "" : ` ${noJuzga}`}`,
      sugerencia: null,
      medida: hay ? r2(min) : null,
      juzgable,
      bloquea: false,
      fuente: "Impressions Magazine, Preventing Embroidery Digitizing Disasters, parte 2",
    });
  }

  // B4
  const letra = LETRA_MM[hilo];
  const alturaMin = filas.length ? r2(filas[0]!.alturaMm) : null;
  {
    let sem: Semaforo =
      alturaMin == null
        ? "verde"
        : alturaMin < letra.rojo
          ? "rojo"
          : alturaMin < letra.sana
            ? "ambar"
            : "verde";
    if (!juzgable && sem === "rojo") sem = "ambar";
    reglas.push({
      regla: "B4-letra",
      semaforo: sem,
      frase:
        alturaMin == null
          ? "No se detectó texto."
          : `Parece texto de ${alturaMin.toFixed(1)} mm de alto; con hilo ${hilo} se lee desde ${letra.sana} mm.`,
      sugerencia:
        alturaMin != null && sem !== "verde"
          ? "Si no alcanza el tamaño, ese renglón puede bordarse aparte como texto."
          : null,
      medida: alturaMin,
      juzgable,
      bloquea: false,
      fuente: `Madeira UK, How to embroider small lettering (hilo ${hilo}); bordabilidad.json (4 mm)`,
    });
  }

  // B5
  const hilos = e.capas.length;
  {
    const sem: Semaforo = hilos > HILOS_BLOQUEAN ? "rojo" : hilos > HILOS_AVISO ? "ambar" : "verde";
    let sugerencia: string | null = null;
    if (hilos > HILOS_AVISO) {
      let par: [number, number, number] | null = null;
      for (let i = 0; i < hilos; i++)
        for (let j = i + 1; j < hilos; j++) {
          const a = e.capas[i]!.rgb;
          const b = e.capas[j]!.rgb;
          if (!a || !b) continue;
          const d = deltaE2000(a, b);
          if (!par || d < par[2]) par = [i, j, d];
        }
      if (par)
        sugerencia = `Los tonos ${e.capas[par[0]]!.hex} y ${e.capas[par[1]]!.hex} son los más parecidos (ΔE00 ${par[2].toFixed(1)}): se pueden juntar en un hilo.`;
    }
    reglas.push({
      regla: "B5-hilos",
      semaforo: sem,
      frase:
        sem === "rojo"
          ? `Lleva ${hilos} hilos y el sistema acepta hasta ${HILOS_BLOQUEAN}.`
          : sem === "ambar"
            ? `Lleva ${hilos} hilos; más de ${HILOS_AVISO} encarece y alarga el bordado.`
            : `Lleva ${hilos} hilo(s).`,
      sugerencia,
      medida: hilos,
      juzgable: true,
      bloquea: sem === "rojo",
      fuente:
        sem === "rojo"
          ? "ERP, AccionesLogotipos.cs:46 (MAX_HILOS = 12)"
          : "bordabilidad.json (8 colores, externo); ERP AccionesLogotipos.cs:46",
    });
  }

  // B6
  if (e.fraccionNoPlana != null) {
    const f = e.fraccionNoPlana;
    const sem: Semaforo = f > FRACCION_FOTO ? "rojo" : f > FRACCION_DEGRADADO ? "ambar" : "verde";
    reglas.push({
      regla: "B6-degradado",
      semaforo: sem,
      frase:
        sem === "rojo"
          ? "Parece una foto (tono continuo): se borda mal."
          : sem === "ambar"
            ? `Tiene degradado: se bordará en ${hilos} franja(s) de hilo, sin transición suave.`
            : "Colores planos.",
      sugerencia: sem === "rojo" ? "Conviene impreso, o un arte plano del logotipo." : null,
      medida: r2(f),
      juzgable: true,
      bloquea: false,
      fuente: "Wilcom, Image preparation; umbrales PROPUESTA sin calibrar (informe 03 §4.6)",
    });
  }

  // B7
  if (e.pxPorMmOriginal != null) {
    const p = e.pxPorMmOriginal;
    const sem: Semaforo =
      p < PX_POR_MM_JUZGABLE ? "rojo" : p < PX_POR_MM_300_DPI ? "ambar" : "verde";
    reglas.push({
      regla: "B7-resolucion",
      semaforo: sem,
      frase:
        sem === "verde"
          ? `La imagen alcanza (${p.toFixed(1)} px/mm, 300 dpi o más).`
          : `La imagen trae ${p.toFixed(1)} px/mm a esta medida; el bordado pide ${PX_POR_MM_300_DPI.toFixed(1)} (300 dpi).`,
      sugerencia: sem === "verde" ? null : "Pide el archivo original del logotipo.",
      medida: r2(p),
      juzgable: true,
      bloquea: false,
      fuente: "300 dpi de digitalizadores; 4 px/mm PROPUESTA (informe 03 §4.7)",
    });
  }

  // B8 (informativo)
  {
    const maxAncho = Math.max(0, ...porColor.map((c) => c.anchoMaximoMm));
    reglas.push({
      regla: "B8-satin-ancho",
      semaforo: "verde",
      frase:
        maxAncho > SATIN_MAXIMO_MM
          ? `Las partes de más de ${SATIN_MAXIMO_MM} mm irán en relleno, no en satín.`
          : "Ninguna parte pide relleno especial.",
      sugerencia: null,
      medida: r2(maxAncho),
      juzgable: true,
      bloquea: false,
      fuente: "Wilcom, Mastering basic stitch types: satin and tatami",
    });
  }

  /* Tamaño mínimo: todas las medidas de B1/B2/B4 crecen en proporción al
   * logotipo (es un vector), así que el factor es el mayor cociente
   * umbral / medida entre las reglas que fallan. */
  const factores = (cual: "rojo" | "verde"): number => {
    let f = 1;
    if (anchoMin != null)
      f = Math.max(f, (cual === "rojo" ? TRAZO_ROJO_MM : TRAZO_SANO_MM) / anchoMin);
    if (ojoMinimoMm != null)
      f = Math.max(f, (cual === "rojo" ? OJO_ROJO_MM : HUECO_SANO_MM) / ojoMinimoMm);
    if (separacionMinimaMm != null)
      f = Math.max(f, (cual === "rojo" ? SEPARACION_ROJA_MM : HUECO_SANO_MM) / separacionMinimaMm);
    if (alturaMin != null) f = Math.max(f, (cual === "rojo" ? letra.rojo : letra.sana) / alturaMin);
    return f;
  };
  const fR = factores("rojo");
  const fV = factores("verde");
  const sube = (mm: number) => Math.ceil(mm - 1e-9);
  const tope = e.topeMm ?? null;
  const cabe = (f: number) =>
    tope == null
      ? null
      : sube(anchoMm * f) <= tope.anchoMm + 0.5 && sube(altoMm * f) <= tope.altoMm + 0.5;
  const tamanoMinimo: TamanoMinimo = {
    factorSinRojo: r2(fR),
    factorTodoVerde: r2(fV),
    anchoSinRojoMm: sube(anchoMm * fR),
    altoSinRojoMm: sube(altoMm * fR),
    anchoTodoVerdeMm: sube(anchoMm * fV),
    altoTodoVerdeMm: sube(altoMm * fV),
    cabeSinRojo: cabe(fR),
    cabeTodoVerde: cabe(fV),
    topeMm: tope,
  };
  const sugerenciaDeTamano = ((): string | null => {
    if (fV <= 1.0001) return null;
    const meta = tamanoMinimo.cabeTodoVerde !== false ? fV : fR;
    const anchoMeta = sube(anchoMm * meta);
    const cabeMeta = meta === fV ? tamanoMinimo.cabeTodoVerde : tamanoMinimo.cabeSinRojo;
    if (cabeMeta === false)
      return `Para bordarse tendría que medir ${cm(anchoMeta)} cm de ancho y la posición admite ${cm(tope!.anchoMm)} cm: simplifica ese detalle o elige una posición más grande.`;
    return `Agrándalo a ${cm(anchoMeta)} cm de ancho${cabeMeta ? " (cabe en la posición)" : ""}.`;
  })();
  for (const r of reglas)
    if (
      (r.regla === "B1-trazo" || r.regla === "B2-hueco" || r.regla === "B4-letra") &&
      r.semaforo !== "verde"
    )
      r.sugerencia = [sugerenciaDeTamano, r.sugerencia].filter(Boolean).join(" ") || null;

  return {
    semaforo: reglas.reduce<Semaforo>((a, r) => peor(a, r.semaforo), "verde"),
    bloquea: reglas.some((r) => r.bloquea),
    reglas,
    medidas: {
      anchoMm: r2(anchoMm),
      altoMm: r2(altoMm),
      porColor,
      ojoMinimoMm,
      separacionMinimaMm,
      renglones: filas.map((f) => ({ ...f, alturaMm: r2(f.alturaMm), yMm: r2(f.yMm - y0 * s) })),
      hilos,
      pxPorMmOriginal: e.pxPorMmOriginal == null ? null : r2(e.pxPorMmOriginal),
      fraccionNoPlana: e.fraccionNoPlana ?? null,
    },
    tamanoMinimo,
    hilo,
    estadoDeUmbrales: ESTADO_DE_LOS_UMBRALES,
    ms: Date.now() - t0,
  };
}

/* ── 7. Del trazo a la rejilla de medida ─────────────────────────────────── */

/** Rasteriza las capas del trazo (coordenadas de la imagen de entrada) con
 *  `pxPorPxEntrada` y un margen. Par-impar por capa; una capa posterior pinta
 *  encima de la anterior, como en el SVG. */
export function rasterizarTrazo(
  trazo: Pick<Trazo, "capas">,
  caja: { x: number; y: number; ancho: number; alto: number },
  pxPorPxEntrada: number,
  margenPx: number,
): { etiquetas: Uint8Array; ancho: number; alto: number } {
  const k = pxPorPxEntrada;
  const ancho = Math.max(1, Math.ceil(caja.ancho * k) + 2 * margenPx);
  const alto = Math.max(1, Math.ceil(caja.alto * k) + 2 * margenPx);
  const etiquetas = new Uint8Array(ancho * alto);
  trazo.capas.forEach((capa, idx) => {
    const aristas: [number, number, number, number][] = [];
    for (const c of capa.contornos) {
      const p = c.puntos;
      for (let i = 0; i < p.length; i++) {
        const a = p[i]!;
        const b = p[(i + 1) % p.length]!;
        aristas.push([
          (a.x - caja.x) * k + margenPx,
          (a.y - caja.y) * k + margenPx,
          (b.x - caja.x) * k + margenPx,
          (b.y - caja.y) * k + margenPx,
        ]);
      }
    }
    const xs: number[] = [];
    for (let y = 0; y < alto; y++) {
      const yc = y + 0.5;
      xs.length = 0;
      for (const [ax, ay, bx, by] of aristas) {
        if (ay <= yc === by <= yc) continue;
        xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const desde = Math.max(0, Math.ceil(xs[i]! - 0.5));
        const hasta = Math.min(ancho - 1, Math.ceil(xs[i + 1]! - 0.5) - 1);
        for (let x = desde; x <= hasta; x++) etiquetas[y * ancho + x] = idx + 1;
      }
    }
  });
  return { etiquetas, ancho, alto };
}

/** B6 sobre la foto original: fracción de píxeles INTERIORES de cada capa
 *  (sin orillas, que son antialias) cuyo color se aleja más de
 *  `DELTA_E_NO_PLANO` del color de su capa. */
export function fraccionNoPlana(trazo: Pick<Trazo, "capas">, original: ImagenRgba): number | null {
  const { width: w, height: h, data } = original;
  const { etiquetas } = rasterizarTrazo(trazo, { x: 0, y: 0, ancho: w, alto: h }, 1, 0);
  const paso = Math.max(1, Math.floor(Math.sqrt((w * h) / 60000)));
  let total = 0;
  let lejos = 0;
  for (let y = 1; y < h - 1; y += paso)
    for (let x = 1; x < w - 1; x += paso) {
      const i = y * w + x;
      const l = etiquetas[i]!;
      if (!l) continue;
      if (
        etiquetas[i - 1] !== l ||
        etiquetas[i + 1] !== l ||
        etiquetas[i - w] !== l ||
        etiquetas[i + w] !== l
      )
        continue;
      if (data[i * 4 + 3]! < 128) continue;
      const capa = trazo.capas[l - 1]!;
      total++;
      if (
        deltaE2000({ r: data[i * 4]!, g: data[i * 4 + 1]!, b: data[i * 4 + 2]! }, capa.rgb) >
        DELTA_E_NO_PLANO
      )
        lejos++;
    }
  return total === 0 ? null : lejos / total;
}

export type OpcionesDeBordabilidad = {
  hilo?: PesoDeHilo;
  /** La imagen de la que salió el trazo, para B6. */
  original?: ImagenRgba;
  /** Medida en la que se va a bordar si no es la del encaje (p. ej. el tamaño
   *  que eligió el cliente); por omisión, la del encaje. */
  anchoMm?: number;
};

/** El chequeo completo a partir del trazo limpio y su encaje en la posición. */
export function bordabilidadDelTrazo(
  trazo: Pick<Trazo, "capas">,
  encaje: Pick<Encaje, "escalaMmPorPx" | "cajaPx" | "lienzo" | "anchoMm">,
  opciones: OpcionesDeBordabilidad = {},
): ResultadoDeBordabilidad {
  const escala = opciones.anchoMm
    ? (encaje.escalaMmPorPx * opciones.anchoMm) / encaje.anchoMm
    : encaje.escalaMmPorPx;
  const largoMm = Math.max(encaje.cajaPx.ancho, encaje.cajaPx.alto) * escala;
  const pxPorMm = Math.min(PX_POR_MM_DE_MEDIDA, LADO_MAXIMO_DE_MEDIDA / Math.max(largoMm, 1e-6));
  const margen = Math.ceil(HUECO_SANO_MM * pxPorMm) + 2;
  const r = rasterizarTrazo(trazo, encaje.cajaPx, escala * pxPorMm, margen);
  const l = encaje.lienzo;
  return revisarBordabilidad({
    ancho: r.ancho,
    alto: r.alto,
    etiquetas: r.etiquetas,
    capas: trazo.capas.map((c) => ({ hex: c.hex, rgb: c.rgb })),
    mmPorPx: 1 / pxPorMm,
    pxPorMmOriginal: 1 / escala,
    topeMm:
      l.maxAnchoMm != null && l.maxAltoMm != null
        ? { anchoMm: l.maxAnchoMm, altoMm: l.maxAltoMm }
        : null,
    ...(opciones.hilo ? { hilo: opciones.hilo } : {}),
    fraccionNoPlana: opciones.original ? fraccionNoPlana(trazo, opciones.original) : null,
  });
}
