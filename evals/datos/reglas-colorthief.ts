import {
  aEnteroDeCSharp,
  hilosDelErp,
  paletaColorThief,
  paletaDelErp,
  paletasIguales,
  tamanoParaDetectar,
  COLOR_COUNT_DEL_ERP,
  IGNORE_WHITE_DEL_ERP,
  QUALITY_DEL_ERP,
} from "@/lib/colorthief";
import type { Hilo, Rgb } from "@/lib/logo-compilador";

/* ColorThief del ERP · `ImageColorDetector.GetColorPalette`.
 *
 * Lo que se comprueba aquí no es que la paleta sea BONITA: es que sea LA MISMA
 * que la del ERP, rarezas incluidas. De esta lista salen los hilos que se
 * bordan, y un hilo distinto es una prenda del color equivocado.
 *
 * Varios de los números esperados son contraintuitivos a propósito: el centro
 * del cubo en vez del color exacto, el orden por población × volumen en vez de
 * por población, y las cajas fantasma que rellenan la paleta. Si alguno de
 * estos deja de cumplirse, no es que la prueba esté mal: es que dejamos de
 * coincidir con el ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/** Pinta una imagen RGBA por renglones, como la entrega un `ImageData`. */
function lienzo(
  ancho: number,
  alto: number,
  pinta: (x: number, y: number) => [number, number, number, number],
): Uint8ClampedArray {
  const d = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y += 1) {
    for (let x = 0; x < ancho; x += 1) {
      const [r, g, b, a] = pinta(x, y);
      const p = (y * ancho + x) * 4;
      d[p] = r;
      d[p + 1] = g;
      d[p + 2] = b;
      d[p + 3] = a;
    }
  }
  return d;
}

const texto = (c: Rgb | undefined): string => (c ? `rgb(${c.r}, ${c.g}, ${c.b})` : "sin color");
const igual = (c: Rgb | undefined, r: number, g: number, b: number): boolean =>
  c !== undefined && c.r === r && c.g === g && c.b === b;
const distintos = (p: readonly { color: Rgb }[]): number =>
  new Set(p.map((c) => texto(c.color))).size;

console.log("\nLos tres parametros son los del ERP y no se negocian");
comprobar("colorCount 255", COLOR_COUNT_DEL_ERP === 255);
comprobar("quality 10", QUALITY_DEL_ERP === 10);
comprobar("ignoreWhite false", IGNORE_WHITE_DEL_ERP === false);

/* ── Una imagen de un solo color ─────────────────────────────────────────── */

console.log("\nUn solo color: sale el CENTRO DEL CUBO, no el pixel");
const ROJO = lienzo(40, 40, () => [255, 0, 0, 255]);
const pRojo = paletaColorThief(ROJO, 40, 40);

comprobar(
  "rojo puro (255,0,0) sale como rgb(252, 4, 4)",
  igual(pRojo[0]?.color, 252, 4, 4),
  texto(pRojo[0]?.color),
);
comprobar(
  "la poblacion es la muestreada: 1600 / 10 = 160",
  pRojo[0]?.poblacion === 160,
  String(pRojo[0]?.poblacion),
);
comprobar(
  "y la paleta NO trae un solo color: trae 253 entradas",
  pRojo.length === 253,
  String(pRojo.length),
);
comprobar(
  "las otras 252 son cajas fantasma, de poblacion cero",
  pRojo.filter((c) => c.poblacion === 0).length === 252,
);
comprobar(
  "todas las fantasma promedian el mismo color",
  distintos(pRojo.filter((c) => c.poblacion === 0)) === 1,
);
comprobar(
  "el .Distinct() del ERP NO deduplica: la paleta repite colores",
  distintos(pRojo) < pRojo.length,
  `${distintos(pRojo)} distintos de ${pRojo.length}`,
);

/* ── Dos colores en proporción conocida ──────────────────────────────────── */

console.log("\nDos colores, 2/3 blanco y 1/3 negro: el dominante primero");
const BLANCO_NEGRO = lienzo(60, 60, (x) => (x < 40 ? [255, 255, 255, 255] : [0, 0, 0, 255]));
const pBn = paletaColorThief(BLANCO_NEGRO, 60, 60);

comprobar("primero el blanco", igual(pBn[0]?.color, 252, 252, 252), texto(pBn[0]?.color));
comprobar(
  "con 3600 / 10 × 2/3 = 240 pixeles",
  pBn[0]?.poblacion === 240,
  String(pBn[0]?.poblacion),
);
comprobar("segundo el negro", igual(pBn[1]?.color, 4, 4, 4), texto(pBn[1]?.color));
comprobar(
  "con 3600 / 10 × 1/3 = 120 pixeles",
  pBn[1]?.poblacion === 120,
  String(pBn[1]?.poblacion),
);
comprobar(
  "y entre los dos suman toda la muestra",
  (pBn[0]?.poblacion ?? 0) + (pBn[1]?.poblacion ?? 0) === 360,
);
comprobar("de ahi en adelante, cajas vacias", pBn[2]?.poblacion === 0);

/* ── El orden NO es por población ────────────────────────────────────────── */

console.log("\nEL ORDEN ES POR POBLACION x VOLUMEN, no por poblacion");
const ROJO_AZUL = lienzo(60, 60, (x) => (x < 40 ? [255, 0, 0, 255] : [0, 0, 255, 255]));
const pRa = paletaColorThief(ROJO_AZUL, 60, 60);

comprobar(
  "con 2/3 rojo y 1/3 azul, el ERP pone el AZUL primero",
  igual(pRa[0]?.color, 4, 4, 252),
  texto(pRa[0]?.color),
);
comprobar("aunque el azul sea la minoria: 120 pixeles", pRa[0]?.poblacion === 120);
comprobar(
  "y el rojo, que es el doble, va segundo con 240",
  igual(pRa[1]?.color, 252, 4, 4) && pRa[1]?.poblacion === 240,
  `${texto(pRa[1]?.color)} × ${pRa[1]?.poblacion}`,
);
comprobar(
  "o sea: el primer color de la paleta NO es el mas frecuente",
  (pRa[0]?.poblacion ?? 0) < (pRa[1]?.poblacion ?? 0),
);

/* ── El blanco y `ignoreWhite` ───────────────────────────────────────────── */

console.log("\nEl blanco SI entra con ignoreWhite false, que es lo que manda el ERP");
comprobar("con false el blanco gana", igual(pBn[0]?.color, 252, 252, 252));
comprobar(
  "y por omision es false",
  paletasIguales(
    paletaColorThief(BLANCO_NEGRO, 60, 60).map((c) => c.color),
    paletaColorThief(BLANCO_NEGRO, 60, 60, { ignoreWhite: false }).map((c) => c.color),
  ),
);

console.log("\nCon ignoreWhite true el blanco desaparece");
const pSinBlanco = paletaColorThief(BLANCO_NEGRO, 60, 60, { ignoreWhite: true });
comprobar("primero el negro", igual(pSinBlanco[0]?.color, 4, 4, 4), texto(pSinBlanco[0]?.color));
comprobar("con sus 120 pixeles intactos", pSinBlanco[0]?.poblacion === 120);
comprobar(
  "y ningun casi-blanco en toda la paleta",
  !pSinBlanco.some((c) => c.color.r > 250 && c.color.g > 250 && c.color.b > 250),
);
comprobar(
  "el corte es r, g y b > 250, estricto: un 250,250,250 SI entra",
  paletaColorThief(
    lienzo(40, 40, () => [250, 250, 250, 255]),
    40,
    40,
    { ignoreWhite: true },
  )[0]?.poblacion === 160,
);

/* ── `quality` ───────────────────────────────────────────────────────────── */

console.log("\nquality cambia el muestreo, no el color dominante");
const POBLACION_POR_QUALITY: [number, number][] = [
  [1, 2400],
  [5, 480],
  [10, 240],
  [30, 80],
];
for (const [q, esperada] of POBLACION_POR_QUALITY) {
  const p = paletaColorThief(BLANCO_NEGRO, 60, 60, { quality: q });
  comprobar(
    `quality ${q}: mismo color dominante`,
    igual(p[0]?.color, 252, 252, 252),
    texto(p[0]?.color),
  );
  comprobar(
    `quality ${q}: mira uno de cada ${q} pixeles (${esperada})`,
    p[0]?.poblacion === esperada,
    String(p[0]?.poblacion),
  );
}
comprobar(
  "quality menor que 1 cae al 10 del ERP",
  paletaColorThief(BLANCO_NEGRO, 60, 60, { quality: 0 })[0]?.poblacion === 240,
);

/* ── Pedir N ─────────────────────────────────────────────────────────────── */

console.log("\nPedir N devuelve a lo mas N");
const DEGRADADO = lienzo(120, 40, (x) => [Math.round((x / 119) * 255), 40, 200, 255]);
for (const n of [1, 2, 5, 12]) {
  comprobar(`pedir ${n} devuelve ${n} o menos`, paletaDelErp(DEGRADADO, 120, 40, n).length <= n);
}
comprobar("pedir 0 no devuelve nada", paletaDelErp(DEGRADADO, 120, 40, 0).length === 0);
comprobar(
  "pedir 5 devuelve justo 5 cuando hay de donde",
  paletaDelErp(DEGRADADO, 120, 40, 5).length === 5,
);

/* ── El reescalado previo ────────────────────────────────────────────────── */

console.log("\nEl reescalado a 700 cuando se pasa de 1200 (ImageColorDetector.cs:30-32)");
comprobar("1200 x 1200 no se toca", tamanoParaDetectar(1200, 1200).seEscala === false);
comprobar("800 x 600 no se toca", tamanoParaDetectar(800, 600).ancho === 800);
const e1 = tamanoParaDetectar(2000, 1000);
comprobar("2000 x 1000 cabe en 700 x 350", e1.ancho === 700 && e1.alto === 350, JSON.stringify(e1));
const e2 = tamanoParaDetectar(1300, 1300);
comprobar("1300 x 1300 queda 700 x 700", e2.ancho === 700 && e2.alto === 700, JSON.stringify(e2));
const e3 = tamanoParaDetectar(1201, 10);
comprobar(
  "1201 x 10 queda 700 x 5: se TRUNCA, no se redondea",
  e3.ancho === 700 && e3.alto === 5,
  JSON.stringify(e3),
);
const e4 = tamanoParaDetectar(10, 1500);
comprobar("basta que UN lado pase de 1200", e4.seEscala && e4.alto === 700, JSON.stringify(e4));

/* ── Un degradado, que es donde MMCQ se luce ─────────────────────────────── */

console.log("\nUn degradado: MMCQ reparte el rango en cajas");
const pDeg = paletaColorThief(DEGRADADO, 120, 40);
comprobar("saca mas de 30 colores distintos", distintos(pDeg) > 30, `${distintos(pDeg)} distintos`);
comprobar(
  "los 12 primeros tienen pixeles de verdad",
  pDeg.slice(0, 12).every((c) => c.poblacion > 0),
);
comprobar(
  "todos los canales son enteros de 0 a 255",
  pDeg.every((c) =>
    [c.color.r, c.color.g, c.color.b].every((v) => Number.isInteger(v) && v >= 0 && v <= 255),
  ),
);
comprobar(
  "el verde y el azul del degradado quedan clavados en su cubo",
  pDeg.slice(0, 12).every((c) => c.color.g === 44 && c.color.b === 204),
);
comprobar(
  "y el rojo se reparte: 12 tonos distintos en los 12 primeros",
  new Set(pDeg.slice(0, 12).map((c) => c.color.r)).size === 12,
);

/* ── El alfa ─────────────────────────────────────────────────────────────── */

console.log("\nLos pixeles transparentes no cuentan: el filtro es a >= 125");
const MEDIO_TRANSPARENTE = lienzo(40, 40, (x) => (x < 20 ? [0, 128, 0, 255] : [0, 0, 0, 0]));
const pAlfa = paletaColorThief(MEDIO_TRANSPARENTE, 40, 40);
comprobar("solo cuenta la mitad opaca", pAlfa[0]?.poblacion === 80, String(pAlfa[0]?.poblacion));
comprobar("y su color es el verde", igual(pAlfa[0]?.color, 4, 132, 4), texto(pAlfa[0]?.color));
comprobar(
  "alfa 125 entra y alfa 124 no",
  paletaColorThief(
    lienzo(40, 40, () => [0, 128, 0, 125]),
    40,
    40,
  ).length > 0 &&
    paletaColorThief(
      lienzo(40, 40, () => [0, 128, 0, 124]),
      40,
      40,
    ).length === 0,
);

/* ── De colores a hilos ──────────────────────────────────────────────────── */

console.log("\nDe la paleta a los hilos: el GroupBy del ERP deduplica");
const CATALOGO: Hilo[] = [
  { clave: "R01", nombre: "Rojo 1001", rgb: "rgb(255, 0, 0)" },
  { clave: "N01", nombre: "Negro 1002", rgb: "rgb(0, 0, 0)" },
  { clave: "B01", nombre: "Blanco 1003", rgb: "rgb(255, 255, 255)" },
];
const hilosRojo = hilosDelErp(ROJO, 40, 40, 5, CATALOGO);
comprobar(
  "pedir 5 hilos de una imagen roja devuelve 2, no 5",
  hilosRojo.length === 2,
  hilosRojo.map((h) => h.clave).join(" "),
);
comprobar("el primero es el rojo", hilosRojo[0]?.clave === "R01");
comprobar(
  "y el segundo es un NEGRO que no esta en la imagen: viene de las cajas fantasma",
  hilosRojo[1]?.clave === "N01",
);
comprobar(
  "blanco y negro, pidiendo 2, dan sus dos hilos",
  hilosDelErp(BLANCO_NEGRO, 60, 60, 2, CATALOGO)
    .map((h) => h.clave)
    .join(" ") === "B01 N01",
);
comprobar(
  "pidiendo 5 a esa misma imagen se cuela un tercer hilo que no esta en ella",
  hilosDelErp(BLANCO_NEGRO, 60, 60, 5, CATALOGO)
    .map((h) => h.clave)
    .join(" ") === "B01 N01 R01",
  hilosDelErp(BLANCO_NEGRO, 60, 60, 5, CATALOGO)
    .map((h) => h.clave)
    .join(" "),
);
comprobar("sin catalogo no se inventa ningun hilo", hilosDelErp(ROJO, 40, 40, 5, []).length === 0);

/* ── La aritmética de C#, que no es la de JavaScript ─────────────────────── */

console.log("\nConvert.ToInt32 redondea AL PAR, no como Math.round");
comprobar("2.5 da 2", aEnteroDeCSharp(2.5) === 2);
comprobar("3.5 da 4", aEnteroDeCSharp(3.5) === 4);
comprobar("-2.5 da -2", aEnteroDeCSharp(-2.5) === -2);
comprobar("2.4 da 2", aEnteroDeCSharp(2.4) === 2);
comprobar("2.6 da 3", aEnteroDeCSharp(2.6) === 3);
comprobar(
  "y no coincide con Math.round en el .5",
  aEnteroDeCSharp(2.5) !== Math.round(2.5) && aEnteroDeCSharp(3.5) === Math.round(3.5),
);

/* ── Casos de borde ──────────────────────────────────────────────────────── */

console.log("\nCasos de borde: se devuelve vacio, no se inventa");
comprobar("imagen de cero pixeles", paletaColorThief(new Uint8ClampedArray(0), 0, 0).length === 0);
comprobar(
  "colorCount 2 no alcanza: el ERP le resta uno y queda en 1",
  paletaColorThief(ROJO, 40, 40, { colorCount: 2 }).length === 0,
);
comprobar(
  "colorCount 3 si alcanza, y da 3",
  paletaColorThief(ROJO, 40, 40, { colorCount: 3 }).length === 3,
);
comprobar(
  "colorCount 255 da 253, no 255: el --colorCount y las cajas que no se pudieron partir",
  paletaColorThief(ROJO, 40, 40, { colorCount: 255 }).length === 253,
);
let reventó = false;
try {
  paletaColorThief(new Uint8ClampedArray(16), 40, 40);
} catch {
  reventó = true;
}
comprobar("si los pixeles no cuadran con el tamano, se avisa", reventó);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
