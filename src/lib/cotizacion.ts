import type { Encabezado, Entrega, Partida, Totales } from "@/lib/calculo";
import { OBSERVACIONES_DEFAULT } from "@/lib/calculo";
import { anticipoDe } from "@/lib/anticipo";

/* Cotización · leída del módulo Cotizaciones del ERP (2026-09-11).
 *
 * LA DIFERENCIA QUE IMPORTA, y que la plataforma no tenía: una cotización es un
 * pedido SIN COMPROMISO. Hoy aquí todo tiene que terminar en pedido levantado,
 * y en mostrador eso no es verdad: mucha gente entra a preguntar precios.
 *
 * Las tres diferencias reales, del código del ERP:
 *
 *   |                      | Cotización        | Pedido            |
 *   |----------------------|-------------------|-------------------|
 *   | A nombre de          | cliente O PROSPECTO | siempre cliente |
 *   | Anticipo             | no pide ni un peso | > 0 y ≥ 50 %     |
 *   | Fecha de entrega     | opcional           | obligatoria       |
 *
 * El PROSPECTO (R7) es alguien que todavía no es cliente. Cliente y prospecto
 * son **excluyentes**: al marcar uno el ERP limpia y apaga el otro.
 *
 * Y la conversión NO transforma la cotización: **crea un documento nuevo** que
 * guarda el folio de origen como referencia. La cotización sigue existiendo tal
 * cual, y se puede volver a usar.
 */

export type Prospecto = {
  nombre: string;
  /** Nombre de quien atiende del lado del cliente. El ERP lo exige. */
  contacto: string;
  telefono: string;
};

export const PROSPECTO_VACIO: Prospecto = { nombre: "", contacto: "", telefono: "" };

/** Cliente y prospecto son excluyentes: elegir uno limpia el otro. */
export function aNombreDe(
  encabezado: Encabezado,
  prospecto: Prospecto,
): { tipo: "cliente" | "prospecto" | "ninguno"; nombre: string } {
  if (encabezado.cliente.trim()) return { tipo: "cliente", nombre: encabezado.cliente.trim() };
  if (prospecto.nombre.trim()) return { tipo: "prospecto", nombre: prospecto.nombre.trim() };
  return { tipo: "ninguno", nombre: "" };
}

export type FaltaCotizacion = { id: string; que: string };

/** El checklist del ERP para guardar una COTIZACIÓN. Es más corto que el del
 * pedido a propósito: lo que falta aquí es lo que impide cotizar, no lo que
 * impide vender. */
export function faltaParaCotizar(
  encabezado: Encabezado,
  prospecto: Prospecto,
  partidas: Partida[],
): FaltaCotizacion[] {
  const out: FaltaCotizacion[] = [];
  const quien = aNombreDe(encabezado, prospecto);

  if (quien.tipo === "ninguno")
    out.push({ id: "quien", que: "Falta a nombre de quién va: un cliente o un prospecto." });

  // El ERP exige nombre de contacto. Con cliente registrado ya lo tenemos; con
  // prospecto hay que capturarlo.
  if (quien.tipo === "prospecto" && !prospecto.contacto.trim())
    out.push({ id: "contacto", que: "Falta el nombre de con quién se está tratando." });

  const piezas = partidas.reduce((a, p) => a + p.renglones.reduce((b, r) => b + r.cantidad, 0), 0);
  if (piezas === 0) out.push({ id: "partidas", que: "La cotización no tiene una sola prenda." });

  return out;
}

/** Lo que el PEDIDO exige de más que la cotización. Sirve para explicarle a
 * quien atiende por qué puede cotizar pero todavía no levantar. */
export function faltaParaPedido(
  encabezado: Encabezado,
  prospecto: Prospecto,
  totales: Totales,
): FaltaCotizacion[] {
  const out: FaltaCotizacion[] = [];

  // El pedido SIEMPRE exige cliente: un prospecto no puede tener pedido.
  if (!encabezado.cliente.trim()) {
    out.push({
      id: "cliente",
      que: prospecto.nombre.trim()
        ? `${prospecto.nombre.trim()} es un prospecto. Para levantar el pedido hay que darlo de alta como cliente.`
        : "El pedido siempre va a nombre de un cliente.",
    });
  }

  if (totales.total > 0) {
    const a = anticipoDe(totales.total);
    const cobrado = encabezado.montoApartado || 0;
    if (cobrado <= 0)
      out.push({ id: "anticipo", que: "El pedido no se levanta sin anticipo; la cotización sí." });
    else if (cobrado < a.montoMinimo)
      out.push({ id: "anticipo", que: "El anticipo no llega al mínimo para dejarlo en firme." });
  }

  return out;
}

export type Cotizacion = {
  folio: string;
  /** Copia de lo cotizado. La cotización no cambia aunque el pedido sí. */
  partidas: Partida[];
  aNombreDe: string;
  tipo: "cliente" | "prospecto" | "ninguno";
  total: number;
};

/** Lo que se lleva el pedido al nacer de una cotización.
 *
 * El ERP NO transforma la cotización: crea un documento nuevo, guarda el folio
 * de origen (serie+folio, 17 caracteres) como referencia, limpia estatus, orden
 * de compra e impreso, **reinicia la paquetería a entrega local** aunque la
 * cotización traiga otra, y escribe de oficio las observaciones del apartado. */
export function convertirAPedido(
  cot: Cotizacion,
  entrega: Entrega,
): {
  partidas: Partida[];
  origenCotizacion: string;
  entrega: Entrega;
  observaciones: string;
} {
  return {
    // Copia: editar el pedido no debe tocar la cotización.
    partidas: cot.partidas.map((p) => ({ ...p, renglones: p.renglones.map((r) => ({ ...r })) })),
    origenCotizacion: cot.folio,
    entrega: {
      ...entrega,
      tipo: "TIENDA",
      paqueteria: "TIENDA",
      // El plazo se vuelve a acordar: la cotización pudo haberse hecho hace días.
      fechaEntrega: "",
      fechaAceptada: false,
    },
    observaciones: OBSERVACIONES_DEFAULT,
  };
}
