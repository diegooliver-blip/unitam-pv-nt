/* Observabilidad del chat · un renglón JSON por turno.
 *
 * Para qué sirve, dicho sin adorno: cuando el modelo esté prendido, esto es
 * lo único que va a explicar por qué un turno tardó cinco segundos o por qué
 * la cuenta del mes subió. Sin esto, "RENO va lento" es una impresión.
 *
 * Los nombres de atributo son los de las convenciones GenAI de OpenTelemetry
 * (`gen_ai.*`), aunque hoy salgan a la consola del servidor: el día que se
 * conecte un colector, ya hablan su idioma y no hay que renombrar nada.
 *
 * Qué NO se registra, y es la decisión importante: ni el texto del cliente, ni
 * el de RENO, ni el nombre del cliente, ni su WhatsApp, ni su RFC. Solo qué
 * herramientas se usaron, cuántos tokens costó y cuánto tardó. Guardar
 * transcripciones obligaría a declararlas en el aviso de privacidad y a
 * cuidarlas; con esto alcanza para operar y no hay nada que cuidar.
 */

export type Turno = {
  sesion: string;
  modo: "modelo" | "local";
  modelo: string;
  razon?: string;
  /** Tiempo hasta la primera respuesta del proveedor. */
  ttftMs: number;
  duracionMs: number;
  vueltas: number;
  tokensEntrada: number;
  tokensSalida: number;
  tokensCache: number;
  /** Nombre de cada herramienta y si salió bien. Sin argumentos: pueden traer
   * el nombre de un logotipo, que es dato del cliente. */
  herramientas: Array<{ nombre: string; ok: boolean }>;
  /** Acciones propuestas al chatbox, por tipo. */
  acciones: string[];
  paso: number;
};

export function registrar(t: Turno): void {
  const linea = {
    "gen_ai.system": "openai",
    "gen_ai.operation.name": "chat",
    "gen_ai.request.model": t.modelo,
    "gen_ai.usage.input_tokens": t.tokensEntrada,
    "gen_ai.usage.output_tokens": t.tokensSalida,
    "gen_ai.usage.cached_input_tokens": t.tokensCache,
    "gen_ai.server.time_to_first_token": t.ttftMs,
    "reno.sesion": t.sesion,
    "reno.modo": t.modo,
    "reno.razon": t.razon ?? "",
    "reno.duracion_ms": t.duracionMs,
    "reno.vueltas": t.vueltas,
    "reno.herramientas": t.herramientas.map((h) => `${h.nombre}${h.ok ? "" : "!"}`).join(","),
    "reno.acciones": t.acciones.join(","),
    "reno.paso": t.paso,
  };
  console.log(JSON.stringify(linea));
}

/* ── Presupuesto por actor ────────────────────────────────────────────────
 *
 * Un chat sin tope es una factura sin tope. La CLAVE del presupuesto es el
 * `actor` que calcula el servidor (`src/server/plataforma/contexto.ts`):
 * `u:<id>` con usuario verificado, `ip:<ip>` sin él. ANTES era
 * `contexto.sesion`, que manda el navegador: bastaba con rotarla en cada
 * turno para no topar nunca (auditoría H2). Mientras no haya login, todas las
 * tablets de una sucursal comparten IP y por lo tanto este presupuesto.
 *
 * Viven en memoria del servidor, POR INSTANCIA: si la función se recicla se
 * pierden, y con varias instancias el tope efectivo se multiplica. Sirve para
 * cortar una conversación que se fue de las manos, no para llevar
 * contabilidad; el tope duro de gasto es el límite mensual en la cuenta del
 * proveedor. El almacén compartido de `limites.ts` es donde esto debe acabar.
 *
 * Al agotarse no se corta en seco: se devuelve al motor local, que sigue
 * atendiendo, y RENO ofrece al asesor. El cliente nunca queda sin respuesta
 * por un tope nuestro.
 */

const TOPES = {
  /** Turnos con modelo por actor en la ventana. */
  turnos: 40,
  /** Tokens totales por actor en la ventana, entrada más salida. */
  tokens: 200_000,
  /** Cuánto vive el contador de un actor sin actividad. */
  minutosDeVida: 90,
};

type Cuenta = { turnos: number; tokens: number; visto: number };

const cuentas = new Map<string, Cuenta>();

function limpiar() {
  const limite = Date.now() - TOPES.minutosDeVida * 60_000;
  for (const [k, c] of cuentas) if (c.visto < limite) cuentas.delete(k);
}

export function cuentaDe(actor: string): Cuenta {
  limpiar();
  const c = cuentas.get(actor) ?? { turnos: 0, tokens: 0, visto: Date.now() };
  cuentas.set(actor, c);
  return c;
}

/** `null` si hay presupuesto; el motivo si ya se agotó. */
export function presupuestoAgotado(actor: string): string | null {
  const c = cuentaDe(actor);
  if (c.turnos >= TOPES.turnos)
    return `presupuesto de la conversación agotado (${c.turnos} turnos)`;
  if (c.tokens >= TOPES.tokens)
    return `presupuesto de la conversación agotado (${c.tokens} tokens)`;
  return null;
}

export function cobrar(actor: string, tokens: number): void {
  const c = cuentaDe(actor);
  c.turnos += 1;
  c.tokens += tokens;
  c.visto = Date.now();
}
