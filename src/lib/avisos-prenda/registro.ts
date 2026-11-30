/* REGISTRO DE AVISOS CONFIRMADOS (v44 P7, 2026-11-30).
 *
 * Cuando la colaboradora toca «Ya se lo dije al cliente», queda una
 * `ConfirmacionDeAviso`: qué aviso, quién y cuándo. Viaja al ERP como una línea
 * más de `pvpedobserv.observaciones`, junto a las notas de taller y de
 * separación que arma `armarPedidoPv` (pedido-pv/armar.ts:270-300,
 * `notasDelPedido`), con el mismo estilo «<Área> <modelo> <posición>: …».
 *
 * Cómo se conecta (v44 · estudio, 2026-11-30): el estado del pedido guarda
 * `avisosConfirmados` (pedido-erp.tsx, `confirmarAviso`), la solicitud los
 * lleva (`pedido-solicitud.ts`, `EsquemaAvisoConfirmado` en
 * server/pedidos/contrato.ts) y armar.ts, después de
 * `observacionesDeSeparacion`, suma `observacionesDeAvisos(sol.avisosConfirmados)`.
 *
 * TOPE. `pvpedobserv.observaciones` es varchar(max) y `@pObservaciones` del SP
 * también (docs/erp/diccionario-json-pedido-pv.md:141,
 * conocimiento/negocio/contrato-pedido-nt.md:149): la columna no corta. Aun
 * así cada línea de aviso se limita a `TOPE_LINEA_DE_AVISO` caracteres y se
 * recorta con «…», para que un mensaje largo no entierre las notas del taller
 * en la hoja que imprime el NT.
 */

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
  donde?: string | undefined;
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

/** Largo máximo de una línea de aviso en observaciones (ver TOPE arriba). */
export const TOPE_LINEA_DE_AVISO = 240;

/** La línea de observaciones de UN aviso confirmado. */
export function lineaDeObservacion(a: AvisoRegistrable, c: ConfirmacionDeAviso): string {
  const texto = (a.lineaCliente ?? a.mensaje).trim();
  const donde = a.donde ? ` ${a.donde}` : "";
  const cola = ` Informó ${c.quien.trim()}, ${fechaCorta(c.cuando)}.`;
  const cabeza = `Aviso al cliente${donde}: `;
  const cabe = TOPE_LINEA_DE_AVISO - cabeza.length - cola.length;
  const cuerpo =
    texto.length > cabe ? `${texto.slice(0, Math.max(0, cabe - 1)).trimEnd()}…` : texto;
  return `${cabeza}${cuerpo}${cola}`.slice(0, TOPE_LINEA_DE_AVISO);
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

/** v44 P7 · Lo que el CLIENTE lee de cada aviso confirmado en el PDF del
 *  pedido: la línea para el cliente (o el mensaje), una por aviso, sin repetir
 *  y sin quién/cuándo (eso es de la tablet y del NT). */
export function lineasParaElCliente(confirmados: readonly AvisoConfirmado[]): string[] {
  const vistos = new Set<string>();
  const salida: string[] = [];
  for (const { aviso, confirmacion } of confirmados) {
    if (confirmacion.avisoId !== aviso.id || vistos.has(aviso.id)) continue;
    const linea = (aviso.lineaCliente ?? aviso.mensaje).trim();
    if (!linea) continue;
    vistos.add(aviso.id);
    salida.push(linea);
  }
  return salida;
}
