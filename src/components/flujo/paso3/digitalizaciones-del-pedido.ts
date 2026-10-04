import { useMemo } from "react";
import { usePedido } from "@/lib/pedido-erp";
import { formatoMXN, listaValida } from "@/lib/precios";
import { cargosDeDigitalizacion, type Digitalizacion } from "@/lib/digitalizacion";

/* Lo que comparten el aviso, la pastilla y el detalle de bordados (v40, 6-B):
 * los cargos del pedido y cómo se dice su monto. Vive aparte de los
 * componentes para que la recarga en caliente no se rompa. */

/** Los cargos del pedido, recalculados con cada cambio, y la tasa de IVA. */
export function useDigitalizaciones() {
  const { partidas, encabezado, totales } = usePedido();
  const lista = listaValida(encabezado.lista);
  const cargos = useMemo(() => cargosDeDigitalizacion(partidas, lista), [partidas, lista]);
  return { cargos, tasaIva: totales.tasaIva, partidas };
}

/** Monto con IVA, redondeado a centavos como `cargoDigitalizacionConIva`. */
export const conIva = (monto: number, tasa: number) => Math.round(monto * (1 + tasa) * 100) / 100;

/** CUÁNTO, en palabras de mostrador: con IVA, o por qué todavía no hay monto. */
export function cuantoDelCargo(c: Digitalizacion, tasa: number): string {
  if (c.monto != null) return formatoMXN(conIva(c.monto, tasa));
  return c.estado === "por-cotizar" ? "Por cotizar" : "Por confirmar con Diseño";
}
