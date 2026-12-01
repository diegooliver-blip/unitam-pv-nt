import { irAAlarma } from "@/lib/alarmas/ir";
import type { AlarmaDelPedido } from "@/lib/alarmas/modelo";

/* «Ir a arreglarlo» desde RENO (v45). El cerebro sólo propone
 * `{ tipo: "irAAlarma", id }`; la tablet busca esa alarma en SU lista viva y
 * navega con el MISMO `irAAlarma` que la campana y el cierre. Si la alarma ya
 * no existe (se resolvió entre el turno y el toque), no navega y lo dice. */
export function irAAlarmaDeReno(
  id: string,
  vivas: readonly AlarmaDelPedido[],
): { fue: true } | { fue: false; porque: string } {
  const alarma = vivas.find((a) => a.id === id);
  if (!alarma) return { fue: false, porque: "Esa alarma ya se resolvió." };
  irAAlarma(alarma);
  return { fue: true };
}
