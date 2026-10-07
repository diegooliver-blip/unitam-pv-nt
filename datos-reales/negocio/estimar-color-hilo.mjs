#!/usr/bin/env node
/* Llena el RGB ESTIMADO de los hilos IRIS que el ERP no trae (pvcatcolor).
 *
 * Orden de Diego, 2026-10-07: «Necesito que sí muestren un color esos 185;
 * con base en su descripción asígnales un color, nada más deja un aviso de
 * que algunos colores pueden variar un poco [...] ya lo verá después en el NT
 * cuando se haga la confirmación.»
 *
 * Qué hace, y qué NO hace:
 *  - Solo toca filas con `valorColor: null`. Un rgb real del ERP nunca se pisa.
 *  - Primero el Pantone impreso en la carta (tabla de abajo: equivalencias sRGB
 *    aproximadas de conocimiento general, NO del libro Pantone con licencia).
 *    Si no hay Pantone o no está en la tabla, sale del NOMBRE (diccionario de
 *    colores base + modificadores).
 *  - Cada fila llenada queda marcada: `colorEstimado: true`,
 *    `colorEstimadoDe: "pantone" | "nombre"`, `colorEstimadoMotivo` y
 *    `valorColorOrigen: "ESTIMADO 2026-10-07 (orden de Diego)"`.
 *  - Un estimado NO entra al emparejamiento automático (catalogo-hilos.ts).
 *
 * Reproducible: `node datos-reales/negocio/estimar-color-hilo.mjs`. Es
 * idempotente: borra los estimados previos y los vuelve a calcular.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RUTA = join(dirname(fileURLToPath(import.meta.url)), "colores-hilo.json");
export const ORIGEN_ESTIMADO = "ESTIMADO 2026-10-07 (orden de Diego)";

/* Pantone (Coated) → sRGB aproximado. Conocimiento general; puede variar
 * unos puntos contra el libro oficial. Solo los códigos que la carta usa. */
const PANTONE = {
  "698 C": [247, 206, 215],
  "706 C": [252, 201, 211],
  "1895 C": [245, 182, 205],
  1905: [245, 155, 187],
  "189 C": [248, 163, 188],
  "177 C": [255, 128, 139],
  "729 C": [201, 154, 115],
  "722 C": [222, 148, 96],
  "1555 C": [255, 179, 139],
  "1635 C": [255, 143, 112],
  "7523 C": [169, 87, 79],
  "694 C": [204, 161, 166],
  "474 C": [241, 198, 167],
  "7513 C": [217, 165, 132],
  "162 C": [255, 190, 159],
  "4685 C": [224, 198, 173],
  "4675 C": [213, 190, 166],
  "488 C": [236, 186, 168],
  "480 C": [211, 187, 177],
  "7521 C": [192, 156, 147],
  "7433 C": [203, 71, 125],
  "190 C": [246, 117, 153],
  "199 C": [213, 0, 50],
  "212 C": [240, 78, 152],
  "226 C": [208, 0, 111],
  "676 C": [162, 24, 91],
  "221 C": [147, 0, 58],
  "207 C": [166, 9, 61],
  "179 C": [224, 60, 49],
  "200 C": [186, 12, 47],
  "202 C": [134, 38, 51],
  "511 C": [100, 47, 108],
  "545 C": [190, 214, 232],
  "291 C": [155, 203, 235],
  "277 C": [171, 202, 233],
  "292 C": [105, 179, 231],
  "2708 C": [183, 201, 233],
  "284 C": [108, 172, 228],
  "279 C": [65, 143, 222],
  "647 C": [35, 97, 146],
  "661 C": [0, 53, 148],
  "662 C": [0, 26, 112],
  "2747 C": [0, 26, 114],
  "2768 C": [7, 29, 73],
  "5415 C": [91, 127, 149],
  "646 C": [94, 138, 180],
  "7462 C": [0, 85, 140],
  "549 C": [107, 164, 184],
  "7470 C": [0, 90, 111],
  "317 C": [177, 228, 227],
  "324 C": [156, 219, 217],
  "319 C": [44, 204, 211],
  "5493 C": [143, 184, 187],
  "297 C": [113, 197, 232],
  "305 C": [89, 203, 232],
  "302 C": [0, 59, 92],
  "2567 C": [193, 160, 218],
  "667 C": [125, 106, 160],
  "2405 C": [166, 0, 100],
  "2717 C": [167, 187, 236],
  "2716 C": [149, 149, 210],
  "271 C": [180, 181, 223],
  "2725 C": [104, 91, 199],
  "268 C": [88, 44, 131],
  "269 C": [81, 45, 109],
  "518 C": [75, 48, 72],
  "356 C": [0, 122, 51],
  "347 C": [0, 154, 68],
  "326 C": [0, 178, 169],
  "3155 C": [0, 98, 113],
  "633 C": [0, 116, 145],
  "348 C": [0, 132, 61],
  "3262 C": [0, 191, 179],
  "5555 C": [91, 127, 113],
  "442 C": [162, 170, 173],
  "366 C": [196, 232, 155],
  "359 C": [161, 216, 132],
  "346 C": [113, 204, 152],
  "577 C": [169, 196, 127],
  "374 C": [197, 232, 108],
  "367 C": [164, 214, 94],
  "385 C": [148, 147, 48],
  "384 C": [163, 155, 33],
  "5777 C": [162, 165, 105],
  "575 C": [103, 130, 58],
  "105 C": [137, 125, 30],
  "581 C": [98, 93, 32],
  "7498 C": [91, 98, 54],
  "5743 C": [62, 72, 39],
  "554 C": [33, 87, 54],
  "567 C": [23, 69, 63],
  "553 C": [44, 82, 52],
  "446 C": [63, 68, 68],
  "5467 C": [24, 51, 47],
  "316 C": [0, 72, 81],
  "9180 C": [241, 233, 213],
  "726 C": [229, 194, 158],
  "7508 C": [225, 184, 127],
  "7509 C": [214, 164, 97],
  "156 C": [244, 164, 98],
  "9140 C": [242, 235, 217],
  "1205 C": [248, 224, 142],
  "100 C": [246, 235, 97],
  "101 C": [247, 234, 72],
  "129 C": [243, 208, 62],
  "107 C": [251, 225, 34],
  "611 C": [213, 200, 60],
  "612 C": [196, 177, 0],
  "108 C": [254, 219, 0],
  "116 C": [255, 205, 0],
  "123 C": [255, 199, 44],
  "124 C": [234, 170, 0],
  "135 C": [255, 198, 110],
  "134 C": [255, 213, 128],
  "1575 C": [255, 127, 65],
  "7413 C": [220, 134, 51],
  "WARM RED C": [249, 66, 58],
  "173 C": [207, 69, 32],
  "484 C": [154, 51, 36],
  "165 C": [255, 103, 32],
  "805 C": [255, 114, 118],
  "457 C": [181, 151, 58],
  "146 C": [198, 137, 63],
  "139 C": [175, 109, 4],
  "WARM GRAY 2 C": [203, 196, 188],
  "453 C": [192, 187, 135],
  "727 C": [217, 175, 138],
  "465 C": [185, 151, 91],
  "4515 C": [189, 171, 123],
  "128 C": [243, 213, 78],
  "153 C": [190, 106, 20],
  "181 C": [124, 37, 41],
  "5185 C": [74, 48, 65],
  "BLACK 5 C": [87, 45, 45],
  "4695 C": [91, 52, 39],
  "476 C": [78, 54, 41],
  "731 C": [114, 70, 25],
  "4635 C": [148, 96, 55],
  "7504 C": [148, 120, 99],
  "462 C": [92, 70, 43],
  "2767 C": [19, 41, 75],
  "7545 C": [66, 85, 99],
  "BLACK 7 C": [61, 57, 53],
  "5285 C": [143, 145, 165],
  "5205 C": [176, 154, 158],
  "5295 C": [180, 182, 204],
  "437 C": [123, 100, 105],
  "COOL GRAY 9 C": [117, 120, 123],
  "5497 C": [145, 163, 160],
  "7544 C": [118, 134, 146],
  "665 C": [198, 188, 208],
  "443 C": [145, 157, 157],
  "COOL GRAY 5 C": [177, 179, 179],
  "5455 C": [191, 206, 214],
  "164 C": [255, 127, 50],
  "810 C": [255, 204, 64],
  "7408 C": [246, 190, 0],
  "1355 C": [255, 198, 123],
  "380 C": [219, 228, 66],
  "7488 C": [120, 214, 75],
  "372 C": [212, 235, 142],
  "809 C": [221, 229, 0],
  "1788 C": [238, 39, 55],
  "812 C": [255, 95, 162],
  "184 C": [246, 82, 117],
  "206 C": [206, 0, 55],
  "7407 C": [203, 160, 82],
};

/* Por nombre: colores base (inglés de la carta y español del mostrador). El
 * primero que aparezca en el nombre gana; luego se aplican modificadores. */
const BASE = [
  ["CHOCOLATE", [92, 58, 38]],
  ["COFFEE", [90, 60, 42]],
  ["MAROON", [110, 20, 35]],
  ["BURGANDY", [128, 24, 45]],
  ["BURGUNDY", [128, 24, 45]],
  ["NAVY", [20, 35, 75]],
  ["MARINO", [20, 35, 75]],
  ["ROYAL", [0, 45, 140]],
  ["TURQUOISE", [0, 170, 170]],
  ["AQUA", [0, 180, 190]],
  ["TEAL", [0, 110, 115]],
  ["OLIVE", [100, 100, 40]],
  ["ARMY", [80, 85, 45]],
  ["LIME", [190, 230, 70]],
  ["MINT", [160, 220, 200]],
  ["LAVENDAR", [190, 165, 220]],
  ["LAVENDER", [190, 165, 220]],
  ["PURPLE", [100, 50, 150]],
  ["MORADO", [100, 50, 150]],
  ["GRAPE", [100, 50, 100]],
  ["PLUM", [100, 40, 90]],
  ["MAUVE", [170, 130, 140]],
  ["PINK", [245, 160, 190]],
  ["ROSA", [245, 160, 190]],
  ["ROSE", [235, 120, 150]],
  ["CHERRY", [180, 10, 50]],
  ["RED", [200, 20, 40]],
  ["ROJO", [200, 20, 40]],
  ["RUST", [170, 70, 30]],
  ["ORANGE", [255, 120, 30]],
  ["NARANJA", [255, 120, 30]],
  ["MELON", [255, 160, 120]],
  ["GOLD", [205, 160, 60]],
  ["ORO", [205, 160, 60]],
  ["YELLOW", [250, 220, 30]],
  ["AMARILLO", [250, 220, 30]],
  ["LEMON", [245, 235, 80]],
  ["IVORY", [240, 232, 210]],
  ["ECRU", [225, 200, 170]],
  ["BEIGE", [225, 195, 160]],
  ["TAUPE", [140, 120, 100]],
  ["TAN", [210, 175, 130]],
  ["BROWN", [100, 65, 40]],
  ["CAFE", [100, 65, 40]],
  ["GREEN", [0, 130, 60]],
  ["VERDE", [0, 130, 60]],
  ["BLUE", [30, 90, 170]],
  ["AZUL", [30, 90, 170]],
  ["SILVER", [192, 192, 192]],
  ["PLATA", [192, 192, 192]],
  ["GREY", [128, 128, 128]],
  ["GRAY", [128, 128, 128]],
  ["GRIS", [128, 128, 128]],
  ["CHARCOAL", [60, 60, 60]],
  ["BLACK", [20, 20, 20]],
  ["NEGRO", [20, 20, 20]],
  ["WHITE", [250, 250, 250]],
  ["BLANCO", [250, 250, 250]],
  ["FLESH", [255, 195, 165]],
];
const MOD = [
  [
    /\b(LT\.?|LIGHT|SOFT|BABY|PASTEL|CLARO)\b/,
    "aclara",
    (c) => c.map((v) => Math.round(v + (255 - v) * 0.4)),
  ],
  [/\b(DARK|DEEP|MIDNIGHT|OBSCURO|OSCURO)\b/, "oscurece", (c) => c.map((v) => Math.round(v * 0.6))],
  [
    /\b(NEON|BRIGHT|HOT|RADIANT|NE[OÓ]N)\b/,
    "satura",
    (c) => {
      const m = Math.max(...c),
        n = Math.min(...c);
      return c.map((v) => (v === m ? 255 : v === n ? Math.round(v * 0.5) : v));
    },
  ],
  [/\b(BURNT|QUEMADO|AGED|VIEJO)\b/, "apaga", (c) => c.map((v) => Math.round(v * 0.8))],
  [/\b(CRYSTAL|EXOTIC|METAL|MET[AÁ]LICO)\b/, "sin cambio (brillo del hilo)", (c) => c],
];

function porNombre(nombre) {
  const n = nombre.toUpperCase();
  const base = BASE.find(([k]) => new RegExp(`\\b${k}\\b`).test(n));
  if (!base) return null;
  let rgb = [...base[1]];
  const pasos = [`base ${base[0]}`];
  for (const [re, que, f] of MOD)
    if (re.test(n)) {
      rgb = f(rgb);
      pasos.push(que);
    }
  return { rgb, motivo: `nombre «${nombre}»: ${pasos.join(", ")}` };
}

/* Revisión a mano de la muestra (2026-10-07): donde la regla general da un
 * color que contradice el nombre, manda el nombre. Los Pantone fluorescentes
 * (805, 812) no tienen equivalente en pantalla y salen rosados. */
const CORRECCIONES = {
  1016: [[226, 60, 30], "corrección a mano: FLAME RED es rojo anaranjado, no rojo puro"],
  1374: [[175, 160, 140], "corrección a mano: GREY TAN mezcla gris y tostado"],
  1257: [
    [255, 100, 40],
    "corrección a mano: Pantone 805 es fluorescente y en pantalla sale rosado; el nombre dice naranja",
  ],
  1164: [
    [255, 95, 30],
    "corrección a mano: Pantone 805 es fluorescente y en pantalla sale rosado; el nombre dice naranja neón",
  ],
  1168: [
    [255, 35, 60],
    "corrección a mano: Pantone 812 es rosa fluorescente; el nombre dice rojo neón",
  ],
};

const archivo = JSON.parse(readFileSync(RUTA, "utf8"));
let porPantone = 0,
  porElNombre = 0;
const sinColor = [];
for (const f of archivo.colores) {
  if (f.colorEstimado) {
    f.valorColor = null;
    delete f.valorColorOrigen;
    delete f.colorEstimado;
    delete f.colorEstimadoDe;
    delete f.colorEstimadoMotivo;
  }
  if (f.valorColor != null) continue;
  let r = null,
    de = null;
  if (CORRECCIONES[f.clave]) {
    const [rgb, motivo] = CORRECCIONES[f.clave];
    r = { rgb, motivo: `nombre «${f.nombre}»: ${motivo}` };
    de = "nombre";
  } else if (f.pantone && PANTONE[f.pantone]) {
    r = {
      rgb: PANTONE[f.pantone],
      motivo: `Pantone ${f.pantone} impreso en la carta (sRGB aproximado)`,
    };
    de = "pantone";
  } else {
    r = porNombre(f.nombre);
    de = "nombre";
  }
  if (!r) {
    sinColor.push(`${f.clave} ${f.nombre}`);
    continue;
  }
  f.valorColor = `rgb(${r.rgb.join(",")})`;
  f.valorColorOrigen = ORIGEN_ESTIMADO;
  f.colorEstimado = true;
  f.colorEstimadoDe = de;
  f.colorEstimadoMotivo = r.motivo;
  if (de === "pantone") porPantone++;
  else porElNombre++;
}
archivo.esquema.colorEstimado =
  "true = RGB ESTIMADO (orden de Diego 2026-10-07), no del ERP. Se muestra con aviso y se confirma en el NT; no entra al emparejamiento automatico";
archivo.esquema.colorEstimadoDe =
  "pantone (sRGB aproximado del Pantone impreso) | nombre (diccionario de colores base + modificadores)";
archivo.totales.conValorColorEstimado = porPantone + porElNombre;
writeFileSync(RUTA, JSON.stringify(archivo, null, 2) + "\n");
console.log(
  `estimados: ${porPantone + porElNombre} (pantone ${porPantone}, nombre ${porElNombre})`,
);
if (sinColor.length) {
  console.error("sin regla:", sinColor);
  process.exit(1);
}
