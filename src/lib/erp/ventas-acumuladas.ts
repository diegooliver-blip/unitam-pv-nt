import type { VentasAcumuladasDelCliente } from "@/lib/erp/contrato-bridge";

/* VENTAS ACUMULADAS · lo que la hoja dice con las cifras del ERP (Diego,
 * 2026-12-09). SÓLO INFORMA: no cambia la prioridad del cliente, ni sus listas
 * ni un precio. La colaboradora decide con esto; el candado sigue siendo el del
 * ERP al guardar (`listas-del-cliente.ts`).
 *
 * Umbrales de `fncClasifCli` (definición VIVA leída de sys.sql_modules el
 * 2026-12-09, modificada 2024-12-05): acumulado de 6 meses + subtotal del
 * pedido en curso ≥ 50 000 → prioridad 20 (DISTRIBUIDOR); de 35 000 a
 * 49 999.99 → 19 (MAYOREO). Es sobre el TOTAL de los 6 meses, no por mes. */
export const UMBRAL_MAYOREO_6_MESES = 35_000;
export const UMBRAL_DISTRIBUIDOR_6_MESES = 50_000;

export type FaltaParaLista = {
  lista: "MAYOREO" | "DISTRIBUIDOR";
  umbral: number;
  /** 0 = ya lo alcanza. */
  falta: number;
  alcanza: boolean;
};

/** Cuánto le falta al acumulado para cada umbral del ERP. */
export function faltaParaCadaLista(total: number): FaltaParaLista[] {
  const una = (lista: FaltaParaLista["lista"], umbral: number): FaltaParaLista => {
    const falta = Math.max(0, Math.round((umbral - total) * 100) / 100);
    return { lista, umbral, falta, alcanza: falta === 0 };
  };
  return [una("MAYOREO", UMBRAL_MAYOREO_6_MESES), una("DISTRIBUIDOR", UMBRAL_DISTRIBUIDOR_6_MESES)];
}

const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

/** «Diciembre 2026». */
export const nombreDelMes = (anio: number, mes: number): string =>
  `${MESES[mes - 1] ?? `Mes ${mes}`} ${anio}`;

/** De quién es la suma, según la rama de `spu_VentasRFC`. */
export const DE_QUIEN_ES_LA_SUMA: Readonly<Record<VentasAcumuladasDelCliente["alcance"], string>> =
  {
    grupo: "Suma las compras de todo su grupo de clientes.",
    rfc: "Suma las compras de todos los clientes con su mismo RFC.",
    cliente: "Suma sólo las compras de este cliente.",
  };

/** «Le faltan $X» se calcula SÓLO con lo acumulado; el pedido en curso no está
 *  sumado y el ERP sí lo cuenta: se dice así, sin contradicción (auditoría
 *  2026-12-09; antes el párrafo decía «contando el pedido en curso»). */
export const NOTA_DEL_PEDIDO_DE_HOY =
  "Lo que falta está calculado con lo acumulado; el pedido de hoy también cuenta.";

/** La columna «Ventas» es `spu_VentasRFC`: facturas MENOS notas de crédito. 3
 *  facturas y 1 nota se leen «2»: se explica en la leyenda. */
export const QUE_CUENTA_LA_COLUMNA_VENTAS =
  "«Ventas» es el número de facturas del mes menos sus notas de crédito.";

/** ¿Hubo algo en la ventana? Sin facturas ni notas, la hoja dice «Sin ventas». */
export const sinVentas = (v: VentasAcumuladasDelCliente): boolean =>
  v.meses.every((m) => m.ventas === 0 && m.monto === 0);
