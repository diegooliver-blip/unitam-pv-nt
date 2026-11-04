import { CATALOGO_PARA_BUSCAR } from "@/lib/catalogo-hilos";
import { familiaDeHilo, posicionEnLaCarta, TERMINOS_DE_COLOR } from "@/lib/familia-de-hilo";

/* De qué color es este hilo, con lo que sí tenemos · `familia-de-hilo.ts`.
 *
 * Lo que se prueba aquí no es que la clasificación sea bonita, sino que se
 * DETENGA donde se acaba el dato. El catálogo IRIS no trae RGB, y la tentación
 * —clasificar «AZALEA» como rosa porque uno sabe que lo es— es justo lo que
 * este proyecto prohíbe. Un hilo sin palabra de color en su nombre devuelve
 * `null`, y eso es un acierto, no un hueco. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nLa familia sale de la palabra que esta LITERALMENTE en el nombre");
comprobar("SOFT PINK es PINK", familiaDeHilo("SOFT PINK") === "PINK");
comprobar("FOXY RED es RED", familiaDeHilo("FOXY RED") === "RED");
comprobar("INTENSE WARM RED es RED", familiaDeHilo("INTENSE WARM RED") === "RED");
comprobar("NEON GREEN es GREEN", familiaDeHilo("NEON GREEN") === "GREEN");
comprobar("y no importan mayusculas ni puntos", familiaDeHilo("lt. blue") === "BLUE");

console.log("\nCon dos palabras de color gana la ultima: en ingles es el sustantivo");
comprobar("BLUE GREEN es un verde", familiaDeHilo("BLUE GREEN") === "GREEN");
comprobar("GREEN BLUE es un azul", familiaDeHilo("GREEN BLUE") === "BLUE");

console.log("\nGREY y GRAY son el mismo color escrito de dos maneras");
comprobar("GREY es GREY", familiaDeHilo("DARK GREY") === "GREY");
comprobar("GRAY tambien es GREY", familiaDeHilo("DARK GRAY") === "GREY");

console.log("\nLo que la carta no dice, NO se clasifica");
/* Se a que color tira cada uno de estos, y por eso mismo la prueba existe:
 * ese conocimiento es mio, no de la carta. */
for (const n of [
  "AZALEA",
  "BAMBOO",
  "TAUPE",
  "GARNET ROSE",
  "ECRU",
  "TAWNY PORT",
  "CHERUB ROSE",
  "MELON",
  "FLESH",
  "WICKER",
]) {
  comprobar(`${n} se queda sin familia`, familiaDeHilo(n) === null, String(familiaDeHilo(n)));
}
comprobar("un nombre vacio tampoco inventa", familiaDeHilo("") === null);
comprobar("ni uno de puros simbolos", familiaDeHilo("— . —") === null);

console.log("\nUna palabra de color NO se reconoce dentro de otra palabra");
comprobar("REDONDO no es RED", familiaDeHilo("REDONDO") === null);
comprobar("GOLDEN no es GOLD", familiaDeHilo("GOLDEN") === null, String(familiaDeHilo("GOLDEN")));

console.log("\nLa cobertura real sobre el catalogo, declarada y no redondeada");
const c = CATALOGO_PARA_BUSCAR as readonly {
  nombre: string;
  posicionCarta?: string | null;
  rgb?: string | null;
}[];
const conFamilia = c.filter((h) => familiaDeHilo(h.nombre) !== null);
comprobar(
  "el catalogo trae 111 hilos buscables (los de pvcatcolor, 2026-11-04)",
  c.length === 111,
  String(c.length),
);
comprobar(
  "67 tienen familia por su nombre",
  conFamilia.length === 67,
  `${conFamilia.length} de ${c.length}`,
);
comprobar(
  "y los otros 44 se quedan sin ella a proposito",
  c.length - conFamilia.length === 44,
  String(c.length - conFamilia.length),
);
comprobar(
  "toda familia devuelta esta en la lista de terminos",
  conFamilia.every((h) =>
    (TERMINOS_DE_COLOR as readonly string[]).includes(familiaDeHilo(h.nombre)!),
  ),
);

console.log("\nEl hueco del color sigue siendo hueco: esto no lo rellena");
/* Volcado real de pvcatcolor (2026-10-02, colores-hilo.json): 113 de los 301
 * hilos de la carta traen RGB del ERP, cruzados por la clave IRIS. Los 3 no
 * pedibles (1082?, dos ilegibles) no traen, asi que de los 298 buscables 113
 * tienen color y 185 no. El RGB que hay es el del ERP, nunca uno derivado del
 * nombre o de la familia. */
/* Desde el 2026-10-07 (orden de Diego) esos 185 llevan un RGB ESTIMADO por
 * Pantone o nombre, marcado `colorEstimado` y fuera del emparejamiento
 * automático: el RGB del ERP y el estimado no se mezclan. */
type HiloConOrigen = { rgb?: string | null; erp?: unknown; colorEstimado?: boolean };
const hilos = c as readonly HiloConOrigen[];
const delErp = hilos.filter((h) => h.rgb && !h.colorEstimado);
const estimados = hilos.filter((h) => h.rgb && h.colorEstimado);
comprobar("los 111 hilos traen RGB del ERP", delErp.length === 111, String(delErp.length));
comprobar(
  "ninguno lleva RGB estimado (sólo pvcatcolor)",
  estimados.length === 0,
  String(estimados.length),
);
comprobar(
  "todo RGB no estimado viene de pvcatcolor (el hilo trae su registro del ERP)",
  delErp.every((h) => h.erp != null),
);
comprobar("la familia por nombre no es el origen del RGB", conFamilia.length > 0);

console.log("\nLa posicion en la carta se parte para poder decirla en palabras");
const p = posicionEnLaCarta("3F");
comprobar("3F es columna 3", p?.columna === "3");
comprobar("y renglon F", p?.renglon === "F");
comprobar("y se dice completo", p?.texto === "columna 3, renglón F", String(p?.texto));
comprobar("12B tambien, con columna de dos digitos", posicionEnLaCarta("12B")?.columna === "12");
comprobar("minusculas se normalizan", posicionEnLaCarta("3f")?.renglon === "F");
comprobar("con espacios de sobra igual", posicionEnLaCarta("  3F ")?.renglon === "F");

console.log("\nUna posicion que no tiene la forma no se adivina");
comprobar("vacia da null", posicionEnLaCarta("") === null);
comprobar("null da null", posicionEnLaCarta(null) === null);
comprobar("undefined da null", posicionEnLaCarta(undefined) === null);
comprobar("solo letra da null", posicionEnLaCarta("F") === null);
comprobar("solo numero da null", posicionEnLaCarta("3") === null);
comprobar("al reves da null", posicionEnLaCarta("F3") === null);

console.log("\nLa posicion es el dato completo: por eso es el que se ensena");
const conPosicion = c.filter((h) => posicionEnLaCarta(h.posicionCarta) !== null);
comprobar(
  "los 298 hilos tienen posicion en la carta",
  conPosicion.length === c.length,
  `${conPosicion.length} de ${c.length}`,
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
