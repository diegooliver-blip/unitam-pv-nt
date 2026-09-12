/* El folio del pedido · módulo ConsultaPedido del ERP (2026-09-11).
 *
 * El folio NO es una cadena opaca: tiene estructura, y esa estructura es la que
 * se usa para volver a encontrar el pedido y para reimprimirlo.
 *
 *   PB000000123456789
 *   ├┘└──────────────┘
 *   │        └── folio, el resto
 *   └── serie de la sucursal, los dos primeros caracteres
 *
 * Reglas del ERP:
 *   · Se captura SIEMPRE en mayúsculas.
 *   · No admite más de 17 caracteres.
 *   · Para reimprimir se manda sucursal + serie + folio, por separado.
 *
 * Cada sucursal tiene su serie real (`SUCURSALES[].serie` en datos-reales), así
 * que el folio dice de qué sucursal salió el pedido con solo mirarlo.
 */

export const LARGO_FOLIO = 17;
export const LARGO_SERIE = 2;

export type FolioPartido = {
  /** Los dos primeros caracteres: la serie de la sucursal. */
  serie: string;
  /** El resto. */
  folio: string;
  completo: string;
};

/** Normaliza como el ERP: mayúsculas, sin espacios, tope de 17. */
export function normalizarFolio(v: string): string {
  return v.toUpperCase().replace(/\s+/g, "").slice(0, LARGO_FOLIO);
}

export function folioValido(v: string): boolean {
  const f = normalizarFolio(v);
  return f.length > LARGO_SERIE && f.length <= LARGO_FOLIO;
}

/** Parte el folio como lo hace el ERP para reimprimir. */
export function partirFolio(v: string): FolioPartido | null {
  const completo = normalizarFolio(v);
  if (!folioValido(completo)) return null;
  return {
    serie: completo.slice(0, LARGO_SERIE),
    folio: completo.slice(LARGO_SERIE),
    completo,
  };
}

/** De qué sucursal salió un folio, buscando su serie.
 *
 * Las series del ERP traen guion ("A-"), así que se comparan sin él: el folio
 * no lo lleva. */
export function sucursalDeFolio(
  v: string,
  sucursales: readonly { clave: string; serie: string }[],
): string | null {
  const p = partirFolio(v);
  if (!p) return null;
  const limpia = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const s = sucursales.find((x) => limpia(x.serie) === limpia(p.serie));
  return s?.clave ?? null;
}
