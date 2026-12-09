import catalogo from "@/../datos-reales/derivados/erp-plazos-de-entrega.json";

/* PLAZOS DE ENTREGA DEL NT · pvcatfecentrega + pvcatrelsucfecent, el mismo
 * join de spu_PlazoEntregaPedido_Lkp(@pCve_Sucursal) (erp-plazos-de-entrega.json).
 *
 * El NT manda @pCve_Entrega = PlazoEntrega.Clave (EditorPedido.cs:2022-2024),
 * y la clave la ELIGE la cajera: no hay plazo por omisión (EditorPedido.cs:714
 * lo deja en null al duplicar, :799 sólo lo recupera del pedido guardado).
 * Hueco declarado (`omisionMostrador`): lo decide Diego. Puro. */

export type PlazoDeEntrega = { clave: string; descripcion: string; status: string };
export type PlazoDeSucursal = {
  sucursal: string;
  clave: string;
  dias: number;
  status: string | null;
};

export const PLAZOS: readonly PlazoDeEntrega[] = catalogo.catalogo;
export const PLAZOS_POR_SUCURSAL: readonly PlazoDeSucursal[] = catalogo.porSucursal;
export const OMISION_DE_MOSTRADOR: { estado: string; evidencia: string } =
  catalogo.omisionMostrador;

/** Candidato que NO se manda: «01» ENTREGA INMEDIATA, la única constante que
 *  aparece en el ERP (transacción web W5, transacciones-del-pedido.md:126). */
export const CANDIDATO_CVE_ENTREGA = "01";

/** El plazo con que sale el pedido a PRUEBAS si quien atiende no elige otro:
 *  «01» ENTREGA INMEDIATA. Diego lo eligió para las pruebas de envío
 *  (2026-10-12, PB 10558/10559); en el cierre se puede cambiar a otro plazo de
 *  la sucursal. Para otras sucursales sigue siendo hueco declarado. */
export const CVE_ENTREGA_DE_PRUEBAS = CANDIDATO_CVE_ENTREGA;

/** Los plazos que ve la cajera en esa sucursal, con sus días. */
export function plazosDeSucursal(sucursal: string): (PlazoDeEntrega & { dias: number })[] {
  const s = sucursal.trim().toUpperCase();
  return PLAZOS_POR_SUCURSAL.filter((r) => r.sucursal.trim().toUpperCase() === s).flatMap((r) => {
    const p = PLAZOS.find((x) => x.clave === r.clave);
    return p ? [{ ...p, dias: r.dias }] : [];
  });
}

export const plazoPorClave = (clave: string): PlazoDeEntrega | null =>
  PLAZOS.find((p) => p.clave === clave) ?? null;

/** El motivo del pendiente de @pCve_Entrega, con las opciones reales de la sucursal. */
export function motivoCveEntrega(sucursal: string): string {
  const deSuc = plazosDeSucursal(sucursal);
  const opciones = deSuc.length
    ? deSuc.map((p) => `${p.clave} ${p.descripcion} (${p.dias} d)`)
    : PLAZOS.map((p) => `${p.clave} ${p.descripcion}`);
  return `El NT no tiene plazo por omisión: la cajera lo elige (EditorPedido.cs:714, :799, :2022-2024). Hueco declarado, lo decide Diego. Candidato «${CANDIDATO_CVE_ENTREGA}» ENTREGA INMEDIATA (única constante del ERP, transacción web W5). Opciones en ${sucursal}: ${opciones.join(", ")}.`;
}

/** El plazo con que sale el pedido de ESA sucursal si quien atiende no eligió
 *  otro (la regla de `plazoPorOmision`, `pedido-pv/armar.ts`): «01» cuando la
 *  sucursal lo tiene; si no, el primero de los suyos; sin plazos en el
 *  catálogo, `null` = sin plazo, declarado. Nunca el de otra sucursal. */
export function plazoPorOmisionDeSucursal(sucursal: string): string | null {
  const suyos = plazosDeSucursal(sucursal);
  return suyos.some((p) => p.clave === CVE_ENTREGA_DE_PRUEBAS)
    ? CVE_ENTREGA_DE_PRUEBAS
    : (suyos[0]?.clave ?? null);
}
