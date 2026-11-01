/* LABORATORIO · piezas comunes del banco y su corredor.
 *
 * Imagen de trabajo: RGBA en Float32 (0–255) para que las transformaciones no
 * redondeen a medio camino; se cuantiza una sola vez al escribir. Todo azar
 * sale de `azar(semilla)` (mulberry32, el mismo del arnés de entrenamiento):
 * mismo comando, mismos bytes. */

import sharp from "sharp";

export type Caja4 = [number, number, number, number];
export type Img = { w: number; h: number; d: Float32Array };
export type Mask = { w: number; h: number; m: Uint8Array };

/** validacion: las 7 fotos del negocio. validacion-variantes: las 140
 *  degradaciones de esas 7 fotos (I1): NUNCA se calibra con ellas, porque son
 *  la misma foto y calibrar con ellas es aprenderse la validación; el juez las
 *  reporta aparte. calibracion: lo sintético, con lo que sí se ajusta. */
export const SPLITS = ["validacion", "validacion-variantes", "calibracion"] as const;
export type Split = (typeof SPLITS)[number];

/** Los tipos de foto del árbol. */
export const TIPOS = [
  "pantalla",
  "tarjeta",
  "prenda-bordada",
  "prenda-estampada",
  "letrero",
  "papel",
  "varias-marcas",
  "sin-logo",
] as const;
export type Tipo = (typeof TIPOS)[number];

export type CasoDelBanco = {
  id: string;
  split: Split;
  categoria:
    | "original"
    | "variante"
    | "sintetico"
    | "sin-logo"
    | "varios"
    | "digital-a-sangre"
    | "baja-resolucion"
    | "bordado-tela-oscura";
  /** La forma VERDADERA del logotipo (sólo sintéticos que la conocen): PNG RGBA
   *  a ×escala, cuyo píxel (0,0) cae en (x, y) de la foto. El vector se mide
   *  contra ella, no contra el raster chico que ya trae la escalera. */
  verdad?: { png: string; x: number; y: number; escala: number };
  tipo: Tipo;
  /** Ruta de la foto relativa a evals/laboratorio/. */
  foto: string;
  /** Ruta de la máscara exacta (PNG gris, 255 = tinta), o null si no se conoce. */
  mascara: string | null;
  ref: {
    hayLogo: boolean;
    nLogos: number;
    /** Envolvente de todos los logotipos; null si no hay. */
    caja: Caja4 | null;
    /** COTA INFERIOR de la caja (generar-banco.ts:cotaInferior, supuesto: el logo llena su elipse inscrita). Igual a `caja`
     *  cuando la referencia es ajustada (originales, sintéticos); más chica en
     *  rotadas y en perspectiva, donde `caja` es sólo la cota superior. Puede
     *  faltar en bancos viejos (entonces se usa `caja`). */
    cajaMin?: Caja4 | null;
    cajas: Caja4[];
    nColores: number | null;
    /** null = no se sabe (no se inventa). */
    texto: string | null;
  };
  /** Qué se le hizo, para leer los fallos. */
  que: string;
  /** sha256 de la foto (y de la máscara) para comprobar que el banco se regeneró igual. */
  sha256: string;
};

export function azar(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const gauss = (rnd: () => number) => {
  const u = Math.max(1e-9, rnd());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
};

export const area = (c: Caja4) => Math.max(0, c[2] - c[0]) * Math.max(0, c[3] - c[1]);
export function iouCaja(a: Caja4, b: Caja4) {
  const i = area([
    Math.max(a[0], b[0]),
    Math.max(a[1], b[1]),
    Math.min(a[2], b[2]),
    Math.min(a[3], b[3]),
  ]);
  return i / Math.max(1, area(a) + area(b) - i);
}

export async function leerImg(ruta: string | Buffer): Promise<Img> {
  const { data, info } = await sharp(ruta)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, d: Float32Array.from(data) };
}
export function nueva(w: number, h: number, rgb: readonly number[] = [0, 0, 0]): Img {
  const d = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    d[i * 4] = rgb[0]!;
    d[i * 4 + 1] = rgb[1]!;
    d[i * 4 + 2] = rgb[2]!;
    d[i * 4 + 3] = 255;
  }
  return { w, h, d };
}
export function aBuffer(img: Img): Buffer {
  const b = Buffer.alloc(img.w * img.h * 4);
  for (let i = 0; i < b.length; i += 1) b[i] = Math.max(0, Math.min(255, Math.round(img.d[i]!)));
  return b;
}
export async function escribirJpeg(img: Img, ruta: string, q = 88) {
  await sharp(aBuffer(img), { raw: { width: img.w, height: img.h, channels: 4 } })
    .removeAlpha()
    .jpeg({ quality: q, chromaSubsampling: "4:2:0" })
    .toFile(ruta);
}
export async function jpegIda(img: Img, q: number): Promise<Img> {
  const buf = await sharp(aBuffer(img), { raw: { width: img.w, height: img.h, channels: 4 } })
    .removeAlpha()
    .jpeg({ quality: q })
    .toBuffer();
  return leerImg(buf);
}
export async function escribirMascara(m: Mask, ruta: string) {
  const b = Buffer.alloc(m.w * m.h);
  for (let i = 0; i < b.length; i += 1) b[i] = m.m[i] ? 255 : 0;
  await sharp(b, { raw: { width: m.w, height: m.h, channels: 1 } })
    .png()
    .toFile(ruta);
}
export async function leerMascara(ruta: string): Promise<Mask> {
  const { data, info } = await sharp(ruta).greyscale().raw().toBuffer({ resolveWithObject: true });
  const m = new Uint8Array(info.width * info.height);
  for (let i = 0; i < m.length; i += 1) m[i] = data[i * info.channels]! > 127 ? 1 : 0;
  return { w: info.width, h: info.height, m };
}
export function cajaDeMascara(m: Mask): Caja4 | null {
  let x0 = m.w,
    y0 = m.h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < m.h; y += 1)
    for (let x = 0; x < m.w; x += 1)
      if (m.m[y * m.w + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1];
}

/** Deformación por mapeo inverso: (x,y) destino → (sx,sy) origen. Bilineal
 *  para la foto; vecino más cercano para la máscara (la misma geometría). */
export function deformar(
  img: Img,
  w: number,
  h: number,
  inv: (x: number, y: number) => readonly [number, number],
  relleno: readonly number[],
): Img {
  const o = nueva(w, h, relleno);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const [sx, sy] = inv(x + 0.5, y + 0.5);
      const fx = sx - 0.5,
        fy = sy - 0.5;
      const x0 = Math.floor(fx),
        y0 = Math.floor(fy);
      if (x0 < 0 || y0 < 0 || x0 + 1 >= img.w || y0 + 1 >= img.h) continue;
      const ax = fx - x0,
        ay = fy - y0;
      const k = (y * w + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        const p = (yy: number, xx: number) => img.d[(yy * img.w + xx) * 4 + c]!;
        o.d[k + c] =
          (p(y0, x0) * (1 - ax) + p(y0, x0 + 1) * ax) * (1 - ay) +
          (p(y0 + 1, x0) * (1 - ax) + p(y0 + 1, x0 + 1) * ax) * ay;
      }
    }
  return o;
}
export function deformarMascara(
  m: Mask,
  w: number,
  h: number,
  inv: (x: number, y: number) => readonly [number, number],
): Mask {
  const o = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const [sx, sy] = inv(x + 0.5, y + 0.5);
      const xi = Math.floor(sx),
        yi = Math.floor(sy);
      if (xi >= 0 && yi >= 0 && xi < m.w && yi < m.h) o[y * w + x] = m.m[yi * m.w + xi]!;
    }
  return { w, h, m: o };
}
export function mascaraDeCaja(w: number, h: number, c: Caja4): Mask {
  const m = new Uint8Array(w * h);
  for (let y = Math.max(0, Math.floor(c[1])); y < Math.min(h, Math.ceil(c[3])); y += 1)
    for (let x = Math.max(0, Math.floor(c[0])); x < Math.min(w, Math.ceil(c[2])); x += 1)
      m[y * w + x] = 1;
  return { w, h, m };
}

/** Homografía de 4 puntos (DLT resuelto por Gauss). */
export function homografia(de: number[][], a: number[][]): number[] {
  const A: number[][] = [];
  for (let i = 0; i < 4; i += 1) {
    const [x, y] = de[i]!,
      [u, v] = a[i]!;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c += 1) {
    let p = c;
    for (let r = c + 1; r < 8; r += 1) if (Math.abs(A[r]![c]!) > Math.abs(A[p]![c]!)) p = r;
    [A[c], A[p]] = [A[p]!, A[c]!];
    for (let r = 0; r < 8; r += 1) {
      if (r === c) continue;
      const f = A[r]![c]! / A[c]![c]!;
      for (let k = c; k < 9; k += 1) A[r]![k]! -= f * A[c]![k]!;
    }
  }
  const h = A.map((r, i) => r[8]! / r[i]!);
  return [...h, 1];
}
export const aplicarH = (H: number[], x: number, y: number): [number, number] => {
  const z = H[6]! * x + H[7]! * y + H[8]!;
  return [(H[0]! * x + H[1]! * y + H[2]!) / z, (H[3]! * x + H[4]! * y + H[5]!) / z];
};
