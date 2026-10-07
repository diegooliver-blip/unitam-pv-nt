/* ── LA CAJA CORTA: crecer hacia los renglones vecinos ───────────────────
 *
 * EL CASO (banco del laboratorio, split calibración): la caja ubicada toma el
 * símbolo o una palabra y deja fuera un renglón de texto o la otra mitad del
 * logotipo (`sin-obra808`, `sin-propio-5`, `tela-oscura-06`, `baja-*-roga`).
 *
 * CÓMO: el fondo es la mediana de un anillo alrededor de la caja (si el anillo
 * no es parejo —textura, estampado— no se crece). Es tinta lo que se aleja del
 * fondo. En una ventana de `ALCANCE_DEL_RENGLON` × el lado menor de la caja se
 * buscan piezas de tinta que (a) no toquen la orilla de la ventana (eso es
 * escena, costura o etiqueta), (b) no sean más grandes que la caja (otra
 * marca), y (c) estén alineadas como renglón: su proyección se monta sobre la
 * de la caja en el eje que corresponde. La caja crece a la unión, con tope
 * `CRECIMIENTO_MAXIMO` del área. Sólo PROPONE la caja: el recorte lo hace el
 * pre-análisis con ella como pista, o no se hace. */

import type { Caja, ImagenRgba } from "@/lib/vector/pre-analisis";

/** Conmutador del laboratorio. */
export const CRECER_LA_CAJA = { activo: true };
/** Ventana de búsqueda, en lados menores de la caja (≈ 1–1.5 renglones). */
export const ALCANCE_DEL_RENGLON = 0.5;
/** Ancho del anillo que da el fondo, en lados menores de la caja. */
export const ANILLO_DEL_FONDO = 0.2;
/** Fondo no parejo: mediana de la distancia al fondo en el anillo (RGB). */
export const FONDO_NO_PAREJO = 22;
/** Tinta: a esta distancia del fondo o más (RGB), o 3× la dispersión. */
export const DISTANCIA_DE_TINTA = 60;
/** La caja crecida no pasa de este múltiplo del área de la original. */
export const CRECIMIENTO_MAXIMO = 2.6;
/** Proyección montada: basta que la pieza se monte sobre la caja en un eje (una letra de un renglón más ancho que el símbolo). */
export const MONTADO_DEL_RENGLON = 0.01;
/** Lado largo de la rejilla de trabajo, px. */
const LADO_DE_TRABAJO = 640;

export function cajaCrecida(foto: ImagenRgba, c: Caja): Caja | null {
  if (!CRECER_LA_CAJA.activo) return null;
  const { width: W, height: H, data } = foto;
  const s = Math.min(1, LADO_DE_TRABAJO / Math.max(W, H));
  const w = Math.max(1, Math.round(W * s)),
    h = Math.max(1, Math.round(H * s));
  const px = (x: number, y: number): [number, number, number] => {
    const k = (Math.min(H - 1, Math.floor(y / s)) * W + Math.min(W - 1, Math.floor(x / s))) * 4;
    return [data[k]!, data[k + 1]!, data[k + 2]!];
  };
  const bx0 = Math.floor(c.x * s),
    by0 = Math.floor(c.y * s);
  const bx1 = Math.ceil((c.x + c.ancho) * s),
    by1 = Math.ceil((c.y + c.alto) * s);
  const lado = Math.min(bx1 - bx0, by1 - by0);
  if (lado < 8) return null;
  // 1. Fondo: mediana del anillo.
  const a = Math.max(2, Math.round(lado * ANILLO_DEL_FONDO));
  const r: number[][] = [[], [], []];
  for (let y = Math.max(0, by0 - a); y < Math.min(h, by1 + a); y += 1)
    for (let x = Math.max(0, bx0 - a); x < Math.min(w, bx1 + a); x += 1) {
      if (x >= bx0 && x < bx1 && y >= by0 && y < by1) continue;
      const p = px(x, y);
      r[0]!.push(p[0]);
      r[1]!.push(p[1]);
      r[2]!.push(p[2]);
    }
  if (r[0]!.length < 50) return null;
  const med = (v: number[]) => v.sort((u, t) => u - t)[v.length >> 1]!;
  const fondo = [med([...r[0]!]), med([...r[1]!]), med([...r[2]!])];
  const dist = (p: number[]) => Math.hypot(p[0]! - fondo[0]!, p[1]! - fondo[1]!, p[2]! - fondo[2]!);
  const disp = med(r[0]!.map((_, i) => dist([r[0]![i]!, r[1]![i]!, r[2]![i]!])));
  if (disp > FONDO_NO_PAREJO) return null;
  const umbral = Math.max(DISTANCIA_DE_TINTA, 3 * disp);
  // 2. Ventana y tinta.
  const g = Math.max(3, Math.round(lado * ALCANCE_DEL_RENGLON));
  const wx0 = Math.max(0, bx0 - g),
    wy0 = Math.max(0, by0 - g);
  const wx1 = Math.min(w, bx1 + g),
    wy1 = Math.min(h, by1 + g);
  const ww = wx1 - wx0,
    wh = wy1 - wy0;
  const tinta = new Uint8Array(ww * wh);
  for (let y = 0; y < wh; y += 1)
    for (let x = 0; x < ww; x += 1) if (dist(px(x + wx0, y + wy0)) >= umbral) tinta[y * ww + x] = 1;
  // 3. Piezas (8-vecinos).
  const visto = new Uint8Array(ww * wh);
  let nx0 = bx0,
    ny0 = by0,
    nx1 = bx1,
    ny1 = by1;
  const pila: number[] = [];
  for (let s0 = 0; s0 < tinta.length; s0 += 1) {
    if (!tinta[s0] || visto[s0]) continue;
    let x0 = ww,
      y0 = wh,
      x1 = -1,
      y1 = -1,
      n = 0,
      orilla = false;
    visto[s0] = 1;
    pila.push(s0);
    while (pila.length) {
      const q = pila.pop()!;
      n += 1;
      const x = q % ww,
        y = (q / ww) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x === 0 || y === 0 || x === ww - 1 || y === wh - 1) orilla = true;
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx,
            yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= ww || yy >= wh) continue;
          const t = yy * ww + xx;
          if (tinta[t] && !visto[t]) {
            visto[t] = 1;
            pila.push(t);
          }
        }
    }
    // Coordenadas de la rejilla.
    x0 += wx0;
    x1 += wx0 + 1;
    y0 += wy0;
    y1 += wy0 + 1;
    const fuera = x0 < bx0 || y0 < by0 || x1 > bx1 || y1 > by1;
    if (!fuera || orilla || n < 3) continue;
    if (x1 - x0 > bx1 - bx0 || y1 - y0 > by1 - by0) continue; // más grande que la caja: otra cosa
    const montaX = (Math.min(x1, bx1) - Math.max(x0, bx0)) / (x1 - x0);
    const montaY = (Math.min(y1, by1) - Math.max(y0, by0)) / (y1 - y0);
    if (montaX < MONTADO_DEL_RENGLON && montaY < MONTADO_DEL_RENGLON) continue;
    nx0 = Math.min(nx0, x0);
    ny0 = Math.min(ny0, y0);
    nx1 = Math.max(nx1, x1);
    ny1 = Math.max(ny1, y1);
  }
  if (nx0 === bx0 && ny0 === by0 && nx1 === bx1 && ny1 === by1) return null;
  if ((nx1 - nx0) * (ny1 - ny0) > CRECIMIENTO_MAXIMO * (bx1 - bx0) * (by1 - by0)) return null;
  const X0 = Math.max(0, Math.min(c.x, nx0 / s)),
    Y0 = Math.max(0, Math.min(c.y, ny0 / s));
  const X1 = Math.min(W, Math.max(c.x + c.ancho, nx1 / s)),
    Y1 = Math.min(H, Math.max(c.y + c.alto, ny1 / s));
  return { x: X0, y: Y0, ancho: X1 - X0, alto: Y1 - Y0 };
}
