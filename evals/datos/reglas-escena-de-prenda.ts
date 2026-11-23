import {
  componerEscena,
  escenaDeLasVistas,
  escenaDePrenda,
  FRANJA_ALTO_POR_ANCHO,
  PUNTO_VERDE,
  VISTAS_DE_LA_ESCENA,
  type BordadoDeEscena,
  type EscalaDeLaVista,
  type ItemDeEscena,
  type PosicionDeEscena,
} from "@/lib/escena-de-prenda";
import { SEPARACION_MINIMA_ESTIMADA_CM } from "@/lib/texto-junto-al-logo";
import { PCT_POR_CM_FRENTE, type VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import { FUENTES_PARA_PRENDA } from "@/lib/texto-bordado";
import { TEXTO_INICIAL, type TextoBordado } from "@/lib/bordado";

/* EL MOTOR DE ESCENA DE LA PRENDA · `src/lib/escena-de-prenda.ts` (P1, 2026-11-23).
 * Una fuente de punto, la talla siempre, una escala por zona (el texto hereda
 * la del logo), anclaje del texto a su logo con la separación del ERP o de la
 * colaboradora, logotipos inmóviles, choques y salidas avisados. Casos
 * sintéticos para la geometría y casos reales (polo PLCSTPCJ6316C, camisa
 * CACSMC0A2203C) para la cadena completa. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  if (!ok) fallas++;
  console.log(`${ok ? "ok   " : "FALLA"} ${que}${detalle ? ` — ${detalle}` : ""}`);
}
const cerca = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

const POLO: EscalaDeLaVista = {
  pctPorCm: PCT_POR_CM_FRENTE,
  origen: "torso-medido",
  estimada: false,
};
const CAMISA: EscalaDeLaVista = {
  pctPorCm: PCT_POR_CM_FRENTE * 0.89,
  origen: "torso-medido",
  estimada: false,
};
const ESTIMADA: EscalaDeLaVista = { pctPorCm: 0.9, origen: "encuadre", estimada: true };

function pos(
  clave: string,
  descripcion: string,
  zona: string,
  x: number,
  y: number,
  o: Partial<PosicionDeEscena> = {},
): PosicionDeEscena {
  return {
    clave,
    descripcion,
    zona,
    vista: "Frente",
    xPct: x,
    yPct: y,
    giroGrados: 0,
    maxCm: 13,
    maxDeLaTalla: true,
    escala: POLO,
    origenDelPunto: "clave-nt",
    ...o,
  };
}
const f10 = FUENTES_PARA_PRENDA.find((f) => f.altoMm === 10) ?? FUENTES_PARA_PRENDA[0]!;
const texto = (t: string): TextoBordado => ({ ...TEXTO_INICIAL, texto: t, tipoLetra: f10.cve });
const logo = (clave: string, o: Partial<Extract<BordadoDeEscena, { tipo: "logo" }>> = {}) =>
  ({ tipo: "logo", clave, anchoCm: 8, altoCm: 4, ...o }) as BordadoDeEscena;
const txt = (
  clave: string,
  t: string,
  o: Partial<Extract<BordadoDeEscena, { tipo: "texto" }>> = {},
) => ({ tipo: "texto", clave, texto: texto(t), ...o }) as BordadoDeEscena;
const de = (items: ItemDeEscena[], clave: string) => items.find((i) => i.clave === clave)!;
/** Hueco vertical en cm entre el borde inferior de `a` y el superior de `b` (a arriba). */
const huecoCm = (a: ItemDeEscena, b: ItemDeEscena) => {
  const k = a.escala.pctPorCm;
  const iso = (i: ItemDeEscena) => ({
    cy: i.cajaPct.cy * FRANJA_ALTO_POR_ANCHO,
    alto: i.cajaPct.alto * FRANJA_ALTO_POR_ANCHO,
  });
  const A = iso(a),
    B = iso(b);
  return (B.cy - B.alto / 2 - (A.cy + A.alto / 2)) / k;
};
const seEnciman = (a: ItemDeEscena, b: ItemDeEscena) =>
  Math.abs(a.cajaPct.cx - b.cajaPct.cx) * 2 < a.cajaPct.ancho + b.cajaPct.ancho - 1e-9 &&
  Math.abs(a.cajaPct.cy - b.cajaPct.cy) * 2 < a.cajaPct.alto + b.cajaPct.alto - 1e-9;

const PI = "pecho-izquierdo";
const LOGO_PI = pos("L1", "BORDAR LOGOTIPO LADO IZQUIERDO", PI, 67, 23);

console.log("Logo solo");
{
  const e = componerEscena("Frente", [{ bordado: logo("L1"), posicion: LOGO_PI }]);
  const l = e.items[0]!;
  comprobar(
    "1 · el centro es el punto de la posición",
    cerca(l.cajaPct.cx, 67) && cerca(l.cajaPct.cy, 23),
  );
  comprobar(
    "2 · ancho en % = cm × escala de la foto",
    cerca(l.cajaPct.ancho, 8 * PCT_POR_CM_FRENTE),
  );
  comprobar(
    "3 · alto en % del ALTO = cm × escala × 3/4 (marco 3:4)",
    cerca(l.cajaPct.alto, (4 * PCT_POR_CM_FRENTE) / FRANJA_ALTO_POR_ANCHO),
  );
  comprobar(
    "4 · caja en cm = la medida",
    l.cajaCm.ancho === 8 && l.cajaCm.alto === 4 && l.anchoMm === 80,
  );
  comprobar(
    "5 · sin avisos ni choques",
    l.avisos.length === 0 && l.choques.length === 0,
    l.avisos.join(" | "),
  );
}

console.log("Logo + texto en el mismo pecho");
{
  const e = componerEscena("Frente", [
    { bordado: logo("L1"), posicion: LOGO_PI },
    {
      bordado: txt("T1", "JUAN PEREZ\nVENTAS"),
      posicion: pos("T1", "BORDAR TEXTO LADO IZQUIERDO ARRIBA DEL LOGOTIPO", PI, 67, 23),
    },
  ]);
  const l = de(e.items, "L1"),
    t = de(e.items, "T1");
  comprobar(
    "6 · 2 renglones arriba: el texto queda ENCIMA del borde superior del logo",
    t.cajaPct.cy < l.cajaPct.cy && !seEnciman(l, t),
  );
  comprobar(
    "7 · sin cm en la descripción: separación mínima estimada y declarada",
    cerca(huecoCm(t, l), SEPARACION_MINIMA_ESTIMADA_CM) &&
      t.anclaje?.separacionEstimada === true &&
      t.anclaje.a === "L1",
    String(huecoCm(t, l)),
  );
  comprobar("8 · centrado en x con su logo", cerca(t.cajaPct.cx, l.cajaPct.cx));
  comprobar("9 · el logo NO se movió", cerca(l.cajaPct.cx, 67) && cerca(l.cajaPct.cy, 23));
  comprobar("10 · z: el texto encima del logo", t.z > l.z);
  comprobar("11 · el bloque de 2 renglones es más alto que uno", t.cajaCm.alto > f10.altoMm / 10);
}
{
  const e = componerEscena("Frente", [
    { bordado: logo("L1"), posicion: LOGO_PI },
    {
      bordado: txt("T1", "JUAN"),
      posicion: pos("T1", "BORDAR TEXTO LADO IZQUIERDO A 0.5 CM ABAJO DEL LOGOTIPO", PI, 67, 23),
    },
  ]);
  const l = de(e.items, "L1"),
    t = de(e.items, "T1");
  comprobar(
    "12 · ABAJO a 0.5 cm: debajo, hueco exacto de 0.5 cm, no estimado",
    cerca(huecoCm(l, t), 0.5) && t.anclaje?.lado === "abajo" && !t.anclaje.separacionEstimada,
  );
}
{
  const e = componerEscena("Frente", [
    { bordado: logo("L1"), posicion: LOGO_PI },
    {
      bordado: txt("T1", "JUAN"),
      posicion: pos(
        "T1",
        "BORDAR TEXTO LADO IZQUIERDO A 0.5CM DE SEPARACIÓN DEL LOGOTIPO",
        PI,
        67,
        30,
      ),
    },
  ]);
  const l = de(e.items, "L1"),
    t = de(e.items, "T1");
  comprobar(
    "13 · «0.5CM DE SEPARACIÓN» sin lado: del lado de su punto (abajo), 0.5 cm",
    cerca(huecoCm(l, t), 0.5) && t.anclaje?.lado === "abajo",
  );
}
for (const [lado, desc] of [
  ["arriba", "BORDAR TEXTO LADO IZQUIERDO ARRIBA DEL LOGOTIPO"],
  ["abajo", "BORDAR TEXTO LADO IZQUIERDO A 0.5 CM ABAJO DEL LOGOTIPO"],
] as const) {
  const e = componerEscena("Frente", [
    { bordado: logo("L1"), posicion: LOGO_PI },
    { bordado: txt("T1", "JUAN", { separacionCm: 5 }), posicion: pos("T1", desc, PI, 67, 23) },
  ]);
  const l = de(e.items, "L1"),
    t = de(e.items, "T1");
  const h = lado === "arriba" ? huecoCm(t, l) : huecoCm(l, t);
  comprobar(
    `${lado === "arriba" ? 14 : 15} · la colaboradora pide 5 cm ${lado}: hueco de 5 cm, marcado de la colaboradora`,
    cerca(h, 5) &&
      t.anclaje?.lado === lado &&
      t.anclaje.deLaColaboradora &&
      !t.anclaje.separacionEstimada,
    String(h),
  );
}
{
  const e = componerEscena("Frente", [
    { bordado: logo("L1"), posicion: LOGO_PI },
    {
      bordado: txt("T1", "JUAN", { separacionCm: 2, lado: "abajo" }),
      posicion: pos("T1", "TEXTO ARRIBA DEL LOGOTIPO", PI, 67, 23),
    },
  ]);
  const l = de(e.items, "L1"),
    t = de(e.items, "T1");
  comprobar(
    "16 · el lado de la colaboradora manda sobre la descripción",
    t.anclaje?.lado === "abajo" && cerca(huecoCm(l, t), 2),
  );
}

console.log("Proporción del arte");
{
  const e = componerEscena("Frente", [
    {
      bordado: logo("L1", { anchoCm: null, altoCm: null, proporcion: 0.4, tamano: "grande" }),
      posicion: LOGO_PI,
    },
  ]);
  const l = e.items[0]!;
  comprobar(
    "17 · logo sin medida: alto = ancho × proporción del arte (no cuadrado)",
    cerca(l.cajaCm.alto, l.cajaCm.ancho * 0.4) && l.cajaCm.ancho === 13 && !l.medidaEstimada,
  );
}
{
  const e = componerEscena("Frente", [
    {
      bordado: logo("L1", { anchoCm: null, altoCm: null, proporcion: 2, tamano: "grande" }),
      posicion: LOGO_PI,
    },
  ]);
  const l = e.items[0]!;
  comprobar(
    "18 · arte más alto que ancho: el cm del tamaño es el LADO MAYOR (alto)",
    cerca(l.cajaCm.alto, 13) && cerca(l.cajaCm.ancho, 6.5),
  );
}
{
  const e = componerEscena("Frente", [
    { bordado: logo("L1", { altoCm: null }), posicion: LOGO_PI },
  ]);
  const l = e.items[0]!;
  comprobar(
    "19 · sin proporción: cuadrado DECLARADO estimado con aviso",
    l.medidaEstimada && l.avisos.some((a) => /proporción/.test(a)),
  );
}

console.log("Texto sin logo y escalas");
{
  const e = componerEscena("Frente", [
    {
      bordado: txt("T2", "ANA"),
      posicion: pos("T2", "BORDAR TEXTO LADO DERECHO", "pecho-derecho", 33, 23),
    },
  ]);
  const t = e.items[0]!;
  comprobar(
    "20 · texto en pecho derecho sin logo: en su punto, sin anclaje",
    cerca(t.cajaPct.cx, 33) && cerca(t.cajaPct.cy, 23) && t.anclaje == null,
  );
}
{
  const e = componerEscena("Frente", [
    {
      bordado: logo("L1"),
      posicion: pos("L1", "LOGOTIPO LADO IZQUIERDO", PI, 67, 23, { escala: CAMISA }),
    },
    {
      bordado: txt("T1", "JUAN"),
      posicion: pos("T1", "TEXTO LADO IZQUIERDO ARRIBA DEL LOGOTIPO", PI, 67, 23, { escala: POLO }),
    },
  ]);
  const l = de(e.items, "L1"),
    t = de(e.items, "T1");
  comprobar(
    "21 · dos escalas imposibles: el texto hereda la del logo de su pecho",
    t.escala === l.escala && cerca(t.cajaPct.ancho, t.cajaCm.ancho * CAMISA.pctPorCm),
  );
}
{
  const e = componerEscena("Frente", [
    { bordado: logo("L1"), posicion: pos("L1", "LOGOTIPO", PI, 67, 23, { escala: ESTIMADA }) },
  ]);
  comprobar(
    "22 · escala sin torso medido: escalaEstimada y aviso",
    e.escalaEstimada && e.items[0]!.avisos.some((a) => /estimada/.test(a)),
  );
}

console.log("Talla");
{
  const chica = componerEscena("Frente", [
    {
      bordado: logo("L1", { anchoCm: 12, altoCm: 6 }),
      posicion: pos("L1", "LOGOTIPO", PI, 67, 23, { maxCm: 10 }),
    },
  ]).items[0]!;
  const grande = componerEscena("Frente", [
    {
      bordado: logo("L1", { anchoCm: 12, altoCm: 6 }),
      posicion: pos("L1", "LOGOTIPO", PI, 67, 23, { maxCm: 13 }),
    },
  ]).items[0]!;
  comprobar(
    "23 · la talla cambia el tamaño (tope 10 vs 13) y no el punto",
    chica.cajaCm.ancho === 10 &&
      grande.cajaCm.ancho === 12 &&
      cerca(chica.cajaPct.cx, grande.cajaPct.cx) &&
      cerca(chica.cajaPct.cy, grande.cajaPct.cy),
  );
  comprobar(
    "24 · el recorte al tope se avisa y conserva la proporción",
    chica.avisos.some((a) => /admite 10/.test(a)) && cerca(chica.cajaCm.alto, 5),
  );
}

console.log("Choques y salidas");
{
  const e = componerEscena("Frente", [
    { bordado: logo("L1"), posicion: LOGO_PI },
    { bordado: logo("L2"), posicion: pos("L2", "LOGOTIPO BOLSA", "bolsa-izquierda", 68, 24) },
  ]);
  const a = de(e.items, "L1"),
    b = de(e.items, "L2");
  comprobar(
    "25 · dos logos encimados: ninguno se mueve, choque detectado y avisado",
    cerca(b.cajaPct.cx, 68) &&
      a.choques.includes("L2") &&
      b.avisos.some((x) => /se encima con L1/.test(x)),
  );
}
{
  const e = componerEscena("Frente", [
    { bordado: logo("L1"), posicion: LOGO_PI },
    { bordado: txt("T1", "UNO"), posicion: pos("T1", "TEXTO ARRIBA DEL LOGOTIPO", PI, 67, 23) },
    { bordado: txt("T2", "DOS"), posicion: pos("T2", "TEXTO LADO IZQUIERDO ARRIBA", PI, 67, 23) },
  ]);
  const t1 = de(e.items, "T1"),
    t2 = de(e.items, "T2"),
    l = de(e.items, "L1");
  comprobar(
    "26 · dos textos arriba del mismo logo: se apilan sin encimarse",
    !seEnciman(t1, t2) &&
      !seEnciman(t2, l) &&
      t2.cajaPct.cy < t1.cajaPct.cy &&
      t2.choques.length === 0,
  );
}
{
  const e = componerEscena("Frente", [
    { bordado: logo("L1"), posicion: LOGO_PI },
    { bordado: txt("T1", "JUAN"), posicion: pos("T1", "BORDAR TEXTO LADO IZQUIERDO", PI, 67, 21) },
  ]);
  const t = de(e.items, "T1"),
    l = de(e.items, "L1");
  comprobar(
    "27 · sin relación y chocan: el texto se aparta del lado de su punto (arriba)",
    t.cajaPct.cy < l.cajaPct.cy && !seEnciman(t, l) && t.anclaje?.lado === "arriba",
  );
}
{
  const e = componerEscena("Frente", [
    { bordado: logo("L1"), posicion: LOGO_PI },
    { bordado: txt("T1", "JUAN"), posicion: pos("T1", "BORDAR TEXTO LADO IZQUIERDO", PI, 67, 60) },
  ]);
  const t = de(e.items, "T1");
  comprobar(
    "28 · sin relación y sin choque: se queda en su punto",
    cerca(t.cajaPct.cy, 60) && t.anclaje == null,
  );
}
{
  const e = componerEscena("Frente", [
    { bordado: logo("L1"), posicion: pos("L1", "LOGOTIPO", PI, 2, 23) },
  ]);
  comprobar(
    "29 · se sale de la foto: aviso",
    e.items[0]!.avisos.some((a) => /se sale/.test(a)),
  );
}
{
  const e = componerEscena("Frente", [
    {
      bordado: txt("T1", "UN NOMBRE MUY LARGO DE VERDAD"),
      posicion: pos("T1", "TEXTO", PI, 50, 50, { maxCm: 5 }),
    },
  ]);
  comprobar(
    "30 · texto más ancho que la posición: aviso",
    e.items[0]!.avisos.some((a) => /admite 5 cm/.test(a)),
  );
}

console.log("Vistas y determinismo");
{
  const col = [
    { bordado: logo("L1"), posicion: LOGO_PI },
    {
      bordado: logo("E1", { anchoCm: 25, altoCm: 10 }),
      posicion: pos("E1", "ESPALDA", "espalda", 50, 30, { vista: "Espalda", maxCm: 28 }),
    },
  ];
  const fr = componerEscena("Frente", col),
    es = componerEscena("Espalda", col);
  comprobar(
    "31 · cada bordado sólo en su vista",
    fr.items.map((i) => i.clave).join() === "L1" && es.items.map((i) => i.clave).join() === "E1",
  );
  comprobar(
    "32 · misma entrada → mismo resultado",
    JSON.stringify(componerEscena("Frente", col)) === JSON.stringify(fr),
  );
}
comprobar(
  "33 · punto verde: una sola medida, blanco de 44 px",
  PUNTO_VERDE.toque === 44 && PUNTO_VERDE.px < 14,
);

console.log("Casos reales (cadena completa)");
{
  const POLO_SKU = "PLCSTPCJ6316C";
  const b: BordadoDeEscena[] = [logo("0803A0"), txt("0808D6", "JUAN PEREZ\nVENTAS")];
  const e = escenaDePrenda({ sku: POLO_SKU, talla: "M", vista: "Frente", bordados: b });
  const l = de(e.items, "0803A0"),
    t = de(e.items, "0808D6");
  comprobar(
    "34 · polo: 0808D6 «arriba del logotipo» queda arriba de 0803A0",
    !!l && !!t && t.cajaPct.cy < l.cajaPct.cy && t.anclaje?.a === "0803A0" && !seEnciman(l, t),
  );
  comprobar(
    "35 · polo: texto y logo con la MISMA escala (torso medido)",
    t.escala === l.escala && l.escala.origen === "torso-medido",
    JSON.stringify(l.escala),
  );
  const todas = escenaDeLasVistas({ sku: POLO_SKU, talla: "M", bordados: b });
  const dondeEsta = (c: string) =>
    VISTAS_DE_LA_ESCENA.filter((v: VistaDeLaPrenda) => todas[v].items.some((i) => i.clave === c));
  comprobar(
    "36 · en las 4 vistas cada clave cae en UNA sola",
    dondeEsta("0803A0").length === 1 && dondeEsta("0808D6").length === 1,
  );
  comprobar(
    "37 · misma caja la pida quien la pida",
    JSON.stringify(todas.Frente.items) === JSON.stringify(e.items),
  );
  const otraTalla = escenaDePrenda({
    sku: POLO_SKU,
    talla: "XG",
    vista: "Frente",
    bordados: [logo("0803A0", { anchoCm: 20, altoCm: 10 })],
  });
  const l2 = de(otraTalla.items, "0803A0");
  comprobar(
    "38 · polo: la talla no mueve el punto",
    cerca(l2.cajaPct.cx, l.cajaPct.cx) && cerca(l2.cajaPct.cy, l.cajaPct.cy),
  );
  const nada = escenaDePrenda({
    sku: POLO_SKU,
    talla: "M",
    vista: "Frente",
    bordados: [logo("ZZZZZZ")],
  });
  comprobar(
    "39 · clave sin lugar: se avisa, no se inventa",
    nada.items.length === 0 && nada.avisos.some((a) => /ZZZZZZ/.test(a)),
  );
}
{
  const CAM = "CACSMC0A2203C";
  const e = escenaDePrenda({
    sku: CAM,
    talla: "M",
    vista: "Frente",
    bordados: [logo("0803O0"), txt("0801DH", "ANA")],
  });
  const l = de(e.items, "0803O0"),
    t = de(e.items, "0801DH");
  comprobar(
    "40 · camisa: «abajo del logotipo» debajo, escala de camisa (×0.89)",
    !!l &&
      !!t &&
      t.cajaPct.cy > l.cajaPct.cy &&
      cerca(l.escala.pctPorCm, PCT_POR_CM_FRENTE * (52.8 / 59.3)) &&
      t.escala === l.escala,
    JSON.stringify(l?.escala),
  );
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden.");
if (fallas) process.exit(1);
