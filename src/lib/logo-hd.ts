import { useEffect, useState } from "react";

import {
  MAX_LARGO_BASE64_DE_RECORTE,
  MENSAJE_IA,
  MENSAJE_RAPIDA,
  type EntradaDeLogotipoHD,
  type RespuestaDeLogotipoHD,
} from "@/server/logotipos/hd-contrato";

/* LA VÍA HD DEL LOGOTIPO, DEL LADO DE LA PANTALLA (Diego, 2026-10-07).
 *
 * Diseño recibe SIEMPRE la mejor calidad y resolución. Tras «Marca tu
 * logotipo» el pipeline de siempre corre sobre el recorte y, EN PARALELO, esta
 * cascada sube ese mismo recorte a HD:
 *   (a) servidor `procesarLogotipoHD` (Replicate ×4 + fondo);
 *   (b) si responde `delegar-local` y la tablet tiene WebGPU, el modelo
 *       abierto en el navegador (`mejorarLogotipoLocal`);
 *   (c) sin WebGPU, o si la local falla: `procesarLogotipoHD` con
 *       `forzarServidor` (sharp lanczos3, «versión rápida»).
 * Sin WebGPU NUNCA se corre el modelo local pesado en CPU: sobrecalienta la
 * tablet. Nada de esto bloquea: el resultado del pipeline se enseña en cuanto
 * está; la HD llega después.
 *
 * LA COMPUERTA decide si la HD pasa a ser «Así lo dejamos»: blanco interno
 * eliminado ≤ 2 % del logotipo y silueta HD (alfa reducida al tamaño de la
 * máscara del pipeline) con IoU ≥ 0.90. Si no pasa, el recorte del pipeline
 * se queda y la HD se ofrece aparte como «Versión HD (revisar)». La elección
 * (circulito) y `arteAlNtDe` siguen siendo la única fuente: la HD sólo cambia
 * QUÉ PNG es «Así lo dejamos».
 *
 * Depurar: `window.__logoHd` guarda la última corrida (pasos, compuerta). */

export const UMBRAL_BLANCO_INTERNO = 0.02;
export const UMBRAL_IOU = 0.9;
/** Lado mayor al que se reduce un recorte que no cabe en el cuerpo. */
export const LADO_REDUCIDO = 2048;
export const MENSAJE_HD_IA = MENSAJE_IA;
export const MENSAJE_HD_RAPIDA = MENSAJE_RAPIDA;
export { ETIQUETA_REVISAR } from "@/server/logotipos/hd-contrato";
import { MENSAJE_HD_NO_DISPONIBLE } from "./logo-hd-mensajes";
export { MENSAJE_HD_NO_DISPONIBLE };

export type ProveedorHD = "replicate" | "webgpu" | "wasm" | "sharp";
export type TipoProcesamientoHD = "ia_premium" | "version_rapida_sin_ia";

export type ResultadoCascadaHD =
  | {
      ok: true;
      /** dataURL PNG (o URL de Blob privado si el servidor la entregó así). */
      png: string;
      entrega: "data-url" | "blob-privado";
      ancho: number;
      alto: number;
      proveedor: ProveedorHD;
      tipoProcesamiento: TipoProcesamientoHD;
      /** ms por paso, en orden. */
      pasos: { paso: string; ms: number }[];
      /** Píxeles de blanco interno que la IA borró (null si no aplica). */
      blancoEliminado: number | null;
      /** Rastro de la cascada: «servidor:delegar-local», «local:fallo»… */
      rastro: string[];
    }
  | { ok: false; motivo: string; rastro: string[] };

export type DepsCascadaHD = {
  servidor: (e: EntradaDeLogotipoHD) => Promise<RespuestaDeLogotipoHD>;
  hayWebGPU: () => Promise<boolean>;
  local: (
    recorte: string,
    onProgreso: (p: { paso: string; avance: number }) => void,
  ) => Promise<
    | {
        ok: true;
        png: string;
        ancho: number;
        alto: number;
        pasos: { paso: string; ms: number }[];
        blancoEliminado: number | null;
        proveedor: "webgpu" | "wasm";
      }
    | { ok: false; motivo: string }
  >;
  /** Reduce un dataURL a ≤ `lado` px de lado mayor. */
  reducir: (dataUrl: string, lado: number) => Promise<string>;
  onEstado?: (e: EstadoHD) => void;
};

export type EstadoHD =
  | { fase: "inactiva" }
  | { fase: "corriendo"; mensaje: string; paso?: string; avance?: number }
  | { fase: "lista"; resultado: Extract<ResultadoCascadaHD, { ok: true }>; mensaje: string }
  | { fase: "fallo"; motivo: string };

const desdeServidor = (
  r: Extract<RespuestaDeLogotipoHD, { estado: "listo" }>,
  rastro: string[],
): ResultadoCascadaHD => ({
  ok: true,
  png: r.imagen.png,
  entrega: r.imagen.entrega,
  ancho: r.imagen.ancho,
  alto: r.imagen.alto,
  proveedor: r.tipoProcesamiento === "ia_premium" ? "replicate" : "sharp",
  tipoProcesamiento: r.tipoProcesamiento,
  pasos: r.pasos.map((p) => ({ paso: p.paso, ms: p.ms })),
  blancoEliminado: r.blancoInterno ? r.blancoInterno.pxEliminados : null,
  rastro,
});

/** La cascada (a)→(b)→(c). Pura: todo lo de afuera entra por `deps`. */
/** Segundos que pide esperar un «DEMASIADAS_PETICIONES» del servidor (≤ 60),
 *  o `null` si el fallo es otro. Pura. */
export function esperaPorSaturacion(motivo: string): number | null {
  if (!/DEMASIADAS_PETICIONES/.test(motivo)) return null;
  const n = Number(/Espera (\d+) s/.exec(motivo)?.[1] ?? 30);
  return Math.min(60, Math.max(1, n));
}

export async function correrCascadaHD(
  recorte: string,
  deps: DepsCascadaHD,
  /** El ARTE LIMPIO del pipeline (PNG con alfa, «Así lo dejamos» original):
   *  es lo que escala la versión rápida. Sin él, la versión rápida no corre
   *  (escalar el recorte con fondo daba una HD opaca que no es el arte). */
  limpio: string | null = null,
): Promise<ResultadoCascadaHD> {
  const rastro: string[] = [];
  const avisar = deps.onEstado ?? (() => {});
  /* v2 (2026-10-07): la HD parte del ARTE LIMPIO (RGBA enderezado y sin
   * fondo), NUNCA del recorte crudo: el recorte salía girado respecto al
   * arte, cubría otra área y rembg metía halos. `recorte` queda en la firma
   * sólo para la llamada; ya no viaja. */
  void recorte;
  if (!limpio) {
    rastro.push("sin-arte-limpio");
    return { ok: false, motivo: "Sin arte limpio del pipeline: la HD parte de él.", rastro };
  }
  avisar({ fase: "corriendo", mensaje: MENSAJE_HD_IA });
  let imagenBase64 = limpio;
  if (imagenBase64.length > MAX_LARGO_BASE64_DE_RECORTE) {
    imagenBase64 = await deps.reducir(limpio, LADO_REDUCIDO);
    rastro.push(`reducido:${LADO_REDUCIDO}`);
  }
  const rapida = async (): Promise<ResultadoCascadaHD> => {
    avisar({ fase: "corriendo", mensaje: MENSAJE_HD_RAPIDA });
    if (!limpio) {
      rastro.push("rapida:sin-arte-limpio");
      return { ok: false, motivo: "Sin arte limpio del pipeline para la versión rápida.", rastro };
    }
    try {
      let arte = limpio;
      if (arte.length > MAX_LARGO_BASE64_DE_RECORTE) {
        arte = await deps.reducir(limpio, LADO_REDUCIDO);
        rastro.push(`rapida:reducido:${LADO_REDUCIDO}`);
      }
      const r = await deps.servidor({ imagenBase64: arte, opciones: { forzarServidor: true } });
      rastro.push(`rapida:${r.estado}`);
      if (r.estado === "listo") return desdeServidor(r, rastro);
      return { ok: false, motivo: r.estado === "error" ? r.mensaje : r.detalle, rastro };
    } catch (e) {
      rastro.push("rapida:excepcion");
      return { ok: false, motivo: e instanceof Error ? e.message : String(e), rastro };
    }
  };
  let r: RespuestaDeLogotipoHD | null = null;
  /* EL MISMO ARTE SIEMPRE (2026-11-17). Con el servidor ocupado
   * (DEMASIADAS_PETICIONES, «Espera N s») la HD fallaba y el pedido se
   * quedaba con el arte rápido al ras: el mismo logotipo salía distinto según
   * cuántas consultas iban (v77, ~1 de cada 5). Se espera lo que pide el
   * servidor (≤ 60 s) y se reintenta, hasta 3 veces. */
  for (let intento = 0; !r; intento++) {
    try {
      r = await deps.servidor({ imagenBase64 });
    } catch (e) {
      const motivo = e instanceof Error ? e.message : String(e);
      const espera = esperaPorSaturacion(motivo);
      rastro.push(espera === null ? "servidor:excepcion" : `servidor:ocupado:${espera}s`);
      if (espera === null || intento >= 2) return { ok: false, motivo, rastro };
      await new Promise((ok) => setTimeout(ok, espera * 1000));
    }
  }
  rastro.push(`servidor:${r.estado}`);
  if (r.estado === "listo") return desdeServidor(r, rastro);
  if (r.estado === "error") return { ok: false, motivo: r.mensaje, rastro };
  /* delegar-local */
  if (!(await deps.hayWebGPU())) {
    rastro.push("local:sin-webgpu");
    return rapida();
  }
  const l = await deps
    .local(imagenBase64, (p) =>
      avisar({ fase: "corriendo", mensaje: MENSAJE_HD_IA, paso: p.paso, avance: p.avance }),
    )
    .catch((e: unknown) => ({ ok: false as const, motivo: String(e) }));
  if (!l.ok) {
    rastro.push("local:fallo");
    return rapida();
  }
  rastro.push(`local:${l.proveedor}`);
  return {
    ok: true,
    png: l.png,
    entrega: "data-url",
    ancho: l.ancho,
    alto: l.alto,
    proveedor: l.proveedor,
    tipoProcesamiento: "ia_premium",
    pasos: l.pasos,
    blancoEliminado: l.blancoEliminado,
    rastro,
  };
}

/* ── LA COMPUERTA ─────────────────────────────────────────────────────── */

/** (a) ≥ 5 % del borde de la HD debe ser transparente: sin eso trae fondo. */
export const UMBRAL_BORDE_TRANSPARENTE = 0.05;
/** (v2) ΔE00 medio del color en la tinta, HD reducida vs arte. */
export const UMBRAL_DELTA_E = 6;
/** (v2) Correlación de bordes (Sobel) entre la HD alineada y el arte. */
export const UMBRAL_BORDES = 0.85;
/** (v2) TINTA NUEVA: fracción de la tinta HD (alfa > 0.1) fuera del alfa del
 *  arte escalado y dilatado 2 px (a ×4). Por construcción debería ser ~0. */
export const UMBRAL_TINTA_NUEVA = 0.002;
/** (v2) CURVATURA: Chamfer medio simétrico (px a escala ×4) entre los
 *  contornos del arte escalado (referencia suave) y los del color HD. Detecta
 *  curvas aplanadas en tramos rectos. */
export const UMBRAL_CHAMFER = 1.5;

export type Compuerta = {
  pasa: boolean;
  /** Blanco interno eliminado / píxeles del logotipo del pipeline. */
  blancoInterno: number;
  iou: number;
  /** Fracción del borde de la HD que es transparente. */
  bordeTransparente: number;
  /** ΔE00 medio en la tinta común (null si no hubo tinta común). */
  deltaE: number | null;
  /** Correlación de bordes Sobel (−1…1). */
  bordes: number;
  /** (v2) Fracción de tinta HD fuera del alfa del arte dilatado. */
  tintaNueva?: number;
  /** (v2) Chamfer medio de contornos, px a escala ×4. */
  chamfer?: number;
  motivo: string | null;
};

/** Alfa (0–255) de una imagen, un byte por píxel. */
export type Alfa = { ancho: number; alto: number; a: Uint8Array | Uint8ClampedArray };
/** RGBA, cuatro bytes por píxel (como `ImageData`). */
export type Rgba = { ancho: number; alto: number; d: Uint8Array | Uint8ClampedArray };

/** Reduce un alfa al tamaño pedido por promedio de área (vecino de caja). */
export function reducirAlfa(src: Alfa, ancho: number, alto: number): Uint8Array {
  const out = new Uint8Array(ancho * alto);
  const sx = src.ancho / ancho;
  const sy = src.alto / alto;
  for (let y = 0; y < alto; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < ancho; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let s = 0;
      let n = 0;
      for (let yy = y0; yy < y1 && yy < src.alto; yy++)
        for (let xx = x0; xx < x1 && xx < src.ancho; xx++) {
          s += src.a[yy * src.ancho + xx]!;
          n++;
        }
      out[y * ancho + x] = n ? Math.round(s / n) : 0;
    }
  }
  return out;
}

/** IoU de dos siluetas (alfa ≥ 128) del mismo tamaño. */
export function iouDeSiluetas(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let inter = 0;
  let union = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]! >= 128;
    const y = b[i]! >= 128;
    if (x && y) inter++;
    if (x || y) union++;
  }
  return union === 0 ? 1 : inter / union;
}

/** Fracción de los píxeles del borde con alfa < 128. */
export function fraccionBordeTransparente(img: Rgba): number {
  const { ancho: w, alto: h, d } = img;
  let n = 0;
  let t = 0;
  const ver = (x: number, y: number) => {
    n++;
    if (d[(y * w + x) * 4 + 3]! < 128) t++;
  };
  for (let x = 0; x < w; x++) {
    ver(x, 0);
    if (h > 1) ver(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    ver(0, y);
    if (w > 1) ver(w - 1, y);
  }
  return n ? t / n : 0;
}

export type CajaDeTinta = { x0: number; y0: number; x1: number; y1: number };

/** Caja de la tinta (alfa ≥ 128); `x1`/`y1` exclusivos. */
export function cajaDeTinta(img: Rgba): CajaDeTinta | null {
  let x0 = img.ancho;
  let y0 = img.alto;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < img.alto; y++)
    for (let x = 0; x < img.ancho; x++)
      if (img.d[(y * img.ancho + x) * 4 + 3]! >= 128) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

/** Recorta `caja` y la remuestrea a `ancho`×`alto` por promedio de área,
 *  premultiplicado (el color de lo transparente no tiñe el contorno). */
export function recortarARgba(img: Rgba, caja: CajaDeTinta, ancho: number, alto: number): Rgba {
  const d = new Uint8ClampedArray(ancho * alto * 4);
  const sx = (caja.x1 - caja.x0) / ancho;
  const sy = (caja.y1 - caja.y0) / alto;
  for (let y = 0; y < alto; y++) {
    const ya = caja.y0 + Math.floor(y * sy);
    const yb = Math.min(caja.y1, Math.max(ya + 1, caja.y0 + Math.floor((y + 1) * sy)));
    for (let x = 0; x < ancho; x++) {
      const xa = caja.x0 + Math.floor(x * sx);
      const xb = Math.min(caja.x1, Math.max(xa + 1, caja.x0 + Math.floor((x + 1) * sx)));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let yy = ya; yy < yb; yy++)
        for (let xx = xa; xx < xb; xx++) {
          const i = (yy * img.ancho + xx) * 4;
          const al = img.d[i + 3]!;
          r += img.d[i]! * al;
          g += img.d[i + 1]! * al;
          b += img.d[i + 2]! * al;
          a += al;
          n++;
        }
      const o = (y * ancho + x) * 4;
      if (a > 0) {
        d[o] = r / a;
        d[o + 1] = g / a;
        d[o + 2] = b / a;
      }
      d[o + 3] = n ? a / n : 0;
    }
  }
  return { ancho, alto, d };
}

const lineal = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
/** sRGB (D65) → CIELAB. */
export function aLab(r: number, g: number, b: number): [number, number, number] {
  const R = lineal(r);
  const G = lineal(g);
  const B = lineal(b);
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const fx = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const fy = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const fz = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** CIEDE2000 (Sharma, Wu y Dalal, 2005). */
export function deltaE00(l1: [number, number, number], l2: [number, number, number]): number {
  const [L1, a1, b1] = l1;
  const [L2, a2, b2] = l2;
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const h = (b: number, a: number) => {
    if (a === 0 && b === 0) return 0;
    const v = Math.atan2(b, a) / rad;
    return v < 0 ? v + 360 : v;
  };
  const h1p = h(b1, a1p);
  const h2p = h(b2, a2p);
  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad);
  const Lm = (L1 + L2) / 2;
  const Cmp = (C1p + C2p) / 2;
  let hm = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) > 180) hm = h1p + h2p < 360 ? (hm + 360) / 2 : (hm - 360) / 2;
    else hm /= 2;
  }
  const T =
    1 -
    0.17 * Math.cos((hm - 30) * rad) +
    0.24 * Math.cos(2 * hm * rad) +
    0.32 * Math.cos((3 * hm + 6) * rad) -
    0.2 * Math.cos((4 * hm - 63) * rad);
  const dTheta = 30 * Math.exp(-(((hm - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cmp ** 7 / (Cmp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2);
  const Sc = 1 + 0.045 * Cmp;
  const Sh = 1 + 0.015 * Cmp * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt(
    (dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * (dCp / Sc) * (dHp / Sh),
  );
}

/** Luminancia sobre blanco (lo transparente cuenta como tela blanca). */
function grisSobreBlanco(img: Rgba): Float32Array {
  const g = new Float32Array(img.ancho * img.alto);
  for (let i = 0; i < g.length; i++) {
    const a = img.d[i * 4 + 3]! / 255;
    const l = 0.299 * img.d[i * 4]! + 0.587 * img.d[i * 4 + 1]! + 0.114 * img.d[i * 4 + 2]!;
    g[i] = l * a + 255 * (1 - a);
  }
  return g;
}

/** Magnitud Sobel (3×3, borde replicado). */
export function sobel(g: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  const p = (x: number, y: number) =>
    g[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))]!;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const gx =
        p(x + 1, y - 1) +
        2 * p(x + 1, y) +
        p(x + 1, y + 1) -
        p(x - 1, y - 1) -
        2 * p(x - 1, y) -
        p(x - 1, y + 1);
      const gy =
        p(x - 1, y + 1) +
        2 * p(x, y + 1) +
        p(x + 1, y + 1) -
        p(x - 1, y - 1) -
        2 * p(x, y - 1) -
        p(x + 1, y - 1);
      out[y * w + x] = Math.hypot(gx, gy);
    }
  return out;
}

/** Pearson; dos señales planas cuentan como 1. */
export function correlacion(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = a.length;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i]!;
    mb += b[i]!;
  }
  ma /= n;
  mb /= n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i]! - ma;
    const y = b[i]! - mb;
    sab += x * y;
    saa += x * x;
    sbb += y * y;
  }
  if (saa === 0 && sbb === 0) return 1;
  if (saa === 0 || sbb === 0) return 0;
  return sab / Math.sqrt(saa * sbb);
}

/** Lleva un plano (ancho×alto) a W×H por bilineal. */
function bilineal(p: Float32Array, w: number, h: number, W: number, H: number): Float32Array {
  const out = new Float32Array(W * H);
  const sx = w / W;
  const sy = h / H;
  for (let y = 0; y < H; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(h - 1, y0 + 1);
    const wy = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.min(w - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(w - 1, x0 + 1);
      const wx = fx - x0;
      out[y * W + x] =
        (p[y0 * w + x0]! * (1 - wx) + p[y0 * w + x1]! * wx) * (1 - wy) +
        (p[y1 * w + x0]! * (1 - wx) + p[y1 * w + x1]! * wx) * wy;
    }
  }
  return out;
}

/** (v2-b) TINTA NUEVA: fracción de la tinta de la HD (alfa > 0.1) que cae
 *  fuera del alfa del arte escalado a la HD (> 0.1) y dilatado 2 px a ×4. */
export function tintaNueva(hd: Rgba, ref: Rgba): number {
  const W = hd.ancho;
  const H = hd.alto;
  const a0 = new Float32Array(ref.ancho * ref.alto);
  for (let i = 0; i < a0.length; i++) a0[i] = ref.d[i * 4 + 3]! / 255;
  const a = bilineal(a0, ref.ancho, ref.alto, W, H);
  const k = W / Math.max(1, ref.ancho);
  const r = Math.max(1, Math.round((2 * k) / 4));
  /* Dilatación separable (caja (2r+1)²) del alfa > 0.1. */
  const h1 = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let v = 0;
      for (let d = -r; d <= r && !v; d++) {
        const xx = x + d;
        if (xx >= 0 && xx < W && a[y * W + xx]! > 0.1) v = 1;
      }
      h1[y * W + x] = v;
    }
  let tinta = 0;
  let fuera = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (hd.d[(y * W + x) * 4 + 3]! <= 25) continue;
      tinta++;
      let v = 0;
      for (let d = -r; d <= r && !v; d++) {
        const yy = y + d;
        if (yy >= 0 && yy < H && h1[yy * W + x]) v = 1;
      }
      if (!v) fuera++;
    }
  return tinta ? fuera / tinta : 0;
}

/** Transformada de distancia chamfer 3-4 (≈ euclidiana) a los píxeles `1`. */
function distancia(bordes: Uint8Array, W: number, H: number): Float32Array {
  const INF = 1e9;
  const d = new Float32Array(W * H);
  for (let i = 0; i < d.length; i++) d[i] = bordes[i] ? 0 : INF;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      let v = d[i]!;
      if (x > 0) v = Math.min(v, d[i - 1]! + 3);
      if (y > 0) {
        v = Math.min(v, d[i - W]! + 3);
        if (x > 0) v = Math.min(v, d[i - W - 1]! + 4);
        if (x < W - 1) v = Math.min(v, d[i - W + 1]! + 4);
      }
      d[i] = v;
    }
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x;
      let v = d[i]!;
      if (x < W - 1) v = Math.min(v, d[i + 1]! + 3);
      if (y < H - 1) {
        v = Math.min(v, d[i + W]! + 3);
        if (x < W - 1) v = Math.min(v, d[i + W + 1]! + 4);
        if (x > 0) v = Math.min(v, d[i + W - 1]! + 4);
      }
      d[i] = v;
    }
  for (let i = 0; i < d.length; i++) d[i] = d[i]! / 3;
  return d;
}

/** Contorno de una imagen binaria (vecino derecho o inferior distinto). */
function contorno(b: Uint8Array, W: number, H: number): Uint8Array {
  const c = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if ((x + 1 < W && b[i + 1] !== b[i]) || (y + 1 < H && b[i + W] !== b[i])) c[i] = 1;
    }
  return c;
}

/** Umbral de Otsu sobre una señal 0–255. */
function otsu(g: Float32Array): number {
  const hist = new Float64Array(256);
  for (let i = 0; i < g.length; i++) hist[Math.max(0, Math.min(255, g[i]! | 0))]!++;
  const n = g.length;
  let suma = 0;
  for (let t = 0; t < 256; t++) suma += t * hist[t]!;
  let sB = 0;
  let wB = 0;
  let mejor = 0;
  let umbral = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]!;
    if (!wB) continue;
    const wF = n - wB;
    if (!wF) break;
    sB += t * hist[t]!;
    const mB = sB / wB;
    const mF = (suma - sB) / wF;
    const v = wB * wF * (mB - mF) ** 2;
    if (v > mejor) {
      mejor = v;
      umbral = t;
    }
  }
  return umbral + 0.5;
}

/** (v2-c) CURVATURA: Chamfer medio SIMÉTRICO entre el contorno del arte
 *  escalado (bilineal, gris sobre blanco, binarizado por Otsu: la curva
 *  «verdadera» suave) y el contorno del color HD binarizado con el MISMO
 *  umbral. En px de la HD, normalizado a escala ×4. Sin contornos: 0. */
export function chamferDeContornos(hd: Rgba, ref: Rgba): number {
  return estadisticasDeContornos(hd, ref).media;
}

/** (v2-d) Tope del Chamfer medio para un arte de `ancho`×`alto` px: el MAYOR
 *  entre 1.5 px a ×4 y 0.6 ‰ de la diagonal a ×4. En un arte grande el mismo
 *  desvío en px es relativamente menor: real-07 (1104×830, idéntico a ojo)
 *  medía 2.02 px y se rechazaba; con 0.6 ‰ su tope es 3.3 px. Las
 *  deformaciones del banco v2 (real-02, real-04, var-04, var-06 y real-06 con
 *  el modelo anime) siguen por encima: la menor queda en 1.25 ‰. */
export const UMBRAL_CHAMFER_DIAGONAL = 0.0006;
export function umbralChamfer(ancho: number, alto: number): number {
  return Math.max(UMBRAL_CHAMFER, UMBRAL_CHAMFER_DIAGONAL * Math.hypot(ancho, alto) * 4);
}

/** Distribución de las distancias de contorno (ambos sentidos, px a ×4). */
export function estadisticasDeContornos(
  hd: Rgba,
  ref: Rgba,
): { media: number; mediana: number; p90: number; p95: number; n: number } {
  const W = hd.ancho;
  const H = hd.alto;
  const gr = bilineal(grisSobreBlanco(ref), ref.ancho, ref.alto, W, H);
  const gh = grisSobreBlanco(hd);
  const t = otsu(gr);
  const br = new Uint8Array(W * H);
  const bh = new Uint8Array(W * H);
  for (let i = 0; i < br.length; i++) {
    br[i] = gr[i]! < t ? 1 : 0;
    bh[i] = gh[i]! < t ? 1 : 0;
  }
  const cr = contorno(br, W, H);
  const ch = contorno(bh, W, H);
  const dr = distancia(cr, W, H);
  const dh = distancia(ch, W, H);
  const k = 4 / Math.max(1e-6, W / Math.max(1, ref.ancho));
  const ds: number[] = [];
  for (let i = 0; i < cr.length; i++) {
    if (ch[i]) ds.push(dr[i]! * k);
    if (cr[i]) ds.push(dh[i]! * k);
  }
  if (!ds.length) return { media: 0, mediana: 0, p90: 0, p95: 0, n: 0 };
  ds.sort((a, b) => a - b);
  const q = (f: number) => ds[Math.min(ds.length - 1, Math.floor(f * ds.length))]!;
  const media = ds.reduce((a, b) => a + b, 0) / ds.length;
  return { media, mediana: q(0.5), p90: q(0.9), p95: q(0.95), n: ds.length };
}

/**
 * LA COMPUERTA, pura. `ref` es el arte limpio del pipeline (RGBA con alfa,
 * «Así lo dejamos» original). Pasos:
 *  (a) la HD trae fondo transparente (≥ 5 % del borde) — si no, rechaza;
 *  (b) se alinean: cada una se recorta a su caja de tinta y la HD se lleva al
 *      tamaño de la caja del arte (equivale a reducirla al tamaño del arte y
 *      recortarla igual);
 *  (c) IoU de alfa ≥ 0.90, blanco interno eliminado ≤ 2 %, ΔE00 medio en la
 *      tinta ≤ 8, correlación de bordes Sobel ≥ 0.80.
 * Cada valor se devuelve (va a `arte.hd.compuerta`) para depurar.
 */
export function compuertaHD(
  hd: Rgba,
  ref: Rgba,
  blancoEliminado: number | null,
  /** Píxeles de la HD COMPLETA (si `hd` llega reducida para comparar). */
  pxHdCompleta = hd.ancho * hd.alto,
): Compuerta {
  const bordeTransparente = fraccionBordeTransparente(hd);
  const vacia = { blancoInterno: 0, iou: 0, deltaE: null, bordes: 0, bordeTransparente };
  if (bordeTransparente < UMBRAL_BORDE_TRANSPARENTE)
    return {
      pasa: false,
      ...vacia,
      motivo: `La versión HD llegó sin fondo transparente (${(bordeTransparente * 100).toFixed(1)} % del borde; mínimo 5 %).`,
    };
  const cr = cajaDeTinta(ref);
  const ch = cajaDeTinta(hd);
  if (!cr || !ch)
    return {
      pasa: false,
      ...vacia,
      motivo: "La versión HD o el arte no tienen tinta que comparar.",
    };
  const w = cr.x1 - cr.x0;
  const h = cr.y1 - cr.y0;
  const A = recortarARgba(ref, cr, w, h);
  const B = recortarARgba(hd, ch, w, h);
  const n = w * h;
  const aa = new Uint8Array(n);
  const ab = new Uint8Array(n);
  let logo = 0;
  let sumaDE = 0;
  let comun = 0;
  for (let i = 0; i < n; i++) {
    aa[i] = A.d[i * 4 + 3]!;
    ab[i] = B.d[i * 4 + 3]!;
    if (aa[i]! >= 128) logo++;
    if (aa[i]! >= 128 && ab[i]! >= 128) {
      comun++;
      sumaDE += deltaE00(
        aLab(A.d[i * 4]!, A.d[i * 4 + 1]!, A.d[i * 4 + 2]!),
        aLab(B.d[i * 4]!, B.d[i * 4 + 1]!, B.d[i * 4 + 2]!),
      );
    }
  }
  const iou = iouDeSiluetas(aa, ab);
  const deltaE = comun ? sumaDE / comun : null;
  const bordes = correlacion(sobel(grisSobreBlanco(A), w, h), sobel(grisSobreBlanco(B), w, h));
  /* `blancoEliminado` viene en px de la HD completa; se lleva a px del arte. */
  /* v2: el criterio de «blanco interno» se eliminó (sin rembg ya no aplica);
   * el dato se sigue reportando si la opción LOGO_HD_FONDO_IA lo produce. */
  const escala = (ref.ancho * ref.alto) / Math.max(1, pxHdCompleta);
  const blancoInterno =
    blancoEliminado == null ? 0 : (blancoEliminado * escala) / Math.max(1, logo);
  const nueva = tintaNueva(hd, ref);
  const chamfer = chamferDeContornos(hd, ref);
  const motivos: string[] = [];
  if (nueva > UMBRAL_TINTA_NUEVA)
    motivos.push(`metió tinta nueva fuera del arte (${(nueva * 100).toFixed(2)} %; tope 0.2 %)`);
  const topeChamfer = umbralChamfer(ref.ancho, ref.alto);
  if (chamfer > topeChamfer)
    motivos.push(
      `deformó los contornos (Chamfer ${chamfer.toFixed(2)} px a ×4; tope ${topeChamfer.toFixed(2)})`,
    );
  if (iou < UMBRAL_IOU)
    motivos.push(`la silueta se parece ${(iou * 100).toFixed(0)} % al arte (mínimo 90 %)`);
  if (deltaE == null || deltaE > UMBRAL_DELTA_E)
    motivos.push(
      `cambió el color (ΔE00 ${deltaE == null ? "sin tinta común" : deltaE.toFixed(1)}; tope 6)`,
    );
  if (bordes < UMBRAL_BORDES)
    motivos.push(`los bordes coinciden ${(bordes * 100).toFixed(0)} % (mínimo 85 %)`);
  return {
    pasa: motivos.length === 0,
    blancoInterno,
    iou,
    bordeTransparente,
    deltaE,
    bordes,
    tintaNueva: nueva,
    chamfer,
    motivo: motivos.length ? `La versión HD ${motivos.join(", ")}.` : null,
  };
}

/* ── LO QUE SE GUARDA EN EL ARTE ─────────────────────────────────────── */

/** `arte.hd`: sólo números y textos (sobrevive al borrador). La imagen no. */
export type ArteHD = {
  proveedor: ProveedorHD;
  tipoProcesamiento: TipoProcesamientoHD;
  ancho: number;
  alto: number;
  pasos: { paso: string; ms: number }[];
  compuerta: Omit<Compuerta, "motivo"> & { motivo: string | null };
};

export const selloHD = (t: TipoProcesamientoHD, ancho?: number, recorteAncho?: number) => {
  if (t === "version_rapida_sin_ia") return "Versión rápida";
  const f = ancho && recorteAncho ? Math.max(1, Math.round(ancho / recorteAncho)) : 4;
  return `HD ×${f} · IA`;
};

/* ── NAVEGADOR ────────────────────────────────────────────────────────── */

let gpu: Promise<boolean> | null = null;
/** SIN ADAPTADOR, SE RECUERDA (v44, R7). Cada `requestAdapter()` que vuelve
 *  vacío deja en consola «No available adapters.». La tablet que no tiene
 *  adaptador no lo gana de una carga a otra: se anota y no se vuelve a pedir
 *  en un día (el wasm/servidor siguen igual). Sólo es una comodidad del
 *  equipo: si el almacenamiento falla, se pregunta como antes. */
const LLAVE_SIN_ADAPTADOR = "unitam:webgpu-sin-adaptador";
const VIGENCIA_SIN_ADAPTADOR_MS = 24 * 60 * 60 * 1000;
function sinAdaptadorRecordado(): boolean {
  try {
    const t = Number(localStorage.getItem(LLAVE_SIN_ADAPTADOR));
    return t > 0 && Date.now() - t < VIGENCIA_SIN_ADAPTADOR_MS;
  } catch {
    return false;
  }
}
function recordarSinAdaptador(): void {
  try {
    localStorage.setItem(LLAVE_SIN_ADAPTADOR, String(Date.now()));
  } catch {
    /* sin almacenamiento: se volverá a preguntar */
  }
}
/** WebGPU de verdad: `navigator.gpu` Y un adaptador que responda. */
export function hayWebGPU(): Promise<boolean> {
  if (gpu) return gpu;
  gpu = (async () => {
    try {
      const n = (typeof navigator !== "undefined" ? navigator : null) as
        (Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }) | null;
      if (!n?.gpu) return false;
      if (sinAdaptadorRecordado()) return false;
      const si = (await n.gpu.requestAdapter()) != null;
      if (!si) recordarSinAdaptador();
      return si;
    } catch {
      return false;
    }
  })();
  return gpu;
}

/** Al abrir /logotipo o el paso del logo: precarga la vía local SÓLO con WebGPU. */
export function prepararCapacidadHD(): void {
  void hayWebGPU().then(async (si) => {
    if (!si) return;
    const { precargarHdLocal } = await import("@/lib/vector/hd-local");
    precargarHdLocal();
  });
}

const cargarImagen = (src: string) =>
  new Promise<HTMLImageElement>((ok, mal) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => mal(new Error("no se pudo leer la imagen"));
    i.src = src;
  });

async function reducirDataUrl(dataUrl: string, lado: number): Promise<string> {
  const img = await cargarImagen(dataUrl);
  const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

/** RGBA de una imagen, reducida a ≤ `lado` px (para la compuerta). */
async function rgbaDe(src: string, lado = 512): Promise<Rgba> {
  const img = await cargarImagen(src);
  const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
  const ancho = Math.max(1, Math.round(img.naturalWidth * k));
  const alto = Math.max(1, Math.round(img.naturalHeight * k));
  const c = document.createElement("canvas");
  c.width = ancho;
  c.height = alto;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, ancho, alto);
  return { ancho, alto, d: g.getImageData(0, 0, ancho, alto).data };
}

const blobADataUrl = (b: Blob) =>
  new Promise<string>((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => mal(r.error);
    r.readAsDataURL(b);
  });

function depsDelNavegador(onEstado: (e: EstadoHD) => void): DepsCascadaHD {
  return {
    servidor: async (data) => {
      const { procesarLogotipoHD } = await import("@/server/logotipos/hd");
      return procesarLogotipoHD({ data });
    },
    hayWebGPU,
    local: async (recorte, onProgreso) => {
      const { mejorarLogotipoLocal } = await import("@/lib/vector/hd-local");
      /* Sin `fetch`: la CSP (`connect-src`) bloquea `data:` en producción y la
       * HD local nunca corría (entrenamiento de pedidos, 2026-10-27). */
      const { deDataUrl } = await import("@/lib/entrada-de-imagen");
      const blob = recorte.startsWith("data:")
        ? await deDataUrl(recorte)
        : await (await fetch(recorte)).blob();
      /* v2: sin IS-Net; el alfa es el del arte limpio, escalado aparte. */
      const quitarFondo = import.meta.env["VITE_LOGO_HD_FONDO_IA"] === "1";
      const r = await mejorarLogotipoLocal(blob, { quitarFondo, escala: 4, onProgreso });
      if (!r.ok) return { ok: false, motivo: r.motivo };
      return {
        ok: true,
        png: await blobADataUrl(r.png),
        ancho: r.ancho,
        alto: r.alto,
        pasos: r.pasos.map((p) => ({ paso: p.paso, ms: p.ms })),
        blancoEliminado: r.diferencias
          ? r.diferencias.blancoInternoQueLaIaBorraba - r.diferencias.blancoInternoConservado
          : null,
        proveedor: r.proveedor,
      };
    },
    reducir: reducirDataUrl,
    onEstado,
  };
}

/** Lo que la pantalla necesita de la HD. */
export type VistaHD = {
  estado: EstadoHD;
  /** La HD pasó la compuerta: es «Así lo dejamos». */
  aceptada: boolean;
  compuerta: Compuerta | null;
  /** Para guardar en `arte.hd`. */
  arte: ArteHD | null;
};

export const VISTA_HD_INACTIVA: VistaHD = {
  estado: { fase: "inactiva" },
  aceptada: false,
  compuerta: null,
  arte: null,
};

/** El estado y la compuerta → lo que la pantalla usa. Pura. */
export function vistaHD(estado: EstadoHD, compuerta: Compuerta | null): VistaHD {
  const lista = estado.fase === "lista" ? estado.resultado : null;
  const aceptada = !!lista && lista.entrega === "data-url" && !!compuerta?.pasa;
  const arte: ArteHD | null =
    lista && compuerta
      ? {
          proveedor: lista.proveedor,
          tipoProcesamiento: lista.tipoProcesamiento,
          ancho: lista.ancho,
          alto: lista.alto,
          pasos: lista.pasos,
          compuerta: { ...compuerta },
        }
      : null;
  return { estado, aceptada, compuerta, arte };
}

/** La compuerta en el navegador: la HD contra el arte limpio del pipeline. */
async function compuertaEnNavegador(
  r: Extract<ResultadoCascadaHD, { ok: true }>,
  limpio: string,
): Promise<Compuerta> {
  if (r.entrega !== "data-url")
    return {
      pasa: false,
      blancoInterno: 0,
      iou: 0,
      bordeTransparente: 0,
      deltaE: null,
      bordes: 0,
      motivo: "La versión HD llegó como archivo privado; no se pudo comparar aquí.",
    };
  try {
    const ref = await rgbaDe(limpio);
    /* La HD se lee a ~×4 del arte (≤ 2048): la alineación la reduce para ΔE y
     * bordes; tinta nueva y Chamfer se miden a esta escala y se normalizan a ×4. */
    const hd = await rgbaDe(r.png, Math.min(2048, Math.max(ref.ancho, ref.alto) * 4));
    return compuertaHD(hd, ref, r.blancoEliminado, r.ancho * r.alto);
  } catch (e) {
    return {
      pasa: false,
      blancoInterno: 0,
      iou: 0,
      bordeTransparente: 0,
      deltaE: null,
      bordes: 0,
      motivo: `No se pudo comparar: ${String(e)}`,
    };
  }
}

/**
 * UNA corrida completa: la cascada sobre `recorte` (lo marcado en «Marca tu
 * logotipo») y la compuerta contra `limpio` (el arte del pipeline, con alfa).
 * La versión rápida escala `limpio`, no el recorte. Sin React: la usa el hook
 * de un solo logo (paso 3) y la cola de trabajos de /logotipo.
 */
export async function correrHDCompleta(
  recorte: string,
  limpio: string,
  onEstado: (e: EstadoHD) => void,
): Promise<VistaHD> {
  const r = await correrCascadaHD(recorte, depsDelNavegador(onEstado), limpio);
  (globalThis as { __logoHd?: unknown }).__logoHd = r;
  if (!r.ok) {
    console.warn("[logo-hd]", r.motivo, r.rastro);
    return vistaHD({ fase: "fallo", motivo: r.motivo }, null);
  }
  const estado: EstadoHD = {
    fase: "lista",
    resultado: r,
    mensaje: r.tipoProcesamiento === "ia_premium" ? MENSAJE_HD_IA : MENSAJE_HD_RAPIDA,
  };
  onEstado(estado);
  const c = await compuertaEnNavegador(r, limpio);
  (globalThis as { __logoHdCompuerta?: unknown }).__logoHdCompuerta = c;
  return vistaHD(estado, c);
}

/* LA CORRIDA HD SOBREVIVE A LA PANTALLA (2026-11-17). Si quien atiende sale de
 * «Hilos» antes de que la HD llegue, el paso 3 se desmonta y el arte se quedaba
 * con la versión del ajuste del ERP (299 × 199, al ras): el MISMO logotipo
 * salía con o sin la HD según el reloj (v77, ~1 de cada 4). La pantalla toma
 * de aquí la corrida en curso para aplicarla al pedido aunque ya no esté. */
const HD_EN_CURSO = new Map<string, Promise<VistaHD>>();
const llaveHD = (recorte: string, limpio: string) => `${recorte.length}:${limpio}\u0000${recorte}`;

/** La corrida HD en curso (o ya terminada) de `recorte` + `limpio`, o `null`. */
export function corridaHD(recorte: string, limpio: string): Promise<VistaHD> | null {
  return HD_EN_CURSO.get(llaveHD(recorte, limpio)) ?? null;
}

/**
 * La HD de UN logo (paso 3 del pedido). Arranca cuando hay recorte Y arte
 * limpio del pipeline (la versión rápida y la compuerta lo necesitan); el
 * resultado del pipeline ya se enseñó, la HD llega después.
 */
export function useLogoHD(recorte: string | null | undefined, limpio: string | null): VistaHD {
  const [vista, setVista] = useState<VistaHD>(VISTA_HD_INACTIVA);
  useEffect(() => {
    if (!recorte || !recorte.startsWith("data:image/") || !limpio) {
      setVista(VISTA_HD_INACTIVA);
      return;
    }
    let vivo = true;
    const corrida = correrHDCompleta(recorte, limpio, (e) => vivo && setVista(vistaHD(e, null)));
    HD_EN_CURSO.set(llaveHD(recorte, limpio), corrida);
    while (HD_EN_CURSO.size > 4) HD_EN_CURSO.delete(HD_EN_CURSO.keys().next().value!);
    void corrida.then((v) => vivo && setVista(v));
    return () => {
      vivo = false;
    };
  }, [recorte, limpio]);
  return vista;
}

/** Lo que enseñan la estación y el resultado. */
export type HdEnPantalla = {
  /** Estado discreto mientras corre: «Optimizando detalles con IA…» o «Usando la versión rápida». */
  aviso: string | null;
  /** Avance por paso, si lo hay. */
  paso: string | null;
  /** El PNG HD (si llegó como dataURL). */
  png: string | null;
  /** «HD ×4 · IA» o «Versión rápida». */
  sello: string | null;
  /** Pasó la compuerta: es «Así lo dejamos». */
  aceptada: boolean;
  /** Por qué se ofrece aparte. */
  motivo: string | null;
};

export function hdEnPantalla(v: VistaHD): HdEnPantalla {
  const e = v.estado;
  if (e.fase === "corriendo")
    return {
      aviso: e.mensaje,
      paso: e.paso
        ? `${e.paso}${e.avance != null ? ` · ${Math.round(e.avance * 100)} %` : ""}`
        : null,
      png: null,
      sello: null,
      aceptada: false,
      motivo: null,
    };
  if (e.fase === "fallo")
    return {
      aviso: MENSAJE_HD_NO_DISPONIBLE,
      paso: null,
      png: null,
      sello: null,
      aceptada: false,
      motivo: e.motivo,
    };
  if (e.fase !== "lista")
    return { aviso: null, paso: null, png: null, sello: null, aceptada: false, motivo: null };
  const r = e.resultado;
  const rapida = r.tipoProcesamiento === "version_rapida_sin_ia";
  return {
    aviso: rapida ? MENSAJE_HD_RAPIDA : null,
    paso: null,
    png: r.entrega === "data-url" ? r.png : null,
    sello: selloHD(r.tipoProcesamiento),
    aceptada: v.aceptada,
    motivo:
      r.entrega !== "data-url"
        ? "La versión HD pesa demasiado para enseñarse aquí; Diseño la pide aparte."
        : (v.compuerta?.motivo ?? null),
  };
}
