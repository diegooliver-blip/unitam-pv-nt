import {
  confianzaDelTrazo,
  contornoDe,
  mascaraDe,
  primerPixel,
  recorrerBorde,
  simplificar,
  MAX_VERTICES,
} from "@/lib/logo-trazo";
import { cajaDe, medidasDe, segmentosDe } from "@/lib/logo-compilador";

/* Trazar el contorno · lo que reemplaza el marcado de puntos a mano. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/** Dibuja una máscara desde arte ASCII. `#` es logotipo, `.` es fondo. */
function dibujo(filas: readonly string[]) {
  const alto = filas.length;
  const ancho = filas[0]!.length;
  const puntos: boolean[] = [];
  for (const fila of filas) for (const c of fila) puntos.push(c === "#");
  return mascaraDe(ancho, alto, puntos);
}

console.log("\n— Encontrar el logotipo dentro de la imagen —");

const conMargen = dibujo([
  "..........",
  "..........",
  "...####...",
  "...####...",
  "...####...",
  "..........",
  "..........",
]);

const p = primerPixel(conMargen)!;
comprobar("el barrido encuentra la esquina superior izquierda", p.x === 3 && p.y === 2);
comprobar("una imagen vacía no tiene logotipo", primerPixel(dibujo(["....", "...."])) === null);

console.log("\n— El recorrido sigue el borde, no la imagen —");

const borde = recorrerBorde(conMargen);
comprobar("recorre el perímetro del cuadro", borde.length >= 8, `${borde.length} píxeles`);
comprobar(
  "y ningún punto del recorrido cae fuera del logotipo",
  borde.every((q) => q.x >= 3 && q.x <= 6 && q.y >= 2 && q.y <= 4),
);
comprobar(
  "un píxel suelto no tiene borde que recorrer",
  recorrerBorde(dibujo(["...", ".#.", "..."])).length === 1,
);

console.log("\n— EL PUNTO CLAVE: la caja mide el logotipo, no el margen —");

const contorno = contornoDe(conMargen);
const caja = cajaDe(contorno.vertices)!;
comprobar(
  "el ancho es el del logotipo (3), no el de la imagen (9)",
  caja.ancho === 3,
  `caja ${caja.ancho} × ${caja.alto} en una imagen de 10 × 7`,
);
comprobar("y el alto igual", caja.alto === 2);
comprobar("el contorno arranca donde arranca el logotipo", caja.x === 3 && caja.y === 2);

/* Esto es lo que se estaba perdiendo: sin trazado, la medida saldría de la
 * imagen completa y se cobraría el margen vacío. */
const medidaMargen = medidasDe(
  [
    { x: 0, y: 0 },
    { x: 9, y: 0 },
    { x: 9, y: 6 },
  ],
  5.5,
)!;
const medidaReal = medidasDe(contorno.vertices, 5.5)!;
comprobar(
  "medir la imagen completa da más que medir el logotipo",
  medidaMargen.anchoCm > medidaReal.anchoCm,
  `${medidaMargen.anchoCm} cm contra ${medidaReal.anchoCm} cm`,
);

console.log("\n— Simplificar sin deformar —");

const linea = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 2, y: 0 },
  { x: 3, y: 0 },
  { x: 4, y: 0 },
];
comprobar("una recta se queda en dos puntos", simplificar(linea, 1).length === 2);

const esquina = [
  { x: 0, y: 0 },
  { x: 5, y: 0 },
  { x: 5, y: 5 },
];
comprobar("una esquina no se pierde", simplificar(esquina, 1).length === 3);
comprobar("dos puntos ya están simplificados", simplificar(linea.slice(0, 2), 1).length === 2);

console.log("\n— El contorno que se manda: cerrado y acotado —");

const circulo = dibujo([
  "....######....",
  "..##########..",
  ".############.",
  "##############",
  "##############",
  ".############.",
  "..##########..",
  "....######....",
]);
const c2 = contornoDe(circulo);
comprobar(
  "una forma redonda da un polígono, no un punto",
  c2.vertices.length >= 3,
  `${c2.vertices.length} vértices`,
);
comprobar("y nunca pasa del tope", c2.vertices.length <= MAX_VERTICES);
comprobar(
  "el primer vértice no se repite al final: lo cierra segmentosDe",
  c2.vertices[0]!.x !== c2.vertices[c2.vertices.length - 1]!.x ||
    c2.vertices[0]!.y !== c2.vertices[c2.vertices.length - 1]!.y,
);
comprobar(
  "y al convertirlo a segmentos, cierra",
  segmentosDe(c2.vertices).length === c2.vertices.length,
);

const dentado = dibujo(
  Array.from({ length: 40 }, (_, i) => (i % 2 ? "#".repeat(40) : "#.".repeat(20))),
);
comprobar(
  "un borde muy dentado se sube de tolerancia hasta caber",
  contornoDe(dentado).vertices.length <= MAX_VERTICES,
  `tolerancia ${contornoDe(dentado).tolerancia}`,
);

console.log("\n— La confianza dice cuándo NO confiar —");

const bien = confianzaDelTrazo(circulo, c2.vertices, c2.tolerancia);
comprobar("un logotipo claro con margen da confianza alta", bien.valor >= 0.6, String(bien.valor));

const vacia = dibujo(["..........", "..........", "..........", ".........."]);
const cv = contornoDe(vacia);
const sinNada = confianzaDelTrazo(vacia, cv.vertices, cv.tolerancia);
comprobar("sin logotipo la confianza es cero", sinNada.valor === 0);
comprobar("y se dice por qué", sinNada.dudas[0]?.id === "sin-forma", sinNada.dudas[0]?.que);

const lleno = dibujo(["####", "####", "####", "####"]);
const cl = contornoDe(lleno);
const todoTinta = confianzaDelTrazo(lleno, cl.vertices, cl.tolerancia);
comprobar(
  "una imagen sin fondo distinguible baja la confianza",
  todoTinta.dudas.some((d) => d.id === "sin-fondo" || d.id === "toca-orilla"),
  todoTinta.dudas.map((d) => d.id).join(", "),
);

const cortado = dibujo(["..####", "..####", "..####"]);
const cc = contornoDe(cortado);
comprobar(
  "un logotipo pegado a la orilla se avisa: puede venir cortado",
  confianzaDelTrazo(cortado, cc.vertices, cc.tolerancia).dudas.some((d) => d.id === "toca-orilla"),
);

/* Un logotipo chico DE VERDAD (4x4 con forma) perdido en una imagen grande:
 * 16 de 3600 pixeles es menos del 1 %. Dos pixeles sueltos no sirven de prueba
 * porque no tienen forma y ganan "sin-forma" antes. */
const puntito = dibujo(
  Array.from({ length: 60 }, (_, y) =>
    y >= 28 && y <= 31 ? ".".repeat(28) + "####" + ".".repeat(28) : ".".repeat(60),
  ),
);
const cp = contornoDe(puntito);
const dudasPuntito = confianzaDelTrazo(puntito, cp.vertices, cp.tolerancia);
comprobar(
  "un arte diminuto en una imagen grande se avisa",
  dudasPuntito.dudas.some((d) => d.id === "casi-vacio"),
  dudasPuntito.dudas.map((d) => d.id).join(", "),
);
comprobar("y aun asi se le encuentra la forma", cp.vertices.length >= 3);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
