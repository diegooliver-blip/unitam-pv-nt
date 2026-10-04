import type { ProductoDelErp } from "@/lib/erp/contrato-bridge";

/* EL CATÁLOGO VIVO (v41 · 7-E) · el filtro de descontinuados del ERP.
 *
 * Si `/erp/productos` respondió, los modelos con `descontinuado = true`
 * (todas sus tallas con `ITEMTYPE = 2`, mapa-erp.md R5) salen del catálogo y
 * del buscador de prendas. NO salen de la base de RENO (`src/lib/reno*`):
 * RENO sigue pudiendo explicar un modelo descontinuado si alguien lo pregunta.
 *
 * Reversible: `FILTRAR_DESCONTINUADOS = false` regresa el catálogo completo
 * sin tocar nada más. Sin respuesta del ERP no se filtra nada: un catálogo
 * nunca se recorta por una suposición.
 */
export const FILTRAR_DESCONTINUADOS = true;

/** SKU de 13 de los modelos que el ERP marca descontinuados. */
export function descontinuadosDe(productos: readonly ProductoDelErp[] | null | undefined) {
  return new Set(
    (productos ?? []).filter((p) => p.descontinuado).map((p) => p.sku.trim().toUpperCase()),
  );
}

/** El catálogo sin los descontinuados del ERP (o tal cual, si no hay ERP o la
 *  bandera está apagada). */
export function catalogoVivo<T extends { sku: string }>(
  prendas: readonly T[],
  productos: readonly ProductoDelErp[] | null | undefined,
  filtrar: boolean = FILTRAR_DESCONTINUADOS,
): readonly T[] {
  if (!filtrar || !productos) return prendas;
  const fuera = descontinuadosDe(productos);
  if (fuera.size === 0) return prendas;
  return prendas.filter((p) => !fuera.has(p.sku.trim().toUpperCase()));
}
