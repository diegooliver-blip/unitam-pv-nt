import {
  areaMinimaDeTipo,
  areaMinimaPara,
  etiquetaDeMedida,
  holguraDeArea,
  LADO_DEL_AREA_ERP,
  medidasEnCmDeArea,
  usaArea,
} from "@/lib/area-de-medida";
import { areasDeTipoLogotipo } from "@/lib/limites-bordado";
import { encajarEnElAro } from "@/lib/encajar";
import type { Punto } from "@/lib/logo-compilador";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* El manual de medidas trabaja con ÁREA cuando el logotipo es Impresión (3) o
 * Vinil (8), y con ARO en todos los demás — `UscManualMedidas.cs:66-77`. Hoy
 * la plataforma media SIEMPRE contra un aro circular, para las cuatro
 * técnicas; esta batería prueba que ya no. */

const cuadrado = (lado: number, x0 = 0, y0 = 0): Punto[] => [
  { x: x0, y: y0 },
  { x: x0 + lado, y: y0 },
  { x: x0 + lado, y: y0 + lado },
  { x: x0, y: y0 + lado },
];

console.log("\n— Quién usa área y quién usa aro (UscManualMedidas.cs:66-77) —");

comprobar("Impreso (3) usa área", usaArea(3));
comprobar("Vinil (8) usa área", usaArea(8));
for (const tipo of [1, 2, 4, 5, 6, 7]) {
  comprobar(`el tipo ${tipo} sigue usando aro`, !usaArea(tipo));
}
comprobar('la etiqueta de Impreso es "Area", letra por letra', etiquetaDeMedida(3) === "Area");
comprobar('la etiqueta de Vinil es "Area"', etiquetaDeMedida(8) === "Area");
comprobar('la etiqueta de Bordado (1) es "Aro"', etiquetaDeMedida(1) === "Aro");

console.log("\n— El catálogo de áreas ya es real: se reusa, no se repite —");

const areasImpreso = areasDeTipoLogotipo(3);
const areasVinil = areasDeTipoLogotipo(8);
comprobar(
  "Impreso trae los cuatro recuadros del catálogo real",
  areasImpreso.length === 4,
  JSON.stringify(areasImpreso),
);
comprobar(
  "el más grande de Impreso es 38×58, el de LG006B",
  areasImpreso.some((a) => a.ancho === 38 && a.alto === 58),
);
comprobar(
  "Vinil trae sus tres recuadros, el más grande es 27×22 (VINR0G)",
  areasVinil.length === 3 && areasVinil.some((a) => a.ancho === 27 && a.alto === 22),
);

console.log("\n— El área más chica que quepa, mismo criterio que aroMinimoPara —");

comprobar(
  "10×10 cabe en el recuadro de 13×13, el más chico",
  JSON.stringify(areaMinimaPara(10, 10, areasImpreso)) === JSON.stringify({ ancho: 13, alto: 13 }),
);
comprobar(
  "15×15 ya no cabe en 13×13: sube al de 20×20",
  JSON.stringify(areaMinimaPara(15, 15, areasImpreso)) === JSON.stringify({ ancho: 20, alto: 20 }),
);
comprobar(
  "30×35 no es cuadrado y el catálogo tampoco: cae en 36×38, no en 38×58",
  JSON.stringify(areaMinimaPara(30, 35, areasImpreso)) === JSON.stringify({ ancho: 36, alto: 38 }),
);
comprobar(
  "37 de ancho ya no cabe en 36×38 aunque el alto sobre: sube a 38×58",
  JSON.stringify(areaMinimaPara(37, 40, areasImpreso)) === JSON.stringify({ ancho: 38, alto: 58 }),
);
comprobar(
  "justo 38×58 cabe en el máximo del catálogo, en el borde",
  JSON.stringify(areaMinimaPara(38, 58, areasImpreso)) === JSON.stringify({ ancho: 38, alto: 58 }),
);
comprobar(
  "nada cabe en ningún recuadro: null, no el más grande por si acaso " +
    "(a diferencia del fallback del ERP, que se va al .Last() — ver " +
    "conocimiento/logotipo/05-tecnica-posicion-prenda.md §6.1)",
  areaMinimaPara(100, 100, areasImpreso) === null,
);
comprobar(
  "un tipo que no usa área no tiene área mínima que valga: null",
  areaMinimaDeTipo(1, 10, 10) === null,
);
comprobar(
  "areaMinimaDeTipo hace lo mismo que areaMinimaPara + areasDeTipoLogotipo, para el tipo correcto",
  JSON.stringify(areaMinimaDeTipo(3, 10, 10)) === JSON.stringify({ ancho: 13, alto: 13 }),
);

console.log(
  "\n— De píxeles a centímetros en el área: ManualMedidasEditor.cs:2870-2888 " +
    "(CalcularTamanioImpresos), NO es un hueco —",
);

comprobar(
  `el lado del recuadro de referencia del ERP es ${LADO_DEL_AREA_ERP} px`,
  LADO_DEL_AREA_ERP === 400,
);
comprobar(
  "el área de 13×13 da 400/13 px por cm",
  Math.abs(holguraDeArea({ ancho: 13, alto: 13 })! - 400 / 13) < 1e-9,
);
comprobar(
  "un área sin ancho no tiene escala que valga: null, no división entre cero",
  holguraDeArea({ ancho: 0, alto: 5 }) === null,
);
comprobar(
  "205 px a 20 px/cm trunca a 10.2, no redondea a 10.3 (área de 20×20)",
  medidasEnCmDeArea({ ancho: 20, alto: 20 }, 205, 100)?.anchoCm === 10.2,
);
comprobar(
  "el alto de ese mismo cálculo da 5.0 cm exactos",
  medidasEnCmDeArea({ ancho: 20, alto: 20 }, 205, 100)?.altoCm === 5,
);

console.log("\n— EL PUNTO: el mismo arte, en Impreso, no mide lo mismo que en Bordado —");

/* Un arte de 500×500 px —más grande que el lienzo de 350 px de logo-imagen.ts,
 * a propósito, para forzar el achique en los dos caminos— medido una vez
 * contra el área de 20×20 cm de Impreso y otra contra el aro de 13 cm de
 * Bordado. Los dos números salen de correr el propio código, no se
 * inventaron: es la demostración de que la restricción de la DIAGONAL contra
 * el diámetro (Bordado) y la de ANCHO/ALTO por separado contra el recuadro
 * (Impreso) no son intercambiables. */
const arte = cuadrado(500);

const comoImpreso = encajarEnElAro({
  vertices: arte,
  area: { ancho: 20, alto: 20 },
  areasDelCatalogo: areasImpreso,
});
const comoBordado = encajarEnElAro({ vertices: arte, aro: 13 });

comprobar("como Impreso (área 20×20) no fue imposible", comoImpreso.imposible === null);
comprobar("como Impreso se redujo al 80 % — ancho y alto por separado", comoImpreso.factor === 0.8);
comprobar(
  "como Impreso queda en 20.0 × 20.0 cm, el máximo del recuadro",
  comoImpreso.anchoCm === 20 && comoImpreso.altoCm === 20,
);
comprobar(
  "la nota de Impreso nombra el área, no un aro",
  !!comoImpreso.nota && comoImpreso.nota.includes("área de 20×20 cm"),
);

comprobar("como Bordado no fue imposible", comoBordado.imposible === null);
comprobar(
  "como Bordado se redujo al 59 % — la diagonal contra el diámetro pega más fuerte",
  Math.round(comoBordado.factor * 100) === 59,
);
comprobar(
  "como Bordado queda en 9.1 × 9.1 cm, NO en 20 × 20",
  comoBordado.anchoCm === 9.1 && comoBordado.altoCm === 9.1,
);
comprobar(
  "la nota de Bordado nombra el aro, no un área",
  !!comoBordado.nota && comoBordado.nota.includes("aro de 13 cm"),
);

comprobar(
  "EL ARTE ES IDÉNTICO Y LA MEDIDA FINAL NO: ese es exactamente el punto",
  comoImpreso.anchoCm !== comoBordado.anchoCm && comoImpreso.factor !== comoBordado.factor,
  `Impreso ${comoImpreso.anchoCm} cm al ${Math.round(comoImpreso.factor * 100)} % — Bordado ${comoBordado.anchoCm} cm al ${Math.round(comoBordado.factor * 100)} %`,
);

console.log("\n— Si ni el área más grande del catálogo alcanza, es imposible y dice cuál sí —");

const imposibleDeArea = encajarEnElAro({
  vertices: arte,
  area: { ancho: 20, alto: 20 },
  areasDelCatalogo: areasImpreso,
  minimoCm: 25,
});
comprobar("no se pudo encajar por debajo del mínimo legible", imposibleDeArea.imposible !== null);
comprobar(
  "dice cuál área sí lo admitiría sin adivinar una inventada",
  !!imposibleDeArea.imposible && imposibleDeArea.imposible.includes("36×38"),
);
comprobar("sin imposible no hay nota encima", imposibleDeArea.nota === null);

console.log("\n— Sin aro y sin área, no truena: se declara —");

comprobar(
  "ni aro ni área es imposible, con motivo claro",
  encajarEnElAro({ vertices: cuadrado(100) }).imposible !== null,
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
