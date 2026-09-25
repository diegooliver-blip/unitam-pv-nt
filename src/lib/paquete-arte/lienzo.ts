/* Un lienzo RGBA en memoria, y una tipografía de puntos para rotularlo.
 *
 * Existe para la tira de la transformación. La tira es un PNG, y un PNG con las
 * cuatro imágenes pegadas y sin decir cuál es cuál no cuenta ninguna historia:
 * hay que poder leer «1 ORIGINAL», «3 FONDO QUITADO». Dibujar texto necesita
 * una fuente, y aquí no hay canvas garantizado, así que la fuente viaja en el
 * archivo: 5 × 7 puntos, mayúsculas y dígitos, suficiente para un rótulo.
 *
 * No es un motor de dibujo. Es lo mínimo para pegar imágenes y poner nombres. */

export type ImagenRgba = { data: Uint8ClampedArray; width: number; height: number };
export type Rgba = readonly [number, number, number, number];

export function colorDeHex(hex: string, alfa = 255): Rgba {
  const h = hex.replace("#", "");
  const largo = h.length === 3;
  const leer = (i: number) =>
    largo
      ? parseInt((h[i] ?? "0").repeat(2), 16)
      : parseInt(h.slice(i * 2, i * 2 + 2) || "0", 16) || 0;
  return [leer(0), leer(1), leer(2), alfa];
}

export const BLANCO: Rgba = [255, 255, 255, 255];
export const NEGRO: Rgba = [17, 17, 17, 255];
export const GRIS: Rgba = [136, 136, 136, 255];

export function crearLienzo(width: number, height: number, fondo: Rgba = BLANCO): ImagenRgba {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let p = 0; p < width * height; p += 1) {
    data[p * 4] = fondo[0];
    data[p * 4 + 1] = fondo[1];
    data[p * 4 + 2] = fondo[2];
    data[p * 4 + 3] = fondo[3];
  }
  return { data, width, height };
}

/** «Encima de», con alfa recto (no premultiplicado), que es lo que guarda un
 *  PNG. Sobre transparente, una orilla a medio cubrir conserva SU color: no se
 *  oscurece hacia el negro del fondo vacío, que a 3000 % de zoom se ve como un
 *  halo gris alrededor de todo el logotipo. */
export function encima(data: Uint8ClampedArray, i: number, c: Rgba, alfa: number): void {
  if (alfa <= 0) return;
  const da = (data[i + 3] ?? 0) / 255;
  const oa = alfa + da * (1 - alfa);
  if (oa <= 0) return;
  const k = (da * (1 - alfa)) / oa;
  const s = alfa / oa;
  data[i] = c[0] * s + (data[i] ?? 0) * k;
  data[i + 1] = c[1] * s + (data[i + 1] ?? 0) * k;
  data[i + 2] = c[2] * s + (data[i + 2] ?? 0) * k;
  data[i + 3] = oa * 255;
}

/** Un píxel encima de otro, respetando el alfa del de arriba. */
export function mezclar(img: ImagenRgba, x: number, y: number, c: Rgba): void {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  encima(img.data, (Math.floor(y) * img.width + Math.floor(x)) * 4, c, c[3] / 255);
}

export function rellenar(
  img: ImagenRgba,
  x0: number,
  y0: number,
  ancho: number,
  alto: number,
  c: Rgba,
): void {
  for (let y = Math.round(y0); y < Math.round(y0 + alto); y += 1) {
    for (let x = Math.round(x0); x < Math.round(x0 + ancho); x += 1) mezclar(img, x, y, c);
  }
}

export function marco(
  img: ImagenRgba,
  x0: number,
  y0: number,
  ancho: number,
  alto: number,
  c: Rgba,
  grosor = 1,
): void {
  rellenar(img, x0, y0, ancho, grosor, c);
  rellenar(img, x0, y0 + alto - grosor, ancho, grosor, c);
  rellenar(img, x0, y0, grosor, alto, c);
  rellenar(img, x0 + ancho - grosor, y0, grosor, alto, c);
}

/** El cuadriculado que en cualquier editor significa «aquí no hay fondo». Sin
 *  él, el panel del fondo quitado se ve idéntico al del recorte sobre blanco y
 *  la tira deja de contar lo que pasó. */
export function ajedrez(
  img: ImagenRgba,
  x0: number,
  y0: number,
  ancho: number,
  alto: number,
  tam = 8,
): void {
  const claro: Rgba = [255, 255, 255, 255];
  const oscuro: Rgba = [226, 226, 226, 255];
  for (let y = 0; y < alto; y += tam) {
    for (let x = 0; x < ancho; x += tam) {
      const par = (Math.floor(x / tam) + Math.floor(y / tam)) % 2 === 0;
      rellenar(
        img,
        x0 + x,
        y0 + y,
        Math.min(tam, ancho - x),
        Math.min(tam, alto - y),
        par ? claro : oscuro,
      );
    }
  }
}

export const tieneTransparencia = (img: ImagenRgba): boolean => {
  for (let p = 3; p < img.data.length; p += 4) if ((img.data[p] ?? 255) < 250) return true;
  return false;
};

/** Pega una imagen dentro de una caja, sin deformarla: escala para CABER y
 *  centra. Es la misma regla del encaje del vector, y por el mismo motivo. */
export function dibujarDentro(
  destino: ImagenRgba,
  fuente: ImagenRgba,
  x0: number,
  y0: number,
  ancho: number,
  alto: number,
): { x: number; y: number; ancho: number; alto: number } {
  const escala = Math.min(ancho / fuente.width, alto / fuente.height);
  const w = Math.max(1, Math.round(fuente.width * escala));
  const h = Math.max(1, Math.round(fuente.height * escala));
  const dx = Math.round(x0 + (ancho - w) / 2);
  const dy = Math.round(y0 + (alto - h) / 2);
  for (let y = 0; y < h; y += 1) {
    const sy = Math.min(fuente.height - 1, Math.floor((y / h) * fuente.height));
    for (let x = 0; x < w; x += 1) {
      const sx = Math.min(fuente.width - 1, Math.floor((x / w) * fuente.width));
      const i = (sy * fuente.width + sx) * 4;
      mezclar(destino, dx + x, dy + y, [
        fuente.data[i] ?? 0,
        fuente.data[i + 1] ?? 0,
        fuente.data[i + 2] ?? 0,
        fuente.data[i + 3] ?? 0,
      ]);
    }
  }
  return { x: dx, y: dy, ancho: w, alto: h };
}

/* ── La tipografía de puntos ─────────────────────────────────────────────── */

/* 5 × 7. Se escribe con almohadillas a propósito: una fuente en hexadecimal no
 * se puede revisar de un vistazo, y ésta sí. */
const GLIFOS: Readonly<Record<string, string>> = {
  " ": "00000/00000/00000/00000/00000/00000/00000",
  A: "01110/10001/10001/11111/10001/10001/10001",
  B: "11110/10001/10001/11110/10001/10001/11110",
  C: "01110/10001/10000/10000/10000/10001/01110",
  D: "11110/10001/10001/10001/10001/10001/11110",
  E: "11111/10000/10000/11110/10000/10000/11111",
  F: "11111/10000/10000/11110/10000/10000/10000",
  G: "01110/10001/10000/10111/10001/10001/01111",
  H: "10001/10001/10001/11111/10001/10001/10001",
  I: "01110/00100/00100/00100/00100/00100/01110",
  J: "00111/00010/00010/00010/00010/10010/01100",
  K: "10001/10010/10100/11000/10100/10010/10001",
  L: "10000/10000/10000/10000/10000/10000/11111",
  M: "10001/11011/10101/10101/10001/10001/10001",
  N: "10001/11001/10101/10011/10001/10001/10001",
  O: "01110/10001/10001/10001/10001/10001/01110",
  P: "11110/10001/10001/11110/10000/10000/10000",
  Q: "01110/10001/10001/10001/10101/10010/01101",
  R: "11110/10001/10001/11110/10100/10010/10001",
  S: "01111/10000/10000/01110/00001/00001/11110",
  T: "11111/00100/00100/00100/00100/00100/00100",
  U: "10001/10001/10001/10001/10001/10001/01110",
  V: "10001/10001/10001/10001/10001/01010/00100",
  W: "10001/10001/10001/10101/10101/11011/10001",
  X: "10001/10001/01010/00100/01010/10001/10001",
  Y: "10001/10001/01010/00100/00100/00100/00100",
  Z: "11111/00001/00010/00100/01000/10000/11111",
  "0": "01110/10001/10011/10101/11001/10001/01110",
  "1": "00100/01100/00100/00100/00100/00100/01110",
  "2": "01110/10001/00001/00010/00100/01000/11111",
  "3": "11111/00010/00100/00010/00001/10001/01110",
  "4": "00010/00110/01010/10010/11111/00010/00010",
  "5": "11111/10000/11110/00001/00001/10001/01110",
  "6": "00110/01000/10000/11110/10001/10001/01110",
  "7": "11111/00001/00010/00100/01000/01000/01000",
  "8": "01110/10001/10001/01110/10001/10001/01110",
  "9": "01110/10001/10001/01111/00001/00010/01100",
  ".": "00000/00000/00000/00000/00000/01100/01100",
  ",": "00000/00000/00000/00000/01100/01100/01000",
  "-": "00000/00000/00000/11111/00000/00000/00000",
  "+": "00000/00100/00100/11111/00100/00100/00000",
  "/": "00001/00010/00010/00100/01000/01000/10000",
  ":": "00000/01100/01100/00000/01100/01100/00000",
  "(": "00010/00100/01000/01000/01000/00100/00010",
  ")": "01000/00100/00010/00010/00010/00100/01000",
  "%": "11001/11010/00010/00100/01000/01011/10011",
  "*": "00000/10101/01110/11111/01110/10101/00000",
  "?": "01110/10001/00001/00010/00100/00000/00100",
  "!": "00100/00100/00100/00100/00100/00000/00100",
};

const ANCHO_GLIFO = 5;
const ALTO_GLIFO = 7;
const ESPACIO = 1;

/** Sin acentos y en mayúsculas: la fuente tiene lo que tiene, y una letra que
 *  no está se dibuja como `*` en vez de desaparecer sin avisar. */
export const normalizarRotulo = (t: string): string =>
  t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/×/g, "X")
    .replace(/[·•]/g, "-")
    .replace(/[—–]/g, "-")
    .replace(/²/g, "2")
    .toUpperCase();

export const anchoDeRotulo = (texto: string, escala = 1): number =>
  normalizarRotulo(texto).length * (ANCHO_GLIFO + ESPACIO) * escala - ESPACIO * escala;

export const altoDeRotulo = (escala = 1): number => ALTO_GLIFO * escala;

export function rotular(
  img: ImagenRgba,
  texto: string,
  x0: number,
  y0: number,
  color: Rgba = NEGRO,
  escala = 2,
): void {
  const limpio = normalizarRotulo(texto);
  let cursor = x0;
  for (const letra of limpio) {
    const glifo = GLIFOS[letra] ?? GLIFOS["*"];
    const filas = (glifo ?? "").split("/");
    for (let fy = 0; fy < filas.length; fy += 1) {
      const fila = filas[fy] ?? "";
      for (let fx = 0; fx < fila.length; fx += 1) {
        if (fila[fx] !== "1") continue;
        rellenar(img, cursor + fx * escala, y0 + fy * escala, escala, escala, color);
      }
    }
    cursor += (ANCHO_GLIFO + ESPACIO) * escala;
  }
}
