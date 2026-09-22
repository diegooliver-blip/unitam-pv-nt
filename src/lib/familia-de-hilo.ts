/* DE QUÉ COLOR ES ESTE HILO, CON LO QUE SÍ TENEMOS.
 *
 * ── EL HUECO QUE ESTO NO RELLENA ───────────────────────────────────────────
 *
 * El buscador de hilos tiene desde siempre la rama que pinta un cuadrito con
 * el color del hilo, y esa rama NUNCA se ha ejecutado: de los 298 hilos
 * buscables del catálogo IRIS, CERO traen RGB. La carta física imprime la
 * referencia Pantone, no un valor de color, y `generar-catalogo-hilos.py` dejó
 * dicho por qué no se convierte:
 *
 *   «convertir Pantone a RGB de memoria seria exactamente el tipo de relleno
 *    plausible que este proyecto prohibe».
 *
 * Sigue siendo cierto y este archivo no lo contradice: aquí no se decide de
 * qué color se ve nada. El valor de color sigue siendo un hueco declarado en
 * `REGISTRO-DE-DATOS.md`, y se cierra el día que alguien muestree la carta.
 *
 * ── LO QUE SÍ SE PUEDE DECIR SIN INVENTAR ──────────────────────────────────
 *
 * Dos cosas, y las dos salen impresas de la carta:
 *
 *   1. LA FAMILIA, cuando el nombre comercial la trae LITERALMENTE. «SOFT
 *      PINK» es de la familia PINK porque la palabra está ahí, no porque
 *      alguien opine que se ve rosa. Cubre 171 de 298.
 *
 *      Lo que NO se hace: clasificar «AZALEA», «BAMBOO», «TAUPE» o «GARNET».
 *      Sé a qué color tiran, y por eso mismo no los toco: eso es conocimiento
 *      mío, no un dato de la carta, y es exactamente la clase de relleno
 *      plausible que aquí está prohibida. Esos 127 devuelven `null` y la
 *      pantalla no promete nada sobre ellos.
 *
 *   2. LA POSICIÓN EN LA CARTA, que cubre 298 de 298. Es el dato más útil de
 *      los dos y el que nadie estaba enseñando: la colaboradora TIENE la carta
 *      física en el mostrador. «Columna 3, renglón F» le deja ver el color de
 *      verdad en dos segundos, que es justo lo que pidió cuando pidió una
 *      previsualización.
 */

/** Los términos de color que se reconocen dentro de un nombre comercial.
 *
 *  Es una lista de PALABRAS, no una tabla de colores: reconocer «PINK» dentro
 *  de «SOFT PINK» es leer, no interpretar. Si una palabra no está aquí, el
 *  hilo se queda sin familia — que es el resultado correcto, no una falla. */
export const TERMINOS_DE_COLOR = [
  "AQUA",
  "BEIGE",
  "BLACK",
  "BLUE",
  "BRONZE",
  "BROWN",
  "BURGUNDY",
  "COPPER",
  "CORAL",
  "CREAM",
  "GOLD",
  "GRAY",
  "GREEN",
  "GREY",
  "IVORY",
  "KHAKI",
  "LAVENDER",
  "LILAC",
  "MAGENTA",
  "MAROON",
  "NAVY",
  "OLIVE",
  "ORANGE",
  "PEACH",
  "PINK",
  "PURPLE",
  "RED",
  "SALMON",
  "SILVER",
  "TEAL",
  "TURQUOISE",
  "VIOLET",
  "WHITE",
  "WINE",
  "YELLOW",
] as const;

export type FamiliaDeHilo = (typeof TERMINOS_DE_COLOR)[number];

/* GREY y GRAY son el mismo color escrito de dos maneras, y la carta usa las
 * dos. Unificarlos no es interpretar: es ortografía. */
const CANONICA: Partial<Record<FamiliaDeHilo, FamiliaDeHilo>> = { GRAY: "GREY" };

/** La familia del hilo, o `null` si su nombre no trae ninguna palabra de color.
 *
 *  Cuando el nombre trae más de una —«BLUE GREEN»— gana la ÚLTIMA, que en
 *  inglés es el sustantivo: «BLUE GREEN» es un verde, no un azul. */
export function familiaDeHilo(nombre: string): FamiliaDeHilo | null {
  const palabras = nombre
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
  for (let i = palabras.length - 1; i >= 0; i -= 1) {
    const p = palabras[i] as FamiliaDeHilo;
    if ((TERMINOS_DE_COLOR as readonly string[]).includes(p)) return CANONICA[p] ?? p;
  }
  return null;
}

/** La posición en la carta física, partida en columna y renglón.
 *
 *  El formato impreso es `<número><letra>`: «3F» es columna 3, renglón F. Se
 *  parte para poder decirlo en palabras —«columna 3, renglón F»— en vez de
 *  enseñar un código que solo entiende quien ya sabe leerlo. */
export function posicionEnLaCarta(
  posicionCarta: string | null | undefined,
): { columna: string; renglon: string; texto: string } | null {
  const m = /^\s*(\d+)\s*([A-Z]+)\s*$/i.exec(posicionCarta ?? "");
  if (!m) return null;
  const columna = m[1]!;
  const renglon = m[2]!.toUpperCase();
  return { columna, renglon, texto: `columna ${columna}, renglón ${renglon}` };
}
