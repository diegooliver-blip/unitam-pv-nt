import catalogo from "@/../datos-reales/derivados/erp-digitalizacion.json";

/* @pDigitalizaciones · el XML que el SP guarda en pvpeddigit
 * (erp-digitalizacion.json, su `fuente`).
 *
 *   <Digit><Item logo="CVE_LOGO" /></Digit>
 *   PedidosCRUDRepository.cs:425-433 (sólo `logo`; Descripcion no se serializa).
 *
 * Tres reglas del SP, con su texto de error:
 *   precio     spu_Pedidos_Ins_Upd:290-293  ninguna partida DIGIT% en precio 0
 *   hay-logos  :481-487  con partidas DIGIT%, al menos un logo en el XML
 *   conteo     :489-493  count(distinct logo) = Σ (Tienda + Almacen) de DIGIT%
 * Puro. */

export type ReglaDigit = { id: string; texto: string; error: string; fuente: string };
export const REGLAS_DIGIT: readonly ReglaDigit[] = catalogo.reglas;
export const SKUS_DIGIT: readonly {
  sku: string;
  descripcion: string;
  precios: { lista: string; precio: number }[];
}[] = catalogo.skus;

/** El marcador del logo que todavía no tiene clave: la que devolverá el alta. */
export const MARCADOR_CVE_LOGO = "‹cve_logo›";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** El XML, con los logos en MAYÚSCULAS y sin repetir (el SP agrupa con UPPER). */
export function xmlDeDigitalizaciones(logos: readonly string[]): string {
  const unicos = [...new Set(logos.map((l) => l.trim().toUpperCase()).filter(Boolean))];
  return `<Digit>${unicos.map((l) => `<Item logo="${esc(l)}" />`).join("")}</Digit>`;
}

export type PartidaDigit = { sku: string; precio: number; cantidad: number };

/** Las reglas del SP que rompería el par (partidas DIGIT%, logos). Vacío = pasa. */
export function faltasDigit(partidas: readonly PartidaDigit[], logos: readonly string[]): string[] {
  const digit = partidas.filter((p) => /^DIGIT/i.test(p.sku));
  const regla = (id: string) => REGLAS_DIGIT.find((r) => r.id === id)!;
  const out: string[] = [];
  if (digit.some((p) => p.precio === 0))
    out.push(`${regla("precio").error} (${regla("precio").fuente})`);
  const distintos = new Set(logos.map((l) => l.trim().toUpperCase()).filter(Boolean)).size;
  if (digit.length > 0 && distintos === 0)
    out.push(`${regla("hay-logos").error} (${regla("hay-logos").fuente})`);
  const suma = digit.reduce((a, p) => a + p.cantidad, 0);
  if (distintos !== suma)
    out.push(
      `${regla("conteo").error}: ${distintos} logo(s) contra ${suma} digitalización(es) DIGIT% (${regla("conteo").fuente})`,
    );
  return out;
}

/** Precio de un SKU DIGIT* en una lista del ERP; null si no está. */
export function precioDigit(sku: string, listaErp: string): number | null {
  return (
    SKUS_DIGIT.find((s) => s.sku === sku)?.precios.find((p) => p.lista === listaErp)?.precio ?? null
  );
}
