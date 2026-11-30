import type { Prenda } from "@/lib/catalogo-oficial";
import { META_USO_RECIENTE, MODELOS_MAS_VENDIDOS } from "@/lib/erp/uso-reciente";

/* LAS VITRINAS DEL CATÁLOGO (Diego, 2026-10-21: «en TODOS, las piezas más
 * vendidas; MÁS VENDIDOS y otras clasificaciones que inciten a conocer más
 * los productos, marketing pasivo»).
 *
 * Cada vitrina sale de un dato que ya existe, nunca de una etiqueta puesta a
 * ojo (nada de «Novedades» ni «Recomendado»: no hay dato que lo diga).
 *  · «Más vendidos»: piezas de los últimos 6 meses del ERP
 *    (`uso-reciente.ts`). Mientras `META_USO_RECIENTE.pendiente` sea true NO
 *    se muestra y el orden de «Todas» queda como estaba (placeholder honesto).
 *  · «Tallas 2X a 4X»: la corrida de la prenda (`Prenda.tallas`) trae 2L, 3L
 *    o 4L (`TALLAS` de datos-reales: 2X/3X/4X Grande).
 *  · «Manga larga» / «Manga corta»: el campo `manga` de la prenda (catálogo
 *    oficial o la descripción del ERP, `mangaDeDescripcion`).
 * Una vitrina sin prendas no se pinta. */

const norm = (s: string) => s.trim().toUpperCase();

/** ¿Hay ranking real de más vendidos? */
export const hayRankingDeVendidos = (
  meta: { pendiente: boolean } = META_USO_RECIENTE,
  vendidos: readonly { modelo: string; piezas: number }[] = MODELOS_MAS_VENDIDOS,
): boolean => !meta.pendiente && vendidos.length > 0;

/** Piezas vendidas por SKU de 13. Una tarjeta curada de 10 (sin color) suma
 *  todos sus colores, igual que habla por ellos en el catálogo. */
export function piezasVendidasDe(
  vendidos: readonly { modelo: string; piezas: number }[] = MODELOS_MAS_VENDIDOS,
) {
  const por13 = new Map<string, number>();
  const por10 = new Map<string, number>();
  for (const v of vendidos) {
    const m = norm(v.modelo);
    por13.set(m, (por13.get(m) ?? 0) + v.piezas);
    por10.set(m.slice(0, 10), (por10.get(m.slice(0, 10)) ?? 0) + v.piezas);
  }
  return (sku: string): number => {
    const s = norm(sku);
    return (s.length <= 10 ? por10.get(s) : por13.get(s)) ?? 0;
  };
}

export const SIN_RANKING = (_sku: string) => 0;
/** El ranking vivo: `SIN_RANKING` mientras el dato esté pendiente. */
export const PIEZAS_VENDIDAS = hayRankingDeVendidos() ? piezasVendidasDe() : SIN_RANKING;

/** El orden del catálogo: primero lo que se cobra, luego lo que tiene foto
 *  (como antes) y, con ranking real, lo más vendido primero dentro de eso.
 *  `sort` es estable: sin ranking queda exactamente el orden de siempre.
 *  `desempate` (v44, «Lo que suele comprar» al buscar): entre las de igual
 *  relevancia (se cobra · tiene foto), las que el cliente suele comprar suben
 *  antes del ranking general. */
export function compararPrendas(
  piezas: (sku: string) => number = PIEZAS_VENDIDAS,
  desempate?: (x: Prenda, y: Prenda) => number,
) {
  return (x: Prenda, y: Prenda) =>
    (y.cotizable ? 1 : 0) - (x.cotizable ? 1 : 0) ||
    (y.foto ? 1 : 0) - (x.foto ? 1 : 0) ||
    (desempate ? desempate(x, y) : 0) ||
    piezas(y.sku) - piezas(x.sku);
}

export type Vitrina = {
  id: "todo" | "vendidos";
  nombre: string;
  pasa: (p: Pick<Prenda, "sku" | "tallas" | "manga">) => boolean;
};

export const VITRINA_TODO: Vitrina = { id: "todo", nombre: "Todo", pasa: () => true };

/** Las vitrinas que el dato permite hoy. «Más vendidos» solo con ranking.
 *  «Tallas 2X a 4X», «Manga larga» y «Manga corta» se quitaron (Diego,
 *  2026-10-23); la manga se sigue encontrando escribiéndola en el buscador. */
export function vitrinasDisponibles(piezas: (sku: string) => number = PIEZAS_VENDIDAS): Vitrina[] {
  const v: Vitrina[] = [];
  if (piezas !== SIN_RANKING)
    v.push({ id: "vendidos", nombre: "Más vendidos", pasa: (p) => piezas(p.sku) > 0 });
  return v;
}
