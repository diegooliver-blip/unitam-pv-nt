import { redondear, sumar } from "@/lib/centavos";
import { esMostrador, rfcValido } from "@/lib/sat";

/* Formas de pago · módulo Facturas / Venta Mostrador del ERP (2026-09-11).
 *
 * LO QUE FALTABA AQUÍ. La plataforma cobraba con un solo campo: "monto
 * recibido". En el mostrador real nadie paga así. Un ticket del ERP admite
 * VARIAS formas de pago a la vez —mitad efectivo, mitad tarjeta— y cada medio
 * tiene su propia pantalla, su referencia y sus reglas.
 *
 * Las claves NO son inventadas: son las que el ERP escribe en el ticket.
 *
 *   EF  Efectivo                 UscEfectivoEdit.cs:74 — AgregarFormaPago("EF", ...)
 *   TA  Tarjeta de crédito       UscTarjetaBancariaEdit.cs:87 — formaPago = "TA"
 *   TD  Tarjeta de débito        UscTarjetaBancariaEdit.cs:90 — SelectedIndex == 1
 *   CH  Cheque                   UscChequeEdit.cs:109 — formaPago = "CH"
 *   CP  Cheque protegido         UscChequeEdit.cs:112 — SelectedIndex == 1
 *   TR  Transferencia            EditorVentaMostrador.cs:602 — ClaveSAT == "03"
 *   CR  Crédito                  UscGridPagos.cs:62 — AgregarFormaPago("CR", Total())
 *
 * LAS TRES REGLAS QUE ORDENAN TODO LO DEMÁS:
 *
 * 1) El CRÉDITO es excluyente y fuerza PPD.
 *    `EditorVentaMostrador.cs:396 CambiaFormaPago()`: si hay un pago "CR", el
 *    método de pago se pone en PPD y **se borran todas las demás formas de
 *    pago del ticket**. Sin crédito, el método es PUE. El método de pago NO se
 *    captura: se deduce de cómo se pagó. Una pregunta menos en el mostrador.
 *
 * 2) El crédito entra por el TOTAL, no por una parte.
 *    `UscGridPagos.cs:62`: AgregarFormaPago("CR", this.Editor.Total()). No hay
 *    crédito parcial.
 *
 * 3) Una venta con DIGITALIZACIÓN no se paga a crédito.
 *    `UscVentaMostrador.cs:601`: "Venta que contenga Digitalización, no puede
 *    tener forma de pago Crédito". Y antes, :594: si hay partida DIGIT y no hay
 *    logos relacionados, la venta no se guarda.
 *
 * Y la que cierra el ticket, `UscVentaMostrador.cs:714`:
 *    "El importe del pago debe ser igual al total de la venta".
 * Aquí eso se aplica sobre lo que se está cobrando HOY —el anticipo— porque
 * esto es un pedido, no una venta de mostrador cerrada.
 *
 * BRECHA DECLARADA. El ERP consulta la línea de crédito del cliente contra el
 * servidor antes de aceptar "CR" (`EditorVentaMostrador.cs:605
 * ValidaCreditoCliente` → Spu_DatosCreditoCliente: límite, días y saldo por
 * cliente y sucursal). Ese servicio no existe todavía de este lado, así que el
 * crédito se registra PENDIENTE DE AUTORIZACIÓN en vez de darse por bueno.
 * Ver conocimiento/negocio/contrato-existencia.md.
 */

export type ClaveFormaPago = "EF" | "TA" | "TD" | "CH" | "CP" | "TR" | "CR";

/** PUE = pago en una sola exhibición. PPD = pago en parcialidades o diferido. */
export type MetodoPago = "PUE" | "PPD";

export type FormaPago = {
  clave: ClaveFormaPago;
  nombre: string;
  /** Cómo se le dice en el mostrador. */
  corto: string;
  /** Clave del catálogo SAT c_FormaPago.
   *  null = no está documentada de nuestro lado; el ERP la trae de su catálogo.
   *  Solo "03" está confirmada en código (EditorVentaMostrador.cs:602). */
  claveSat: string | null;
  /** El ERP abre un campo de referencia para este medio. */
  pideReferencia: boolean;
  /** Solo el efectivo admite recibir de más: lo demás se devuelve como cambio.
   *  En tarjeta el ERP bloquea el pago mayor al importe
   *  (UscTarjetaBancariaEdit.cs:48, con Modulo == "Venta Mostrador"). */
  admiteCambio: boolean;
};

export const FORMAS_PAGO: readonly FormaPago[] = [
  {
    clave: "EF",
    nombre: "Efectivo",
    corto: "Efectivo",
    claveSat: null,
    pideReferencia: false,
    admiteCambio: true,
  },
  {
    clave: "TA",
    nombre: "Tarjeta de crédito",
    corto: "T. crédito",
    claveSat: null,
    pideReferencia: true,
    admiteCambio: false,
  },
  {
    clave: "TD",
    nombre: "Tarjeta de débito",
    corto: "T. débito",
    claveSat: null,
    pideReferencia: true,
    admiteCambio: false,
  },
  {
    clave: "TR",
    nombre: "Transferencia electrónica",
    corto: "Transferencia",
    claveSat: "03",
    pideReferencia: true,
    admiteCambio: false,
  },
  {
    clave: "CH",
    nombre: "Cheque",
    corto: "Cheque",
    claveSat: null,
    pideReferencia: true,
    admiteCambio: false,
  },
  {
    clave: "CP",
    nombre: "Cheque protegido",
    corto: "Cheque prot.",
    claveSat: null,
    pideReferencia: true,
    admiteCambio: false,
  },
  {
    clave: "CR",
    nombre: "Crédito del cliente",
    corto: "Crédito",
    claveSat: null,
    pideReferencia: false,
    admiteCambio: false,
  },
];

export const formaDe = (clave: ClaveFormaPago): FormaPago =>
  FORMAS_PAGO.find((f) => f.clave === clave) ?? FORMAS_PAGO[0]!;

export type Pago = {
  id: string;
  clave: ClaveFormaPago;
  importe: number;
  referencia: string;
  /** Número de autorización. El ERP lo exige en cheque protegido. */
  autorizacion: string;
};

export const esCredito = (pagos: readonly Pago[]): boolean => pagos.some((p) => p.clave === "CR");

/** El método de pago NO se captura: sale de si hubo crédito o no.
 *  EditorVentaMostrador.cs:396 CambiaFormaPago(). */
export const metodoDePago = (pagos: readonly Pago[]): MetodoPago =>
  esCredito(pagos) ? "PPD" : "PUE";

export function explicacionMetodo(metodo: MetodoPago): string {
  return metodo === "PPD"
    ? "PPD · pago en parcialidades o diferido. Lo pone el crédito, no se elige."
    : "PUE · pago en una sola exhibición.";
}

export const totalPagado = (pagos: readonly Pago[]): number =>
  sumar(...pagos.map((p) => p.importe));

/** Lo que todavía falta por cubrir de lo que se cobra hoy. */
export const pendienteDe = (aCobrar: number, pagos: readonly Pago[]): number =>
  Math.max(0, redondear(aCobrar - totalPagado(pagos)));

/** El ERP redondea a 2 decimales en cada paso; aquí igual, para que la suma
 *  cuadre exactamente con el total y no falle por un centavo flotante. Vive en
 *  `centavos.ts` (al par, como `decimal.Round`); se re-exporta aquí porque
 *  medio sistema ya lo importa de este archivo. */
export { redondear };

export type RechazoPago = { motivo: string };

/** Lo que pasa al capturar un pago, ANTES de aceptarlo.
 *
 * Devuelve el importe que realmente se aplica, el cambio a devolver, y el
 * motivo si el ERP lo rechazaría. */
export function revisarPago(
  clave: ClaveFormaPago,
  tecleado: number,
  pendiente: number,
): { aplica: number; cambio: number; rechazo: RechazoPago | null } {
  const forma = formaDe(clave);

  // EditorVentaMostrador.cs:368 — "El pago no debe se menor o igual a cero."
  if (!(tecleado > 0))
    return { aplica: 0, cambio: 0, rechazo: { motivo: "Un pago tiene que ser mayor que cero." } };

  // UscEfectivoEdit.cs:63 — no se cobra si ya no se debe nada.
  if (pendiente <= 0)
    return {
      aplica: 0,
      cambio: 0,
      rechazo: { motivo: "Ya está cubierto lo que se cobra hoy. No hay nada que aplicar." },
    };

  if (tecleado > pendiente) {
    // Efectivo: se aplica lo que se debe y el resto es cambio (UscEfectivoEdit.cs:67).
    if (forma.admiteCambio)
      return { aplica: pendiente, cambio: redondear(tecleado - pendiente), rechazo: null };
    // Los demás medios no: no hay cambio que dar de una tarjeta.
    return {
      aplica: 0,
      cambio: 0,
      rechazo: {
        motivo: `${forma.nombre} no admite cobrar de más. Se cobra exactamente lo que falta.`,
      },
    };
  }

  return { aplica: redondear(tecleado), cambio: 0, rechazo: null };
}

/** Agrega un pago aplicando la regla del crédito.
 *
 * El crédito borra todo lo demás y entra por el total: no es una forma de pago
 * más, es otra manera de cerrar la venta. */
export function agregarPago(pagos: readonly Pago[], nuevo: Pago): Pago[] {
  if (nuevo.clave === "CR") return [nuevo];
  // Y si ya había crédito, cualquier otro medio lo saca: son excluyentes.
  return [...pagos.filter((p) => p.clave !== "CR"), nuevo];
}

export const quitarPago = (pagos: readonly Pago[], id: string): Pago[] =>
  pagos.filter((p) => p.id !== id);

/* ── Lo que impide cobrar ────────────────────────────────────────────────── */

export type FaltaPago = {
  id: string;
  que: string;
  /** true cuando el ERP no deja guardar; false cuando solo advierte. */
  bloquea: boolean;
};

export type ContextoCobro = {
  /** Lo que se está cobrando hoy: el anticipo o el total. */
  aCobrar: number;
  pagos: readonly Pago[];
  /** El pedido lleva línea de digitalización (R24). */
  hayDigitalizacion: boolean;
  /** Cuántos logotipos van relacionados a esa digitalización. */
  logosRelacionados: number;
  /** Régimen fiscal del cliente, tal como está capturado. */
  regimenFiscal: string;
  /** El cliente pidió factura. Sin factura el régimen no estorba. `null` =
   *  todavía no se pregunta (`facturaDe`, sat.ts) y no se levanta así. */
  facturar: boolean | null;
  /** RFC capturado: si factura, tiene que tener forma de RFC. */
  rfc?: string;
};

export function faltaParaCobrar(c: ContextoCobro): FaltaPago[] {
  const out: FaltaPago[] = [];
  /* Sin nada que cubrir, aquí no falta nada de COBRO. Eso no vuelve levantable
   * un pedido con apartado en cero: `bloqueosParaLevantar` (cierre.ts) lo
   * rechaza aparte con la regla 101 (`UscPedidosEdit.cs:1474-1479`), y la
   * base lo exige con `CHECK (apartado > 0)`. */
  if (c.aCobrar <= 0) return out;

  /* SIN PAGO REGISTRADO, EL PEDIDO NO SE LEVANTA. Esto AVISABA y el botón
   * dejaba levantar un pedido sin un peso de apartado. Lo que dice el ERP:
   *
   *   · La pantalla de PEDIDOS (la que esta plataforma sustituye) no guarda un
   *     pedido con apartado en cero —
   *     `UscPedidosEdit.cs:1474-1479`: if (uiMontoApartado <= 0M) →
   *     "El monto del apartado debe ser mayor que cero", ok = false—, y ese
   *     `ValidateControlData` corre dentro de `Guardar()` (:1274) antes de la
   *     transacción. Regla 101 de `conocimiento/negocio/reglas-del-erp.md`.
   *   · Venta Mostrador dice lo mismo con otras palabras:
   *     `UscVentaMostrador.cs:711-715` — FormasPagos.Count() == 0 →
   *     "Capture la forma de pago", ok = false.
   *
   * Las dos pantallas rechazan; ninguna solo advierte. Aquí el apartado ES la
   * suma de los pagos (`asentarPagos` en Paso4Cerrar), así que «ningún pago»
   * y «apartado en cero» son la misma condición.
   *
   * Lo que falta no es ELEGIR el medio —el botón de efectivo ya viene marcado
   * y el importe puede estar tecleado—: es REGISTRAR el pago. El texto lo dice
   * así para no mandar a buscar un campo que no existe. */
  if (c.pagos.length === 0) {
    out.push({
      id: "sin-forma",
      que: "Todavía no se registra ningún pago: toca «Cobrar» o «Registrar pago». Sin apartado el pedido no se levanta.",
      bloquea: true,
    });
    return out;
  }

  // UscVentaMostrador.cs:714 — el importe del pago debe ser igual al total.
  const falta = pendienteDe(c.aCobrar, c.pagos);
  if (falta > 0.009)
    out.push({
      id: "incompleto",
      que: `Faltan ${falta.toFixed(2)} por cubrir de lo que se cobra hoy.`,
      bloquea: true,
    });

  if (c.hayDigitalizacion) {
    // UscVentaMostrador.cs:594 — sin logos relacionados la venta no se guarda.
    if (c.logosRelacionados === 0)
      out.push({
        id: "digit-sin-logos",
        que: "Se está cobrando digitalización y no hay ni un logotipo relacionado.",
        bloquea: true,
      });
    // UscVentaMostrador.cs:601 — digitalización y crédito no van juntos.
    if (esCredito(c.pagos))
      out.push({
        id: "digit-credito",
        que: "Un pedido con digitalización no se puede dejar a crédito. El diseño se paga al levantarlo.",
        bloquea: true,
      });
  }

  /* ¿Factura o no? Se pregunta en «¿Cuánto deja hoy?» (Diego, 2026-10-25). */
  if (c.facturar === null)
    out.push({
      id: "sin-respuesta-factura",
      que: "Falta decir si el cliente va a facturar.",
      bloquea: true,
    });

  if (c.facturar && c.rfc !== undefined && (!rfcValido(c.rfc) || esMostrador(c.rfc)))
    out.push({
      id: "rfc-para-factura",
      que: "Para facturar falta el RFC del cliente (12 o 13 caracteres).",
      bloquea: true,
    });

  // UscVentaMostrador.cs:690 — "El cliente no cuenta con Régimen Fiscal"
  if (c.facturar && !c.regimenFiscal.trim())
    out.push({
      id: "sin-regimen",
      que: "Para facturar, el cliente necesita Régimen Fiscal capturado.",
      bloquea: true,
    });

  return out;
}

export const cobroBloqueado = (faltas: readonly FaltaPago[]): boolean =>
  faltas.some((f) => f.bloquea);

/** Por qué el crédito no se puede ofrecer en este pedido, si aplica. */
export function creditoImposible(c: {
  hayDigitalizacion: boolean;
  clienteRegistrado: boolean;
}): string | null {
  if (c.hayDigitalizacion)
    return "Este pedido lleva digitalización: el ERP no permite dejarlo a crédito.";
  if (!c.clienteRegistrado)
    return "El crédito es de un cliente con línea autorizada. Este cliente todavía no está registrado.";
  return null;
}

/** Lo que hay que decir cuando se deja a crédito y no tenemos el servicio que
 *  valida la línea. Se declara, no se asume. */
export const AVISO_CREDITO_SIN_VALIDAR =
  "Queda registrado como crédito pendiente de autorización: la línea del cliente la valida el servidor y ese servicio todavía no está conectado.";
