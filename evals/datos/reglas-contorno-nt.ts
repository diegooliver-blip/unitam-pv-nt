/* Reglas del contorno del NT (src/lib/erp/contorno-nt.ts):
 * ≤ 8 vértices que envuelven la tinta, sin repetidos ni colineales, colocados
 * en el lienzo de 500 con centro (250, 250), y la medida que el NT recalcula de
 * los segmentos = la del logotipo. Contra 3 logotipos reales de
 * pvuPuntContornoImgLogo (SELECT TOP 64, 2026-10-23, sólo lectura).
 * Correr: npx tsx evals/datos/reglas-contorno-nt.ts */

import {
  alLienzoDelNt,
  contornoDelOriginalEsMalo,
  contornoPreciso,
  envolverEnOcho,
  recortarDeNuevo,
  TOPE_DEL_CONTORNO_PRECISO,
  medidaDeSegmentos,
  normalizadoAlRecorte,
  poligonoDeSegmentos,
  segmentosDelNt,
  tintaFuera,
  type SegmentoNt,
} from "@/lib/erp/contorno-nt";
import { aSegmentosNt, comoSegmentos } from "@/lib/erp/contorno-nt";
import { conTrazoDelNt } from "@/components/erp/bordado/portal/automatico/contorno-en-vivo";
import { cajaDe, medidasDe, type Punto } from "@/lib/logo-compilador";
import { contornoDe, mascaraDe, type Mascara } from "@/lib/logo-trazo";

let fallas = 0;
const ok = (cond: boolean, que: string) => {
  if (!cond) fallas += 1;
  console.log(`${cond ? "ok  " : "FALLA"} ${que}`);
};

function mascara(w: number, h: number, f: (x: number, y: number) => boolean): Mascara {
  const p: boolean[] = [];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) p.push(f(x, y));
  return mascaraDe(w, h, p);
}

function estrella(puntas: number, R: number, r: number, c: number) {
  return (x: number, y: number) => {
    const a = Math.atan2(y - c, x - c);
    const d = Math.hypot(x - c, y - c);
    const t = ((a / (2 * Math.PI)) * puntas + puntas) % 1;
    const lim = r + (R - r) * (1 - Math.abs(t - 0.5) * 2);
    return d <= lim;
  };
}

const casos: [string, Mascara][] = [
  ["estrella de 16 puntas", mascara(200, 200, estrella(16, 90, 40, 100))],
  [
    "texto de una línea (letras sueltas)",
    mascara(
      260,
      60,
      (x, y) =>
        y > 15 &&
        y < 45 &&
        x > 10 &&
        x < 250 &&
        x % 30 < 20 &&
        (x % 30 < 5 || y < 20 || y > 40 || x % 30 > 15),
    ),
  ],
  [
    "tres piezas sueltas",
    mascara(
      220,
      160,
      (x, y) =>
        Math.hypot(x - 40, y - 40) < 25 ||
        (x > 120 && x < 200 && y > 20 && y < 50) ||
        Math.hypot(x - 110, y - 125) < 28,
    ),
  ],
  ["círculo", mascara(160, 160, (x, y) => Math.hypot(x - 80, y - 80) < 70)],
  [
    "L cóncava",
    mascara(120, 120, (x, y) => x > 10 && y > 10 && x < 110 && y < 110 && (x < 45 || y > 75)),
  ],
];

const sinColineales = (v: readonly Punto[]) =>
  v.every((b, i) => {
    const a = v[(i - 1 + v.length) % v.length]!;
    const c = v[(i + 1) % v.length]!;
    return (
      (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) !== 0 && (b.x !== c.x || b.y !== c.y)
    );
  });

for (const [nombre, m] of casos) {
  const v = envolverEnOcho(m);
  const de30 = contornoDe(m, 30).vertices;
  const c8 = cajaDe(v)!;
  const c30 = cajaDe(de30)!;
  ok(v.length >= 3 && v.length <= 8, `${nombre}: ${v.length} vértices (≤ 8)`);
  ok(tintaFuera(m, v) === 0, `${nombre}: 100 % de la tinta dentro`);
  ok(sinColineales(v), `${nombre}: sin repetidos ni colineales`);
  ok(
    c8.x === c30.x && c8.y === c30.y && c8.ancho === c30.ancho && c8.alto === c30.alto,
    `${nombre}: caja idéntica a la de 30 vértices (${c8.ancho}×${c8.alto})`,
  );
  const aro = 13;
  const nt = alLienzoDelNt(v, aro);
  const s = segmentosDelNt(nt, aro);
  const cn = cajaDe(nt)!;
  ok(
    Math.abs(cn.x + cn.ancho / 2 - 250) <= 0.5 && Math.abs(cn.y + cn.alto / 2 - 250) <= 0.5,
    `${nombre}: centro de la caja en (250, 250)`,
  );
  ok(
    nt.every((p) => p.x >= 0 && p.x <= 499 && p.y >= 0 && p.y <= 499),
    `${nombre}: dentro de 0–499`,
  );
  ok(
    s.length === nt.length &&
      s.every(
        (x, i) =>
          x.LinFinX === s[(i + 1) % s.length]!.LinIniX &&
          x.LinFinY === s[(i + 1) % s.length]!.LinIniY,
      ),
    `${nombre}: segmentos cerrados`,
  );
  const med = medidaDeSegmentos(s)!;
  const delLogo = medidasDe(v, aro)!;
  ok(
    med.anchoCm === delLogo.anchoCm && med.altoCm === delLogo.altoCm,
    `${nombre}: medida de los segmentos ${med.anchoCm}×${med.altoCm} = del logo ${delLogo.anchoCm}×${delLogo.altoCm}`,
  );
  const n = normalizadoAlRecorte(s);
  ok(
    n.length === s.length && n.every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1),
    `${nombre}: el dibujo es el mismo arreglo, en 0..1`,
  );
}

/* LOS DOS LADOS (Diego, 2026-10-23): lo que se dibuja en el recorte y lo que
 * viaja en logotipos[].contorno son el MISMO arreglo. */
for (const [nombre, m] of casos) {
  const v = envolverEnOcho(m);
  const rSegmentos = comoSegmentos(segmentosDelNt(alLienzoDelNt(v, 13), 13)); // = r.segmentos
  const json = aSegmentosNt(rSegmentos, 13); // = logotipos[].contorno
  const c = cajaDe(v)!;
  const dibujo = conTrazoDelNt(
    {
      ancho: m.ancho,
      alto: m.alto,
      puntos: [],
      trazo: [],
      cajaTinta: { x0: c.x, y0: c.y, x1: c.x + c.ancho, y1: c.y + c.alto },
    },
    rSegmentos,
  );
  const nJson = normalizadoAlRecorte(json);
  const nDib = dibujo.trazo.map(([x, y]) => ({ x: (x - c.x) / c.ancho, y: (y - c.y) / c.alto }));
  ok(
    dibujo.origen === "nt" &&
      nDib.length === json.length &&
      nDib.every(
        (p, i) => Math.abs(p.x - nJson[i]!.x) < 1e-9 && Math.abs(p.y - nJson[i]!.y) < 1e-9,
      ),
    `${nombre}: el trazo dibujado = logotipos[].contorno (${json.length} puntos, mismo orden)`,
  );
  ok(
    dibujo.trazo.every(([x, y], i) => Math.abs(x - v[i]!.x) < 1e-9 && Math.abs(y - v[i]!.y) < 1e-9),
    `${nombre}: y cae exacto sobre la tinta (traslación pura)`,
  );
}

/* Logotipos reales (pvuPuntContornoImgLogo + pvcatlogotipos.ancho/alto). */
const REALES: Record<string, { ancho: string; alto: string; filas: number[][] }> = {
  AL4052: {
    ancho: "8.0",
    alto: "8.1",
    filas: [
      [124, 125, 124, 385, 13],
      [124, 385, 382, 381, 13],
      [382, 381, 374, 132, 13],
      [374, 132, 124, 125, 13],
    ],
  },
  BL9507: {
    ancho: "7.0",
    alto: "1.3",
    filas: [
      [132, 256, 374, 250, 8.5],
      [374, 250, 378, 213, 8.5],
      [378, 213, 157, 210, 8.5],
      [157, 210, 132, 256, 8.5],
    ],
  },
  BS3938: {
    ancho: "8.2",
    alto: "7.0",
    filas: [
      [117, 356, 131, 133, 13],
      [131, 133, 380, 139, 13],
      [380, 139, 381, 359, 13],
      [381, 359, 117, 356, 13],
    ],
  },
};
for (const [clave, r] of Object.entries(REALES)) {
  const filas: SegmentoNt[] = r.filas.map(([a, b, c, d, aro]) => ({
    LinIniX: a!,
    LinIniY: b!,
    LinFinX: c!,
    LinFinY: d!,
    Aro: aro!,
  }));
  const real = medidaDeSegmentos(filas)!;
  ok(
    real.anchoCm === Number(r.ancho) && real.altoCm === Number(r.alto),
    `${clave}: medida del NT ${real.anchoCm}×${real.altoCm} = catálogo ${r.ancho}×${r.alto}`,
  );
  // Ida y vuelta por nuestro módulo: reconstruir (filas desordenadas), recolocar y re-medir.
  const poli = poligonoDeSegmentos([...filas].reverse());
  ok(poli.length === 4, `${clave}: polígono reconstruido encadenando LinFin → LinIni`);
  const aro = filas[0]!.Aro;
  const nuestras = segmentosDelNt(alLienzoDelNt(poli, aro), aro);
  const m2 = medidaDeSegmentos(nuestras)!;
  ok(
    m2.anchoCm === Number(r.ancho) && m2.altoCm === Number(r.alto),
    `${clave}: nuestros segmentos dan ${m2.anchoCm}×${m2.altoCm} = catálogo`,
  );
}

/* OPCIÓN B (Diego, 2026-10-23): contorno preciso de 3 a 50 vértices. */
for (const [nombre, m] of casos) {
  const v = contornoPreciso(m);
  const ocho = envolverEnOcho(m);
  ok(
    v.length >= 3 && v.length <= TOPE_DEL_CONTORNO_PRECISO,
    `preciso · ${nombre}: ${v.length} vértices (3–50)`,
  );
  ok(tintaFuera(m, v) === 0, `preciso · ${nombre}: no corta tinta`);
  const c = cajaDe(v);
  const c8 = cajaDe(ocho);
  ok(
    c.x === c8.x && c.y === c8.y && c.ancho === c8.ancho && c.alto === c8.alto,
    `preciso · ${nombre}: misma caja (misma medida) que el de 8`,
  );
  const area = (w: readonly Punto[]) =>
    Math.abs(
      w.reduce((a, p, i) => {
        const q = w[(i + 1) % w.length]!;
        return a + p.x * q.y - q.x * p.y;
      }, 0),
    ) / 2;
  ok(
    area(v) <= area(ocho) + 1,
    `preciso · ${nombre}: ajusta igual o mejor que el de 8 (${Math.round(area(v))} ≤ ${Math.round(area(ocho))} px²)`,
  );
}

/* Recodificados: ¿el contorno del original es malo? */
const cuadro = (x0: number, y0: number, x1: number, y1: number, aro = 13): SegmentoNt[] => [
  { LinIniX: x0, LinIniY: y0, LinFinX: x1, LinFinY: y0, Aro: aro },
  { LinIniX: x1, LinIniY: y0, LinFinX: x1, LinFinY: y1, Aro: aro },
  { LinIniX: x1, LinIniY: y1, LinFinX: x0, LinFinY: y1, Aro: aro },
  { LinIniX: x0, LinIniY: y1, LinFinX: x0, LinFinY: y0, Aro: aro },
];
ok(contornoDelOriginalEsMalo([], { anchoCm: 8, altoCm: 4 }).malo, "recod: sin contorno = malo");
ok(
  contornoDelOriginalEsMalo(cuadro(0, 0, 10, 10).slice(0, 3), { anchoCm: null, altoCm: null }).malo,
  "recod: 3 segmentos = malo",
);
// aro 13 = 32 px/cm: 256 × 128 px = 8.0 × 4.0 cm
ok(
  !contornoDelOriginalEsMalo(cuadro(122, 186, 378, 314), { anchoCm: 8, altoCm: 4 }).malo,
  "recod: caja = catálogo → se conserva",
);
ok(
  contornoDelOriginalEsMalo(cuadro(122, 186, 378, 314), { anchoCm: 9, altoCm: 4 }).malo,
  "recod: caja 1 cm fuera del catálogo → se re-recorta",
);
{
  const s = recortarDeNuevo(casos[0]![1], 13, 8);
  const med = medidaDeSegmentos(s);
  ok(
    s.length >= 3 && !!med && Math.abs(med.anchoCm - 8) <= 0.1,
    `recod: re-recorte a 8 cm de ancho en aro 13 → ${med?.anchoCm} × ${med?.altoCm} cm, ${s.length} segmentos`,
  );
}

console.log(fallas ? `\n${fallas} fallas` : "\nTodo bien");
process.exit(fallas ? 1 : 0);
