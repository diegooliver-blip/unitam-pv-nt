import type { Partida } from "@/lib/calculo";
import { MOTIVO_SIN_AGENTE, MOTIVO_SIN_GENERAR, type PasoQueResuelve } from "@/lib/cierre";
import { porVerificar, tieneBordadoSinGenerar } from "@/lib/bordado-para-todas";

/* QUÉ PASO RESUELVE QUÉ ALARMA (Diego, 2026-10-15 noche).
 *
 * «Cuando le dé click a la alarma, que la plataforma me lleve a resolver ese
 * paso y que me regrese hasta el final.» Cada alarma del cierre (la línea
 * «Falta en …» de `BarraCierre`) se traduce aquí a UN destino. La pantalla no
 * decide a dónde ir: pregunta. Pura y sin React, con su eval
 * (`evals/datos/reglas-resolver-alarma.ts`). */

export type DestinoDeAlarma =
  /** El estudio de ESA prenda, en 4.4 «Revisar y confirmar», donde está «Generar». */
  | { a: "bordar"; partida: string }
  /** El bloque de cliente de armar (p. ej. falta quién atiende). */
  | { a: "cliente" }
  /** Se resuelve en el mismo cierre (pedido, cobro, firma): no se sale. */
  | { a: "cierre"; paso: PasoQueResuelve };

export type Alarma = { paso: PasoQueResuelve; que: string };

/** La prenda que trae un bordado sin generar: primero las marcadas por
 *  verificar (otra familia tras «Aplicar a todas»), luego cualquiera. */
export function prendaSinGenerar(partidas: readonly Partida[]): Partida | undefined {
  return porVerificar(partidas)[0] ?? partidas.find((p) => tieneBordadoSinGenerar(p));
}

export function destinoDeAlarma(alarma: Alarma, partidas: readonly Partida[]): DestinoDeAlarma {
  if (alarma.que === MOTIVO_SIN_GENERAR) {
    const p = prendaSinGenerar(partidas);
    if (p) return { a: "bordar", partida: p.id };
  }
  if (alarma.que === MOTIVO_SIN_AGENTE || alarma.paso === "cliente") return { a: "cliente" };
  return { a: "cierre", paso: alarma.paso };
}

/** ¿Ya quedó resuelto el destino? Para «bordar»: ESA prenda ya no tiene nada
 *  sin generar (o se quitó del pedido). Los demás no se vigilan solos. */
export function destinoResuelto(d: DestinoDeAlarma, partidas: readonly Partida[]): boolean {
  if (d.a !== "bordar") return false;
  const x = partidas.find((q) => q.id === d.partida);
  return !x || !tieneBordadoSinGenerar(x);
}

/** Un toque en una alarma, desde cualquier pantalla: lo escucha la ruta. */
export const RESOLVER_ALARMA = "unitam:resolver-alarma";
export function pedirResolver(alarma: Alarma): void {
  window.dispatchEvent(new CustomEvent<Alarma>(RESOLVER_ALARMA, { detail: alarma }));
}
