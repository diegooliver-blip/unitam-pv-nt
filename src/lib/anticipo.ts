import servicios from "@/../datos-reales/negocio/servicios.json";
import { redondear } from "@/lib/centavos";

/* R26 · Umbral de anticipo.
 *
 * Confirmada en los DOS procesos documentados (proceso-01 y proceso-02,
 * 2026-09-11): un pedido mayor a $3,000 permite anticipo del 50 %; uno de
 * $3,000 o menos se cobra completo.
 *
 * BRECHA DECLARADA: la plataforma NO tiene paso de pago. El tipo Encabezado
 * trae `montoApartado` y nadie lo captura. Esta función existe, está probada y
 * hoy no la llama ninguna pantalla, a propósito: inventar un paso de cobro para
 * poder usarla habría sido abrir un frente de producto que no está autorizado.
 * Cuando exista el paso, se enchufa aquí sin volver a tocar la regla.
 *
 * El número NO se escribe aquí: se lee de datos-reales/negocio/servicios.json,
 * que es donde vive con su fuente y su fecha.
 */

const UMBRAL = servicios.umbralAnticipo;

export const UMBRAL_ANTICIPO_MXN = UMBRAL.montoMXN;
export const PORCENTAJE_ANTICIPO = UMBRAL.porcentajeArriba;

export type Anticipo = {
  /** Lo que hay que cobrar hoy para dejar el pedido en firme. */
  montoMinimo: number;
  /** true cuando el pedido es lo bastante grande para dejarlo en anticipo. */
  admiteAnticipo: boolean;
  /** Lo que se le dice al cliente, en las palabras del mostrador. */
  explicacion: string;
};

export function anticipoDe(total: number): Anticipo {
  const admite = total > UMBRAL_ANTICIPO_MXN;
  /* A centavos y al par, como el ERP: `UscPedidosEdit.cs:1483` —
   * decimal.Round(this.bo.Total / 2, 2). Sin redondear, la mitad de $3,001.01
   * era 1500.505 y el mínimo pedía una fracción de centavo que nadie puede
   * cobrar. */
  const monto = redondear(admite ? (total * PORCENTAJE_ANTICIPO) / 100 : total);
  return {
    montoMinimo: monto,
    admiteAnticipo: admite,
    explicacion: admite
      ? `Pasa de ${UMBRAL_ANTICIPO_MXN.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 })}: se puede dejar con el ${PORCENTAJE_ANTICIPO} % de anticipo.`
      : `De ${UMBRAL_ANTICIPO_MXN.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 })} o menos se cobra el monto total.`,
  };
}
