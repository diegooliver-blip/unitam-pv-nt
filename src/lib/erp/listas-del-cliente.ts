import { LISTAS, listaValida, type Lista } from "@/lib/precios";
import { FILAS_PRECIO_LOGOTIPO } from "@/lib/erp/precios-de-logotipo";
import { sucursalDeConsulta } from "@/lib/erp/identidad";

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
 * v43 · `pvListaPrecioPla` LEÍDA en vivo el 2026-10-05: FORTLAUDER,
 * NLGUADALUPE y PRUEBAS. El combo de esas tres ofrece PLATINO y FLDISTRIBU;
 * el guardado (:373-380) solo deja PLATINO en FORTLAUDER y PRUEBAS, y
 * FLDISTRIBU no tiene candado vivo (el de :383-418 está comentado). Por eso:
 * FL DISTRIBUIDOR en las tres; PLATINO solo en la intersección.
 * Cada SKU, además, solo tiene las listas con precio > 0 (`IV00108`): eso lo
 * decide el precio, no esta función.
 *
 * Cliente NUEVO o sin ficha del ERP: prioridad 0 (el alta no la toca:
 * `spu_GuardaCliente.sql`), así que ve solo las listas para todos. Nunca el
 * catálogo completo de listas.
 */

/** Prioridad del cliente en GP (`RM00101.CUSTPRIORITY`). */
export type PrioridadDeCliente = number | null;

const PARA_TODOS: readonly Lista[] = ["MENUDEO", "MEDIO MAYOREO", "APROMOCION"];
/** `spu_ListaPrecio_Lkp.sql:6-7`. */
const SOLO_OUTLET: readonly Lista[] = ["APROMOCION", "MENUDEO"];
/** `pvListaPrecioPla` leída el 2026-10-05 (`spu_ListaPrecio_Lkp.sql:10-11`). */
export const SUCURSALES_LISTA_PLA: readonly string[] = ["FORTLAUDER", "NLGUADALUPE", "PRUEBAS"];
/** Donde el guardado acepta PLATINO (`spu_Pedidos_Ins_Upd.sql:373-380`). */
const SUCURSALES_PLATINO: readonly string[] = ["FORTLAUDER", "PRUEBAS"];
/** `spu_Pedidos_Ins_Upd.sql:184`. */
const SUCURSALES_RFC_AUTORIZADO: readonly string[] = ["TORREON", "CTORREON2"];

type ClienteParaListas = {
  prioridad: PrioridadDeCliente;
  sucursal: string;
  /** RFC autorizado en `pvDistRFCs` (la bandera `Distribuidor` del `_Lkp`
   *  consultado en esa sucursal). Sin saberlo, en Torreón un 20 vale 19. */
  distribuidorAutorizado?: boolean | null | undefined;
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
  if (SUCURSALES_LISTA_PLA.includes(suc)) si.add("FL DISTRIBUIDOR");
  if (SUCURSALES_PLATINO.includes(suc) && SUCURSALES_LISTA_PLA.includes(suc)) si.add("PLATINO");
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

/** Las listas que ve el selector para un encabezado: las que trajo la ficha
 *  del ERP o, sin ficha (cliente nuevo, demo), las de prioridad 0 en su
 *  sucursal. Nunca `LISTAS` completo: eso ofrecía DISTRIBUIDOR a cualquiera. */
export function listasDelEncabezado(e: {
  listasHabilitadas?: readonly string[] | undefined;
  prioridad?: PrioridadDeCliente | undefined;
  /** Ya no decide: las listas se juzgan con `SUCURSAL_DE_LISTAS` (2026-10-14). */
  sucursal?: string;
}): Lista[] {
  /* Lo más que la sucursal de listas permite: lo que traiga la ficha del ERP
   * (consultada en PRUEBAS) no puede pasar de ahí. */
  /* `distribuidorAutorizado: true` (comentario 13, 2026-12-21): el tope es lo
   * más que la SUCURSAL permite. Si el RFC está autorizado en Torreón lo juzgó
   * ya quien armó `listasHabilitadas` (el bridge con `pvDistRFCs` en vivo, o la
   * ficha con su bandera `Distribuidor`); sin esto el tope le quitaba
   * DISTRIBUIDOR en TORREON/CTORREON2 a quien el bridge se la había habilitado. */
  const tope = listasHabilitadas({
    prioridad: 20,
    sucursal: sucursalDeConsulta(),
    distribuidorAutorizado: true,
  });
  const h = (e.listasHabilitadas ?? []).map((l) => listaValida(l)).filter(Boolean) as Lista[];
  if (h.length > 0) return LISTAS.filter((l) => h.includes(l) && tope.includes(l));
  return listasDelCliente(e.prioridad ?? null);
}

/** Las listas del cliente por su prioridad del ERP, en la sucursal de listas
 *  (`SUCURSAL_DE_LISTAS`, NORTE): la regla que usan la tablet y el servidor. */
export function listasDelCliente(
  prioridad: PrioridadDeCliente,
  distribuidorAutorizado?: boolean | null,
): Lista[] {
  return listasHabilitadas({ prioridad, sucursal: sucursalDeConsulta(), distribuidorAutorizado });
}

/* ── POR ELEMENTO: PRENDA Y BORDADO (2026-10-14) ─────────────────────────────
 * Diego: «puede que tenga DISTRIBUIDOR para la prenda, pero ¿y para el
 * bordado?». El permiso es el mismo (el candado de logos repite el de partidas,
 * `spu_Pedidos_Ins_Upd:694-704`), pero el bordado sólo se cobra en las listas
 * donde sus claves LG tienen precio > 0 en IV00108 (`erp-precios-logotipo.json`,
 * 2026-10-06). De las 49 claves LG, 31 tienen precio en alguna lista (las demás
 * van en 0 en todas); sobre esas 31: MENUDEO, MEDIO MAYOREO, MAYOREO y
 * DISTRIBUIDOR 31 de 31, PLATINO 1, FL DISTRIBUIDOR 0 (filas en 0) y APROMOCION 0
 * (sin filas). Una lista cuenta para el bordado si cubre al menos el 90 % de las
 * claves LG con precio. */
const CLAVES_LG = new Set(FILAS_PRECIO_LOGOTIPO.filter((f) => f.precio > 0).map((f) => f.sku));
const COBERTURA_MINIMA_DE_BORDADO = 0.9;
export const COBERTURA_DE_BORDADO: Readonly<Record<Lista, number>> = Object.fromEntries(
  LISTAS.map((l) => {
    const con = new Set(
      FILAS_PRECIO_LOGOTIPO.filter((f) => f.precio > 0 && listaValida(f.lista) === l).map(
        (f) => f.sku,
      ),
    );
    return [l, CLAVES_LG.size ? con.size / CLAVES_LG.size : 0];
  }),
) as Record<Lista, number>;
export const LISTAS_CON_PRECIO_DE_BORDADO: readonly Lista[] = LISTAS.filter(
  (l) => COBERTURA_DE_BORDADO[l] >= COBERTURA_MINIMA_DE_BORDADO,
);

/** Las listas del encabezado que sirven para cobrar el BORDADO. */
export function listasDeBordadoDelEncabezado(
  e: Parameters<typeof listasDelEncabezado>[0],
): Lista[] {
  return listasDelEncabezado(e).filter((l) => LISTAS_CON_PRECIO_DE_BORDADO.includes(l));
}

/** Por qué una lista del cliente no sirve para el bordado. */
export const MOTIVO_SIN_PRECIO_DE_BORDADO = (l: string): string =>
  `el bordado no tiene precio en ${l} en el ERP`;

/** Las listas de un pedido que el cliente NO tiene habilitadas, cada una con
 *  su motivo. Vacío = el pedido cumple. Lo usa el servidor antes de levantar
 *  (`server/pedidos/levantar.ts`): el ERP rechazaría el guardado
 *  (`spu_Pedidos_Ins_Upd:432-444`). */
export function listasFueraDelCliente(
  usadas: readonly string[],
  cliente: ClienteParaListas,
): { lista: string; motivo: string }[] {
  const si = listasHabilitadas(cliente);
  const motivos = new Map(motivosDeListasOcultas(cliente).map((m) => [m.lista, m.motivo]));
  const fuera: { lista: string; motivo: string }[] = [];
  for (const u of new Set(usadas)) {
    /* El contrato del servidor ya sólo acepta `LISTAS` (z.enum). */
    const l = listaValida(u);
    if (si.includes(l)) continue;
    fuera.push({ lista: l, motivo: motivos.get(l) ?? "No disponible para este cliente" });
  }
  return fuera;
}

/** Lo mismo, por elemento y en la sucursal de listas: las listas de PRENDA
 *  contra el permiso del cliente; las de BORDADO contra el permiso y contra
 *  las listas donde el bordado tiene precio. Lo usa el servidor al levantar. */
export function listasFueraDelPedido(
  usadas: { prenda: readonly string[]; bordado: readonly string[] },
  prioridad: PrioridadDeCliente,
  distribuidorAutorizado?: boolean | null,
  /** La sucursal del PEDIDO (2026-12-14): el servidor no tiene sesión propia
   *  y sin esto juzgaba con la sucursal fija del piloto. */
  sucursalDelPedido?: string | null,
): { elemento: "prenda" | "bordado"; lista: string; motivo: string }[] {
  const cliente = {
    prioridad,
    sucursal: (sucursalDelPedido ?? "").trim().toUpperCase() || sucursalDeConsulta(),
    distribuidorAutorizado,
  };
  const prenda = listasFueraDelCliente(usadas.prenda, cliente).map((f) => ({
    elemento: "prenda" as const,
    ...f,
  }));
  const bordado = listasFueraDelCliente(usadas.bordado, cliente).map((f) => ({
    elemento: "bordado" as const,
    ...f,
  }));
  for (const u of new Set(usadas.bordado)) {
    const l = listaValida(u);
    if (bordado.some((b) => b.lista === l)) continue;
    if (!LISTAS_CON_PRECIO_DE_BORDADO.includes(l))
      bordado.push({ elemento: "bordado", lista: l, motivo: MOTIVO_SIN_PRECIO_DE_BORDADO(l) });
  }
  return [...prenda, ...bordado];
}

/** Por qué una lista NO aparece: el motivo corto que se pliega bajo el
 *  selector. Solo las del catálogo que no están habilitadas. */
export function motivosDeListasOcultas(
  cliente: ClienteParaListas,
): { lista: Lista; motivo: string }[] {
  const suc = cliente.sucursal.trim().toUpperCase();
  const si = listasHabilitadas(cliente);
  const p = prioridadEfectiva(cliente);
  const motivo = (l: Lista): string => {
    if (suc === "OUTLET") return "Outlet solo vende menudeo y promoción";
    if (l === "PLATINO") return "Solo en sucursal FORTLAUDER";
    if (l === "FL DISTRIBUIDOR") return "Solo en FORTLAUDER y NLGUADALUPE";
    if (l === "DISTRIBUIDOR")
      return p === 19 && cliente.prioridad === 20
        ? "Distribuidor sin RFC autorizado en esta sucursal"
        : "Requiere cliente distribuidor (prioridad 20)";
    if (l === "MAYOREO") return "Requiere cliente mayoreo (prioridad 19 o 20)";
    return "No disponible en esta sucursal";
  };
  return LISTAS.filter((l) => !si.includes(l)).map((l) => ({ lista: l, motivo: motivo(l) }));
}
