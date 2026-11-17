/* Súper-muestreo antes de trazar · la orilla con precisión de sub-píxel.
 *
 * EL DEFECTO QUE CORRIGE. Antes se aplanaba cada píxel de la foto a su color
 * de la paleta y la imagen plana se agrandaba ×2 por vecino más cercano. La
 * orilla quedaba donde caía la rejilla de la foto: una escalera de un píxel
 * que vtracer tenía que adivinar, y en un recorte chico (120 px de ancho) ese
 * píxel es el grosor de medio trazo de una letra. Eso era «lo deforma un poco,
 * más que nada con los textos».
 *
 * LO QUE HACE, EN ORDEN, Y POR QUÉ:
 *  1. Fondo neutro. Los píxeles que la máscara marca como fondo (o con alfa
 *     < 128) se pintan del color medio del fondo: así la interpolación no
 *     arrastra basura (el negro de un PNG transparente) hacia la orilla.
 *  2. Mediana 3×3: implementada pero APAGADA (`CORRER_MEDIANA`, ver la
 *     medición junto a la constante): erosionaba trazos finos.
 *  3. Bilineal ×f del color y de la máscara. El antialias de la foto se vuelve
 *     información: al aplanar, cada píxel nuevo cae del lado del color que más
 *     se le parece, y la orilla queda en el 50 % real entre tinta y fondo, no
 *     en la rejilla. Bilineal no crea colores fuera de la recta entre vecinos.
 *  4. Aplanado: donde la máscara interpolada es 1 el píxel es tinta; donde es
 *     0 es fondo; en la franja de la orilla decide el color (paleta ∪ fondo).
 *     Ningún píxel sale a medio camino: la paleta sigue siendo exacta.
 *
 * COSTO (Node, medido en `reglas-vector-trazo-fiel.ts`): del orden de 10-40 ms
 * por logotipo típico; el trazo de vtracer ya no se agranda ×2 aparte, así que
 * el número de píxeles que traza es del mismo orden que antes. */

import { distanciaRgb, type Rgb } from "@/lib/logo-compilador";
import type { Mascara } from "@/lib/mascara";

/** Lado largo al que se lleva la imagen antes de trazar (px). */
export const LADO_OBJETIVO = 960;
export const FACTOR_MAXIMO = 4;

/** Qué tanto grano hace falta para correr la mediana: desviación mediana
 *  absoluta de la luminancia contra su mediana 3×3, en niveles de 0-255. */
export const RUIDO_PARA_MEDIANA = 3;

/** LA MEDIANA VA APAGADA — MEDIDO (reglas-vector-confianza, 2026-09-29): con
 *  ella `foto:sombra` bajó a 64 % (color 0.32) y `digital-unitam` a 87 %; sin
 *  ella, 89 % y 90 %. El grano medido por `ruidoDe` incluye el antialias de la
 *  orilla, así que dispara también en arte limpio, y la mediana 3×3 erosiona
 *  los trazos finos. El bilineal ya promedia el grano del JPEG. */
export const CORRER_MEDIANA = false;

/** Binomial 3×3 antes del bilineal (ver el paso 2 bis). */
export const SUAVIZAR_ESCALERA = true;

/** Distancia RGB (la del ERP) por debajo de la cual una tinta de la paleta no
 *  se distingue del fondo por color: en su orilla decide la máscara. */
export const TINTA_COMO_EL_FONDO = 60;

/** Lado largo desde el cual el arte limpio ya se traza ×1 (con el ×2 por
 *  vecino de vtracer, como antes): súper-muestrear no le gana nada medible. */
export const LADO_GRANDE = 640;

/** ×f para este recorte: chico → hasta ×4; grande → ×1. */
export function factorDeSupermuestreo(
  ancho: number,
  alto: number,
  datos?: ArrayLike<number>,
  mascara?: Mascara,
): number {
  const lado = Math.max(ancho, alto);
  if (lado <= 0) return 1;
  if (lado >= LADO_GRANDE) {
    /* Grande: ×1 aunque traiga grano — MEDIDO (reglas-vector-vtracer): ×2
     * bilineal sobre fotos grandes con grano duplicaba los nodos medios
     * (+107 %) sin subir la confianza. `ruidoDe` confunde antialias con grano. */
    void datos;
    void mascara;
    return 1;
  }
  return Math.max(1, Math.min(FACTOR_MAXIMO, Math.round(LADO_OBJETIVO / lado)));
}

const lum = (d: ArrayLike<number>, p: number) =>
  0.299 * d[p * 4]! + 0.587 * d[p * 4 + 1]! + 0.114 * d[p * 4 + 2]!;

function mediana9(v: number[]): number {
  v.sort((a, b) => a - b);
  return v[4]!;
}

/** Grano de la imagen: mediana de |lum − mediana3×3(lum)| sobre la tinta. */
export function ruidoDe(
  datos: ArrayLike<number>,
  ancho: number,
  alto: number,
  tinta: Uint8Array,
): number {
  const muestras: number[] = [];
  const paso = Math.max(1, Math.floor((ancho * alto) / 20000));
  const v: number[] = new Array(9);
  for (let p = 0; p < ancho * alto; p += paso) {
    const x = p % ancho;
    const y = (p / ancho) | 0;
    if (x < 1 || y < 1 || x >= ancho - 1 || y >= alto - 1 || !tinta[p]) continue;
    let k = 0;
    for (let dy = -1; dy <= 1; dy += 1)
      for (let dx = -1; dx <= 1; dx += 1) v[k++] = lum(datos, p + dy * ancho + dx);
    muestras.push(Math.abs(lum(datos, p) - mediana9(v)));
  }
  if (muestras.length === 0) return 0;
  muestras.sort((a, b) => a - b);
  return muestras[(muestras.length / 2) | 0]!;
}

export type Supermuestreado = {
  data: Uint8ClampedArray;
  ancho: number;
  alto: number;
  factor: number;
  /** Cuántos píxeles de color salieron por cada color de la paleta. */
  pixelesPorColor: number[];
  mediana: boolean;
  ruido: number;
  ms: number;
};

/** Imagen ya APLANADA a la paleta (o transparente), agrandada ×`factor`. */
export function supermuestrearYAplanar(
  datos: Uint8ClampedArray | readonly number[],
  ancho: number,
  alto: number,
  paleta: readonly Rgb[],
  factor: number,
  mascara?: Mascara,
): Supermuestreado {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const N = ancho * alto;
  const tinta = new Uint8Array(N);
  let fr = 0,
    fg = 0,
    fb = 0,
    fn = 0;
  for (let p = 0; p < N; p += 1) {
    const esFondo = (mascara ? mascara[p] === false : false) || (datos[p * 4 + 3] ?? 255) < 128;
    if (esFondo) {
      fr += datos[p * 4] ?? 0;
      fg += datos[p * 4 + 1] ?? 0;
      fb += datos[p * 4 + 2] ?? 0;
      fn += 1;
    } else tinta[p] = 1;
  }
  const alfaEntrada = (p: number) => (datos[p * 4 + 3] ?? 255) >= 128;
  /* El color del fondo: el medio de lo que la máscara dejó fuera, salvo lo
   * transparente (su RGB no significa nada). Sin fondo: blanco, que no se usa. */
  let br = 255,
    bg = 255,
    bb = 255;
  {
    let n = 0,
      r = 0,
      g = 0,
      b = 0;
    for (let p = 0; p < N; p += 1)
      if (!tinta[p] && alfaEntrada(p)) {
        r += datos[p * 4]!;
        g += datos[p * 4 + 1]!;
        b += datos[p * 4 + 2]!;
        n += 1;
      }
    if (n > 0) [br, bg, bb] = [r / n, g / n, b / n];
    else if (fn > 0 && paleta.length) {
      /* Todo el fondo es transparente: se usa un color lejano a la paleta. */
      const c = paleta[0]!;
      [br, bg, bb] = [255 - c.r, 255 - c.g, 255 - c.b];
    }
    void fr;
    void fg;
    void fb;
  }

  // 1. Fuente limpia en flotantes.
  const src = new Float32Array(N * 3);
  for (let p = 0; p < N; p += 1) {
    if (tinta[p]) {
      src[p * 3] = datos[p * 4] ?? 0;
      src[p * 3 + 1] = datos[p * 4 + 1] ?? 0;
      src[p * 3 + 2] = datos[p * 4 + 2] ?? 0;
    } else {
      src[p * 3] = br;
      src[p * 3 + 1] = bg;
      src[p * 3 + 2] = bb;
    }
  }

  // 2. Mediana 3×3 sólo con ruido medido.
  const ruido = ruidoDe(datos, ancho, alto, tinta);
  const mediana = CORRER_MEDIANA && ruido >= RUIDO_PARA_MEDIANA;
  if (mediana) {
    const copia = src.slice();
    const v: number[] = new Array(9);
    for (let y = 1; y < alto - 1; y += 1)
      for (let x = 1; x < ancho - 1; x += 1) {
        const p = y * ancho + x;
        for (let c = 0; c < 3; c += 1) {
          let k = 0;
          for (let dy = -1; dy <= 1; dy += 1)
            for (let dx = -1; dx <= 1; dx += 1) v[k++] = copia[(p + dy * ancho + dx) * 3 + c]!;
          src[p * 3 + c] = mediana9(v);
        }
      }
  }

  /* 2 bis. Binomial 3×3 (σ ≈ 0.7 px de la foto) sobre el color y la máscara.
   * POR QUÉ: en arte SIN antialias (un PNG de bordes duros) el bilineal no
   * tiene sub-píxel que recuperar y reproduce la escalera de la rejilla; el
   * ajuste de curvas de `post-proceso` la ve como zigzag y la deja en rectas
   * (medido: `reglas-paquete-arte`, 0 cúbicas). El binomial convierte la
   * escalera en rampa y la orilla al 50 % queda recta o curva de verdad. Una
   * esquina viva se redondea menos de un píxel de la foto, y vtracer la
   * vuelve a marcar como esquina (`cornerThreshold`). */
  const tintaF = new Float32Array(N);
  for (let p = 0; p < N; p += 1) tintaF[p] = tinta[p]!;
  if (SUAVIZAR_ESCALERA) {
    const w = [1, 2, 1];
    const pasar = (v: Float32Array, canales: number) => {
      const t = new Float32Array(v.length);
      for (let y = 0; y < alto; y += 1)
        for (let x = 0; x < ancho; x += 1)
          for (let c = 0; c < canales; c += 1) {
            let a = 0;
            for (let k = -1; k <= 1; k += 1) {
              const xx = Math.min(ancho - 1, Math.max(0, x + k));
              a += w[k + 1]! * v[(y * ancho + xx) * canales + c]!;
            }
            t[(y * ancho + x) * canales + c] = a / 4;
          }
      for (let y = 0; y < alto; y += 1)
        for (let x = 0; x < ancho; x += 1)
          for (let c = 0; c < canales; c += 1) {
            let a = 0;
            for (let k = -1; k <= 1; k += 1) {
              const yy = Math.min(alto - 1, Math.max(0, y + k));
              a += w[k + 1]! * t[(yy * ancho + x) * canales + c]!;
            }
            v[(y * ancho + x) * canales + c] = a / 4;
          }
    };
    pasar(src, 3);
    pasar(tintaF, 1);
  }

  // 3 y 4. Bilineal y aplanado en un solo recorrido.
  const f = Math.max(1, Math.round(factor));
  const A = ancho * f;
  const H = alto * f;
  const salida = new Uint8ClampedArray(A * H * 4);
  const pixelesPorColor = paleta.map(() => 0);
  const fondo: Rgb = { r: br, g: bg, b: bb };
  const px: Rgb = { r: 0, g: 0, b: 0 };
  const pareceFondo = paleta.map((c) => distanciaRgb(c, fondo) < TINTA_COMO_EL_FONDO);
  for (let Y = 0; Y < H; Y += 1) {
    const sy = Math.min(alto - 1, Math.max(0, (Y + 0.5) / f - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(alto - 1, y0 + 1);
    const wy = sy - y0;
    for (let X = 0; X < A; X += 1) {
      const sx = Math.min(ancho - 1, Math.max(0, (X + 0.5) / f - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(ancho - 1, x0 + 1);
      const wx = sx - x0;
      const a = y0 * ancho + x0,
        b = y0 * ancho + x1,
        c = y1 * ancho + x0,
        d = y1 * ancho + x1;
      const wa = (1 - wx) * (1 - wy),
        wb = wx * (1 - wy),
        wc = (1 - wx) * wy,
        wd = wx * wy;
      const m = tintaF[a]! * wa + tintaF[b]! * wb + tintaF[c]! * wc + tintaF[d]! * wd;
      const o = (Y * A + X) * 4;
      if (m <= 1e-6 || paleta.length === 0) continue; // fondo: alfa 0
      px.r = src[a * 3]! * wa + src[b * 3]! * wb + src[c * 3]! * wc + src[d * 3]! * wd;
      px.g =
        src[a * 3 + 1]! * wa + src[b * 3 + 1]! * wb + src[c * 3 + 1]! * wc + src[d * 3 + 1]! * wd;
      px.b =
        src[a * 3 + 2]! * wa + src[b * 3 + 2]! * wb + src[c * 3 + 2]! * wc + src[d * 3 + 2]! * wd;
      let mejor = 0;
      let mejorD = Infinity;
      for (let k = 0; k < paleta.length; k += 1) {
        const dd = distanciaRgb(px, paleta[k]!);
        if (dd < mejorD) {
          mejorD = dd;
          mejor = k;
        }
      }
      /* En la franja de la orilla, el fondo compite como un color más SÓLO si
       * el color que ganó no se confunde con el fondo. Si la tinta ganadora
       * se parece al fondo (blanco sobre fondo claro), el color no puede
       * decidir y MANDA LA MÁSCARA: tinta si la máscara interpolada ≥ 0.5.
       * Ése era el defecto medido en `reglas-vector-calidad`: el blanco
       * encerrado de las letras se iba a transparente en la orilla. */
      if (m < 1 - 1e-6) {
        if (pareceFondo[mejor]) {
          if (m < 0.5) continue;
        } else if (distanciaRgb(px, fondo) < mejorD) continue;
      }
      const el = paleta[mejor]!;
      salida[o] = el.r;
      salida[o + 1] = el.g;
      salida[o + 2] = el.b;
      salida[o + 3] = 255;
      pixelesPorColor[mejor] = (pixelesPorColor[mejor] ?? 0) + 1;
    }
  }
  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    data: salida,
    ancho: A,
    alto: H,
    factor: f,
    pixelesPorColor,
    mediana,
    ruido,
    ms: t1 - t0,
  };
}
