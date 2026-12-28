/* EL CUPO SUPER FAST DEL DÍA (Diego, 2026-12-28: «REVISIÓN DE CUÁNTOS PEDIDOS
 * SUPER FAST quedan por día … se debe verificar antes de poder mandar el pedido
 * que aún queden Super Fast disponibles»).
 *
 * ── CÓMO LO LLEVA EL ERP (BD viva, leído con sys.sql_modules) ──────────────
 *
 *   pvTopeSF(Fecha, Tipo, Tope, Acumulado)   una fila por día y tipo:
 *                                            B = bordados, I = impresiones.
 *                                            NACIONAL: no tiene sucursal.
 *   pvTopeSFDet(Fecha, Pedido, Tipo, Ctd, FechaIns, Aplica, FechaAct)
 *                                            un renglón por pedido Super Fast.
 *   spValidaSF                               suma `pvpedkitlog.cantidad` del
 *                                            pedido (PIEZAS, no pedidos), la
 *                                            compara con Tope − Acumulado y,
 *                                            si no cabe, lo RECORRE al siguiente
 *                                            día con lugar; al aplicar suma a
 *                                            Acumulado. Pasadas las 16:00 lo
 *                                            de hoy va a mañana.
 *   Spu_SuperFastInfo / Spu_TopeSF           el rayito: Resta = Tope − Acumulado
 *                                            y 0 desde las 16:00.
 *
 * O sea: el límite del día es de PIEZAS con bordado, no de pedidos. Lo que se
 * enseña dice «piezas» y aparte cuántos pedidos Super Fast lleva el día.
 *
 * ── LA DECISIÓN AL LEVANTAR ────────────────────────────────────────────────
 *
 *   · Sin Super Fast en el pedido: nada que revisar.
 *   · Cupo conocido y quedan 0 (o el pedido no cabe): NO se levanta, y se dice
 *     por qué y qué hacer (quitar el Super Fast).
 *   · La consulta falló o el ERP no tiene el límite de hoy: SE AVISA y NO se
 *     bloquea. Criterio: el NT lo vuelve a revisar al facturar (`spValidaSF`) y,
 *     si ya no cabe, lo recorre al siguiente día con lugar; bloquear por una red
 *     caída dejaría a la sucursal sin vender por algo que el ERP sí resuelve.
 */

export type CupoDeUnTipo = {
  limiteDelDia: number | null;
  usadosHoy: number;
  quedan: number | null;
};

/** Lo que contesta el bridge en `/super-fast/hoy`. */
export type CupoSuperFast = {
  consultadoEn: string;
  fecha: string;
  horaDeCorte: number;
  pasoElCorte: boolean;
  unidad: "piezas";
  limiteDelDia: number | null;
  usadosHoy: number;
  quedan: number | null;
  bordados: CupoDeUnTipo;
  impresiones: CupoDeUnTipo;
  pedidosHoy: number;
  pedidosPorConfirmar: number;
};

export const SIN_LIMITE_EN_EL_ERP = "Límite diario sin dato en el ERP";

export type RevisionDelCupo = {
  /** `true` = no se deja levantar. */
  bloquea: boolean;
  tono: "nada" | "ok" | "aviso" | "bloqueo";
  titulo: string;
  detalle: string;
};

const n = (x: number) => x.toLocaleString("es-MX");
const piezas = (x: number) => `${n(x)} ${x === 1 ? "pieza" : "piezas"}`;

/** «10:28» de `2026-12-28T10:28:59`. */
export function horaDeLaConsulta(consultadoEn: string): string {
  const m = /T(\d{2}):(\d{2})/.exec(consultadoEn);
  return m ? `${m[1]}:${m[2]}` : "—";
}

/** Los renglones de la ventanita, en palabras de mostrador. */
export function renglonesDelCupo(c: CupoSuperFast): { etiqueta: string; valor: string }[] {
  const conLimite = c.limiteDelDia !== null;
  return [
    {
      etiqueta: "Quedan hoy",
      valor: conLimite ? piezas(c.quedan ?? 0) : "—",
    },
    {
      etiqueta: "Límite del día",
      valor: conLimite ? piezas(c.limiteDelDia!) : SIN_LIMITE_EN_EL_ERP,
    },
    { etiqueta: "Usadas hoy", valor: piezas(c.usadosHoy) },
    {
      etiqueta: "Pedidos Super Fast hoy",
      valor:
        n(c.pedidosHoy) +
        (c.pedidosPorConfirmar > 0 ? ` (+${n(c.pedidosPorConfirmar)} por confirmar)` : ""),
    },
    { etiqueta: "Consultado a las", valor: horaDeLaConsulta(c.consultadoEn) },
  ];
}

/** Revisión ANTES de levantar. `piezas` = piezas con bordado Super Fast del
 *  pedido (lo que el NT suma de `pvpedkitlog`); 0 si no se sabe. */
export function revisarCupoParaLevantar(e: {
  llevaSuperFast: boolean;
  piezas: number;
  cupo: CupoSuperFast | null;
  /** La consulta no contestó. */
  error: boolean;
}): RevisionDelCupo {
  if (!e.llevaSuperFast) return { bloquea: false, tono: "nada", titulo: "", detalle: "" };
  const queHacer = "Quita el Super Fast en la hoja del pedido para levantarlo con entrega normal.";
  if (e.error || !e.cupo)
    return {
      bloquea: false,
      tono: "aviso",
      titulo: "No se pudo revisar cuántos Super Fast quedan hoy",
      detalle:
        "El pedido sí se puede levantar. El ERP lo vuelve a revisar al facturar y, si ya no hay lugar, lo pasa al siguiente día con cupo: avísale al cliente que la fecha puede moverse.",
    };
  const c = e.cupo;
  if (c.limiteDelDia === null)
    return {
      bloquea: false,
      tono: "aviso",
      titulo: `${SIN_LIMITE_EN_EL_ERP} para hoy`,
      detalle: `Hoy van ${piezas(c.usadosHoy)} Super Fast en todo el país. Confirma con Bordados antes de prometer la fecha.`,
    };
  const quedan = c.quedan ?? 0;
  if (quedan <= 0)
    return {
      bloquea: true,
      tono: "bloqueo",
      titulo: "Ya no quedan Super Fast hoy",
      detalle: `${
        c.pasoElCorte
          ? `Ya pasaron las ${c.horaDeCorte}:00 y el cupo de hoy cerró.`
          : `Ya se usaron las ${piezas(c.limiteDelDia)} del día en todo el país.`
      } ${queHacer}`,
    };
  if (e.piezas > quedan)
    return {
      bloquea: true,
      tono: "bloqueo",
      titulo: "Este pedido ya no cabe en el Super Fast de hoy",
      detalle: `Lleva ${piezas(e.piezas)} con bordado y hoy sólo quedan ${piezas(quedan)} en todo el país. ${queHacer}`,
    };
  return {
    bloquea: false,
    tono: "ok",
    titulo: `Quedan ${piezas(quedan)} Super Fast hoy`,
    detalle: `De ${piezas(c.limiteDelDia)} del día · consultado a las ${horaDeLaConsulta(c.consultadoEn)}.`,
  };
}
