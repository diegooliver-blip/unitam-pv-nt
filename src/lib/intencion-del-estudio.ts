/* LO QUE SE PIDIÓ DESDE LA HOJA DEL PEDIDO PARA EL ESTUDIO DE BORDADO.
 *
 * Diego, 2026-12-14: «si están en el carrito, que ahí mismo puedan editar el
 * tamaño de un logo o cambiar el hilo… escondidas dentro de un botón o lista
 * desplegable». El menú «Tamaño e hilos» de cada prenda abre el estudio EN esa
 * prenda (`onPersonalizar`) y deja aquí QUÉ se quiere cambiar, para que el
 * estudio abra de una vez su control de tamaño o de hilos.
 *
 * Es sólo un recado: no calcula ni guarda nada del pedido. Quien lo atiende lo
 * toma con `tomarIntencionDelEstudio()` (se entrega una sola vez) o escucha
 * `INTENCION_DEL_ESTUDIO`. */

export type IntencionDelEstudio = {
  partidaId: string;
  que: "tamano" | "hilos";
};

export const INTENCION_DEL_ESTUDIO = "unitam:intencion-del-estudio";

let pendiente: IntencionDelEstudio | null = null;

export function pedirEnElEstudio(intencion: IntencionDelEstudio): void {
  pendiente = intencion;
  entregada = null;
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<IntencionDelEstudio>(INTENCION_DEL_ESTUDIO, { detail: intencion }),
  );
}

/** Cuánto vale todavía un recado ya entregado para la MISMA prenda. Con el estudio abierto
 *  debajo del carrito el `Editor` se monta dos veces seguidas (el recado lo remonta y
 *  `irABordar` otra vez): el primer montaje se lo llevaba y el que queda en pantalla abría en
 *  «1 Logotipo» (visto en pantalla el 2026-12-14). Pasado este rato ya no se entrega. */
export const REENTREGA_MS = 2000;
let entregada: { i: IntencionDelEstudio; cuando: number } | null = null;

/** La intención pendiente, si es de esa prenda. Se entrega una sola vez, salvo al montaje
 *  doble inmediato de esa misma prenda (`REENTREGA_MS`). */
export function tomarIntencionDelEstudio(
  partidaId?: string,
  ahora: number = Date.now(),
): IntencionDelEstudio | null {
  if (!pendiente) {
    if (
      partidaId &&
      entregada &&
      entregada.i.partidaId === partidaId &&
      ahora - entregada.cuando <= REENTREGA_MS
    )
      return entregada.i;
    return null;
  }
  if (partidaId && pendiente.partidaId !== partidaId) return null;
  const i = pendiente;
  pendiente = null;
  entregada = partidaId ? { i, cuando: ahora } : null;
  return i;
}
