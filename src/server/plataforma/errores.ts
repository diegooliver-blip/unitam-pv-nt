import type { z } from "zod";

/* LOS ERRORES QUE SALEN DEL SERVIDOR · una sola forma, y nada adentro.
 *
 * Toda función de servidor que falla le contesta al navegador con esto:
 *
 *   { codigo, mensaje, requestId, detalle? }
 *
 *  · `codigo`    estable, en MAYÚSCULAS, para que la pantalla decida sin leer
 *                prosa (`NO_AUTENTICADO` → llevar al login, `DEMASIADAS_…` →
 *                esperar). Es el contrato; el texto no.
 *  · `mensaje`   en español, apto para enseñárselo a la trabajadora de
 *                mostrador. Nunca un stack, una ruta de archivo, un SQL, una
 *                variable de entorno ni el mensaje crudo de una librería.
 *  · `requestId` el mismo que viaja en la cabecera `x-request-id` y en la
 *                línea de log del servidor: con ese número se encuentra la
 *                falla en los logs sin pedirle a nadie una captura.
 *  · `detalle`   opcional, SOLO para errores de entrada: qué campo no pasó.
 *                Son nombres de campo y reglas, nunca el valor recibido.
 *
 * ── CÓMO VIAJA ─────────────────────────────────────────────────────────────
 *
 * TanStack Start serializa los errores con `ShallowErrorPlugin`, que manda
 * SOLO `message` (ni stack, ni propiedades propias). Eso ya impide que se
 * filtre un stack, pero también tira el código. Por eso el mensaje que viaja
 * lleva el código y la referencia al final, en una forma que `leerError` sabe
 * desarmar del otro lado:
 *
 *   «Se agotó el cupo de consultas. Espera unos segundos. [DEMASIADAS_PETICIONES · ref 7f3a…]»
 *
 * Si alguien enseña `err.message` tal cual —como ya hacen varias pantallas—
 * lo que se ve sigue siendo una frase en español con un número de folio.
 *
 * El estado HTTP (401, 429, 400…) lo pone `contexto.ts` antes de relanzar.
 */

export type CodigoDeError =
  | "NO_AUTENTICADO"
  | "ENTRADA_INVALIDA"
  | "DEMASIADAS_PETICIONES"
  | "SERVICIO_NO_CONFIGURADO"
  | "INTERNO";

export type ErrorTipado = {
  codigo: CodigoDeError;
  mensaje: string;
  requestId: string;
  detalle?: string[];
};

export const ESTADO_HTTP: Record<CodigoDeError, number> = {
  NO_AUTENTICADO: 401,
  ENTRADA_INVALIDA: 400,
  DEMASIADAS_PETICIONES: 429,
  SERVICIO_NO_CONFIGURADO: 503,
  INTERNO: 500,
};

const MENSAJE_POR_OMISION: Record<CodigoDeError, string> = {
  NO_AUTENTICADO: "Tu sesión no es válida o ya venció. Vuelve a entrar para continuar.",
  ENTRADA_INVALIDA: "Los datos que llegaron al servidor no tienen la forma esperada.",
  DEMASIADAS_PETICIONES: "Se hicieron demasiadas consultas seguidas. Espera unos segundos.",
  SERVICIO_NO_CONFIGURADO:
    "Este servicio no está configurado en el servidor. Avísale a Sistemas con el número de referencia.",
  INTERNO:
    "El servidor tuvo un problema al atender esto. Avísale a Sistemas con el número de referencia.",
};

/** Error que se lanza A PROPÓSITO desde el servidor. Su `mensaje` ya es apto
 *  para la pantalla; cualquier otro error se considera interno y se tapa. */
export class ErrorDePlataforma extends Error {
  override name = "ErrorDePlataforma";
  constructor(
    readonly codigo: CodigoDeError,
    readonly mensaje: string = MENSAJE_POR_OMISION[codigo],
    readonly detalle?: string[],
    /** Segundos para reintentar (solo `DEMASIADAS_PETICIONES`). */
    readonly reintentarEn?: number,
  ) {
    super(mensaje);
  }
}

/** Convierte CUALQUIER cosa lanzada en un error tipado y seguro.
 *
 *  Lo que no es un `ErrorDePlataforma` no se muestra: su mensaje puede traer
 *  un SQL, una URL con token o la ruta de un archivo. Se registra del lado del
 *  servidor (lo hace `contexto.ts`) y al navegador le llega la frase genérica. */
export function aErrorTipado(e: unknown, requestId: string): ErrorTipado {
  if (e instanceof ErrorDePlataforma) {
    return {
      codigo: e.codigo,
      mensaje: e.mensaje,
      requestId,
      ...(e.detalle?.length ? { detalle: e.detalle.slice(0, 10) } : {}),
    };
  }
  /* `ErrorDeEntorno` (entorno-servidor.ts): la configuración está rota. Su
   * texto nombra variables y valores, así que tampoco sale. */
  if (e instanceof Error && e.name === "ErrorDeEntorno") {
    return {
      codigo: "SERVICIO_NO_CONFIGURADO",
      mensaje: MENSAJE_POR_OMISION.SERVICIO_NO_CONFIGURADO,
      requestId,
    };
  }
  return { codigo: "INTERNO", mensaje: MENSAJE_POR_OMISION.INTERNO, requestId };
}

/** ¿El servidor dijo «no estoy configurado» con la frase POR OMISIÓN? Es lo
 *  que sale cuando falta la configuración misma (p. ej. sin `ERP_API_URL`):
 *  nunca hubo servicio. Una llave rechazada usa SERVICIO_NO_CONFIGURADO con
 *  otra frase (`cliente-api.server.ts`) y NO entra aquí: eso sí es una falla. */
export function esServicioSinConfigurar(t: ErrorTipado | null): boolean {
  return (
    t?.codigo === "SERVICIO_NO_CONFIGURADO" &&
    t.mensaje.trim() === MENSAJE_POR_OMISION.SERVICIO_NO_CONFIGURADO
  );
}

/** El texto que viaja en `Error.message` (ver «CÓMO VIAJA»). */
export function mensajeQueViaja(t: ErrorTipado): string {
  const detalle = t.detalle?.length ? ` (${t.detalle.join("; ")})` : "";
  return `${t.mensaje}${detalle} [${t.codigo} · ref ${t.requestId}]`;
}

const COLA = /\s*\[([A-Z_]+) · ref ([A-Za-z0-9-]+)\]\s*$/;

/** Del lado del navegador: desarma lo que mandó el servidor. Devuelve `null`
 *  si el error no vino de una función de servidor (red caída, por ejemplo). */
export function leerError(e: unknown): ErrorTipado | null {
  const texto = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  const m = COLA.exec(texto);
  if (!m) return null;
  return {
    codigo: m[1] as CodigoDeError,
    mensaje: texto.slice(0, m.index),
    requestId: m[2]!,
  };
}

/* ═══════════════════════════════════════════════════════════════════════════
 * LA ENTRADA · zod, con topes, y su error en la misma forma
 * ═══════════════════════════════════════════════════════════════════════════ */

/** Validador para `.inputValidator(...)` a partir de un esquema de zod.
 *
 *  Se usa la forma de FUNCIÓN y no el esquema suelto por dos razones: el tipo
 *  de entrada que ve quien llama sigue siendo el del esquema (no `unknown`), y
 *  el fallo sale como `ENTRADA_INVALIDA` con la ruta del campo — el esquema
 *  suelto lanzaría el JSON completo de los issues de zod, valores incluidos. */
export function validarCon<S extends z.ZodType>(esquema: S) {
  return (entrada: z.input<S>): z.output<S> => {
    const r = esquema.safeParse(entrada);
    if (r.success) return r.data;
    const detalle = r.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.length ? i.path.join(".") : "entrada"}: ${i.code}`);
    throw new ErrorDePlataforma("ENTRADA_INVALIDA", MENSAJE_POR_OMISION.ENTRADA_INVALIDA, detalle);
  };
}
