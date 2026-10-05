/**
 * Estado de captura de una talla, con la regla del NT (selector de producto
 * del pedido y consulta de artículo). Función pura: no consulta, no cobra.
 *
 * Reglas leídas del NT (NT-ventas):
 *  R1 · Descontinuada = `Tipo` 2 (ITEMTYPE). El NT la pinta en rojo
 *       (UscConsultaArticulo.cs:340-343; UscSelectorProducto.cs:439-446).
 *  R2 · Descontinuada SIN existencia (tienda + almacén + traspasos = 0) ni
 *       siquiera llega al pedido (ProductosPedido.cs:177): no se captura.
 *  R3 · Descontinuada CON existencia: se captura, topada a lo que hay
 *       (UscSelectorProducto.cs:162-172 cancela el editor sin existencia;
 *       :379-392 «La cantidad debe ser menor o igual al inventario de …»).
 *  R4 · Tienda: nunca más de lo disponible (UscSelectorProducto.cs:373-378
 *       «La cantidad debe ser menor que lo disponible en tienda»).
 *  R5 · Vigente sin existencia: el NT rechaza almacén > inventario si
 *       `LibExi == 0` (UscSelectorProducto.cs:394-398 «La cantidad debe ser
 *       menor o igual al inventario de almacén»). La plataforma no tiene
 *       LibExi: la talla queda deshabilitada como «Agotado».
 *  R6 · Precio: el NT busca `lpListaDePrecio = lista AND lpSKU = sku`; si no
 *       hay renglón devuelve 0 SIN aviso (ProductosPedido.cs:197-215). La
 *       leyenda «sin precio en la lista X — actualizar precios» es de la
 *       PLATAFORMA (no del NT): un monto 0 no se cobra ni se inventa.
 *  R7 · Programada: columna «Progr.» = `CtdPlan` (UscSelectorProducto
 *       .Designer.cs:331-336) y sus OPs cuelgan de la talla
 *       (ProductosPedido.cs:184-195, RS3 de spu_ConsultaArticulo). Informa;
 *       no habilita ni deshabilita.
 *  R8 · «Actualizar precios» del NT vuelve a pedir los precios de la lista del
 *       pedido y reasigna (EditorPedido.cs:2500-2508 → CambioListaPrecio.cs
 *       :124-142; en consulta de pedido UscConsultaPedido.cs:629-667 graba
 *       los `PrecioNvo > 0` con ActualizaPre). Aquí: volver a consultar el
 *       artículo en vivo; nada se recalcula en el cliente.
 */
import type { Lista } from "@/lib/precios";
import type { TallaDelErp } from "./contrato-bridge";

export type MotivoDeTalla =
  | "disponible"
  | "solo-almacen"
  | "descontinuada-con-existencia"
  | "descontinuada-sin-existencia"
  | "agotada"
  | "sin-precio"
  | "sin-verificar";

export interface EstadoDeCapturaDeTalla {
  talla: string;
  habilitada: boolean;
  motivo: MotivoDeTalla;
  /** Texto para la pantalla. `delNt` dice si es mensaje literal del NT. */
  leyenda: string;
  leyendaDelNt: boolean;
  /** Precio SIN IVA de la lista del cliente; `null` = no hay. */
  precio: number | null;
  tienda: number;
  almacen: number;
  /** Tope de piezas que el NT deja capturar; `null` = sin tope del NT. */
  tope: number | null;
  programada: {
    cantidad: number;
    fecha: string | null;
    ops: { op: string; fecha: string | null; cantidad: number }[];
  } | null;
  descontinuada: boolean;
}

const MSG_TIENDA = "La cantidad debe ser menor que lo disponible en tienda"; // UscSelectorProducto.cs:375
const MSG_ALMACEN = "La cantidad debe ser menor o igual al inventario de almacén"; // :396

export function estadoDeCapturaDeTalla(
  talla: string,
  t: TallaDelErp | null | undefined,
  lista: Lista,
): EstadoDeCapturaDeTalla {
  if (!t) {
    return {
      talla,
      habilitada: true,
      motivo: "sin-verificar",
      leyenda: "Sin verificar con el ERP",
      leyendaDelNt: false,
      precio: null,
      tienda: 0,
      almacen: 0,
      tope: null,
      programada: null,
      descontinuada: false,
    };
  }
  const tienda = Math.max(0, t.tienda);
  const almacen = Math.max(0, t.almacen);
  const descontinuada = t.tipo != null ? t.tipo === 2 : t.descontinuada;
  const p = t.precios[lista];
  const precio = p != null && p > 0 ? p : null;
  const ops = t.ops ?? [];
  const cantProg = t.programada ?? ops.reduce((a, o) => a + o.cantidad, 0);
  const programada =
    cantProg > 0 || ops.length > 0
      ? { cantidad: cantProg, fecha: t.fechaProgramada ?? ops[0]?.fecha ?? null, ops }
      : null;
  const base = { talla, precio, tienda, almacen, programada, descontinuada };

  if (descontinuada && tienda + almacen <= 0)
    return {
      ...base,
      habilitada: false,
      motivo: "descontinuada-sin-existencia",
      leyenda: "Descontinuada, sin existencia",
      leyendaDelNt: false,
      tope: 0,
    };
  if (precio == null)
    return {
      ...base,
      habilitada: false,
      motivo: "sin-precio",
      leyenda: `Sin precio en la lista ${lista} — actualizar precios`,
      leyendaDelNt: false,
      tope: null,
    };
  if (descontinuada)
    return {
      ...base,
      habilitada: true,
      motivo: "descontinuada-con-existencia",
      leyenda: `Descontinuada · máx. ${tienda + almacen}`,
      leyendaDelNt: false,
      tope: tienda + almacen,
    };
  if (tienda > 0)
    return {
      ...base,
      habilitada: true,
      motivo: "disponible",
      leyenda: "",
      leyendaDelNt: false,
      tope: null,
    };
  if (almacen > 0)
    return {
      ...base,
      habilitada: true,
      motivo: "solo-almacen",
      leyenda: "En almacén",
      leyendaDelNt: false,
      tope: null,
    };
  return {
    ...base,
    habilitada: false,
    motivo: "agotada",
    leyenda: programada?.fecha ? `Agotado · programada ${programada.fecha}` : "Agotado",
    leyendaDelNt: false,
    tope: 0,
  };
}

/** Mensajes literales del NT al pasarse de existencia (para avisos). */
export const MENSAJES_DEL_NT = { tienda: MSG_TIENDA, almacen: MSG_ALMACEN } as const;
