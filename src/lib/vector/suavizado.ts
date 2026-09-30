/* APLANAR TEXTURA, CONSERVAR BORDES · antes de separar el fondo y cuantizar.
 *
 * El defecto (entrenamiento 01/02/03, 2026-09-30): la textura se trataba como
 * COLOR. Las arrugas del plástico de Svetia salían como manchas grises dentro
 * del círculo blanco; cada puntada del bordado de Kinenergy era una forma y
 * las letras salían dentadas; en Kingston había parches gris claro dentro de
 * las letras. El trazo es fiel a los píxeles, y los píxeles traían relieve.
 *
 * Filtro bilateral: cada píxel se promedia con sus vecinos PARECIDOS (peso
 * gaussiano por distancia de color), así que la variación chica de una región
 * —puntada, arruga, grano del JPEG— se aplana, y el salto grande de una
 * orilla —letra contra fondo— no se cruza. No mueve bordes ni inventa color:
 * cada píxel sale como promedio de píxeles vecinos de su mismo color.
 *
 * El radio va con el tamaño del recorte (`radioDeSuavizado`): la textura de
 * una foto de 1000 px mide varios píxeles; en un logotipo limpio de 300 px el
 * radio es 1 y el filtro casi no toca nada. */

export type ImagenRgba = { data: Uint8ClampedArray; width: number; height: number };

/** Distancia de color (RGB) a la que el peso cae a e^-½. 22 aplana la puntada
 *  y la arruga (variaciones de 10–30) y deja intacto un borde de tinta (> 60). */
export const SIGMA_DE_COLOR = 22;
/** Pasadas del filtro: dos aplanan el relieve de la puntada sin redondear esquinas. */
export const PASADAS_DE_SUAVIZADO = 2;
/** Ruido del marco (`ruidoDelMarco`) desde el que hay textura que aplanar.
 *  Arte sintético y degradados miden 0; el plástico de 02 mide 1.7 y la tela
 *  de 03 más de 15. */
export const RUIDO_DE_TEXTURA = 1;

/** Un píxel de radio por cada 250 px del lado menor, entre 1 y 3. */
export function radioDeSuavizado(ancho: number, alto: number): number {
  return Math.max(1, Math.min(3, Math.round(Math.min(ancho, alto) / 250)));
}

export function suavizarTextura(
  imagen: ImagenRgba,
  opciones: { radio?: number; sigma?: number; pasadas?: number } = {},
): ImagenRgba {
  const { width: W, height: H } = imagen;
  const radio = opciones.radio ?? radioDeSuavizado(W, H);
  const sigma = opciones.sigma ?? SIGMA_DE_COLOR;
  const pasadas = opciones.pasadas ?? PASADAS_DE_SUAVIZADO;
  const k2 = 1 / (2 * sigma * sigma);
  /* Tabla del peso por distancia² de color (hasta 3·255²), en pasos de 16. */
  const LIM = Math.ceil((9 * sigma * sigma) / 16);
  const peso = new Float32Array(LIM + 1);
  for (let i = 0; i <= LIM; i += 1) peso[i] = Math.exp(-i * 16 * k2);
  const ps = new Float32Array((2 * radio + 1) ** 2);
  for (let dy = -radio, j = 0; dy <= radio; dy += 1)
    for (let dx = -radio; dx <= radio; dx += 1, j += 1)
      ps[j] = Math.exp(-(dx * dx + dy * dy) / (2 * radio * radio));
  let src = imagen.data;
  for (let pasada = 0; pasada < pasadas; pasada += 1) {
    const out = new Uint8ClampedArray(src.length);
    for (let y = 0; y < H; y += 1)
      for (let x = 0; x < W; x += 1) {
        const p = (y * W + x) * 4;
        const r0 = src[p]!;
        const g0 = src[p + 1]!;
        const b0 = src[p + 2]!;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let sw = 0;
        for (let dy = -radio, j = 0; dy <= radio; dy += 1) {
          const yy = y + dy;
          if (yy < 0 || yy >= H) {
            j += 2 * radio + 1;
            continue;
          }
          for (let dx = -radio; dx <= radio; dx += 1, j += 1) {
            const xx = x + dx;
            if (xx < 0 || xx >= W) continue;
            const q = (yy * W + xx) * 4;
            if (src[q + 3]! < 128 !== src[p + 3]! < 128) continue; // no cruza el alfa
            const dr = src[q]! - r0;
            const dg = src[q + 1]! - g0;
            const db = src[q + 2]! - b0;
            const d = (dr * dr + dg * dg + db * db) >> 4;
            if (d > LIM) continue;
            const w = peso[d]! * ps[j]!;
            sr += src[q]! * w;
            sg += src[q + 1]! * w;
            sb += src[q + 2]! * w;
            sw += w;
          }
        }
        out[p] = sr / sw;
        out[p + 1] = sg / sw;
        out[p + 2] = sb / sw;
        out[p + 3] = src[p + 3]!;
      }
    src = out;
  }
  return { data: src, width: W, height: H };
}
