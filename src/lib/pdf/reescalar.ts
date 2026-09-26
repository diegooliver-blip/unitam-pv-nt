/* Reescalar una imagen a lo que de verdad se imprime, ANTES de meterla al PDF.
 *
 * POR QUÉ. La foto que sube el cliente sale de un celular: 3000 px de ancho y
 * cientos de KB. En la hoja ocupa 60 mm. A 200 ppp eso son 472 px; todo lo que
 * pase de ahí es peso que el PDF arrastra sin que nadie lo pueda ver impreso, y
 * el PDF tiene un tope (`MAX_BYTES_DEL_PDF`) porque se manda por WhatsApp.
 *
 * CON QUÉ. `@pdf-lib/upng`, el mismo decodificador que `pdf-lib` ya usa por
 * dentro para `embedPng`: no entra ninguna dependencia nueva, y corre igual en
 * Node y en el Safari del iPad (sin canvas, que en Node no existe).
 *
 * SIN PÉRDIDA DE COLOR. Promedio por caja (cada píxel nuevo es la media de los
 * que cubre) y PNG sin cuantizar: la imagen solo pierde resolución, nunca
 * colores —el color es justo lo que se compara contra los hilos—. El alfa se
 * promedia premultiplicado para que el borde del recorte no se ensucie de
 * negro.
 *
 * LO QUE NO SE PUEDE LEER SE DEVUELVE TAL CUAL. Un JPEG o un PNG que el
 * decodificador no entiende no se reescala: se entrega entero y `embedPng` /
 * `embedJpg` deciden. Reescalar nunca debe ser la razón de que una imagen se
 * caiga del documento.
 */
import * as UPNGns from "@pdf-lib/upng";

type Upng = typeof UPNGns;
/* El paquete exporta `default` en tiempo de ejecución y solo nombres en sus
 * tipos, y según quién lo cargue (Vite en ESM, Node desde CommonJS) el objeto
 * de verdad queda a uno o dos `default` de profundidad. Se busca el que tenga
 * `decode`. */
function resolverUpng(m: unknown): Upng {
  let x = m as { decode?: unknown; default?: unknown } | undefined;
  for (let i = 0; i < 3 && x && typeof x.decode !== "function"; i += 1) {
    x = x.default as typeof x;
  }
  return x as Upng;
}
export const UPNG: Upng = resolverUpng(UPNGns);

/** Milímetros impresos → píxeles a una resolución dada. */
export const pxParaImprimir = (anchoMm: number, ppp = 200): number =>
  Math.round((anchoMm / 25.4) * ppp);

export type Reescalada = {
  bytes: Uint8Array;
  ancho: number;
  alto: number;
  /** `true` si se redujo; `false` si ya cabía o no se pudo leer. */
  reducida: boolean;
};

/** Reduce un PNG a `anchoMaxPx` de ancho como máximo. Nunca lo agranda. */
export function reescalarPng(bytes: Uint8Array, anchoMaxPx: number): Reescalada | null {
  let img;
  try {
    const copia = bytes.slice().buffer;
    img = UPNG.decode(copia);
  } catch {
    return null;
  }
  const { width: w, height: h } = img;
  if (w <= anchoMaxPx || w <= 0 || h <= 0) {
    return { bytes, ancho: w, alto: h, reducida: false };
  }
  const cuadro = UPNG.toRGBA8(img)[0];
  if (!cuadro) return null;
  const rgba = new Uint8Array(cuadro);
  const nw = Math.max(1, anchoMaxPx);
  const nh = Math.max(1, Math.round((h * nw) / w));
  const sal = new Uint8Array(nw * nh * 4);
  const fx = w / nw;
  const fy = h / nh;
  for (let y = 0; y < nh; y += 1) {
    const y0 = Math.floor(y * fy);
    const y1 = Math.max(y0 + 1, Math.min(h, Math.floor((y + 1) * fy)));
    for (let x = 0; x < nw; x += 1) {
      const x0 = Math.floor(x * fx);
      const x1 = Math.max(x0 + 1, Math.min(w, Math.floor((x + 1) * fx)));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let yy = y0; yy < y1; yy += 1) {
        let i = (yy * w + x0) * 4;
        for (let xx = x0; xx < x1; xx += 1) {
          const al = rgba[i + 3] ?? 0;
          r += (rgba[i] ?? 0) * al;
          g += (rgba[i + 1] ?? 0) * al;
          b += (rgba[i + 2] ?? 0) * al;
          a += al;
          n += 1;
          i += 4;
        }
      }
      const o = (y * nw + x) * 4;
      if (a > 0) {
        sal[o] = Math.round(r / a);
        sal[o + 1] = Math.round(g / a);
        sal[o + 2] = Math.round(b / a);
      }
      sal[o + 3] = Math.round(a / n);
    }
  }
  const png = new Uint8Array(UPNG.encode([sal.buffer], nw, nh, 0));
  /* Si por lo que sea el PNG reducido pesa más que el original, se queda el
   * original: el propósito de esto es bajar el peso, no cumplir un ancho. */
  if (png.length >= bytes.length) return { bytes, ancho: w, alto: h, reducida: false };
  return { bytes: png, ancho: nw, alto: nh, reducida: true };
}
