import { LISTAS, listaValida, type Lista } from "@/lib/precios";

/* QUÉ LISTAS DE PRECIOS PUEDE USAR UN CLIENTE (v41) · la regla del ERP.
 *
 * En la UI del ERP las banderas `Distribuidor`/`Mayoreo` del cliente NO filtran
 * el combo de listas: solo pintan el RFC. El candado está al GUARDAR el pedido,
 * en `spu_Pedidos_Ins_Upd` (partidas `:373-380`, logos `:725-731`), y es este:
 *
 *   MENUDEO, MEDIO MAYOREO, APROMOCION ... cualquier cliente
 *   MAYOREO ............................. CUSTPRIORITY 19 o 20
 *   DISTRIBUIDOR ........................ CUSTPRIORITY 20
 *   PLATINO ............................. solo en sucursales FORTLAUDER y PRUEBAS
 *   FL DISTRIBUIDOR ..................... solo en sucursales de `pvListaPrecioPla`
 *
 * La plataforma lo aplica ANTES —en el selector— en lugar de dejar que el ERP
 * rechace el pedido al final. Fuente completa: docs/erp/mapa-erp.md, R2.
 *
 * LO QUE NO SE SABE TODAVÍA Y SE DECLARA:
 *  · `fncClasifCli` puede reclasificar la prioridad según el subtotal del
 *    pedido; no está en el checkout (requiere SQL).
 *  · El contenido de `pvListaPrecioPla`: hasta leerlo, FL DISTRIBUIDOR solo se
 *    ofrece en las mismas sucursales que PLATINO (las que el código nombra).
 *  · Además, cada SKU solo tiene las listas con precio > 0 (`IV00108`): eso lo
 *    decide el precio, no esta función.
 */

/** Prioridad del cliente en GP (`RM00101.CUSTPRIORITY`). */
export type PrioridadDeCliente = number | null;

const PARA_TODOS: readonly Lista[] = ["MENUDEO", "MEDIO MAYOREO", "APROMOCION"];
/** Sucursales donde el código del ERP permite PLATINO (`spu_Pedidos_Ins_Upd.sql:373`). */
const SUCURSALES_PLATINO: readonly string[] = ["FORTLAUDER", "PRUEBAS"];

export function listasHabilitadas(cliente: {
  prioridad: PrioridadDeCliente;
  sucursal: string;
}): Lista[] {
  const suc = cliente.sucursal.trim().toUpperCase();
  const p = cliente.prioridad;
  const si = new Set<Lista>(PARA_TODOS);
  if (p === 19 || p === 20) si.add("MAYOREO");
  if (p === 20) si.add("DISTRIBUIDOR");
  if (SUCURSALES_PLATINO.includes(suc)) {
    si.add("PLATINO");
    si.add("FL DISTRIBUIDOR");
  }
  /* En el orden canónico de la plataforma, no en el de inserción. */
  return LISTAS.filter((l) => si.has(l));
}

/** La lista con que arranca un cliente: su preferida del ERP
 *  (`pvcatclientes.ListaPrecio`) si está habilitada; si no, MENUDEO. */
export function listaInicialDelCliente(
  preferida: string | null | undefined,
  habilitadas: readonly Lista[],
): Lista {
  const l = preferida ? listaValida(preferida) : null;
  return l && habilitadas.includes(l) ? l : "MENUDEO";
}

/** ¿Esta lista se le puede aplicar a este cliente? */
export const listaPermitida = (lista: Lista, habilitadas: readonly Lista[]): boolean =>
  habilitadas.includes(lista);
