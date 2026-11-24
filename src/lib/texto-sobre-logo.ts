/* «TEXTO» SOBRE UNA POSICIÓN QUE YA LLEVA LOGOTIPO (Diego, 2026-11-24).
 *
 * El defecto: un pedido copiado abre el estudio en «¿Qué logotipo lleva?» con
 * Logotipo · Texto. Tocar «Texto» sobre la posición del logotipo copiado la
 * cambiaba a modo texto: la confirmación de pérdida sólo cubría el arte SUBIDO
 * (`subidosQueSePierden`), y el logotipo copiado es de catálogo
 * (`arteDelCliente: false`), así que se borraba sin preguntar. Diego: el texto
 * va arriba o abajo del logotipo, en el mismo pecho, y el logotipo se queda.
 *
 * Lógica pura; la prueba: `evals/datos/reglas-texto-sobre-logo.ts`. */

export type CambioATexto =
  /** El logotipo se queda y el texto entra en una clave de texto del pecho. */
  | "agregar-junto"
  /** No hay dónde poner el texto junto: cambiar quitaría el logotipo → se
   *  pregunta SIEMPRE (subido o de catálogo/copiado). */
  | "confirmar-reemplazo"
  /** La posición no lleva logotipo: se cambia como siempre. */
  | "cambiar";

export function cambioATexto(a: {
  /** La posición enfocada ya lleva un logotipo (subido, de catálogo o copiado). */
  llevaLogotipo: boolean;
  /** Hay una posición de texto libre en el pecho de esa prenda. */
  hayTextoLibre: boolean;
}): CambioATexto {
  if (!a.llevaLogotipo) return "cambiar";
  return a.hayTextoLibre ? "agregar-junto" : "confirmar-reemplazo";
}
