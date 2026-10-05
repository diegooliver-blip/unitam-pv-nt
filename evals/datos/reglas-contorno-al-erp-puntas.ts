import { segmentosDe, xmlDeContorno, type Punto } from "@/lib/logo-compilador";
import {
  contornoDe,
  envolvente,
  figurasDe,
  mascaraDe,
  MAX_VERTICES,
  simplificarCerrado,
} from "@/lib/logo-trazo";

/* El contorno que viaja al NT no corta las puntas.
 *
 * Al dar de alta un logotipo viaja un polígono (`xmlDeContorno`, un <Partida> por
 * segmento — `01-marcado-de-puntos.md`) con un tope de vértices
 * (`spu_LimitePuntosManualMed_Sel`, `ManualMedidasRepository.cs:196-207`, valor
 * PENDIENTE; usamos `MAX_VERTICES` = 30, decisión nuestra). La simplificación de
 * Douglas-Peucker cortaba las puntas finas (estrella de SUPER COOL!, lentes del
 * gorila): el área que el ERP recibe quedaba corta.
 *
 * Aquí, sobre figuras generadas, se mide:
 *  · tinta encerrada ≥ 98 % (centro de cada píxel y umbral de (f) en la eval del
 *    limpio; lo que falta es el medio píxel de la orilla de la caja: la caja es
 *    la medida declarada (`cajaDe`, en coordenadas de píxel) y no se agranda),
 *  · vértices ≤ MAX_VERTICES,
 *  · no se infla: área del polígono ≤ 1.15 × área de la envolvente convexa de
 *    los píxeles de tinta (como cuadros). La envolvente es lo MÁS que tiene
 *    sentido rodear sin inventar logotipo; el 15 % es el margen para el píxel de
 *    holgura del redondeo en figuras chicas y el chaflán de las puntas.
 *  · inf: dónde se perdía la tinta antes — borde crudo vs. Douglas-Peucker. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const W = 350;
const H = 350;

function dentro(x: number, y: number, v: readonly Punto[]): boolean {
  let d = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const a = v[i]!;
    const b = v[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) d = !d;
  }
  return d;
}
const area = (v: readonly Punto[]) => {
  let s = 0;
  for (let i = 0; i < v.length; i += 1) {
    const a = v[i]!;
    const b = v[(i + 1) % v.length]!;
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
};

function enPoligono(px: boolean[], v: readonly Punto[]): number {
  let t = 0;
  let d = 0;
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1)
      if (px[y * W + x]) {
        t += 1;
        d += dentro(x + 0.5, y + 0.5, v) ? 1 : 0;
      }
  return d / Math.max(1, t);
}

/* ── Figuras ─────────────────────────────────────────────────────────────── */

function estrella(puntas: number, rExt: number, rInt: number): boolean[] {
  const v: Punto[] = [];
  for (let i = 0; i < 2 * puntas; i += 1) {
    const r = i % 2 === 0 ? rExt : rInt;
    const t = (Math.PI * i) / puntas - Math.PI / 2;
    v.push({ x: 175 + r * Math.cos(t), y: 175 + r * Math.sin(t) });
  }
  const px: boolean[] = [];
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) px.push(dentro(x + 0.5, y + 0.5, v));
  return px;
}

function conAntenas(): boolean[] {
  const px: boolean[] = [];
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const cuerpo = Math.hypot(x - 175, y - 200) <= 60;
      const antenaI = Math.abs(x - 140 - (y - 150) * 0.5) <= 1.5 && y >= 40 && y <= 150;
      const antenaD = Math.abs(x - 210 + (y - 150) * 0.5) <= 1.5 && y >= 40 && y <= 150;
      const brazos = Math.abs(y - 200) <= 2 && x >= 30 && x <= 320;
      px.push(cuerpo || antenaI || antenaD || brazos);
    }
  return px;
}

function redonda(): boolean[] {
  const px: boolean[] = [];
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) px.push(Math.hypot(x - 175, y - 175) <= 120);
  return px;
}

/** Varias figuras: una estrella y un texto de bloques sueltos (camino envolvente). */
function variasFiguras(): boolean[] {
  const e = estrella(10, 70, 18);
  const px: boolean[] = [];
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const ex = x + 90;
      const enE = ex < W && e[(y + 0) * W + ex] === true && x < 175;
      const letra =
        y >= 260 && y <= 300 && x >= 60 && x <= 300 && Math.floor((x - 60) / 30) % 2 === 0;
      px.push(enE || letra);
    }
  return px;
}

const casos: [string, boolean[]][] = [
  ["estrella 8 puntas finas", estrella(8, 150, 35)],
  ["estrella 12 puntas finas", estrella(12, 150, 45)],
  ["estrella 16 puntas finas", estrella(16, 150, 70)],
  ["figura con antenas y brazos delgados", conAntenas()],
  ["figura redonda normal", redonda()],
  ["varias figuras (estrella + texto)", variasFiguras()],
];

for (const [nombre, px] of casos) {
  console.log(nombre);
  const m = mascaraDe(W, H, px);
  const c = contornoDe(m);
  // Lo que viaja de verdad: por el XML, en enteros.
  const xml = xmlDeContorno(segmentosDe(c.vertices), "PRUEBA", 0, "eval");
  const v = [...xml.matchAll(/LinIniX="(-?\d+)" LinIniY="(-?\d+)"/g)].map((r) => ({
    x: Number(r[1]),
    y: Number(r[2]),
  }));

  // Diagnóstico: dónde se perdía la tinta.
  const figs = figurasDe(m);
  const base = figs.length === 1 ? figs[0]!.borde : envolvente(figs.flatMap((f) => f.borde));
  let tol = 1;
  let dp = simplificarCerrado(base, tol);
  while (dp.length > MAX_VERTICES && tol < W) dp = simplificarCerrado(base, (tol *= 2));
  console.log(
    `  inf  borde crudo ${(100 * enPoligono(px, base)).toFixed(1)} % · Douglas-Peucker solo ${(100 * enPoligono(px, dp)).toFixed(1)} % (${dp.length} vért.)`,
  );

  const esquinas: Punto[] = [];
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1)
      if (px[y * W + x])
        esquinas.push({ x, y }, { x: x + 1, y }, { x, y: y + 1 }, { x: x + 1, y: y + 1 });
  const casco = area(envolvente(esquinas));
  const cubre = enPoligono(px, v);
  const infla = area(v) / casco;
  comprobar("encierra ≥ 98 % de la tinta", cubre >= 0.98, `${(100 * cubre).toFixed(2)} %`);
  comprobar(`vértices ≤ ${MAX_VERTICES}`, v.length >= 3 && v.length <= MAX_VERTICES, `${v.length}`);
  comprobar("no se infla (≤ 1.15 × envolvente)", infla <= 1.15, `${infla.toFixed(3)} ×`);
}

console.log(fallas === 0 ? "\nTodo en verde." : `\n${fallas} comprobación(es) en rojo`);
process.exit(fallas === 0 ? 0 : 1);
