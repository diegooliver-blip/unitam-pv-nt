/* Las mediciones con que se juzga un diseño de puntadas.
 *
 * Están aquí y no en el eval porque las usa también la demo (y las usará la
 * pantalla): un diseño que no cubre su forma o que se sale de ella no se
 * entrega, y eso se mide igual en todas partes.
 *
 * MÓDULO PURO. */

import type { Diseno, ObjetoDigitalizado } from "@/lib/puntadas/diseno";
import { barrer, dentroDeForma, dist, distanciaAOrilla, type Pt } from "@/lib/puntadas/geometria";

/** Radio que cubre un hilo de cara: la mitad del hilo aplastado (~0.42 mm,
 *  `trueview.ts`) más un margen para la separación entre filas. Un punto a
 *  más de esto de toda puntada de cara es tela a la vista. */
export const RADIO_DE_COBERTURA_MM = 0.25;

/** Las puntadas (segmentos) de un objeto, por capa. */
export function segmentosDe(
  d: Diseno,
  objeto: number,
  capa?: "cara" | "base" | "traslado",
): [Pt, Pt][] {
  const segs: [Pt, Pt][] = [];
  let previo: Pt | null = null;
  for (const c of d.comandos) {
    if (c.tipo === "stitch") {
      if (previo && c.objeto === objeto && (capa === undefined || c.capa === capa))
        segs.push([previo, c]);
      previo = c;
    } else previo = c.tipo === "jump" ? c : null;
  }
  return segs;
}

/** Qué fracción del área de la forma queda a menos de `radio` de una puntada
 *  de cara. Se muestrea en una rejilla de `paso` mm. */
export function cobertura(
  d: Diseno,
  o: ObjetoDigitalizado,
  paso = 0.1,
  radio = RADIO_DE_COBERTURA_MM,
): number {
  const f = o.forma;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of f.exterior) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  x0 -= 1;
  y0 -= 1;
  const w = Math.ceil((x1 - x0 + 2) / paso);
  const h = Math.ceil((y1 - y0 + 2) / paso);
  const tapado = new Uint8Array(w * h);
  for (const [a, b] of segmentosDe(d, o.id, "cara")) {
    const ia = Math.max(0, Math.floor((Math.min(a.x, b.x) - radio - x0) / paso));
    const ib = Math.min(w - 1, Math.ceil((Math.max(a.x, b.x) + radio - x0) / paso));
    const ja = Math.max(0, Math.floor((Math.min(a.y, b.y) - radio - y0) / paso));
    const jb = Math.min(h - 1, Math.ceil((Math.max(a.y, b.y) + radio - y0) / paso));
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const L2 = vx * vx + vy * vy || 1e-12;
    for (let j = ja; j <= jb; j += 1)
      for (let i = ia; i <= ib; i += 1) {
        const px = x0 + (i + 0.5) * paso - a.x;
        const py = y0 + (j + 0.5) * paso - a.y;
        const t = Math.max(0, Math.min(1, (px * vx + py * vy) / L2));
        if (Math.hypot(px - t * vx, py - t * vy) <= radio) tapado[j * w + i] = 1;
      }
  }
  /* El área se recorre por filas horizontales (par-impar): sin preguntar
   * punto por punto si está dentro, que con millones de puntos no acaba. */
  let total = 0;
  let cubiertos = 0;
  for (const fila of barrer(f, 0, paso).filas) {
    const j = Math.floor((fila.y - y0) / paso);
    for (const [a, b] of fila.tramos)
      for (let x = Math.ceil((a - x0) / paso - 0.5) + 0.5; x0 + x * paso < b; x += 1) {
        const i = Math.floor(x);
        if (i < 0 || i >= w || j < 0 || j >= h) continue;
        total += 1;
        if (tapado[j * w + i]) cubiertos += 1;
      }
  }
  return total > 0 ? cubiertos / total : 1;
}

/** La puntada que más se sale de su forma, en mm (0 si todas caen dentro). */
export function peorSalida(d: Diseno, o: ObjetoDigitalizado): number {
  let peor = 0;
  for (const [, b] of segmentosDe(d, o.id))
    if (!dentroDeForma(b, o.forma)) peor = Math.max(peor, distanciaAOrilla(b, o.forma));
  return peor;
}

export function puntadaMasLarga(
  d: Diseno,
  objeto?: number,
  capa?: "cara" | "base" | "traslado",
): number {
  let m = 0;
  const ids = objeto === undefined ? d.objetos.map((o) => o.id) : [objeto];
  for (const id of ids) for (const [a, b] of segmentosDe(d, id, capa)) m = Math.max(m, dist(a, b));
  return m;
}

/** Espaciado efectivo de la cara: área de la forma entre largo de hilo de
 *  cara. Una trama de filas a `s` mm deja 1/s mm de hilo por mm²; aquí se
 *  invierte. Es la densidad que importa (cuánto hilo cae en la tela), sin
 *  depender de cómo se partió cada fila en puntadas. */
export function espaciadoEfectivo(d: Diseno, o: ObjetoDigitalizado): number {
  let hilo = 0;
  for (const [a, b] of segmentosDe(d, o.id, "cara")) hilo += dist(a, b);
  return hilo > 0 ? o.areaMm2 / hilo : Infinity;
}
