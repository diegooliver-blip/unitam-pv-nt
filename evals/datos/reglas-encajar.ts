import { encajarEnElAro } from "@/lib/encajar";
import type { Maximo } from "@/lib/ajuste-logo";
import type { Punto } from "@/lib/logo-compilador";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* El encaje · el arte se achica hasta que quepa, nunca se rechaza a la
 * primera. `logo-imagen.ts` lleva todo arte a un lienzo de 350 px de lado
 * (`LADO_DEL_ERP`), y ese es exactamente el caso que se prueba primero: es el
 * que rompía `faltaParaSolicitar` en TODOS los casos, no en uno raro. */

const cuadrado = (lado: number, x0 = 0, y0 = 0): Punto[] => [
  { x: x0, y: y0 },
  { x: x0 + lado, y: y0 },
  { x: x0 + lado, y: y0 + lado },
  { x: x0, y: y0 + lado },
];

console.log("\n— El caso real que rompió: un arte que llena el lienzo de 350 px —");

const r1 = encajarEnElAro({ vertices: cuadrado(350), aro: 13 });
comprobar("se redujo en vez de rechazarse", r1.imposible === null && r1.factor < 1);
comprobar("al 84 % del original", Math.round(r1.factor * 100) === 84, String(r1.factor));
comprobar(
  "queda en 9.1 × 9.1 cm",
  r1.anchoCm === 9.1 && r1.altoCm === 9.1,
  `${r1.anchoCm} x ${r1.altoCm}`,
);
comprobar("el tope fue el aro", r1.tope === "aro");
comprobar(
  "la nota nombra el 84 % y el aro de 13",
  !!r1.nota && r1.nota.includes("84 %") && r1.nota.includes("aro de 13"),
);
comprobar("la nota da la medida final", !!r1.nota && r1.nota.includes("9.1"));
comprobar("el contorno conserva sus 4 vértices", r1.vertices.length === 4);

console.log("\n— Un arte que ya cabe no se toca: factor 1 —");

const original = cuadrado(100);
const r2 = encajarEnElAro({ vertices: original, aro: 13 });
comprobar("factor 1", r2.factor === 1);
comprobar("sin tope", r2.tope === null);
comprobar("sin nota: no se tocó nada", r2.nota === null);
comprobar("sin imposible", r2.imposible === null);
comprobar("mide 3.1 × 3.1 cm", r2.anchoCm === 3.1 && r2.altoCm === 3.1);
comprobar(
  "los vértices no cambiaron de valor",
  r2.vertices.every((p, i) => p.x === original[i]!.x && p.y === original[i]!.y),
);

console.log("\n— El aro de 28 es un rectángulo, no un círculo: ancho y alto por separado —");

const r3 = encajarEnElAro({
  vertices: [
    { x: 0, y: 0 },
    { x: 500, y: 0 },
    { x: 500, y: 400 },
    { x: 0, y: 400 },
  ],
  aro: 28,
});
comprobar("se redujo por el ancho, que es el que se pasa", r3.factor > 0 && r3.factor < 1);
comprobar("al 95 % del original", Math.round(r3.factor * 100) === 95, String(r3.factor));
comprobar(
  "el ancho queda justo en el máximo del aro: 28 cm",
  r3.anchoCm === 28,
  String(r3.anchoCm),
);
comprobar(
  "el alto no se recorta al (aro-1): queda en 22.4 cm",
  r3.altoCm === 22.4,
  String(r3.altoCm),
);
comprobar("el tope fue el aro", r3.tope === "aro");

console.log("\n— El tope de la posición puede ser más chico que el del aro —");

const maximoChico: Maximo = {
  modo: "ancho-y-alto",
  aroCm: null,
  anchoCm: 4,
  altoCm: 4,
  talla: "0L",
  modoConfirmado: false,
};
const r4 = encajarEnElAro({ vertices: cuadrado(200), aro: 13, maximo: maximoChico });
comprobar("cabía en el aro pero no en la posición", r4.factor < 1);
comprobar("al 64 % del original", Math.round(r4.factor * 100) === 64, String(r4.factor));
comprobar("queda en 4.0 × 4.0 cm, el máximo de la posición", r4.anchoCm === 4 && r4.altoCm === 4);
comprobar("el tope fue la posición, no el aro", r4.tope === "posicion");
comprobar(
  "la nota nombra la posición, no el aro",
  !!r4.nota && r4.nota.includes("posición") && !r4.nota.includes("aro de"),
);

console.log("\n— Si el tope de la posición también es un aro de bastidor, manda la diagonal —");

const maximoAroDeLaPosicion: Maximo = {
  modo: "diametro",
  aroCm: 8,
  anchoCm: null,
  altoCm: null,
  talla: "0L",
  modoConfirmado: true,
};
const r4b = encajarEnElAro({ vertices: cuadrado(200), aro: 13, maximo: maximoAroDeLaPosicion });
comprobar("la posición con su propio aro también restringe", r4b.factor < 1);
comprobar("el tope fue la posición", r4b.tope === "posicion");

console.log("\n— Cuando ni al mínimo funciona, es imposible: no un encaje silencioso —");

const r5 = encajarEnElAro({ vertices: cuadrado(350), aro: 13, minimoCm: 10 });
comprobar("no se pudo encajar", r5.imposible !== null);
comprobar("dice cuál es el mínimo", !!r5.imposible && r5.imposible.includes("10 cm"));
comprobar("dice a qué quedaría reducido", !!r5.imposible && r5.imposible.includes("9.1"));
comprobar(
  "dice qué aro sí lo admitiría, sin adivinar uno inventado",
  !!r5.imposible && r5.imposible.includes("28 cm"),
);
comprobar("sin imposible no hay nota encima", r5.nota === null);

console.log("\n— Por debajo del mínimo no pasa nada si no hubo que encoger —");

const r5b = encajarEnElAro({ vertices: cuadrado(100), aro: 13, minimoCm: 10 });
comprobar("una medida chica que ya cabía tal cual no se declara imposible", r5b.imposible === null);

console.log("\n— Un contorno o un aro que no se pueden procesar se declaran, nunca truenan —");

comprobar(
  "menos de 3 vértices es imposible",
  encajarEnElAro({
    vertices: [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ],
    aro: 13,
  }).imposible !== null,
);
comprobar(
  "un aro que no existe también",
  encajarEnElAro({ vertices: cuadrado(100), aro: 10 }).imposible !== null,
);
comprobar(
  "el motivo nombra los aros que sí existen",
  (encajarEnElAro({ vertices: cuadrado(100), aro: 10 }).imposible ?? "").includes("5.5"),
);
comprobar(
  "un contorno vacío tampoco truena",
  encajarEnElAro({ vertices: [], aro: 13 }).imposible !== null,
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
