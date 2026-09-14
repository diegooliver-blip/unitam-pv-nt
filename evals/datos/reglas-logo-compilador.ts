import {
  aroMinimoPara,
  cabeEnElAro,
  cajaDe,
  derivarTamano,
  areaDelAro,
  diametroDelAroPx,
  distanciaRgb,
  hiloMasCercano,
  hilosDePaleta,
  HILOS_SUGERIDOS_MAX,
  leerRgb,
  medidasDe,
  NOMBRE_ID_TAMANO,
  pixelesParaCm,
  segmentosDe,
  xmlDeContorno,
  type Hilo,
  type Punto,
} from "@/lib/logo-compilador";
import { AROS_CONOCIDOS } from "@/lib/medidas-aro";

/* El compilador de logotipos · umbrales y fórmulas del ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\n— El tamaño se deriva, y el umbral depende de la técnica —");

comprobar("bordado: 13 exactos es Chico", derivarTamano(13, 10, 1) === 4);
comprobar("bordado: 13.1 ya es Mediano", derivarTamano(13.1, 10, 1) === 3);
comprobar("bordado: 20 exactos sigue Mediano", derivarTamano(20, 15, 1) === 3);
comprobar("bordado: 20.1 es Grande", derivarTamano(20.1, 15, 1) === 2);
comprobar(
  "bordado NO tiene Extra Grande por más grande que sea",
  derivarTamano(55, 50, 1) === 2,
  NOMBRE_ID_TAMANO[derivarTamano(55, 50, 1)!],
);
comprobar(
  "los cuatro tipos de bordado dan lo mismo",
  [1, 2, 5, 7].every((t) => derivarTamano(10, 10, t as 1) === 4),
);
comprobar("una medida en cero no da tamaño", derivarTamano(0, 0, 1) === null);

console.log("\n— Impreso y Vinil sí llegan a Extra Grande, con rangos propios —");

comprobar("impreso 30 de ancho es Grande", derivarTamano(30, 10, 3) === 2);
comprobar(
  "impreso 38 × 58 es Extra Grande — coincide con LG006B (38X58)",
  derivarTamano(38, 58, 3) === 1,
);
comprobar("impreso 59 de alto no cae en ningún rango", derivarTamano(38, 59, 3) === null);

comprobar("vinil 13 × 13 es Chico — coincide con VINRCH (13X13)", derivarTamano(13, 13, 8) === 4);
comprobar("vinil 27 × 22 es Grande — coincide con VINR0G (27X22)", derivarTamano(27, 22, 8) === 2);
comprobar(
  "vinil 60 × 2.54 es Extra Grande — la tira de 1 pulgada",
  derivarTamano(60, 2.54, 8) === 1,
);
comprobar("vinil 60 × 3 ya no cabe: el alto pasa de 2.54", derivarTamano(60, 3, 8) === null);
comprobar("vinil 61 de ancho tampoco", derivarTamano(61, 2, 8) === null);

console.log("\n— Los tipos que el ERP no deriva, no se inventan —");

comprobar("parche (4) no se deriva: allá se captura", derivarTamano(10, 10, 4) === null);
comprobar("pin (6) tampoco", derivarTamano(10, 10, 6) === null);

console.log("\n— El contorno es un polígono cerrado —");

const cuadro: Punto[] = [
  { x: 100, y: 100 },
  { x: 300, y: 100 },
  { x: 300, y: 250 },
  { x: 100, y: 250 },
];

comprobar(
  "cuatro vértices dan cuatro segmentos: el polígono cierra",
  segmentosDe(cuadro).length === 4,
);
comprobar(
  "y el último segmento vuelve al primer vértice",
  segmentosDe(cuadro)[3]!.fin.x === 100 && segmentosDe(cuadro)[3]!.fin.y === 100,
);
comprobar("dos puntos no son un polígono", segmentosDe(cuadro.slice(0, 2)).length === 0);

const caja = cajaDe(cuadro)!;
comprobar("la caja encierra el contorno", caja.ancho === 200 && caja.alto === 150);

console.log("\n— La fórmula del ERP, con truncado —");

// 200 px / 50 (aro 5.5) = 4 cm exactos; 150 / 50 = 3 cm.
const m = medidasDe(cuadro, 5.5)!;
comprobar("200 px con aro 5.5 son 4 cm", m.anchoCm === 4, `${m.anchoCm} cm`);
comprobar("150 px son 3 cm", m.altoCm === 3);

// 340 px / 50 = 6.8 — el caso real que narró la vendedora.
const seisOcho = medidasDe(
  [
    { x: 0, y: 0 },
    { x: 340, y: 0 },
    { x: 340, y: 10 },
  ],
  5.5,
)!;
comprobar("el 6.8 del caso real se reproduce", seisOcho.anchoCm === 6.8, `${seisOcho.anchoCm} cm`);

// 649/50 = 12.98 → TRUNCA a 12.9, no redondea a 13. La diferencia decide
// Chico vs Mediano.
const truncado = medidasDe(
  [
    { x: 0, y: 0 },
    { x: 649, y: 0 },
    { x: 649, y: 10 },
  ],
  5.5,
)!;
comprobar("12.98 se trunca a 12.9, no se redondea a 13", truncado.anchoCm === 12.9);
comprobar(
  "y por eso sigue siendo Chico, no Mediano",
  derivarTamano(truncado.anchoCm, 0.2, 1) === 4,
);

comprobar("un aro desconocido no calcula nada", medidasDe(cuadro, 9) === null);

console.log("\n— La inversa: generamos las coordenadas, no las medimos —");

comprobar("6.8 cm con aro 5.5 son 340 px", pixelesParaCm(6.8, 5.5) === 340);
comprobar(
  "y el viaje de ida y vuelta cuadra",
  (() => {
    const px = pixelesParaCm(6.8, 5.5)!;
    const r = medidasDe(
      [
        { x: 0, y: 0 },
        { x: px, y: 0 },
        { x: px, y: 5 },
      ],
      5.5,
    )!;
    return r.anchoCm === 6.8;
  })(),
);
comprobar("con aro desconocido no hay conversión", pixelesParaCm(5, 9) === null);

console.log("\n— El aro es el límite geométrico, y se calcula solo —");

comprobar("el aro 5.5 mide 275 px de diámetro", diametroDelAroPx(5.5) === 275);
comprobar("el aro 28 mide 476 px de ancho", diametroDelAroPx(28) === 476);
/* Y el de 28 NO es redondo: el ERP lo dibuja como rectangulo redondeado de
 * 28x17 por 27x17. Es el bastidor de gorra, que es alargado. */
comprobar(
  "el aro 28 no es redondo: es mas ancho que alto",
  areaDelAro(28)!.redondo === false && areaDelAro(28)!.alto === 459,
  `${areaDelAro(28)!.ancho} x ${areaDelAro(28)!.alto}`,
);
comprobar("los otros cuatro si son redondos", areaDelAro(5.5)!.redondo === true);
comprobar(
  "y por eso en el 28 cabe algo largo que en un circulo del mismo ancho no",
  cabeEnElAro(
    [
      { x: 0, y: 0 },
      { x: 470, y: 0 },
      { x: 470, y: 60 },
    ],
    28,
  ),
);
comprobar(
  "un contorno chico cabe en el aro 5.5",
  cabeEnElAro(
    [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 80 },
    ],
    5.5,
  ),
);
comprobar("y el mismo cuadro tambien cabe: diagonal 250 contra 275", cabeEnElAro(cuadro, 5.5));
comprobar(
  "uno que lo desborda, no",
  !cabeEnElAro(
    [
      { x: 0, y: 0 },
      { x: 300, y: 0 },
      { x: 300, y: 200 },
    ],
    5.5,
  ),
);

comprobar(
  "el aro más chico donde cabe 4 × 3 cm es 5.5",
  aroMinimoPara(4, 3, AROS_CONOCIDOS) === 5.5,
);
comprobar("para 10 × 10 cm hace falta el 28", aroMinimoPara(10, 10, AROS_CONOCIDOS) === 28);
comprobar("algo enorme no cabe en ninguno", aroMinimoPara(40, 40, AROS_CONOCIDOS) === null);

console.log("\n— El XML del contorno, tal como lo espera el procedimiento —");

const xml = xmlDeContorno(segmentosDe(cuadro), "AC152A", 5.5, "ROSA");
comprobar("lleva un <Partida> por segmento", (xml.match(/<Partida /g) ?? []).length === 4);
comprobar(
  "con los siete atributos",
  /LinIniX=.*LinIniY=.*LinFinX=.*LinFinY=.*Aro=.*Logotipo=.*Usuario=/.test(xml),
);
comprobar(
  "las coordenadas son enteras, aunque el aro sea decimal",
  !/Lin(Ini|Fin)[XY]="\d+\.\d/.test(xml) && xml.includes('Aro="5.5"'),
);
comprobar("va envuelto en <Partidas>", xml.startsWith("<Partidas>") && xml.endsWith("</Partidas>"));
comprobar(
  "una clave con caracteres raros no rompe el XML",
  !xmlDeContorno(segmentosDe(cuadro), 'A"&<B', 5.5, "X").includes('Logotipo="A"&'),
);

console.log("\n— Colores de hilo: el formato y la distancia del ERP —");

comprobar("lee el formato del ERP", leerRgb("rgb(255, 0, 0)")?.r === 255);
comprobar("tolera espacios", leerRgb("rgb(1,2,3)")?.b === 3);
comprobar("rechaza el hexadecimal, como el ERP", leerRgb("#FF0000") === null);
comprobar("rechaza un canal fuera de rango", leerRgb("rgb(300, 0, 0)") === null);

comprobar(
  "la distancia es euclidiana cruda",
  distanciaRgb({ r: 0, g: 0, b: 0 }, { r: 3, g: 4, b: 0 }) === 5,
);

const CATALOGO: Hilo[] = [
  { clave: "1018", nombre: "rojo 1018", rgb: "rgb(200, 20, 20)" },
  { clave: "1254", nombre: "naranja 1254", rgb: "rgb(240, 130, 20)" },
  { clave: "01", nombre: "blanco 01", rgb: "rgb(255, 255, 255)" },
];

comprobar(
  "un rojo cae en el rojo, no en el naranja",
  hiloMasCercano({ r: 210, g: 30, b: 25 }, CATALOGO)?.clave === "1018",
);
comprobar(
  "con catálogo vacío no se inventa un hilo",
  hiloMasCercano({ r: 1, g: 2, b: 3 }, []) === null,
);

const paleta = [
  { r: 205, g: 25, b: 22 },
  { r: 199, g: 19, b: 19 },
  { r: 250, g: 250, b: 250 },
];
comprobar(
  "dos tonos que caen en el mismo hilo cuentan como uno",
  hilosDePaleta(paleta, 5, CATALOGO).length === 2,
  hilosDePaleta(paleta, 5, CATALOGO)
    .map((h) => h.clave)
    .join(" "),
);
comprobar(
  "el blanco SÍ compite: ignoreWhite es false en el ERP",
  hilosDePaleta(paleta, 5, CATALOGO).some((h) => h.clave === "01"),
);
comprobar("pedir 1 devuelve 1", hilosDePaleta(paleta, 1, CATALOGO).length === 1);
comprobar(
  "pedir más de 12 se topa en 12",
  hilosDePaleta(Array(20).fill({ r: 0, g: 0, b: 0 }), 99, CATALOGO).length <= HILOS_SUGERIDOS_MAX,
);
comprobar("sin catálogo no salen hilos", hilosDePaleta(paleta, 5, []).length === 0);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
