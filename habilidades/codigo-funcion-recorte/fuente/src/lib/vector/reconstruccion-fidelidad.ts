/* LA COMPUERTA DE LA RECONSTRUCCIÓN · ¿es el MISMO logotipo, o uno parecido?
 *
 * Cuando la foto del cliente no alcanza (`volver-a-tomar`), el sistema le pide
 * a un modelo de imagen una versión limpia del mismo logotipo
 * (`src/server/logotipos/reconstruir.ts`). Un modelo generativo puede
 * devolver algo BONITO Y DISTINTO: otra tipografía, una letra cambiada, un
 * escudo «mejorado». Eso es inventar arte, y un arte inventado que se borda en
 * 200 filipinas es el peor error posible de esta plataforma. Esta compuerta es
 * la que decide si lo que regresó se le puede ENSEÑAR al cliente; nunca decide
 * sola usarlo (eso es «Usar este», del cliente).
 *
 * MÓDULO PURO: dos `ImagenRgba` entran, un veredicto con sus números sale.
 * Sin canvas, sin red; corre igual en el navegador y en el eval.
 *
 * QUÉ COMPARA, contra el mejor recorte que dejó el pre-análisis de la foto:
 *
 *  1. PROPORCIÓN de la caja de la tinta (ancho/alto). Un logotipo reconstruido
 *     no cambia de forma general.
 *  2. SILUETA: la máscara de tinta de cada imagen (distancia al color del
 *     fondo + umbral de Otsu), ceñida a su caja y llevada a una rejilla común,
 *     con una búsqueda chica de desplazamiento y escala. IoU.
 *  3. BORDES: correlación de Pearson de los mapas de Sobel, en la mejor
 *     alineación de la silueta. Distingue dos manchas del mismo tamaño con
 *     distinto dibujo adentro (letras distintas en el mismo óvalo).
 *  4. PALETA: los colores dominantes de la tinta, emparejados por CIEDE2000
 *     (`deltaE2000` de `hilos-mapa.ts`, la misma medida que asigna hilos).
 *
 * LOS UMBRALES ESTÁN PENDIENTES DE CALIBRACIÓN CON FOTOS REALES. Los de abajo
 * salen de `evals/datos/reglas-reconstruccion-ia.ts` —el banco sintético de
 * fotos malas contra logotipos reales del blob—, no de reconstrucciones reales
 * de un modelo: todavía no hay ninguna medida. Van del lado conservador: en la
 * duda, «Necesitamos otra foto» (que es lo que ya pasaba), nunca un arte
 * ajeno. */

import { deltaE2000 } from "@/lib/hilos-mapa";
import type { ImagenRgba } from "@/lib/vector/ajuste-al-contorno";

/** Lado de la vista reducida donde se mide todo. 128 px basta para la
 *  silueta de un logotipo y deja la compuerta en milisegundos. */
export const LADO_DE_MEDIDA = 128;
/** Rejilla común donde se comparan las siluetas ya ceñidas a su caja. */
const REJILLA = 64;

export const UMBRALES_DE_RECONSTRUCCION = {
  /** Proporción: el cociente menor/mayor de las dos proporciones. 0.80 deja
   *  pasar la perspectiva leve de una foto de mostrador (±10° de guiñada
   *  achican ~2 %) y el margen que el recorte del pre-análisis no quitó, y
   *  rechaza un logotipo que pasó de horizontal a cuadrado. */
  proporcionMinima: 0.8,
  /** IoU de la silueta alineada. Medido el 2026-09-28 en el banco (20 fotos
   *  sintéticas × 2 logotipos, más 60 logotipos reales del blob): el mismo
   *  logotipo con recorte útil queda en 0.70–0.99 (con la dilatación de 1
   *  celda); entre logotipos distintos el máximo fue 0.88. La silueta SOLA no separa (dos escudos redondos se
   *  parecen): por eso va junto con los bordes. PENDIENTE DE CALIBRAR con
   *  reconstrucciones reales. */
  iouMinimo: 0.62,
  /** Correlación de bordes. Mismo banco: el mismo logotipo aceptado quedó en
   *  0.82–0.97; los pares distintos con la silueta más parecida, en 0.10–0.56.
   *  0.60 deja margen de los dos lados. Con la dilatación, 0 de 1 980 pares de
   *  logotipos reales distintos pasaron la compuerta completa. PENDIENTE DE CALIBRAR. */
  bordesMinimo: 0.6,
  /** Distancia media de paleta en ΔE2000. 25 es holgado a propósito: la foto
   *  mala tiene la luz y el balance de blancos corridos, y el recorte del
   *  pre-análisis no corrige color. Frena un cambio de color franco (azul por
   *  rojo), no un matiz. PENDIENTE DE CALIBRAR. */
  paletaMaximaDeltaE: 25,
  /** Menos tinta que esto (fracción de la vista) no es un logotipo que medir. */
  tintaMinima: 0.004,
} as const;

export type FidelidadDeReconstruccion = {
  veredicto: "acepta" | "rechaza";
  /** Cociente menor/mayor de las proporciones, 0..1 (1 = idénticas). */
  proporcion: number;
  /** IoU de la silueta en la mejor alineación, 0..1. */
  iou: number;
  /** Correlación de bordes en esa alineación, −1..1. `null` si no hubo bordes. */
  bordes: number | null;
  /** ΔE2000 medio entre paletas. `null` si alguna no tuvo tinta. */
  paletaDeltaE: number | null;
  /** Por qué se rechazó, en palabras de bitácora. Vacío si aceptó. */
  motivos: string[];
  /** Siempre declarado: los umbrales aún no se calibran con fotos reales. */
  calibracion: "pendiente";
};

/* ── La vista reducida ─────────────────────────────────────────────────── */

type Vista = { rgb: Float32Array; w: number; h: number };

/** Reduce con promedio por bloque y compone el alfa sobre blanco: lo
 *  transparente es fondo, igual que el blanco puro que pide el prompt. */
function reducir(img: ImagenRgba, lado = LADO_DE_MEDIDA): Vista {
  const escala = Math.min(1, lado / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * escala));
  const h = Math.max(1, Math.round(img.height * escala));
  const rgb = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * img.height) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * img.height) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * img.width) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * img.width) / w));
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          const o = (yy * img.width + xx) * 4;
          const a = img.data[o + 3]! / 255;
          r += img.data[o]! * a + 255 * (1 - a);
          g += img.data[o + 1]! * a + 255 * (1 - a);
          b += img.data[o + 2]! * a + 255 * (1 - a);
          n++;
        }
      const i = (y * w + x) * 3;
      rgb[i] = r / n;
      rgb[i + 1] = g / n;
      rgb[i + 2] = b / n;
    }
  }
  return { rgb, w, h };
}

const mediana = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
};

/** Otsu sobre un histograma de 256 cubetas. */
function otsu(valores: Float32Array, maximo: number): number {
  const hist = new Array<number>(256).fill(0);
  for (const v of valores) hist[Math.min(255, Math.floor((v / maximo) * 255))]!++;
  const total = valores.length;
  let suma = 0;
  for (let i = 0; i < 256; i++) suma += i * hist[i]!;
  let sB = 0;
  let wB = 0;
  let mejor = 0;
  let umbral = 0;
  for (let i = 0; i < 256; i++) {
    wB += hist[i]!;
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sB += i * hist[i]!;
    const mB = sB / wB;
    const mF = (suma - sB) / wF;
    const entre = wB * wF * (mB - mF) ** 2;
    if (entre > mejor) {
      mejor = entre;
      umbral = i;
    }
  }
  return ((umbral + 0.5) / 255) * maximo;
}

type Tinta = {
  mascara: Uint8Array;
  caja: { x: number; y: number; w: number; h: number };
  cuanta: number;
  vista: Vista;
};

/** La tinta: lo que se aparta del color del fondo (la mediana del borde). */
function tintaDe(v: Vista): Tinta {
  const { rgb, w, h } = v;
  const borde: [number[], number[], number[]] = [[], [], []];
  const tomar = (x: number, y: number) => {
    const i = (y * w + x) * 3;
    borde[0].push(rgb[i]!);
    borde[1].push(rgb[i + 1]!);
    borde[2].push(rgb[i + 2]!);
  };
  for (let x = 0; x < w; x++) {
    tomar(x, 0);
    tomar(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tomar(0, y);
    tomar(w - 1, y);
  }
  const fondo = borde.map(mediana) as [number, number, number];
  const dist = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const i = p * 3;
    dist[p] = Math.hypot(rgb[i]! - fondo[0], rgb[i + 1]! - fondo[1], rgb[i + 2]! - fondo[2]);
  }
  /* El umbral nunca baja de 24: sin él, el ruido de una foto lisa (o el
   * antialias de un PNG limpio) sería «tinta». */
  const t = Math.max(24, otsu(dist, 442));
  const mascara = new Uint8Array(w * h);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let p = 0; p < w * h; p++)
    if (dist[p]! > t) {
      mascara[p] = 1;
      xs.push(p % w);
      ys.push(Math.floor(p / w));
    }
  /* Caja robusta (percentiles 1–99): una mota suelta en la esquina de la foto
   * no estira la caja del logotipo. */
  const pct = (v: number[], q: number) => {
    const s = [...v].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))] ?? 0;
  };
  const caja = xs.length
    ? (() => {
        const x0 = pct(xs, 0.01);
        const x1 = pct(xs, 0.99);
        const y0 = pct(ys, 0.01);
        const y1 = pct(ys, 0.99);
        return { x: x0, y: y0, w: Math.max(1, x1 - x0 + 1), h: Math.max(1, y1 - y0 + 1) };
      })()
    : { x: 0, y: 0, w, h };
  return { mascara, caja, cuanta: xs.length, vista: v };
}

/** La caja de la tinta llevada a la rejilla común: máscara y gris. */
function aLaRejilla(t: Tinta): { m: Float32Array; gris: Float32Array } {
  const { caja, mascara, vista } = t;
  const m = new Float32Array(REJILLA * REJILLA);
  const gris = new Float32Array(REJILLA * REJILLA);
  for (let y = 0; y < REJILLA; y++)
    for (let x = 0; x < REJILLA; x++) {
      const sx = Math.min(vista.w - 1, caja.x + Math.floor(((x + 0.5) * caja.w) / REJILLA));
      const sy = Math.min(vista.h - 1, caja.y + Math.floor(((y + 0.5) * caja.h) / REJILLA));
      const p = sy * vista.w + sx;
      m[y * REJILLA + x] = mascara[p]!;
      const i = p * 3;
      gris[y * REJILLA + x] =
        0.299 * vista.rgb[i]! + 0.587 * vista.rgb[i + 1]! + 0.114 * vista.rgb[i + 2]!;
    }
  return { m, gris };
}

function sobel(g: Float32Array): Float32Array {
  const n = REJILLA;
  const out = new Float32Array(n * n);
  const at = (x: number, y: number) =>
    g[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))]!;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const gx =
        at(x + 1, y - 1) +
        2 * at(x + 1, y) +
        at(x + 1, y + 1) -
        at(x - 1, y - 1) -
        2 * at(x - 1, y) -
        at(x - 1, y + 1);
      const gy =
        at(x - 1, y + 1) +
        2 * at(x, y + 1) +
        at(x + 1, y + 1) -
        at(x - 1, y - 1) -
        2 * at(x, y - 1) -
        at(x + 1, y - 1);
      out[y * n + x] = Math.hypot(gx, gy);
    }
  /* Un desenfoque 3×3: la foto mala tiene los bordes corridos un píxel. */
  const suave = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let s = 0;
      let c = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const yy = y + dy;
          const xx = x + dx;
          if (yy < 0 || xx < 0 || yy >= n || xx >= n) continue;
          s += out[yy * n + xx]!;
          c++;
        }
      suave[y * n + x] = s / c;
    }
  return suave;
}

/** Muestra `a` desplazada y escalada desde el centro de la rejilla. */
function transformar(a: Float32Array, dx: number, dy: number, s: number): Float32Array {
  const n = REJILLA;
  const out = new Float32Array(n * n);
  const c = (n - 1) / 2;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const sx = Math.round((x - c - dx) / s + c);
      const sy = Math.round((y - c - dy) / s + c);
      out[y * n + x] = sx < 0 || sy < 0 || sx >= n || sy >= n ? 0 : a[sy * n + sx]!;
    }
  return out;
}

/** Dilatación de 1 celda (vecindad 3×3). Un logotipo de letras delgadas
 *  llevado a la rejilla deja trazos de 1–2 celdas, y medio píxel de corrimiento
 *  entre la foto y la reconstrucción tumbaba el IoU del MISMO logotipo a 0.46
 *  (medido con `public/logo-unitam.png`). Dilatar las dos por igual mide la
 *  silueta, no el grosor del trazo. */
function dilatar(a: Float32Array): Float32Array {
  const n = REJILLA;
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let v = 0;
      for (let dy = -1; dy <= 1 && !v; dy++)
        for (let dx = -1; dx <= 1 && !v; dx++) {
          const yy = y + dy;
          const xx = x + dx;
          if (yy >= 0 && xx >= 0 && yy < n && xx < n && a[yy * n + xx]! > 0.5) v = 1;
        }
      out[y * n + x] = v;
    }
  return out;
}

function iouDe(a: Float32Array, b: Float32Array): number {
  let i = 0;
  let u = 0;
  for (let k = 0; k < a.length; k++) {
    const x = a[k]! > 0.5;
    const y = b[k]! > 0.5;
    if (x && y) i++;
    if (x || y) u++;
  }
  return u ? i / u : 0;
}

function pearson(a: Float32Array, b: Float32Array): number | null {
  let ma = 0;
  let mb = 0;
  for (let k = 0; k < a.length; k++) {
    ma += a[k]!;
    mb += b[k]!;
  }
  ma /= a.length;
  mb /= b.length;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let k = 0; k < a.length; k++) {
    const x = a[k]! - ma;
    const y = b[k]! - mb;
    num += x * y;
    da += x * x;
    db += y * y;
  }
  return da > 0 && db > 0 ? num / Math.sqrt(da * db) : null;
}

type ColorPesado = { r: number; g: number; b: number; peso: number };

/** Hasta 4 colores dominantes de la tinta (cubetas de 32 niveles por canal). */
function paletaDe(t: Tinta): ColorPesado[] {
  const cubetas = new Map<number, { r: number; g: number; b: number; n: number }>();
  const { rgb } = t.vista;
  for (let p = 0; p < t.mascara.length; p++) {
    if (!t.mascara[p]) continue;
    const i = p * 3;
    const r = rgb[i]!;
    const g = rgb[i + 1]!;
    const b = rgb[i + 2]!;
    const k = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const c = cubetas.get(k) ?? { r: 0, g: 0, b: 0, n: 0 };
    c.r += r;
    c.g += g;
    c.b += b;
    c.n++;
    cubetas.set(k, c);
  }
  const top = [...cubetas.values()].sort((a, b) => b.n - a.n).slice(0, 4);
  const total = top.reduce((s, c) => s + c.n, 0);
  return top.map((c) => ({ r: c.r / c.n, g: c.g / c.n, b: c.b / c.n, peso: c.n / total }));
}

/** Cada color de la reconstrucción contra el más cercano del original, y al
 *  revés; la media pesada de las dos direcciones. Simétrica a propósito: un
 *  color que la reconstrucción agregó cuenta igual que uno que perdió. */
function distanciaDePaletas(a: ColorPesado[], b: ColorPesado[]): number | null {
  if (!a.length || !b.length) return null;
  const rgb = (c: ColorPesado) => ({ r: c.r, g: c.g, b: c.b });
  const ida = (x: ColorPesado[], y: ColorPesado[]) =>
    x.reduce((s, c) => s + c.peso * Math.min(...y.map((d) => deltaE2000(rgb(c), rgb(d)))), 0);
  return (ida(a, b) + ida(b, a)) / 2;
}

/** La compuerta. `original` es el mejor recorte de la foto del cliente (el
 *  `recorte` del pipeline aunque haya salido `volver-a-tomar`); `reconstruida`,
 *  lo que devolvió el modelo. */
export function medirReconstruccion(
  original: ImagenRgba,
  reconstruida: ImagenRgba,
): FidelidadDeReconstruccion {
  const U = UMBRALES_DE_RECONSTRUCCION;
  const to = tintaDe(reducir(original));
  const tr = tintaDe(reducir(reconstruida));
  const motivos: string[] = [];

  const hayTinta = (t: Tinta) => t.cuanta / t.mascara.length >= U.tintaMinima;
  if (!hayTinta(to) || !hayTinta(tr)) {
    return {
      veredicto: "rechaza",
      proporcion: 0,
      iou: 0,
      bordes: null,
      paletaDeltaE: null,
      motivos: [
        !hayTinta(tr)
          ? "La reconstrucción no trae logotipo que medir."
          : "La foto original no deja ver tinta que comparar.",
      ],
      calibracion: "pendiente",
    };
  }

  const pa = to.caja.w / to.caja.h;
  const pb = tr.caja.w / tr.caja.h;
  const proporcion = Math.min(pa, pb) / Math.max(pa, pb);

  const ro = aLaRejilla(to);
  const rr = aLaRejilla(tr);
  const bo = sobel(ro.gris);
  const br = sobel(rr.gris);
  let iou = 0;
  let mejor = { dx: 0, dy: 0, s: 1 };
  const mo = dilatar(ro.m);
  for (const s of [0.9, 0.95, 1, 1.05, 1.1])
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const v = iouDe(mo, dilatar(transformar(rr.m, dx, dy, s)));
        if (v > iou) {
          iou = v;
          mejor = { dx, dy, s };
        }
      }
  const bordes = pearson(bo, transformar(br, mejor.dx, mejor.dy, mejor.s));
  const paletaDeltaE = distanciaDePaletas(paletaDe(to), paletaDe(tr));

  if (proporcion < U.proporcionMinima)
    motivos.push(`La proporción cambió (${proporcion.toFixed(2)} < ${U.proporcionMinima}).`);
  if (iou < U.iouMinimo)
    motivos.push(`La silueta no coincide (IoU ${iou.toFixed(2)} < ${U.iouMinimo}).`);
  if (bordes != null && bordes < U.bordesMinimo)
    motivos.push(`El dibujo no coincide (bordes ${bordes.toFixed(2)} < ${U.bordesMinimo}).`);
  if (paletaDeltaE != null && paletaDeltaE > U.paletaMaximaDeltaE)
    motivos.push(
      `Los colores cambiaron (ΔE2000 ${paletaDeltaE.toFixed(1)} > ${U.paletaMaximaDeltaE}).`,
    );

  return {
    veredicto: motivos.length ? "rechaza" : "acepta",
    proporcion,
    iou,
    bordes,
    paletaDeltaE,
    motivos,
    calibracion: "pendiente",
  };
}
