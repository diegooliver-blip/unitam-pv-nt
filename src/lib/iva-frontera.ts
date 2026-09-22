import { SUCURSALES, SUCURSALES_FRONTERA, IVA_FRONTERA, IVA_NACIONAL } from "@/lib/datos-reales";

/* DE DÓNDE SALE QUE UNA SUCURSAL COBRA 8 % · y por qué eso hoy es un hueco.
 *
 * ── EL HALLAZGO ───────────────────────────────────────────────────────────
 *
 * `datos-reales.ts` trae `SUCURSALES_FRONTERA`, trece claves que cobran 8 % de
 * IVA en vez de 16 %. Las dos TASAS son reales y están medidas: 1 783 185
 * renglones al 16 % contra 264 070 al 8 % en el export del ERP. Lo que no es
 * real es EL REPARTO: qué sucursal va en cuál lista.
 *
 * `datos-reales/MASTER-DATOS-REALES.md` §8 #3 lo dice sin rodeos: el mapa
 * oficial de sucursal → tasa NO EXISTE, y la lista se infirió del nombre de la
 * ciudad. Nadie de UNITAM ni de contabilidad la confirmó.
 *
 * Cotejada contra las 102 sucursales reales, la inferencia tiene tres
 * problemas que se pueden comprobar desde aquí:
 *
 *   1. DOS CLAVES NO EXISTEN. `MATAMOROS` y `NOGALES` no están entre las 102
 *      sucursales del export. Son inofensivas —nunca se van a consultar— pero
 *      demuestran que la lista se escribió de memoria, sin cotejar.
 *
 *   2. `CABOS` ESTÁ EN EL OTRO EXTREMO DEL PAÍS. Los Cabos está en el sur de
 *      Baja California Sur; la franja fronteriza norte son municipios pegados
 *      a la frontera. Hoy cobra 8 %.
 *
 *   3. `FORTLAUDER` NO ESTÁ EN MÉXICO. Fort Lauderdale, Florida. Una sucursal
 *      en Estados Unidos no causa IVA mexicano de ninguna tasa. Hoy cobra 8 %.
 *
 * ── POR QUÉ ESTE ARCHIVO NO CAMBIA NINGUNA TASA ───────────────────────────
 *
 * Porque es dinero, y porque la regla del proyecto es que un hueco se declara,
 * no se rellena a ojo — y «quitar CABOS de la lista» sería rellenarlo a ojo
 * igual que ponerlo. Puede haber una razón administrativa que no conocemos.
 *
 * Lo que sí se puede hacer sin saber nada más es DECIRLO: que la pantalla
 * distinga una tasa respaldada de una tasa inferida, y que el día que llegue
 * el mapa oficial se sepa exactamente qué había que revisar.
 *
 * ── POR QUÉ VIVE APARTE DE `datos-reales.ts` ──────────────────────────────
 *
 * Aquel archivo es GENERADO (`generar-datos-reales.py`): cualquier marca
 * escrita ahí se borra en la siguiente corrida. Esto es una lectura sobre lo
 * generado, no una edición de lo generado.
 */

/** Dónde está declarado que esto es una inferencia y no un dato. */
export const FUENTE_DEL_REPARTO =
  "datos-reales/MASTER-DATOS-REALES.md §8 #3 — el mapa oficial sucursal → tasa no existe; " +
  "la lista se infirió del nombre de la ciudad";

/** Las tasas sí son reales, y de dónde. */
export const FUENTE_DE_LAS_TASAS =
  "Export del ERP ene-ago 2026 — 1 783 185 renglones al 16 % y 264 070 al 8 %";

/** Claves marcadas como frontera que NO están entre las sucursales reales.
 *  Se calcula, no se escribe: si alguien arregla la lista, esto se vacía solo. */
export const FRONTERA_QUE_NO_EXISTE: readonly string[] = SUCURSALES_FRONTERA.filter(
  (f) => !(SUCURSALES as readonly { clave: string }[]).some((s) => s.clave === f),
);

/** Las que además de inferidas son geográficamente dudosas, con el porqué.
 *
 *  ESTA LISTA SÍ ESTÁ ESCRITA A MANO, y es lo único de este archivo que lo
 *  está. No sale de ningún dato del ERP: sale de saber dónde quedan esos dos
 *  lugares. Por eso no cambia ninguna tasa — solo marca qué revisar primero
 *  cuando llegue el mapa oficial. */
export const FRONTERA_DUDOSA: Readonly<Record<string, string>> = {
  CABOS: "Los Cabos está en el sur de Baja California Sur, no en la franja fronteriza norte.",
  FORTLAUDER: "Fort Lauderdale está en Florida: una sucursal en EE. UU. no causa IVA mexicano.",
};

/** `true` si esta sucursal cobra 8 % por la lista inferida. */
export function tasaEsInferida(clave: string): boolean {
  return (SUCURSALES_FRONTERA as readonly string[]).includes(clave);
}

export type AvisoDeTasa = {
  tasa: number;
  /** `true` cuando la tasa sale de la inferencia, no de un dato confirmado. */
  inferida: boolean;
  /** Qué hay que saber antes de facturar con esta tasa. `null` si no hay nada. */
  aviso: string | null;
  /** `true` si además es uno de los casos que no cuadran geográficamente. */
  dudosa: boolean;
};

/** La tasa de una sucursal, y qué tan respaldada está.
 *
 *  NO SUSTITUYE A `ivaDeSucursal`: devuelve exactamente la misma tasa. Lo que
 *  agrega es de dónde salió, para que la pantalla lo pueda decir. */
export function avisoDeTasa(clave: string): AvisoDeTasa {
  const inferida = tasaEsInferida(clave);
  if (!inferida) {
    return { tasa: IVA_NACIONAL, inferida: false, aviso: null, dudosa: false };
  }
  const porQueDuda = FRONTERA_DUDOSA[clave];
  return {
    tasa: IVA_FRONTERA,
    inferida: true,
    dudosa: Boolean(porQueDuda),
    aviso: porQueDuda
      ? `Esta sucursal está cobrando 8 % de IVA, y la lista que lo decide no está confirmada: ` +
        `${porQueDuda} Confírmalo con contabilidad antes de facturar.`
      : `Esta sucursal está cobrando 8 % de IVA por región fronteriza. El mapa oficial de ` +
        `sucursal a tasa todavía no llega, así que el reparto está inferido del nombre de la ` +
        `ciudad: si esta sucursal no es fronteriza, la factura sale con la tasa equivocada.`,
  };
}

/** El resumen para el censo de procedencia y para la pantalla de datos. */
export function resumenDelReparto() {
  const reales = SUCURSALES_FRONTERA.filter((f) => !FRONTERA_QUE_NO_EXISTE.includes(f));
  return {
    marcadasFrontera: SUCURSALES_FRONTERA.length,
    queExisten: reales.length,
    queNoExisten: FRONTERA_QUE_NO_EXISTE.length,
    dudosas: reales.filter((f) => f in FRONTERA_DUDOSA).length,
    fuenteDelReparto: FUENTE_DEL_REPARTO,
    fuenteDeLasTasas: FUENTE_DE_LAS_TASAS,
  };
}
