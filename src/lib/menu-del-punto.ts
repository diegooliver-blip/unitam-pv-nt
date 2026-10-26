import regionesPorPrenda from "@/../datos-reales/derivados/regiones-por-prenda.json";
import { POSICIONES, clavePosicion, type PosicionDelCatalogo } from "@/lib/ajuste-logo";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";

/* EL MENÚ DEL CLIC DERECHO SOBRE UN PUNTO VERDE (Diego, 2026-10-26: «que las
 * colaboradoras puedan ver EXACTAMENTE con el formato que les sale en el punto
 * de venta… les salen los nombres de las subposiciones y sus coordenadas»).
 *
 * QUÉ HACE EL PUNTO DE VENTA (leído del código, NT-ventas):
 *  · `UscImagenPrendaPosicion.cs:281-371`: un `Tile` (punto de 12×12, RoyalBlue,
 *    GreenYellow al pasar) por región `RegionPrenda`, en `r.Left − 103`,
 *    `r.Top + 10` (`PoscLeft`/`PoscTop` de `pvuRegionPrenda`, px sobre la vista
 *    de 568×388). Por cada posición de la región que sobrevive a los filtros
 *    (TEXTO :295-309; medida en la talla :311-321) agrega un `TileMenuItem` con
 *    `Descripcion`, `Linea`, `Sublinea`, `Posicion`, `IdClase`, `IdTipoPrenda`,
 *    `IdPosicionPrenda` y `EnListado` (:357-368). Si no sobrevive ninguna, el
 *    punto no se dibuja (:352).
 *  · `UscLogotipoEdit.cs:680-690` (`TileMenuItemClick`): pone la posición cuya
 *    `Linea + Sublinea + Posicion` coincide con la del renglón.
 *  · CÓMO SE PINTA el renglón no está escrito: el control
 *    `UI.Controls.Prenda.Tile/TileMenuItem` no viene en el checkout
 *    (`docs/erp/mapa-erp.md:659-661`). DECLARADO: aquí cada renglón lleva lo que
 *    el ERP le pasa al `TileMenuItem` —la descripción completa del ERP y su
 *    clave (línea · sublínea · posición)—, más la medida máxima de la talla y
 *    las coordenadas de su región (`PoscLeft`, `PoscTop`, px del dibujo del
 *    ERP). Si Matías confirma otro texto, se cambia sólo `textoDelRenglon`.
 *
 * ORDEN: de la más usada a la menos (pvPedKitLog, 6 meses, por prenda); el ERP
 * las da en el orden del SP. Empate: el orden de entrada (el del estudio). */

export type RenglonDelMenuDelPunto = {
  clave: string;
  descripcion: string;
  /** La clave partida como la lleva el `TileMenuItem`. */
  linea: string;
  sublinea: string;
  posicion: string;
  /** La medida máxima de la posición en la talla, como la dice el estudio. */
  medida: string | null;
  usos: number | null;
  /** La región del dibujo del ERP y sus coordenadas (px de su vista). */
  region: { id: number; nombre: string; left: number; top: number } | null;
};

type RegionJson = { idRegion: number; nombreRegion: string; poscTop: number; poscLeft: number };
const REGION = new Map<number, { nombre: string; left: number; top: number }>();
for (const p of (regionesPorPrenda as { prendas: Record<string, unknown>[] }).prendas)
  for (const lado of ["frente", "espalda", "lateral"])
    for (const r of (p[lado] as RegionJson[] | undefined) ?? [])
      if (!REGION.has(r.idRegion))
        REGION.set(r.idRegion, {
          nombre: r.nombreRegion.trim(),
          left: r.poscLeft,
          top: r.poscTop,
        });

let catalogo: Map<string, PosicionDelCatalogo> | null = null;
/** La posición del catálogo: primero la de la prenda (su `Id_Region`), luego
 *  el catálogo entero. */
export function posicionDelCatalogo(clave: string, sku?: string): PosicionDelCatalogo | undefined {
  const dePrenda = sku
    ? posicionesDeLaPrenda(sku).posiciones.find((x) => clavePosicion(x) === clave)
    : undefined;
  if (dePrenda) return dePrenda;
  if (!catalogo) {
    catalogo = new Map();
    for (const p of POSICIONES)
      if (!catalogo.has(clavePosicion(p))) catalogo.set(clavePosicion(p), p);
  }
  return catalogo.get(clave);
}

/** La región del ERP de una clave, o `null` si no se sabe. */
export function regionDeLaClave(clave: string, sku?: string): number | null {
  return posicionDelCatalogo(clave, sku)?.idRegion ?? null;
}

/** Los renglones del menú del punto: las subposiciones `subs` (la MISMA lista
 *  que «Más posiciones» del estudio, ya filtrada por prenda, tipo de bordado y
 *  medida), de la más usada a la menos. Con `soloRegion`, sólo las de esa
 *  región del ERP (el punto de la espalda o del puño es UNA región). Puro. */
export function renglonesDelMenuDelPunto(
  subs: readonly { clave: string; descripcion: string; nota?: string | null }[],
  usos: (clave: string) => number | null | undefined,
  sku?: string,
  soloRegion?: number | null,
): RenglonDelMenuDelPunto[] {
  const vistos = new Set<string>();
  const filas = subs
    .filter((x) => (vistos.has(x.clave) ? false : (vistos.add(x.clave), true)))
    .map((x, i) => {
      const p = posicionDelCatalogo(x.clave, sku);
      const idRegion = p?.idRegion ?? null;
      const r = idRegion != null ? REGION.get(idRegion) : undefined;
      const renglon: RenglonDelMenuDelPunto = {
        clave: x.clave,
        descripcion: (p?.descripcion ?? x.descripcion).trim(),
        linea: p?.linea ?? x.clave.slice(0, 2),
        sublinea: p?.sublinea ?? x.clave.slice(2, 4),
        posicion: p?.clave ?? x.clave.slice(4),
        medida: x.nota?.trim() || null,
        usos: usos(x.clave) ?? null,
        region: r && idRegion != null ? { id: idRegion, ...r } : null,
      };
      return { renglon, i };
    })
    .filter(({ renglon }) => soloRegion == null || renglon.region?.id === soloRegion);
  return filas
    .sort((a, b) => (b.renglon.usos ?? -1) - (a.renglon.usos ?? -1) || a.i - b.i)
    .map(({ renglon }) => renglon);
}

/** Las dos líneas del renglón: la descripción del ERP y su ficha. */
export function textoDelRenglon(r: RenglonDelMenuDelPunto): { nombre: string; ficha: string } {
  const partes = [`Clave ${r.linea}-${r.sublinea}-${r.posicion}`];
  if (r.medida) partes.push(r.medida);
  if (r.region) partes.push(`${r.region.nombre} (X ${r.region.left}, Y ${r.region.top})`);
  /* Placeholder honesto: hay posiciones del ERP sin descripción (0803ND). */
  return { nombre: r.descripcion || "Sin descripción en el ERP", ficha: partes.join(" · ") };
}
