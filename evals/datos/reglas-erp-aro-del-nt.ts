import {
  AREAS_DEL_NT,
  AROS_DEL_NT,
  PX_POR_CM_DEL_ARO,
  areaDeLaTecnica,
  aroDeLaMedida,
  aroPorMedida,
  aroYLimiteDelLogotipo,
  aroYLimiteEnLasTallas,
  contornoCabe,
  contornoSirveParaLaPosicion,
  esAroDelNt,
  limiteDeLaMedida,
  medidaNtDe,
  medidaNtDeLaPosicion,
  medidaQueLeeElNt,
  pxPorCmDelAro,
  tamanoQueSeCobra,
  type MedidaDeLaPosicionNt,
} from "@/lib/erp/aro-del-nt";
import verdad from "@/lib/erp/aro-del-nt.verdad.json";

/* EL ARO ES EL DE LA POSICIÓN, NO EL DEL TAMAÑO DEL LOGOTIPO.
 *
 * Reporte del Ing. Matías (2026-12-14): «el aro que usan ciertas posiciones
 * dentro del estudio de bordado no son los correctos». En el NT el aro sale de
 * la fila de pvuPosicionPrenda + pvuPosicionPrendaDetalle (tipo de prenda ×
 * clave completa × talla) y cada aro tiene su escala px/cm.
 *
 * Fuente de la regla: `conocimiento/negocio/manual-de-medidas.md` (SVN r4106).
 * Verdad del ERP: `src/lib/erp/aro-del-nt.verdad.json`, compactado de una
 * exportación viva (sólo SELECT) de 37 698 filas del 2026-12-14: TODAS las
 * combinaciones distintas de (C_Diametro, V_Diametro, Ancho, Alto, Diametro)
 * con cuántas filas representa cada una, más una muestra de filas completas por
 * tipo de prenda. El volcado completo no vive en el repo. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const fila = (
  cDiametro: "S" | "N",
  vDiametro: "" | "W" | "H",
  ancho: number | null,
  alto: number | null,
  diametro: number | null,
): MedidaDeLaPosicionNt => ({ cDiametro, vDiametro, ancho, alto, diametro });

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/* ── 1. Casos del fuente ─────────────────────────────────────────────────── */

console.log("\n— Los aros y su escala (spu_MedidasAros_Lkp:9-12, MME:1349-1367) —");
comprobar(
  "los aros son cinco: 5.5, 8.5, 11, 13 y 28",
  AROS_DEL_NT.join(",") === "5.5,8.5,11,13,28",
);
comprobar(
  "px por cm: 50, 35, 32, 32, 17",
  AROS_DEL_NT.map((a) => PX_POR_CM_DEL_ARO[a]).join(",") === "50,35,32,32,17",
);
comprobar("un aro fuera de lista no tiene escala (0)", pxPorCmDelAro(7) === 0 && !esAroDelNt(7));

console.log("\n— ObtieneAroPorMedida (MME:849-875) —");
comprobar("0 cm cae en el de 5.5", aroPorMedida(0) === 5.5);
comprobar("5.5 exacto es 5.5 (rango cerrado)", aroPorMedida(5.5) === 5.5);
comprobar("5.6 sube al de 8.5", aroPorMedida(5.6) === 8.5);
comprobar("8.5 exacto es 8.5", aroPorMedida(8.5) === 8.5);
comprobar("10 → 11; 12 → 13; 13.1 → 28", [10, 12, 13.1].map(aroPorMedida).join() === "11,13,28");
comprobar("28 exacto es 28 y 60 topa en 28", aroPorMedida(28) === 28 && aroPorMedida(60) === 28);
comprobar("una medida negativa no tiene aro", aroPorMedida(-1) === null);

console.log("\n— ObtieneDiametroPosic, una rama por caso (MME:736-759) —");
comprobar('S + "" → el aro es Diametro', aroDeLaMedida(fila("S", "", null, null, 11)) === 11);
comprobar('S + "W" → el aro es Ancho', aroDeLaMedida(fila("S", "W", 13, 6, null)) === 13);
comprobar('S + "H" → el aro es Alto', aroDeLaMedida(fila("S", "H", 3, 5.5, null)) === 5.5);
comprobar(
  "N → el aro más chico que alcanza al lado mayor",
  aroDeLaMedida(fila("N", "", 8.5, 3.5, null)) === 8.5 &&
    aroDeLaMedida(fila("N", "", 3, 10, null)) === 11,
);
comprobar("N que pasa de 28 → 28", aroDeLaMedida(fila("N", "", 60, 5, null)) === 28);
comprobar(
  "N manda aunque V_Diametro traiga W (no se lee Ancho como aro)",
  aroDeLaMedida(fila("N", "W", 9, 2, null)) === 11,
);
comprobar("N ignora un Diametro capturado", aroDeLaMedida(fila("N", "", 20, 10, 5.5)) === 28);
comprobar(
  "S con un valor que no es aro se devuelve tal cual, sin redondear al vecino",
  aroDeLaMedida(fila("S", "", null, null, 7)) === 7 &&
    aroDeLaMedida(fila("S", "W", 9, 2, null)) === 9,
);
comprobar(
  "sin la columna que el modo lee, no hay aro (null)",
  aroDeLaMedida(fila("S", "", 13, 13, null)) === null &&
    aroDeLaMedida(fila("S", "W", null, 6, null)) === null &&
    aroDeLaMedida(fila("S", "H", 6, null, null)) === null &&
    aroDeLaMedida(fila("N", "", null, null, 13)) === null,
);

console.log("\n— El tope, una rama por caso (MME:515-598) —");
comprobar(
  'S + "" → Diametro en los dos lados, con círculo',
  igual(limiteDeLaMedida(fila("S", "", null, null, 13)), {
    anchoMaxCm: 13,
    altoMaxCm: 13,
    circular: true,
    aroCm: 13,
  }),
);
comprobar(
  'S + "W" → ancho hasta el aro, alto hasta su tope, con círculo',
  igual(limiteDeLaMedida(fila("S", "W", 13, 6, null)), {
    anchoMaxCm: 13,
    altoMaxCm: 6,
    circular: true,
    aroCm: 13,
  }),
);
comprobar(
  'S + "H" → alto hasta el aro, ancho hasta su tope, con círculo',
  igual(limiteDeLaMedida(fila("S", "H", 3, 5.5, null)), {
    anchoMaxCm: 3,
    altoMaxCm: 5.5,
    circular: true,
    aroCm: 5.5,
  }),
);
comprobar(
  'S + "W" con el alto mayor que el aro: el alto también topa en el aro (lado mayor > Ancho)',
  limiteDeLaMedida(fila("S", "W", 11, 13, null))?.altoMaxCm === 11,
);
comprobar(
  "N → rectángulo libre, sin círculo; el aro sólo fija la escala",
  igual(limiteDeLaMedida(fila("N", "", 8.5, 3.5, null)), {
    anchoMaxCm: 8.5,
    altoMaxCm: 3.5,
    circular: false,
    aroCm: 8.5,
  }),
);
comprobar(
  "N más grande que el bastidor conserva su tope y trabaja en el de 28",
  igual(limiteDeLaMedida(fila("N", "", 60, 5, null)), {
    anchoMaxCm: 60,
    altoMaxCm: 5,
    circular: false,
    aroCm: 28,
  }),
);
comprobar(
  "sin medida no hay tope (null), no se inventa",
  limiteDeLaMedida(fila("S", "", null, null, null)) === null &&
    limiteDeLaMedida(fila("S", "W", 13, null, null)) === null &&
    limiteDeLaMedida(fila("N", "", 13, null, null)) === null,
);

/* ── 2. Contra la verdad del ERP ─────────────────────────────────────────── */

console.log("\n— Contra el ERP vivo: todas las combinaciones distintas —");

type Combinacion = [
  string,
  string | null,
  number | null,
  number | null,
  number | null,
  number,
  number,
  number,
  string,
  number,
];
const combinaciones = verdad.combinaciones as unknown as Combinacion[];
const filasDelVolcado = combinaciones.reduce((s, c) => s + c[9], 0);
comprobar(
  "el fixture representa el volcado completo",
  filasDelVolcado === verdad.filasDelVolcado && filasDelVolcado === 37698,
  `${combinaciones.length} combinaciones, ${filasDelVolcado} filas, ${verdad.tiposDePrenda} tipos de prenda`,
);

let sinAdaptar = 0;
let aroMal = 0;
let topeMal = 0;
let modoMal = 0;
let filasBien = 0;
const ejemplosMal: string[] = [];
const fueraDeLista = new Map<string, number>();
for (const [c, v, ancho, alto, diametro, aroCm, anchoMaxCm, altoMaxCm, mide, n] of combinaciones) {
  const m = medidaNtDe({ cDiametro: c, vDiametro: v, ancho, alto, diametro });
  if (!m) {
    sinAdaptar += 1;
    continue;
  }
  const aro = aroDeLaMedida(m);
  const limite = limiteDeLaMedida(m);
  const aroOk = aro === aroCm;
  const topeOk =
    limite != null &&
    limite.anchoMaxCm === anchoMaxCm &&
    limite.altoMaxCm === altoMaxCm &&
    limite.aroCm === aroCm;
  /* El exportador llama «diametro» sólo a S + ""; el círculo aplica a todo S. */
  const modoOk =
    limite != null &&
    limite.circular === (c === "S") &&
    (mide === "diametro") === (c === "S" && (v ?? "") === "");
  if (!aroOk) aroMal += 1;
  if (!topeOk) topeMal += 1;
  if (!modoOk) modoMal += 1;
  if (aroOk && topeOk && modoOk) filasBien += n;
  else if (ejemplosMal.length < 5) {
    ejemplosMal.push(
      `${JSON.stringify([c, v, ancho, alto, diametro])} ERP ${aroCm} ${anchoMaxCm}×${altoMaxCm} / aquí ${aro} ${limite?.anchoMaxCm}×${limite?.altoMaxCm}`,
    );
  }
  if (c === "S" && !esAroDelNt(aroCm)) {
    const k = `${(v ?? "") === "" ? "Diametro" : v === "W" ? "Ancho (W)" : "Alto (H)"} ${aroCm}`;
    fueraDeLista.set(k, (fueraDeLista.get(k) ?? 0) + n);
  }
}
comprobar(
  "el adaptador entiende todas las filas del ERP",
  sinAdaptar === 0,
  `${sinAdaptar} sin adaptar`,
);
comprobar(
  `aroDeLaMedida da EXACTAMENTE el aro del ERP en las ${combinaciones.length} combinaciones`,
  aroMal === 0,
  `${aroMal} distintas ${ejemplosMal.join(" | ")}`,
);
comprobar(
  `limiteDeLaMedida da EXACTAMENTE el tope del ERP en las ${combinaciones.length} combinaciones`,
  topeMal === 0,
  `${topeMal} distintas`,
);
comprobar("y el modo (círculo o rectángulo libre) coincide en todas", modoMal === 0, `${modoMal}`);
comprobar("son las 37 698 filas del volcado", filasBien === 37698, `${filasBien}`);

/* Hueco declarado, con su conteo: si Bordados corrige o agrega uno, esto avisa
 * al regenerar el fixture. */
const huecos = [...fueraDeLista.entries()]
  .map(([k, n]) => `${k} → ${n}`)
  .sort()
  .join("; ");
comprobar(
  "los valores con aro que NO son aro del catálogo son los declarados, con su conteo",
  huecos ===
    "Ancho (W) 8 → 47; Ancho (W) 9 → 13; Diametro 0.1 → 1; Diametro 7 → 26; Diametro 8 → 1",
  huecos,
);
comprobar(
  "con modo N el aro siempre es uno de los cinco",
  combinaciones.filter((c) => c[0] === "N").every((c) => esAroDelNt(c[5])),
);

console.log("\n— Contra el ERP vivo: filas completas por tipo de prenda —");

type Muestra = [
  number,
  string,
  string,
  string,
  string | null,
  number | null,
  number | null,
  number | null,
  number,
  number,
  number,
];
const muestra = verdad.muestra as unknown as Muestra[];
const medidaDeFila = (r: Muestra) =>
  medidaNtDe({ cDiametro: r[3], vDiametro: r[4], ancho: r[5], alto: r[6], diametro: r[7] });
const deLaMuestra = (tipo: number, clave: string, talla: string) => {
  const r = muestra.find((x) => x[0] === tipo && x[1] === clave && x[2] === talla);
  return r ? medidaDeFila(r) : null;
};
const muestraMal = muestra.filter((r) => {
  const m = medidaDeFila(r);
  const l = m ? limiteDeLaMedida(m) : null;
  return !l || l.aroCm !== r[8] || l.anchoMaxCm !== r[9] || l.altoMaxCm !== r[10];
});
comprobar(
  `las ${muestra.length} filas de muestra dan el aro y el tope del ERP`,
  muestra.length >= 300 && muestraMal.length === 0,
  `${muestraMal.length} distintas`,
);
comprobar(
  "la muestra cubre los 47 tipos de prenda del volcado",
  new Set(muestra.map((r) => r[0])).size === 47,
);

const aroEn = (tipo: number, clave: string, talla: string) => {
  const m = deLaMuestra(tipo, clave, talla);
  return m ? aroDeLaMedida(m) : null;
};
comprobar(
  "Blusa Casual 08011Y: 0S, XS y CH van en aro 8.5",
  ["0S", "XS", "CH"].every((t) => aroEn(1, "08011Y", t) === 8.5),
);
comprobar(
  "y de M a 6L en aro 11 — el aro cambia con la TALLA",
  ["0M", "0L", "XL", "2L", "3L", "4L", "5L", "6L"].every((t) => aroEn(1, "08011Y", t) === 11),
);
comprobar(
  "08014C en CH: Polo Caballero (tipo 7) aro 11, Polo Dama (tipo 5) aro 8.5 — cambia con el TIPO de prenda",
  aroEn(7, "08014C", "CH") === 11 && aroEn(5, "08014C", "CH") === 8.5,
);
comprobar(
  "0803R4 (S + W, 13 × 6) → aro 13, tope 13 × 6",
  igual(limiteDeLaMedida(deLaMuestra(1, "0803R4", "CH")!), {
    anchoMaxCm: 13,
    altoMaxCm: 6,
    circular: true,
    aroCm: 13,
  }),
);
comprobar(
  "0803Q6 (S + W, 11 × 1.5) → aro 11",
  aroEn(13, "0803Q6", "0M") === 11 &&
    limiteDeLaMedida(deLaMuestra(13, "0803Q6", "0M")!)?.altoMaxCm === 1.5,
);
comprobar(
  "0803BA rompevientos (N, 8.5 × 3.5) → aro 8.5, sin círculo",
  igual(limiteDeLaMedida(deLaMuestra(34, "0803BA", "40")!), {
    anchoMaxCm: 8.5,
    altoMaxCm: 3.5,
    circular: false,
    aroCm: 8.5,
  }),
);
comprobar(
  "0803Q6 en Camisa Caribe (tipo 15) trae un «aro» de 9 que no existe: se devuelve 9, no 11",
  aroEn(15, "0803Q6", "40") === 9,
);
comprobar(
  "una talla que el ERP no tiene no se resuelve (null)",
  deLaMuestra(1, "08011Y", "9L") === null,
);

/* ── 3. Varias tallas, contorno, escala, tamaño ──────────────────────────── */

console.log("\n— Varias tallas: manda el aro más chico (MME:804-840, :899-916) —");
const blusa = aroYLimiteDelLogotipo(
  ["CH", "0M", "0L"].map((talla) => ({ talla, medida: deLaMuestra(1, "08011Y", talla) })),
);
comprobar(
  "08011Y en CH + M + L: aro 8.5 (el de la CH), tope 8.5 × 8.5",
  blusa?.aroCm === 8.5 && blusa.anchoMaxCm === 8.5 && blusa.altoMaxCm === 8.5 && blusa.circular,
);
comprobar("sin tallas faltantes, la lista viene vacía", blusa?.tallasSinMedida.length === 0);
const conHueco = aroYLimiteDelLogotipo([
  { talla: "0M", medida: deLaMuestra(1, "08011Y", "0M") },
  { talla: "9L", medida: null },
  { talla: "7L", medida: fila("S", "", null, null, null) },
]);
comprobar(
  "la talla sin fila (o con la fila vacía) se reporta aparte y no cambia el aro",
  conHueco?.aroCm === 11 && conHueco.tallasSinMedida.join() === "9L,7L",
);
comprobar(
  "si ninguna talla trae medida no hay aro (null)",
  aroYLimiteDelLogotipo([{ talla: "CH", medida: null }]) === null &&
    aroYLimiteDelLogotipo([]) === null,
);
const pechoYEspalda = aroYLimiteDelLogotipo([
  { talla: "pecho", medida: fila("S", "", null, null, 13) },
  { talla: "espalda", medida: fila("N", "", 28, 27, null) },
]);
comprobar(
  "pecho (aro 13) + espalda (28 × 27): se mide en el de 13",
  pechoYEspalda?.aroCm === 13 && pechoYEspalda.anchoMaxCm === 13 && pechoYEspalda.circular,
);
const mixto = aroYLimiteDelLogotipo([
  { talla: "a", medida: fila("S", "W", 13, 6, null) },
  { talla: "b", medida: fila("N", "", 8.5, 9, null) },
]);
comprobar(
  "el tope más restrictivo se toma lado por lado",
  mixto?.aroCm === 11 && mixto.anchoMaxCm === 8.5 && mixto.altoMaxCm === 6,
);

console.log("\n— ¿El contorno cabe? (MME:515-598, :2121-2191) —");
const caja = (ancho: number, alto: number) => [
  { x: -ancho / 2, y: -alto / 2 },
  { x: ancho / 2, y: -alto / 2 },
  { x: ancho / 2, y: alto / 2 },
  { x: -ancho / 2, y: alto / 2 },
];
const rombo = (lado: number) => [
  { x: -lado / 2, y: 0 },
  { x: 0, y: -lado / 2 },
  { x: lado / 2, y: 0 },
  { x: 0, y: lado / 2 },
];
const aro11 = limiteDeLaMedida(fila("S", "", null, null, 11));
comprobar("un cuadro de 7 × 7 cabe en el aro de 11", contornoCabe(caja(7, 7), aro11).cabe);
const esquinas = contornoCabe(caja(10, 10), aro11);
comprobar(
  "uno de 10 × 10 NO: la caja cabe pero las esquinas salen del círculo",
  !esquinas.cabe && (esquinas.motivo ?? "").includes("aro redondo"),
  esquinas.motivo,
);
comprobar(
  "un rombo de 11 × 11 sí cabe: medir exactamente el tope cabe",
  contornoCabe(rombo(11), aro11).cabe,
);
const ancho12 = contornoCabe(caja(12, 2), aro11);
comprobar(
  "12 de ancho excede y el motivo dice las dos medidas",
  !ancho12.cabe &&
    (ancho12.motivo ?? "").includes("12 cm") &&
    (ancho12.motivo ?? "").includes("11 cm"),
  ancho12.motivo,
);
comprobar(
  "el mismo cuadro de 7 × 7 descentrado se sale del aro",
  !contornoCabe(
    caja(7, 7).map((p) => ({ x: p.x + 2.5, y: p.y })),
    aro11,
  ).cabe,
);
const r4 = limiteDeLaMedida(fila("S", "W", 13, 6, null));
comprobar("0803R4: 12 × 4 cabe", contornoCabe(caja(12, 4), r4).cabe);
comprobar("0803R4: 12 × 6.5 excede por el alto", !contornoCabe(caja(12, 6.5), r4).cabe);
comprobar(
  "0803R4: 12.9 × 6 cabe en la caja pero sus esquinas salen del aro de 13",
  !contornoCabe(caja(12.9, 6), r4).cabe,
);
const ba = limiteDeLaMedida(fila("N", "", 8.5, 3.5, null));
comprobar("0803BA: 7.5 × 3.5 cabe", contornoCabe(caja(7.5, 3.5), ba).cabe);
comprobar("0803BA: 7.5 × 3.6 excede", !contornoCabe(caja(7.5, 3.6), ba).cabe);
const fueraDeTrabajo = contornoCabe(caja(8.5, 3.5), ba);
comprobar(
  "0803BA: 8.5 × 3.5 cabe en el tope pero sobresale del área de trabajo del aro 8.5",
  !fueraDeTrabajo.cabe,
  fueraDeTrabajo.motivo,
);
const libre10 = limiteDeLaMedida(fila("N", "", 10, 3, null));
comprobar(
  "la caja se lee truncada a 1 decimal, como el NT: 10.04 se lee 10.0 y cabe; 10.1 no",
  contornoCabe(caja(10.04, 1), libre10).cabe && !contornoCabe(caja(10.1, 1), libre10).cabe,
);
const espalda = limiteDeLaMedida(fila("N", "", 28, 27, null));
comprobar("espalda 28 × 27: un 20 × 20 centrado cabe", contornoCabe(caja(20, 20), espalda).cabe);
const esquina28 = contornoCabe(caja(28, 27), espalda);
comprobar(
  "pero un rectángulo de 28 × 27 completo NO: el bastidor tiene las esquinas redondeadas",
  !esquina28.cabe && (esquina28.motivo ?? "").includes("28 por 27"),
  esquina28.motivo,
);
comprobar(
  "y 27.5 de alto se sale del bastidor de 28 (que mide 27 de alto)",
  !contornoCabe(caja(10, 27.5), limiteDeLaMedida(fila("N", "", 30, 30, null))).cabe,
);
const aro7 = contornoCabe(caja(2, 2), limiteDeLaMedida(fila("S", "", null, null, 7)));
comprobar(
  "con un «aro» de 7 (no existe) el NT rechaza cualquier logotipo, y se dice por qué",
  !aro7.cabe && (aro7.motivo ?? "").includes("no existe"),
  aro7.motivo,
);
const sinLimite = contornoCabe(caja(2, 2), null);
comprobar(
  "sin medida del ERP no se afirma que cabe, y se dice",
  !sinLimite.cabe && (sinLimite.motivo ?? "").includes("no tiene medida"),
);
comprobar(
  "un contorno de 2 puntos no es un contorno",
  !contornoCabe(caja(2, 2).slice(0, 2), aro11).cabe,
);

console.log("\n— La escala: cm × px/cm y de regreso (MME:1797-1813, :1335-1347) —");
for (const aro of AROS_DEL_NT) {
  const px = PX_POR_CM_DEL_ARO[aro];
  const decimas = Array.from({ length: Math.round(aro * 10) }, (_, i) => (i + 1) / 10);
  const mal = decimas.filter((d) => {
    const leido = medidaQueLeeElNt({ ancho: d * px, alto: d * px }, aro);
    return leido.anchoCm !== d || leido.altoCm !== d;
  });
  comprobar(
    `aro ${aro}: cada décima de 0.1 a ${aro} cm × ${px} px regresa exacta`,
    mal.length === 0,
    mal.slice(0, 3).join(", "),
  );
}
comprobar(
  "trunca, no redondea: 149 px en el aro 5.5 (2.98 cm) se lee 2.9",
  medidaQueLeeElNt({ ancho: 149, alto: 149 }, 5.5).anchoCm === 2.9,
);
const en85 = medidaQueLeeElNt({ ancho: 280, alto: 140 }, 8.5);
const en11 = medidaQueLeeElNt({ ancho: 280, alto: 140 }, 11);
comprobar(
  "LA FALLA DE HOY: la misma caja de 280 px se lee 8.0 cm en el aro 8.5 y 8.7 en el de 11",
  en85.anchoCm === 8 && en11.anchoCm === 8.7,
  `${en85.anchoCm} / ${en11.anchoCm}`,
);
comprobar(
  "en un aro que no existe el NT no mide: 0 × 0",
  igual(medidaQueLeeElNt({ ancho: 280, alto: 140 }, 7), { anchoCm: 0, altoCm: 0 }),
);

console.log("\n— El tamaño que se cobra (MME:1832-1848) —");
comprobar("13 → chico", tamanoQueSeCobra(13) === "chico");
comprobar("13.1 → mediano", tamanoQueSeCobra(13.1) === "mediano");
comprobar("20 → mediano", tamanoQueSeCobra(20) === "mediano");
comprobar(
  "20.1 → grande, sin techo",
  tamanoQueSeCobra(20.1) === "grande" && tamanoQueSeCobra(60) === "grande",
);
comprobar("sin medida (0) no hay tamaño que cobrar", tamanoQueSeCobra(0) === null);

console.log("\n— El contorno guarda su aro (UPE:3081-3112) —");
comprobar("hecho en 8.5, posición de 11: sirve", contornoSirveParaLaPosicion(8.5, 11));
comprobar("hecho en 11, posición de 11: sirve", contornoSirveParaLaPosicion(11, 11));
comprobar(
  "hecho en 11, posición de 8.5: hay que recapturarlo",
  !contornoSirveParaLaPosicion(11, 8.5),
);
comprobar("sin aro guardado (0): hay que recapturarlo", !contornoSirveParaLaPosicion(0, 13));

console.log("\n— Impreso y vinil: área, no aro (spu_MedidasAreas_Lkp:12-15, MME:762-795) —");
comprobar(
  "las áreas son las del procedimiento",
  igual(AREAS_DEL_NT.impreso, [
    [13, 13],
    [20, 20],
    [36, 38],
    [38, 58],
  ]) &&
    igual(AREAS_DEL_NT.vinil, [
      [13, 13],
      [20, 20],
      [27, 22],
    ]),
);
comprobar(
  "impreso 15 × 10 → área 20 × 20, a 0.05 cm por px",
  igual(areaDeLaTecnica("impreso", [{ ancho: 15, alto: 10 }]), {
    anchoCm: 20,
    altoCm: 20,
    cmPorPx: 0.05,
  }),
);
comprobar(
  "con dos posiciones manda el área más chica",
  areaDeLaTecnica("impreso", [
    { ancho: 30, alto: 30 },
    { ancho: 10, alto: 10 },
  ])?.anchoCm === 13,
);
comprobar(
  "si ninguna área alcanza, la más grande",
  areaDeLaTecnica("vinil", [{ ancho: 40, alto: 40 }])?.anchoCm === 27,
);
comprobar(
  "sin medida no hay área (null)",
  areaDeLaTecnica("vinil", [{ ancho: null, alto: 5 }]) === null,
);

console.log("\n— El adaptador: lo que la app ya carga → la fila del NT —");
comprobar(
  'el NULL de V_Diametro se lee como "" (REPO:101-104)',
  igual(
    medidaNtDe({ cDiametro: "S", vDiametro: null, ancho: null, alto: null, diametro: 13 }),
    fila("S", "", null, null, 13),
  ),
);
comprobar(
  "espacios y minúsculas no cambian el modo",
  medidaNtDe({ cDiametro: " s ", vDiametro: "w ", ancho: 13, alto: 6, diametro: null })
    ?.vDiametro === "W",
);
comprobar(
  "sin C_Diametro NO se deduce el modo de las columnas llenas",
  medidaNtDe({ cDiametro: null, vDiametro: null, ancho: null, alto: null, diametro: 13 }) ===
    null &&
    medidaNtDe({ cDiametro: "X", vDiametro: "", ancho: 5, alto: 5, diametro: null }) === null,
);
comprobar("sin fila, null", medidaNtDe(null) === null && medidaNtDe(undefined) === null);
const delCatalogo = {
  cDiametro: "S",
  vDiametro: null,
  medidas: {
    CH: { ancho: null, alto: null, diametro: 8.5 },
    "0M": { ancho: null, alto: null, diametro: 11 },
  } as Record<string, { ancho: number | null; alto: number | null; diametro: number | null }>,
};
comprobar(
  "desde una posición del catálogo local, por talla",
  aroDeLaMedida(medidaNtDeLaPosicion(delCatalogo, " ch ")!) === 8.5 &&
    medidaNtDeLaPosicion(delCatalogo, "2L") === null,
);
const enLasTallas = aroYLimiteEnLasTallas(["CH", "0M", "ch", "2L"], (t) => {
  const m = delCatalogo.medidas[t];
  return m ? { cDiametro: "S", vDiametro: null, ...m } : null;
});
comprobar(
  "con la función de medida del estudio: aro 8.5 y la 2L reportada sin medida",
  enLasTallas?.aroCm === 8.5 && enLasTallas.tallasSinMedida.join() === "2L",
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
