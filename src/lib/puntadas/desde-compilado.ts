/* Del vector del compilador a capas de hilo en milímetros.
 *
 * La entrada es el `Trazo` ya limpio de `compilarVector` (`vector/compilar.ts`):
 * los mismos contornos que salen en `logo.svg`, un grupo por color, con sus
 * huecos marcados. No se vectoriza de nuevo: se escala a la medida pedida y se
 * agrupa cada hueco con su exterior.
 *
 * LA MEDIDA LA DA QUIEN PIDE, NO EL LIENZO. `encaje` escala para caber en el
 * lienzo de la posición; aquí se pide un ancho en mm (el del pedido o el de
 * la comparación con Wilcom) y la escala sale de la caja de la tinta. */

import { simplificarAnillo } from "@/lib/vector/post-proceso";
import { areaDeForma, formasDeContornos, type CapaDeHilo, type Pt } from "@/lib/puntadas/geometria";

type TrazoMinimo = {
  capas: readonly {
    hex: string;
    contornos: readonly { puntos: readonly Pt[]; hueco: boolean }[];
  }[];
};

export const TOLERANCIA_MM = 0.05;

export function capasDesdeTrazo(trazo: TrazoMinimo, anchoMm: number): CapaDeHilo[] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  for (const capa of trazo.capas)
    for (const c of capa.contornos)
      for (const p of c.puntos) {
        x0 = Math.min(x0, p.x);
        x1 = Math.max(x1, p.x);
        y0 = Math.min(y0, p.y);
      }
  if (!Number.isFinite(x0) || x1 <= x0) return [];
  const escala = anchoMm / (x1 - x0);
  /* El trazo llega con un vértice por píxel (un círculo de 512 px trae 3000).
   * A 0.05 mm —un octavo del ancho del hilo— la forma no se mueve y la
   * geometría de puntadas corre diez veces más rápido. */
  const tolerancia = TOLERANCIA_MM / escala;

  /* Un color es un hilo: dos entradas de la paleta con el mismo hex se funden
   * (igual que en `postProcesar`). */
  const porHex = new Map<string, { puntos: Pt[]; hueco: boolean }[]>();
  for (const capa of trazo.capas) {
    const lista = porHex.get(capa.hex) ?? [];
    for (const c of capa.contornos)
      lista.push({
        hueco: c.hueco,
        puntos: simplificarAnillo(c.puntos, tolerancia).map((p) => ({
          x: (p.x - x0) * escala,
          y: (p.y - y0) * escala,
        })),
      });
    porHex.set(capa.hex, lista);
  }
  /* El orden de bordado es el del SVG: la capa de más área primero (el fondo
   * debajo, el detalle encima). */
  return [...porHex.entries()]
    .map(([hex, contornos]) => ({ hex, formas: formasDeContornos(contornos) }))
    .map((c) => ({ ...c, area: c.formas.reduce((s, f) => s + areaDeForma(f), 0) }))
    .sort((a, b) => b.area - a.area)
    .map(({ hex, formas }) => ({ hex, formas }));
}
