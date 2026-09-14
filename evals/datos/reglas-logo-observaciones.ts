import {
  hayQueComponer,
  leerObservaciones,
  partirEncargos,
  resumenDeEncargos,
} from "@/lib/logo-observaciones";
import { AJUSTES_INICIALES } from "@/lib/estudio-logo";

/* Las observaciones de quien atiende · varias en una frase, clasificadas. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\n— Partir como escribe una persona, no como teclea una máquina —");

comprobar(
  "«quítale el fondo y recórtalo» son dos encargos",
  partirEncargos("quítale el fondo y recórtalo").length === 2,
  partirEncargos("quítale el fondo y recórtalo").join(" | "),
);
comprobar("la coma también separa", partirEncargos("quita el fondo, recorta").length === 2);
comprobar("el salto de línea también", partirEncargos("quita el fondo\nrecorta").length === 2);
comprobar(
  "«también» separa",
  partirEncargos("quita el fondo también gíralo").length === 2,
  partirEncargos("quita el fondo también gíralo").join(" | "),
);
comprobar("una sola instrucción sigue siendo una", partirEncargos("recórtalo").length === 1);
comprobar("el texto vacío no da encargos", partirEncargos("   ").length === 0);
comprobar("las migajas no cuentan como encargo", partirEncargos("recorta, y, a").length === 1);

console.log("\n— Clasificar: qué se atendió y qué no —");

const dos = leerObservaciones("quítale el fondo y recórtalo");
comprobar("las dos se atienden", dos.atendidas === 2 && dos.sinEntender === 0);
comprobar("y los ajustes traen las dos cosas", dos.ajustes.quitarFondo && dos.ajustes.recortar);
comprobar(
  "cada tarea dice qué se hizo, no solo que se hizo",
  dos.tareas.every((t) => t.respuesta.length > 20),
  dos.tareas[0]!.respuesta.slice(0, 50),
);

const mezclada = leerObservaciones("recórtalo y píntalo de guinda con degradado");
comprobar("lo que sí se entiende, se hace", mezclada.atendidas >= 1);
comprobar("y lo que no, se dice", mezclada.sinEntender >= 1);
comprobar(
  "nada se traga en silencio: hay una tarea por encargo",
  mezclada.tareas.length === partirEncargos("recórtalo y píntalo de guinda con degradado").length,
);

const nada = leerObservaciones("");
comprobar("sin observaciones no hay tareas", nada.tareas.length === 0);
comprobar("y no hay nada que componer", !hayQueComponer(nada.ajustes));

console.log("\n— Se acumulan en el orden en que se pidieron —");

const dosVeces = leerObservaciones("súbele el contraste, súbele el contraste otra vez");
comprobar(
  "pedir contraste dos veces sube dos veces",
  dosVeces.ajustes.contraste > leerObservaciones("súbele el contraste").ajustes.contraste,
  `${dosVeces.ajustes.contraste} contra ${leerObservaciones("súbele el contraste").ajustes.contraste}`,
);

/* Arrepentirse a media frase es algo que la gente escribe de verdad. Lo que el
 * estudio entiende hoy es "como estaba" / "reinicia" / "deshaz todo", y eso
 * deshace TODO lo pedido antes, no solo lo último. */
const arrepentida = leerObservaciones("quítale el fondo, no, déjalo como estaba");
comprobar("y el último encargo manda sobre el anterior", arrepentida.ajustes.quitarFondo === false);

/* El límite, dicho en una prueba para que no se descubra en mostrador: una
 * retractación con otras palabras NO se entiende, y se reporta como tal en vez
 * de aplicarse a medias. */
const otraForma = leerObservaciones("quítale el fondo, mejor no, déjalo como venía");
comprobar(
  "una retractación con otras palabras se declara sin entender",
  otraForma.sinEntender >= 1,
  otraForma.tareas
    .filter((t) => t.estado === "no-entendida")
    .map((t) => t.encargo)
    .join(" | "),
);

const desde = leerObservaciones("recórtalo", { ...AJUSTES_INICIALES, monocromo: "#081D3E" });
comprobar(
  "se parte de lo que ya se había hecho antes",
  desde.ajustes.monocromo === "#081D3E" && desde.ajustes.recortar,
);

console.log("\n— Saber cuándo hay que tocar la imagen —");

comprobar("sin ajustes no se compone nada", !hayQueComponer(AJUSTES_INICIALES));
comprobar("con recorte sí", hayQueComponer({ ...AJUSTES_INICIALES, recortar: true }));
comprobar("un giro de 360° no es un giro", !hayQueComponer({ ...AJUSTES_INICIALES, giro: 360 }));
comprobar("uno de 90° sí", hayQueComponer({ ...AJUSTES_INICIALES, giro: 90 }));
comprobar("y uno de -90° también", hayQueComponer({ ...AJUSTES_INICIALES, giro: -90 }));

console.log("\n— Lo que queda escrito en la bitácora del logotipo —");

comprobar("sin observaciones no se dice nada", resumenDeEncargos(nada) === "");
comprobar(
  "con todas atendidas se dice cuántas",
  resumenDeEncargos(dos).includes("las 2"),
  resumenDeEncargos(dos),
);
comprobar(
  "con algunas sin entender se dice cuántas de cuántas",
  /\d de \d/.test(resumenDeEncargos(mezclada)),
  resumenDeEncargos(mezclada),
);

console.log("\n— No promete lo que no puede hacer —");

const imposible = leerObservaciones("hazme un logotipo nuevo desde cero");
comprobar("no se inventa que dibujó algo", imposible.atendidas === 0);
comprobar(
  "y explica qué sí puede hacer",
  imposible.tareas.some((t) => t.respuesta.length > 20),
  imposible.tareas[0]?.respuesta.slice(0, 60),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
