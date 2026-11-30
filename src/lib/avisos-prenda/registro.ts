/* REGISTRO DE AVISOS CONFIRMADOS (v44 P7, 2026-11-30).
 *
 * Cuando la colaboradora toca «Ya se lo dije al cliente», queda una
 * `ConfirmacionDeAviso`: qué aviso, quién y cuándo. Viaja al ERP como una línea
 * más de `pvpedobserv.observaciones`, junto a las notas de taller y de
 * separación que arma `armarPedidoPv` (pedido-pv/armar.ts:270-300,
 * `notasDelPedido`), con el mismo estilo «<Área> <modelo> <posición>: …».
 *
 * Cómo se conecta (ola de UI): la solicitud del pedido lleva
 * `avisosConfirmados: AvisoConfirmado[]` y en armar.ts, después de
 * `observacionesDeSeparacion`, se hace
 *   for (const l of observacionesDeAvisos(sol.avisosConfirmados ?? []))
 *     if (!notasDelPedido.includes(l)) notasDelPedido.push(l);
 * Esta función es pura y no toca armar.ts todavía. */

export type ConfirmacionDeAviso = {
  /** `AvisoEnCola.id` / `AvisoDePrenda.id`. */
  avisoId: string;
  /** Usuario de la sesión (agente del ERP o nombre de la colaboradora). */
  quien: string;
  /** ISO 8601 (`new Date().toISOString()` en el momento del toque). */
  cuando: string;
};

/** Lo que el registro necesita del aviso: dónde y qué se le dijo al cliente. */
export type AvisoRegistrable = {
  id: string;
  /** «PLCSTPCJ6316C 08032U». */
  donde?: string;
  lineaCliente: string | null;
  mensaje: string;
};

export type AvisoConfirmado = { aviso: AvisoRegistrable; confirmacion: ConfirmacionDeAviso };

/** «2026-11-30T16:05:00.000Z» → «2026-11-30 16:05». Sin zona horaria del
 *  navegador: se escribe lo que se guardó, igual en cliente y servidor. */
function fechaCorta(iso: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(iso.trim());
  return m ? `${m[1]} ${m[2]}` : iso.trim();
}

/** La línea de observaciones de UN aviso confirmado. */
export function lineaDeObservacion(a: AvisoRegistrable, c: ConfirmacionDeAviso): string {
  const texto = (a.lineaCliente ?? a.mensaje).trim();
  const donde = a.donde ? ` ${a.donde}` : "";
  return `Aviso al cliente${donde}: ${texto} Informó ${c.quien.trim()}, ${fechaCorta(c.cuando)}.`;
}

/** Las líneas de todos los avisos confirmados, sin repetir y en orden de
 *  llegada. Una confirmación cuyo `avisoId` no es el del aviso se descarta:
 *  no se registra en el pedido algo que nadie confirmó. */
export function observacionesDeAvisos(confirmados: readonly AvisoConfirmado[]): string[] {
  const salida: string[] = [];
  const vistos = new Set<string>();
  for (const { aviso, confirmacion } of confirmados) {
    if (confirmacion.avisoId !== aviso.id || vistos.has(aviso.id)) continue;
    if (!confirmacion.quien.trim() || !confirmacion.cuando.trim()) continue;
    vistos.add(aviso.id);
    salida.push(lineaDeObservacion(aviso, confirmacion));
  }
  return salida;
}
