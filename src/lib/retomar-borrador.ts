/* EL PEDIDO A MEDIAS NO SE PIERDE (Diego, 2026-12-28, comentario 9: «Si se llega
 * a ir el internet, se apaga la computadora o algo pasa, el pedido NO SE GUARDA;
 * debería irse guardando todo de manera automática para que no se pierda»).
 *
 * Lógica pura de CUÁNDO se ofrece, se retoma o se borra el borrador del pedido
 * (`borrador.ts`) y de qué dice el indicador de guardado. Sin navegador: la
 * regla espejo es `evals/datos/reglas-retomar-borrador.ts`.
 *
 * La causa raíz que corrige (encontrada en el código, 2026-12-28):
 *  1. «Cerrar sesión» y la SESIÓN VENCIDA borraban el borrador
 *     (`sesion.ts`, `limpiarLoDelCliente`, desde el 2026-12-14). Al apagar la
 *     computadora y volver al día siguiente la sesión de 12 h ya había vencido:
 *     al cargar el módulo se retiraba la sesión Y el pedido. Contradecía lo que
 *     Diego definió el 2026-12-07 («Cerrar sesión no borra el pedido a medias»).
 *  2. El borrador caducaba a las 8 h y se borraba sin preguntar: un pedido de la
 *     tarde ya no estaba a la mañana siguiente.
 *  3. Si el JSON del borrador no cabía en localStorage (lleno de copias del ERP,
 *     `unitam:erp:*`, el mismo caso que el 2026-12-07 tumbó el inicio de sesión),
 *     el guardado fallaba y BORRABA el borrador anterior; el aviso «No se pudo
 *     guardar» sólo se veía dentro del estudio de bordado.
 *  4. Con folio provisional EV (el camino de hoy, sin Supabase) el borrador se
 *     borraba ANTES de copiar el pedido levantado; si la copia no cabía, una
 *     recarga sin internet dejaba la tablet sin ninguno de los dos.
 */

/** Cuánto vive un borrador en la tablet: tres días, lo mismo que un pedido
 *  levantado sin mandar (`pedido-levantado.ts`, `HORAS_PENDIENTE`): cubre una
 *  noche con la computadora apagada y un fin de semana sin conexión. */
export const HORAS_DE_VIDA_DEL_BORRADOR = 72;

export function borradorSigueVigente(en: number, ahora: number): boolean {
  return ahora - en <= HORAS_DE_VIDA_DEL_BORRADOR * 3_600_000;
}

/** Lo que puede pasarle al pedido en la tablet. */
export type EventoDelPedido =
  /** El ERP (o el folio provisional) ya lo levantó Y su copia quedó escrita. */
  | "levantado-con-copia"
  /** Se levantó pero la copia del pedido levantado no cupo en el disco. */
  | "levantado-sin-copia"
  /** La persona tocó «Empezar otro» / «Descartar» y lo confirmó. */
  | "descartado"
  /** «Siguiente cliente» tras el comprobante. */
  | "siguiente-cliente"
  | "cerrar-sesion"
  | "sesion-vencida"
  | "sesion-rechazada"
  | "sin-internet"
  | "recarga"
  | "caducado";

/** ¿Este evento borra el borrador? Sólo un pedido que ya se levantó (y quedó
 *  copiado), uno que la persona descartó a sabiendas, o uno caducado. Cerrar o
 *  perder la sesión, perder internet o recargar NUNCA lo borran. */
export function borraElBorrador(evento: EventoDelPedido): boolean {
  return (
    evento === "levantado-con-copia" ||
    evento === "descartado" ||
    evento === "siguiente-cliente" ||
    evento === "caducado"
  );
}

export type BorradorResumido = {
  en: number;
  cliente: string;
  partidas: number;
};

export type DecisionAlAbrir =
  | { accion: "nada" }
  /** Caducó: se borra y se dice por qué. */
  | { accion: "caducado" }
  /** Misma pestaña que recargó a media captura: se retoma solo, en su lugar. */
  | { accion: "retomar-solo" }
  /** Pestaña nueva, tras apagar o cerrar: se OFRECE (el cliente puede ser otro). */
  | { accion: "ofrecer"; titulo: string; detalle: string };

/** Qué hacer con el borrador al abrir la plataforma. */
export function decidirAlAbrir(
  b: BorradorResumido | null,
  ahora: number,
  lugarDeEstaPestana: boolean,
): DecisionAlAbrir {
  if (!b) return { accion: "nada" };
  if (!borradorSigueVigente(b.en, ahora)) return { accion: "caducado" };
  if (lugarDeEstaPestana) return { accion: "retomar-solo" };
  return {
    accion: "ofrecer",
    titulo: tituloDelOfrecimiento(b, ahora),
    detalle: `${b.partidas} ${b.partidas === 1 ? "partida" : "partidas"} guardadas en este equipo.`,
  };
}

/** «Tienes un pedido sin terminar de <cliente>, hace N min». */
export function tituloDelOfrecimiento(b: Pick<BorradorResumido, "en" | "cliente">, ahora: number) {
  const de = b.cliente.trim() ? ` de ${b.cliente.trim()}` : "";
  return `Tienes un pedido sin terminar${de}, ${haceCuantoCorto(b.en, ahora)}`;
}

/** «hace un momento», «hace 5 min», «hace 3 h», «hace 2 días». */
export function haceCuantoCorto(en: number, ahora: number): string {
  const seg = Math.max(0, Math.round((ahora - en) / 1000));
  if (seg < 45) return "hace un momento";
  const min = Math.round(seg / 60);
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} ${d === 1 ? "día" : "días"}`;
}

export type EstadoDelIndicador = "guardado" | "pendiente" | "guardando" | "fallo";

/** El texto del indicador discreto de guardado. Sin conexión el pedido se sigue
 *  guardando en el equipo, y eso es lo que se dice. */
export function textoDelIndicador(p: {
  estado: EstadoDelIndicador;
  guardadoEn: number | null;
  enLinea: boolean;
  ahora: number;
}): { texto: string; tono: "calma" | "aviso" | "falla" } {
  if (p.estado === "fallo")
    return { texto: "No se pudo guardar en este equipo", tono: "falla" };
  if (!p.enLinea) return { texto: "Sin conexión: se guarda en este equipo", tono: "aviso" };
  if (p.estado === "guardando" || p.estado === "pendiente")
    return { texto: "Guardando…", tono: "calma" };
  if (p.guardadoEn === null) return { texto: "Guardado ✓", tono: "calma" };
  const seg = Math.max(0, Math.round((p.ahora - p.guardadoEn) / 1000));
  if (seg < 60) return { texto: `Guardado ✓ hace ${seg} s`, tono: "calma" };
  return {
    texto: `Guardado ✓ ${haceCuantoCorto(p.guardadoEn, p.ahora)}`,
    tono: "calma",
  };
}
