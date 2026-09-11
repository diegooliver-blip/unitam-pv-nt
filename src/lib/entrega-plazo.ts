import plazos from "@/../datos-reales/negocio/fechas-entrega.json";

/* Plazo y fecha de entrega · R9.
 *
 * Fuente doble, y las dos importan:
 *
 * 1. Las colaboradoras (proceso-02, 2026-09-11): antes de aceptar la prenda se
 *    consulta la carga del área de bordado/diseño, se traduce a una fecha y
 *    **se le pide conformidad al cliente en voz alta**. Es una conversación,
 *    no un campo.
 *
 * 2. El ERP (`Unitam.Repositories/Pedidos/PlazoEntregaRepository.cs`, leído el
 *    2026-09-11): los plazos se listan **por sucursal** y cada uno trae clave,
 *    descripción y días. Vienen de `Spu_PlazoEntregaPedido_Lkp`. El pedido
 *    guarda `IdPlazoEntrega` + `FechaEntrega` + `FechaVigencia`.
 *
 * LO QUE NO TENEMOS: el catálogo de plazos por sucursal. Está en la base del
 * ERP y no hay copia local. Por eso `plazosDeSucursal` devuelve vacío y la
 * fecha se captura a mano: la plataforma no puede proponer un plazo que no
 * conoce.
 *
 * LO QUE SÍ APORTA HOY, y es lo que R9 pide de verdad: que la fecha **quede
 * registrada junto con la conformidad del cliente**. Hoy esa conformidad se da
 * de viva voz y no queda en ningún lado; si el cliente después reclama la
 * fecha, no hay nada que mostrarle.
 */

export type PlazoEntrega = {
  /** cve_entrega del ERP. */
  clave: string;
  descripcion: string;
  dias: number;
};

/** Los plazos que aplican a una sucursal. Vacío mientras no haya catálogo. */
export function plazosDeSucursal(_sucursal: string): PlazoEntrega[] {
  const lista = (plazos as { plazos?: unknown[] }).plazos ?? [];
  return lista as PlazoEntrega[];
}

export const HAY_CATALOGO_DE_PLAZOS = plazosDeSucursal("").length > 0;

/** Suma días naturales. El ERP guarda `dias` a secas y **no consta** si son
 * naturales o hábiles: está declarado como pendiente. Mientras no se confirme,
 * se cuentan naturales, que es lo que el nombre del campo dice literalmente. */
export function fechaDesdePlazo(desde: Date, dias: number): Date {
  const d = new Date(desde);
  d.setDate(d.getDate() + dias);
  return d;
}

/** Lo que se acuerda con el cliente sobre la entrega. Vive dentro del tipo
 * Entrega del pedido, que ya existía para la dirección. */
export type AcuerdoEntrega = {
  /** Fecha prometida al cliente, yyyy-mm-dd. Vacío = todavía no se acordó. */
  fechaEntrega: string;
  /** R9 · El cliente dijo que sí a esa fecha. Sin esto, no está acordada. */
  fechaAceptada: boolean;
};

/* El ERP valida la fecha capturada a mano y rechaza tres casos
 * (Unitam.UI/Pedidos/UscFechaEntregaEdit.cs, leido el 2026-09-11): vacia,
 * sabado o domingo, y anterior a la fecha en que se genera el pedido. Las tres
 * son la misma idea: no se promete una fecha en la que nadie va a entregar. */
export function fechaEntregaInvalida(iso: string): string {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return "Esa fecha no existe.";
  const dia = d.getDay();
  if (dia === 0 || dia === 6) return "En sábado y domingo no se entrega. Elige un día hábil.";
  const hoy = new Date(`${hoyISO()}T12:00:00`);
  if (d < hoy) return "Esa fecha ya pasó.";
  return "";
}

export type EstadoEntrega = "sin-fecha" | "sin-conformidad" | "acordada";

export function estadoEntrega(e: AcuerdoEntrega): EstadoEntrega {
  if (!e.fechaEntrega) return "sin-fecha";
  return e.fechaAceptada ? "acordada" : "sin-conformidad";
}

/** R9 · Lo que falta para que la fecha esté de verdad acordada.
 *
 * Un pedido sin fecha no se bloquea: hay pedidos que se llevan en el momento.
 * Lo que sí es un error es tener una fecha prometida que el cliente nunca
 * aceptó — eso es exactamente el reclamo que nadie puede resolver después. */
export function motivoEntrega(e: AcuerdoEntrega): string {
  if (estadoEntrega(e) !== "sin-conformidad") return "";
  return (
    `Hay fecha de entrega (${formatoFecha(e.fechaEntrega)}) pero el cliente todavía no la acepta. ` +
    `Dísela en voz alta y marca su conformidad: si después reclama, esto es lo único que queda.`
  );
}

export function formatoFecha(iso: string): string {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString("es-MX", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

/** Hoy en formato yyyy-mm-dd, para el input de fecha. */
export function hoyISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
