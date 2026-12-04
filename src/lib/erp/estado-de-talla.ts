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
 *  R9 · (v43, leído EN VIVO 2026-10-05) `LibExi` = `count(Sucursal)` de
 *       `pvLiberaExistencia` (Spu_LiberaExistencia; LiberarExistencia
 *       Repository.cs:13-30). La tabla está VACÍA: LibExi = 0 en toda
 *       sucursal, así que los topes de R3-R5 muerden siempre.
 *  R10 · El tope de almacén de la VIGENTE solo aplica si `Clase == 1`
 *       (UscSelectorProducto.cs:394), y `Clase` = la familia está en
 *       `pvValidaExiClase` (spu_PedidoPartida_Sel RS2). En vivo esa tabla
 *       trae solo PT_CHAMARR, PT_GORRA y PT_CALZADO. Toda otra vigente se
 *       pide SIN tope de almacén: se surte de producción (programada) —
 *       «Sobre pedido», no «Agotado».
 *  R11 · Descontinuada: tope = tienda + almacén + traspasos
 *       (UscSelectorProducto.cs:379-392 y ProductosPedido.cs:177).
 *  R12 · (Diego 2026-10-06, docs/DEFINIDO-POR-DIEGO.md «Tallas limpias y
 *       avisos de existencia») La plataforma deja de topar la VIGENTE: pasarse
 *       de la existencia AVISA, no bloquea (`avisosDeTalla`). La vigente sin
 *       existencia (tienda + almacén + traspasos = 0) se ve apagada pero se
 *       puede elegir y el renglón se marca `soloCotizacion`: el cierre lo
 *       guarda como cotización en vez de levantarlo (cierre.ts). R2/R3/R11
 *       (descontinuada) se mantienen: tope a la existencia y sin existencia no
 *       se captura. Esto sustituye el «Agotado»/«Sobre pedido» de R5/R10 en la
 *       pantalla; `topeDelNt` (re-validación al cierre) no cambia.
 *  R13 · (bitácora de los ingenieros 4-dic-2026, REV-2: «igualar al ERP») La
 *       vigente SIN existencia de una clase que el ERP NO valida se pide y se
 *       LEVANTA: se surte de producción, igual que en el NT (R10). Ya no se
 *       marca `soloCotizacion` ni frena «Levantar»; sólo avisa
 *       (`AVISO_SE_SURTE_DE_PRODUCCION`). «Sólo cotización» (R12) queda para
 *       las clases que el ERP sí valida contra existencia: `pvValidaExiClase`
 *       = PT_CHAMARR, PT_GORRA, PT_CALZADO (SELECT en vivo 2026-12-04, 3 filas;
 *       conocimiento/negocio/restricciones-tallas.md:12; UscSelectorProducto
 *       .cs:394 `Clase == 1`), que llegan como `validaExistencia === true`
 *       (spu_PedidoPartida_Sel RS2, bridge/adaptadores.ts). `pvLiberaExistencia`
 *       sigue vacía (0 filas, mismo SELECT). Sin el dato (`null`, bridge sin
 *       RS2) no se frena: no se afirma una validación que no se leyó. La
 *       descontinuada no cambia (R2/R3/R11).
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
  | "sobre-pedido"
  | "sin-precio"
  | "solo-cotizacion"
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
  /** tienda + almacén + traspasos (R11, ProductosPedido.cs:177). */
  existencia: number;
  /** R12/R13 · vigente sin existencia de una clase que el ERP valida contra
   *  existencia (chamarra, gorra, calzado): se elige, pero va como cotización. */
  soloCotizacion: boolean;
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
/** CAT-01 (bitácora de ingenieros, 2026-12-04) · mensaje literal del ERP de
 *  escritorio al pasar de la existencia en un descontinuado
 *  (UscGridPedidosAdv.cs:495-498). Se enseña al topar la cantidad. */
export const MSG_DESCONTINUADO =
  "La cantidad debe ser menor a la existencia ya que el producto está descontinuado";

/** La marca VISIBLE de una talla descontinuada (el ERP la pinta en rojo,
 *  UscSelectorProducto). `null` = la talla no es descontinuada. */
export function marcaDeDescontinuado(
  e: Pick<EstadoDeCapturaDeTalla, "descontinuada" | "existencia"> | null | undefined,
): string | null {
  if (!e || !e.descontinuada) return null;
  return e.existencia > 0
    ? `Descontinuado · quedan ${e.existencia}`
    : "Descontinuado · sin existencia";
}

/** ¿La cantidad pedida se pasó del tope de un descontinuado? Con eso la
 *  pantalla explica por qué la topó, con el mensaje del ERP. */
export function topadaPorDescontinuado(
  e: Pick<EstadoDeCapturaDeTalla, "descontinuada" | "tope"> | null | undefined,
  pedida: number,
): boolean {
  return Boolean(e && e.descontinuada && e.tope != null && pedida > e.tope);
}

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
      existencia: 0,
      soloCotizacion: false,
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
  const traspasos = Math.max(0, t.traspasos ?? 0);
  const existencia = tienda + almacen + traspasos;
  const base = {
    talla,
    precio,
    tienda,
    almacen,
    existencia,
    soloCotizacion: false,
    programada,
    descontinuada,
  };

  if (descontinuada && tienda + almacen + traspasos <= 0)
    return {
      ...base,
      habilitada: false,
      motivo: "descontinuada-sin-existencia",
      leyenda: "Descontinuado · sin existencia",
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
      leyenda: `Descontinuado · quedan ${tienda + almacen + traspasos}`,
      leyendaDelNt: false,
      tope: tienda + almacen + traspasos,
    };
  /* R12 · vigente: sin tope de la plataforma (pasarse avisa, no bloquea). */
  if (existencia > 0)
    return {
      ...base,
      habilitada: true,
      motivo: tienda > 0 ? "disponible" : "solo-almacen",
      leyenda: "",
      leyendaDelNt: false,
      tope: null,
    };
  /* R13 · sin existencia: sólo la clase que el ERP valida (pvValidaExiClase)
   * queda en cotización; el resto se levanta y se surte de producción. */
  if (t.validaExistencia === true)
    return {
      ...base,
      soloCotizacion: true,
      habilitada: true,
      motivo: "solo-cotizacion",
      leyenda: "",
      leyendaDelNt: false,
      tope: null,
    };
  return {
    ...base,
    habilitada: true,
    motivo: "sobre-pedido",
    leyenda: "",
    leyendaDelNt: false,
    tope: null,
  };
}

/* ── AVISOS DE EXISTENCIA (R12 · Diego 2026-10-06) ──────────────────────── */

/** «Quedan N en stock» en rojo cuando la existencia es de 10 o menos.
 *  Decisión de Diego (2026-10-06), no regla del NT. */
export const UMBRAL_POCAS_PIEZAS = 10;

/** Piezas a partir de las cuales se avisa «ya es mayoreo». PENDIENTE: el ERP
 *  NO tiene regla de cantidad. Leído en vivo (solo SELECT, 2026-10-06):
 *  - el mayoreo es por MONTO: `spu_Pedidos_Ins_Upd`:175 → `fncClasifCli`
 *    (ventas 6 meses + subtotal: ≥ 35 000 → prioridad 19 MAYOREO; ≥ 50 000 →
 *    20 DISTRIBUID); conocimiento/negocio/restricciones-clientes.md:18;
 *  - la única regla de piezas («PLATINO > 50 prendas», ~:379) está comentada;
 *  - IV00108 no tiene escalas por volumen (MAYOREO/MENUDEO de 1 a ilimitado).
 *  `null` = el aviso no se muestra hasta que Diego defina el número. */
export const CANTIDAD_MAYOREO: number | null = null;
export const MAYOREO_FUENTE =
  "PENDIENTE — el ERP decide mayoreo por monto (fncClasifCli), no por piezas; falta el número de Diego";

/** Máximo del campo de cantidad por talla (límite de la plataforma; el NT no
 *  fija uno). 999 deja escribir el 152 del ejemplo de Diego. */
export const CANTIDAD_MAXIMA_DEL_CAMPO = 999;

export const AVISO_SOLO_COTIZACION =
  "Esta talla no tiene existencia en tienda ni en almacén y el ERP sólo la vende con existencia: se trabaja sólo como cotización.";
/** R13 · vigente sin existencia que el ERP sí deja pedir: avisa, no frena. */
export const AVISO_SE_SURTE_DE_PRODUCCION =
  "Sin existencia en tienda ni en almacén: se surte de producción.";
export const AVISO_MAYOREO = "Con esta cantidad ya es precio de mayoreo.";

export interface AvisosDeTalla {
  /** Rojo junto a la talla: «Quedan N en stock». */
  pocas: string | null;
  /** Cantidad mayor que la existencia (no bloquea, salvo descontinuada). */
  excede: string | null;
  /** Vigente sin existencia elegida: sólo cotización. */
  cotizacion: string | null;
  mayoreo: string | null;
}

const SIN_AVISOS: AvisosDeTalla = { pocas: null, excede: null, cotizacion: null, mayoreo: null };

/** Avisos de una talla con la cantidad escrita. Sin ERP (`null` o
 *  «sin-verificar») no hay ninguno: nada se muestra ni se bloquea. */
export function avisosDeTalla(
  e: EstadoDeCapturaDeTalla | null,
  cantidad: number,
  umbralMayoreo: number | null = CANTIDAD_MAYOREO,
): AvisosDeTalla {
  if (!e || e.motivo === "sin-verificar" || !e.habilitada) return SIN_AVISOS;
  const n = e.existencia;
  return {
    pocas: n > 0 && n <= UMBRAL_POCAS_PIEZAS ? `Quedan ${n} en stock` : null,
    excede:
      n > 0 && cantidad > n && !e.descontinuada
        ? `Sólo hay ${n} en existencia; lo demás se trabaja sobre pedido.`
        : e.motivo === "sobre-pedido" && cantidad > 0
          ? AVISO_SE_SURTE_DE_PRODUCCION
          : null,
    cotizacion: e.soloCotizacion && cantidad > 0 ? AVISO_SOLO_COTIZACION : null,
    mayoreo: umbralMayoreo != null && cantidad >= umbralMayoreo ? AVISO_MAYOREO : null,
  };
}

/** Solo la existencia (sin precio): cuántas piezas deja el NT y si la talla
 *  se puede capturar. Lo usa la re-validación al cierre. */
export function topeDelNt(t: TallaDelErp): { capturable: boolean; tope: number | null } {
  const tienda = Math.max(0, t.tienda);
  const almacen = Math.max(0, t.almacen);
  const traspasos = Math.max(0, t.traspasos ?? 0);
  const descontinuada = t.tipo != null ? t.tipo === 2 : t.descontinuada;
  if (descontinuada) {
    const tope = tienda + almacen + traspasos;
    return { capturable: tope > 0, tope };
  }
  if (t.validaExistencia === false) return { capturable: true, tope: null };
  return { capturable: tienda + almacen > 0, tope: tienda + almacen };
}

/** Cantidad permitida por el tope del NT (sin tope: hasta el máximo del
 *  campo). Se usa en TODO punto de captura: ficha, «12*polo», carrito. */
export function topar(cantidad: number, tope: number | null): number {
  const n = Math.max(0, Math.min(CANTIDAD_MAXIMA_DEL_CAMPO, Math.floor(cantidad) || 0));
  return tope == null ? n : Math.min(n, Math.max(0, tope));
}

/** Mensajes literales del NT al pasarse de existencia (para avisos). */
export const MENSAJES_DEL_NT = { tienda: MSG_TIENDA, almacen: MSG_ALMACEN } as const;
