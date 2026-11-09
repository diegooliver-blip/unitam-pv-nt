/* A DÓNDE CAE EL LOGOTIPO ARRASTRADO · geometría pura, sin DOM (v44, R1 · R7).
 *
 * El gesto (`useArrastreDelLogo`) mide los destinos UNA vez al empezar y, en
 * cada cuadro, sólo pregunta aquí. Aquí no se decide la POSICIÓN: el destino
 * es una ZONA (`parte`); la posición la decide `posicionPrincipal`.
 *
 *  - Caja (una fila de la lista, un bordado ya puesto): gana si el dedo está
 *    dentro.
 *  - Punto (el punto verde de una región): el más cercano al centro del
 *    logotipo, a ≤ `RADIO_IMAN` px (el imán del 2026-10-23).
 *  - SIN PARPADEO entre dos zonas vecinas: la zona actual se queda mientras el
 *    dedo siga en su imán y la otra no esté claramente (> `HISTERESIS` px) más
 *    cerca. */

/** Soltar a ≤ 60 px de un punto cae en él (Diego, 2026-10-23). */
export const RADIO_IMAN = 60;
/** Cuánto más cerca tiene que estar otra zona para quitarle el destino a la actual. */
export const HISTERESIS = 12;

export type DestinoMedido = {
  /** La zona: el nombre de la fila («Pecho derecho») o «Fila#clave». */
  parte: string;
  /** El nombre limpio que se enseña arriba del dedo. */
  nombre: string;
  tipo: "punto" | "caja";
  cx: number;
  cy: number;
  /** Sólo las cajas. */
  izq?: number;
  arr?: number;
  der?: number;
  aba?: number;
  /** R4: la zona no tiene posición principal disponible. */
  disponible: boolean;
};

const dentro = (d: DestinoMedido, x: number, y: number) =>
  d.tipo === "caja" && x >= d.izq! && x <= d.der! && y >= d.arr! && y <= d.aba!;

/** El destino bajo (x, y), o `null`. `actual` es la zona que ya estaba
 *  iluminada (para no parpadear). */
export function destinoEn(
  x: number,
  y: number,
  destinos: readonly DestinoMedido[],
  actual: string | null = null,
): DestinoMedido | null {
  /* Una caja bajo el dedo manda (la más chica: la más específica). */
  let caja: DestinoMedido | null = null;
  for (const d of destinos)
    if (dentro(d, x, y)) {
      const area = (d.der! - d.izq!) * (d.aba! - d.arr!);
      if (!caja || area < (caja.der! - caja.izq!) * (caja.aba! - caja.arr!)) caja = d;
    }
  if (caja) return caja;
  let mejor: DestinoMedido | null = null;
  let dMejor = Infinity;
  let dActual = Infinity;
  let elActual: DestinoMedido | null = null;
  for (const d of destinos) {
    if (d.tipo !== "punto") continue;
    const dist = Math.hypot(d.cx - x, d.cy - y);
    if (dist > RADIO_IMAN) continue;
    if (dist < dMejor) {
      dMejor = dist;
      mejor = d;
    }
    if (d.parte === actual) {
      dActual = dist;
      elActual = d;
    }
  }
  if (elActual && mejor && mejor !== elActual && dActual - dMejor <= HISTERESIS) return elActual;
  return mejor;
}
