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
