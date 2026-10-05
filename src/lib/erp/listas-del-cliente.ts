import { LISTAS, listaValida, type Lista } from "@/lib/precios";

/* QUÉ LISTAS DE PRECIOS PUEDE USAR UN CLIENTE (v42) · la regla del NT.
 *
 * Releído el 2026-10-05 contra NT-ventas y contra las definiciones VIVAS del
 * SQL (sys.sql_modules):
 *
 * 1. La UI del NT NO filtra el combo por cliente. Al elegirlo
 *    (`UscPedidosEdit.cs:1385-1432`) `item.Distribuidor`/`item.Mayoreo` solo
 *    pintan el RFC (azul/verde). El intento de filtrar en cotizaciones
 *    (`Cotizaciones/Models/SelectorProductos.cs:113-121`) hace `Find` sin
 *    `Remove`: código muerto.
 * 2. El combo depende de la SUCURSAL (`spu_ListaPrecio_Lkp.sql:6-13`):
 *    OUTLET solo APROMOCION y MENUDEO; PLATINO y FLDISTRIBU solo en
 *    sucursales de `pvListaPrecioPla`; las demás, todas las de IV00108.
 * 3. El candado por CLIENTE está al guardar, `spu_Pedidos_Ins_Upd.sql`:
 *    :180  @Distr = RM00101.CUSTPRIORITY
 *    :182  @Distr = fncClasifCli(cliente, subtotal, @Distr) — SOLO SUBE:
 *          20 y RFC XAXX se quedan; si no, ventas de 6 meses + subtotal
 *          ≥ 50 000 → 20, ≥ 35 000 o ya 19 → 19, si no 0 (definición viva).
 *    :184-188 TORREON/CTORREON2: un 20 sin RFC autorizado en pvDistRFCs → 19
 *    :190-191 CATALOGO: todo cliente es 20
 *    :373-380 PLATINO solo en FORTLAUDER y PRUEBAS
 *    :439-444 DISTRIBUID exige @Distr = 20 (salvo SKU «OV», prendas dañadas
 *             o pedido ya facturado)
 *    :446-451 MAYOREO exige @Distr 19 o 20 (mismas excepciones)
 *    (logos :701-731 y cintas :826-838 repiten el candado)
 *
 * La plataforma aplica 2 + 3 ANTES, en el selector. Como `fncClasifCli` solo
 * sube la prioridad, partir de CUSTPRIORITY nunca ofrece una lista que el ERP
 * rechace; puede quedarse corta con un cliente al que el acumulado de 6 meses
 * vuelve mayoreo/distribuidor (eso requiere SQL de ventas: hueco declarado).
 *
 * LO QUE NO SE SABE Y SE DECLARA: el contenido de `pvListaPrecioPla`. Hasta
 * leerlo, PLATINO y FL DISTRIBUIDOR solo se ofrecen donde el código nombra
 * (FORTLAUDER y PRUEBAS). Cada SKU, además, solo tiene las listas con precio
 * > 0 (`IV00108`): eso lo decide el precio, no esta función.
 */

/** Prioridad del cliente en GP (`RM00101.CUSTPRIORITY`). */
export type PrioridadDeCliente = number | null;

const PARA_TODOS: readonly Lista[] = ["MENUDEO", "MEDIO MAYOREO", "APROMOCION"];
/** `spu_ListaPrecio_Lkp.sql:6-7`. */
const SOLO_OUTLET: readonly Lista[] = ["APROMOCION", "MENUDEO"];
/** Sucursales donde el código del ERP permite PLATINO (`spu_Pedidos_Ins_Upd.sql:373`). */
const SUCURSALES_PLATINO: readonly string[] = ["FORTLAUDER", "PRUEBAS"];
/** `spu_Pedidos_Ins_Upd.sql:184`. */
const SUCURSALES_RFC_AUTORIZADO: readonly string[] = ["TORREON", "CTORREON2"];

type ClienteParaListas = {
  prioridad: PrioridadDeCliente;
  sucursal: string;
  /** RFC autorizado en `pvDistRFCs` (la bandera `Distribuidor` del `_Lkp`
   *  consultado en esa sucursal). Sin saberlo, en Torreón un 20 vale 19. */
  distribuidorAutorizado?: boolean | null;
};

/** La prioridad con que el SP de guardado juzga al cliente (antes de
 *  `fncClasifCli`, que solo sube). */
export function prioridadEfectiva(c: ClienteParaListas): PrioridadDeCliente {
  const suc = c.sucursal.trim().toUpperCase();
  if (suc === "CATALOGO") return 20; // :190-191
  if (
    c.prioridad === 20 &&
    SUCURSALES_RFC_AUTORIZADO.includes(suc) &&
    c.distribuidorAutorizado !== true
  )
    return 19; // :184-188
  return c.prioridad;
}

export function listasHabilitadas(cliente: ClienteParaListas): Lista[] {
  const suc = cliente.sucursal.trim().toUpperCase();
  if (suc === "OUTLET") return LISTAS.filter((l) => SOLO_OUTLET.includes(l));
  const p = prioridadEfectiva(cliente);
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
