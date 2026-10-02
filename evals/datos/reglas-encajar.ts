import { encajarEnElAro, PX_POR_CM_MINIMO_DE_ORIGEN } from "@/lib/encajar";
import type { Maximo } from "@/lib/ajuste-logo";
import { cabeEnElAro, type Punto } from "@/lib/logo-compilador";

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

console.log("\n— Un arte chico se AGRANDA hasta llenar el aro (decisión de Diego, 2026-10-02) —");

const original = cuadrado(100);
const r2 = encajarEnElAro({ vertices: original, aro: 13 });
comprobar("se agrandó: factor > 1", r2.factor > 1, String(r2.factor));
comprobar("al 294 % del original", Math.round(r2.factor * 100) === 294, String(r2.factor));
comprobar(
  "queda en 9.1 × 9.1 cm, no en los 3.1 × 3.1 con que llegó",
  r2.anchoCm === 9.1 && r2.altoCm === 9.1,
  `${r2.anchoCm} x ${r2.altoCm}`,
);
comprobar(
  "su diagonal (≈12.87 cm) cabe en el diámetro de 13",
  Math.abs(Math.hypot(r2.anchoCm, r2.altoCm) - 12.87) < 0.01 &&
    Math.hypot(r2.anchoCm, r2.altoCm) <= 13,
  Math.hypot(r2.anchoCm, r2.altoCm).toFixed(3),
);
comprobar(
  "cabeEnElAro no lo rechaza por redondeo al quedar justo en el borde",
  cabeEnElAro(r2.vertices, 13),
);
comprobar("el tope fue el aro", r2.tope === "aro");
comprobar(
  "declara cuánto se agrandó y desde qué medida",
  !!r2.agrandado &&
    r2.agrandado.porcentaje === 294 &&
    r2.agrandado.deAnchoCm === 3.1 &&
    r2.agrandado.deAltoCm === 3.1,
  JSON.stringify(r2.agrandado),
);
comprobar(
  "la nota dice que se agrandó, no que se redujo",
  !!r2.nota && r2.nota.includes("agrandó") && r2.nota.includes("aro de 13"),
  r2.nota ?? "",
);
comprobar("sin imposible", r2.imposible === null);
comprobar("al encoger no hay dato de agrandado", r1.agrandado === null);

console.log("\n— En la espalda (aro 28, tela 28 × 27) un arte ancho topa a 28 de ancho —");

const maximoEspalda: Maximo = {
  modo: "ancho-y-alto",
  aroCm: null,
  anchoCm: 28,
  altoCm: 27,
  talla: "—",
  modoConfirmado: true,
};
const rEspalda = encajarEnElAro({
  vertices: [
    { x: 0, y: 0 },
    { x: 200, y: 0 },
    { x: 200, y: 100 },
    { x: 0, y: 100 },
  ],
  aro: 28,
  maximo: maximoEspalda,
});
comprobar("se agrandó", rEspalda.factor > 1, String(rEspalda.factor));
comprobar("el ancho topa en 28 cm", rEspalda.anchoCm === 28, String(rEspalda.anchoCm));
comprobar("el alto conserva la proporción: 14 cm", rEspalda.altoCm === 14, String(rEspalda.altoCm));
comprobar("cabe en el aro 28", cabeEnElAro(rEspalda.vertices, 28));

console.log("\n— Agrandar un raster chico se hace igual, pero AVISA; un SVG no —");

// Un PNG de 100 px de lado, que en el lienzo de trabajo queda a 1:1.
const rRaster = encajarEnElAro({ vertices: cuadrado(100), aro: 13, pxDeOrigenPorPxDelLienzo: 1 });
comprobar("se agrandó igual", rRaster.factor > 1 && rRaster.anchoCm === 9.1);
comprobar(
  `quedan menos de ${PX_POR_CM_MINIMO_DE_ORIGEN} px del origen por cm`,
  rRaster.pxPorCmDeOrigen !== null && rRaster.pxPorCmDeOrigen < PX_POR_CM_MINIMO_DE_ORIGEN,
  String(rRaster.pxPorCmDeOrigen),
);
comprobar(
  "trae aviso de resolución",
  !!rRaster.avisoDeResolucion && rRaster.avisoDeResolucion.includes("borroso"),
  rRaster.avisoDeResolucion ?? "",
);
comprobar("el aviso no lo vuelve imposible", rRaster.imposible === null);

const rSvg = encajarEnElAro({ vertices: cuadrado(100), aro: 13 });
comprobar("un SVG (sin px de origen) no mide resolución", rSvg.pxPorCmDeOrigen === null);
comprobar("ni avisa", rSvg.avisoDeResolucion === null);

// Una foto de 3000 px llevada al lienzo de 350: le sobran píxeles.
const rGrande = encajarEnElAro({
  vertices: cuadrado(350),
  aro: 13,
  pxDeOrigenPorPxDelLienzo: 3000 / 350,
});
comprobar(
  "un origen grande no avisa",
  rGrande.avisoDeResolucion === null &&
    (rGrande.pxPorCmDeOrigen ?? 0) >= PX_POR_CM_MINIMO_DE_ORIGEN,
  String(rGrande.pxPorCmDeOrigen),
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

console.log("\n— El mínimo legible se revisa SIEMPRE, también ya agrandado al máximo —");

const r5b = encajarEnElAro({ vertices: cuadrado(100), aro: 13, minimoCm: 10 });
comprobar(
  "llevado al máximo del aro de 13 queda en 9.1: bajo un mínimo de 10 es imposible",
  r5b.imposible !== null && r5b.imposible.includes("9.1"),
  r5b.imposible ?? "",
);
const r5c = encajarEnElAro({ vertices: cuadrado(100), aro: 13, minimoCm: 5 });
comprobar("con un mínimo de 5 cm, el mismo arte agrandado sí pasa", r5c.imposible === null);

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
