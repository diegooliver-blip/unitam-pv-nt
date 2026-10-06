import catalogo from "@/../datos-reales/derivados/erp-peso-por-sku.json";

/* PESO POR SKU · UNITA..IV00101.ITEMSHWT en gramos (erp-peso-por-sku.json).
 * El NT lo recibe como 'Peso' y lo divide entre 1000 (ProductosPedido.cs:172).
 *
 * @pPesoCalculado = EditorPedido.TotalPeso (EditorPedido.cs:435-445, :2046) =
 * Σ PedidoItem.Peso. PedidoItem.cs:239-397 cuenta SOLO lo de almacén y aplica
 * factores (1.6, 1.37, +60 % de holgura) únicamente cuando
 * Direccion.PaqueteriaPeso.ID es 1 (Estafeta), 4 (Inbox) o 5 (Vencedor). Con
 * cualquier otra —Entrega Local (3), la única que manda la tablet— ninguna rama
 * devuelve y cae a la línea 396:
 *     return tallas.Sum(x => x.Peso * CantidadAlmacen)
 * es decir, peso crudo en kg × piezas de almacén, sin factor. Puro. */

type Modelo = { modelo: string; tallas: { talla: string; gramos: number | null }[] };
const MODELOS: readonly Modelo[] = catalogo.modelos as Modelo[];
const porModelo = new Map(MODELOS.map((m) => [m.modelo, m]));

export const FUENTE_PESO: string = catalogo.fuente;

/** Gramos de IV00101.ITEMSHWT de modelo+talla; null = sin peso (0 en el ERP o sin SKU). */
export function gramosDe(modelo: string, talla: string): number | null {
  const m = porModelo.get(modelo.trim().toUpperCase());
  const t = m?.tallas.find((x) => x.talla === talla.trim().toUpperCase());
  return t && t.gramos != null && t.gramos > 0 ? t.gramos : null;
}

/** Paqueterías con factor de peso en PedidoItem.cs (1 Estafeta, 4 Inbox, 5 Vencedor). */
export const PAQUETERIAS_CON_FACTOR: readonly number[] = [1, 4, 5];

export type RenglonDePeso = { modelo: string; talla: string; almacen: number };

export type PesoDelPedido =
  { ok: true; kg: number } | { ok: false; faltan: string[]; motivo: string; kgParcial: number };

/** @pPesoCalculado con la paquetería del pedido. Con 1/4/5 la regla lleva
 *  factores que dependen de cintas, mangas y modelos con nombre propio: no se
 *  replica a medias, sale pendiente. SKU sin peso: pendiente, renglón por renglón. */
export function pesoDelPedido(
  renglones: readonly RenglonDePeso[],
  idPaqueteria: number,
): PesoDelPedido {
  const faltan: string[] = [];
  let kg = 0;
  for (const r of renglones) {
    const g = gramosDe(r.modelo, r.talla);
    if (g == null) faltan.push(`${r.modelo} talla ${r.talla} sin peso en IV00101.ITEMSHWT`);
    else kg += (g / 1000) * r.almacen;
  }
  kg = Math.round(kg * 1000) / 1000;
  if (PAQUETERIAS_CON_FACTOR.includes(idPaqueteria))
    return {
      ok: false,
      faltan,
      kgParcial: kg,
      motivo: `La paquetería ${idPaqueteria} lleva factor de peso (PedidoItem.cs:239-394: 1.6, 1.37, +60 %) que no se replica aquí; la tablet sólo manda Entrega Local (3).`,
    };
  if (faltan.length)
    return {
      ok: false,
      faltan,
      kgParcial: kg,
      motivo: `Peso por SKU faltante (PedidoItem.cs:396): ${faltan.join("; ")}.`,
    };
  return { ok: true, kg };
}
