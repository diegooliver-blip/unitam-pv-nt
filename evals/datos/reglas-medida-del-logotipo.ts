import { leerXYDeObservaciones, medidaDelLogotipoEnElErp } from "@/lib/erp/medida-del-logotipo";
import { conLaMedidaDelErp, cambiosDelLogo } from "@/lib/erp/recodificacion-por-cambio";
import { veredictoDelBastidor } from "@/lib/medida-libre";
import { ELECCION_INICIAL } from "@/lib/calculo";

/* LA MEDIDA REGISTRADA DE UN LOGOTIPO EXISTENTE · bitácora de ingenieros REV-6 y REV-7.
 * `npx tsx evals/datos/reglas-medida-del-logotipo.ts`
 *
 * Orden de los ingenieros: pvlogoobserv2.AnchoX/AltoY → X e Y del texto de
 * pvlogoobserv2.observaciones → pvcatlogotipos.ancho/alto.
 *
 * CONFIABILIDAD DEL LECTOR DE `observaciones` (base viva, 2026-12-04, sólo SELECT):
 *  · 20 000 renglones CON AnchoX/AltoY (1 de cada 31): el lector leyó X e Y en
 *    19 715 (98.6 %) y coincidió con las columnas en 19 694 (99.9 % de los leídos;
 *    los 21 restantes difieren porque Diseño corrigió la columna y no el texto).
 *  · 14 047 renglones SIN AnchoX/AltoY: 9 228 traen texto y el lector sacó la
 *    medida de 6 662 (72.2 %). Los demás no traen «Y» o la escriben como «P:»/«T.»
 *    por error de captura: ahí no se supone y se cae a pvcatlogotipos.
 * Los textos de abajo son renglones reales de esa muestra. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}
const xy = (t: string) => {
  const r = leerXYDeObservaciones(t);
  return r ? `${r.anchoCm}x${r.altoCm}` : "null";
};

console.log("\nPaso 2 · X e Y dentro de pvlogoobserv2.observaciones");
const CASOS: [string, string][] = [
  [
    "LN18578A\r\n1.BLANCO 1160\r\n2.NARANJA 1122\r\nX:(CM)7.0\r\nY:(CM)8.8\r\nP:6993\r\nR:3",
    "7x8.8",
  ],
  ["LM7629\r\n1.ROJO1018\r\n2.AZUL1046\r\nX.6.7\r\nY.2.9\r\nP.2704\r\nR:4\r\n\r\n", "6.7x2.9"],
  ["SL2648\r\n1. GRIS 1156\r\nX: 10\r\nY: 5.7\r\nP: 4793\r\nR: 3", "10x5.7"],
  ["OL1872\r\nCOLORES\r\n1.VERDE 1083\r\nX.5\r\nY.6\r\nP.5200\r\nR.3", "5x6"],
  ["ln18123\r\n1.negro 1152\r\nx.7\r\ny.7\r\np.2342\r\nr.5", "7x7"],
  ["VL763\r\n1.ROJO 1190\r\nX:7.1CM\r\nY:11.9CM\r\nP:7183\r\nR:1", "7.1x11.9"],
  ["LE28777\r\n*IMPRESO\r\nX:(CM) 3\r\nY:(CM) 10.8\r\nP: 1\r\nR: 1", "3x10.8"],
  ["LA5332\r\nCOLORES\r\n1. BLANCO 1160\r\nX: 4.5\r\ny: 2\r\nP: 3226\r\nR: 10", "4.5x2"],
  ["X= 7.\r\nY= 7\r\nP= 7459\r\nR= 6", "7x7"],
  ["LX3893\r\nCOLORES:\r\n1AZUL1040\r\nX8.5\r\nY4.0\r\nP4600\r\nR2", "8.5x4"],
  /* La clave del primer renglón empieza con X y no es una medida. */
  [
    "XA2069A\r\nDRY\r\nCOLORES\r\n1. 1394 VERDE #.60\r\nX:(CM)5.5\r\nY:(CM)4.1\r\nP:2771\r\nR:5",
    "5.5x4.1",
  ],
  ["XS667\r\nCOLORES\r\n1. 1043 Azul\r\nX:(CM)8.6\r\nY:(CM)6.6\r\nP:5034\r\nR:2", "8.6x6.6"],
  /* Sin «Y» (capturada como P o T), o sin nada: no se supone. */
  ["LN18319\r\n1.VERDE 1078\r\nX:7.5\r\nP:6.7\r\nP:7264\r\nR:2", "null"],
  ["LT15043\r\n1: MELON 1176\r\nX.8\r\nT.7.3\r\nP.4023\r\nR.3", "null"],
  ["1 VERDE 1080\r\nX: 6\r\nP: 2508\r\nR: 3", "null"],
  ["", "null"],
];
for (const [texto, esperado] of CASOS)
  comprobar(
    `${JSON.stringify(texto.slice(0, 28))}… → ${esperado}`,
    xy(texto) === esperado,
    xy(texto),
  );

console.log("\nEl orden de los ingenieros (REV-6)");
{
  /* PB326 de PRUEBAS: sin renglón en pvlogoobserv2; pvcatlogotipos 8.0 × 4.5. */
  const pb326 = medidaDelLogotipoEnElErp({ ancho: "8.0", alto: "4.5" });
  comprobar(
    "PB326: 8.0 × 4.5 de pvcatlogotipos (paso 3)",
    pb326?.anchoCm === 8 && pb326.altoCm === 4.5 && pb326.origen === "catalogo",
  );
  /* PB544: AnchoX 7, AltoY 8.8; pvcatlogotipos dice 7 × «A PROPORCION». */
  const pb544 = medidaDelLogotipoEnElErp({
    anchoX: 7,
    altoY: 8.8,
    observaciones: "X:(CM)7.0\r\nY:(CM)8.8",
    ancho: "7",
    alto: "A PROPORCION",
  });
  comprobar(
    "PB544: manda AnchoX/AltoY (paso 1)",
    pb544?.origen === "observ2-xy" && pb544.anchoCm === 7 && pb544.altoCm === 8.8,
  );
  /* PB10: AnchoX 6.7, AltoY 2.9; pvcatlogotipos dice 1 × 1. */
  const pb10 = medidaDelLogotipoEnElErp({ anchoX: 6.7, altoY: 2.9, ancho: "1", alto: "1" });
  comprobar("PB10: 6.7 × 2.9 de Diseño, no el 1 × 1 de la solicitud", pb10?.anchoCm === 6.7);
  const texto = medidaDelLogotipoEnElErp({
    anchoX: 0,
    altoY: 0,
    observaciones: "X: 20.0\r\nY: 4.0\r\nP: 11423",
    ancho: "20",
    alto: "APROPORCON",
  });
  comprobar(
    "AnchoX en 0 → el texto (paso 2)",
    texto?.origen === "observ2-texto" && texto.altoCm === 4,
  );
  comprobar(
    "«A PROPORCION» sin Diseño: sin medida completa, null",
    medidaDelLogotipoEnElErp({ ancho: "8", alto: "A PROPORCION" }) === null,
  );
  comprobar(
    "una medida imposible (más de 60 cm) no se toma",
    medidaDelLogotipoEnElErp({ ancho: "800", alto: "45" }) === null,
  );
}

console.log("\nLa medida del ERP no es un cambio de tamaño ni se encoge sola (REV-6 / REV-7)");
{
  const arte = {
    aro: null,
    anchoCm: 8,
    altoCm: 4.5,
    vertices: [],
    segmentos: [],
    claveTamano: "LG001A",
    confianza: 0,
    anchoPx: 0,
    altoPx: 0,
    medidaFijada: true,
    medidaDelErp: { anchoCm: 8, altoCm: 4.5 },
  };
  const e = {
    ...ELECCION_INICIAL,
    modo: "imagen" as const,
    logo: "PB326",
    logoNombre: "PB326",
    arteDelCliente: false,
    tipo: "Bordado",
    tamano: "chico" as const,
    origenDeLaClave: { tipo: "Bordado", tamano: "chico" as const },
    arte,
  };
  comprobar("con su medida del ERP: sigue con ella", conLaMedidaDelErp(arte));
  comprobar("y no cuenta como cambio de tamaño", cambiosDelLogo(e).escala === false);
  comprobar(
    "escrita a mano a 6 × 3.4: ya no es la del ERP y sí es cambio",
    !conLaMedidaDelErp({ ...arte, anchoCm: 6, altoCm: 3.4 }) &&
      cambiosDelLogo({ ...e, arte: { ...arte, anchoCm: 6, altoCm: 3.4 } }).escala === true,
  );
  /* REV-7: PB326 (8 × 4.5) en la manga de una blusa talla XS donde la posición
   * mide 5.5 cm de aro; la talla M no tiene medida en el ERP (BOR-02: se permite). */
  const medidaDe = (t: string) =>
    t === "XS" ? { cDiametro: "S", vDiametro: "", ancho: null, alto: null, diametro: 5.5 } : null;
  const v = veredictoDelBastidor(
    { anchoCm: 8, altoCm: 4.5 },
    "Bordado",
    ["XS", "M"],
    medidaDe,
    "local",
    "Manga izquierda",
  );
  comprobar(
    "REV-7 · no cabe, y dice la talla (XS), la medida y el máximo (5.5 cm)",
    !v.cabe &&
      /talla XS/.test(v.que ?? "") &&
      /5\.5 cm/.test(v.que ?? "") &&
      /* C45 (2026-12-21): Ancho × Largo siempre, en ese orden. */
      /8(\.0)? × 4\.5 cm/.test(v.que ?? ""),
    v.que ?? "",
  );
  const soloSinMedida = veredictoDelBastidor(
    { anchoCm: 8, altoCm: 4.5 },
    "Bordado",
    ["M"],
    medidaDe,
    "local",
    "Manga izquierda",
  );
  comprobar("BOR-02 · talla sin medida en el ERP: se permite", soloSinMedida.cabe);
}

console.log(fallas === 0 ? "\nMedida del logotipo: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
