/* Motor de bordado HD (Diego, 2026-11-13): métricas medibles.
 * Regla: src/lib/bordado/motor-hd/nucleo.ts. Artes sintéticos, sin logos del NT. */
import { renderBordadoHDNucleo, type ImagenRGBA } from "../../src/lib/bordado/motor-hd/nucleo";

let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas++;
}

function lienzo(w: number, h: number, pinta: (x: number, y: number) => [number, number, number] | null): ImagenRGBA {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = pinta(x, y);
    if (!c) continue;
    const i = (y * w + x) * 4;
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  return { width: w, height: h, data: d };
}
const difAng = (a: number, b: number) => {
  let d = Math.abs(a - b) % Math.PI;
  if (d > Math.PI / 2) d = Math.PI - d;
  return (d * 180) / Math.PI;
};

// 1. Satín perpendicular al eje: trazo diagonal angosto (30°) y anillo curvo.
const W = 400, H = 400;
const diag = lienzo(W, H, (x, y) => {
  const dx = x - 200, dy = y - 200;
  const t = dx * Math.cos(Math.PI / 6) + dy * Math.sin(Math.PI / 6);
  const n = -dx * Math.sin(Math.PI / 6) + dy * Math.cos(Math.PI / 6);
  return Math.abs(n) < 14 && Math.abs(t) < 150 ? [200, 30, 40] : null;
});
const r1 = renderBordadoHDNucleo(diag, { ladoMayor: 400, anchoMm: 60 });
let dentro = 0, bien = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const p = y * W + x;
  if (r1.diag.tipo[p] !== 1) continue;
  const dx = x - 200, dy = y - 200;
  const t = dx * Math.cos(Math.PI / 6) + dy * Math.sin(Math.PI / 6);
  const n = -dx * Math.sin(Math.PI / 6) + dy * Math.cos(Math.PI / 6);
  if (Math.abs(t) > 120 || Math.abs(n) > 10) continue; // lejos de las puntas
  dentro++;
  if (difAng(r1.diag.angulo[p], Math.PI / 6 + Math.PI / 2) <= 20) bien++;
}
comprobar(`trazo recto: satín ⟂ al eje ±20° en ${((100 * bien) / dentro).toFixed(1)} % (≥95 %)`, dentro > 0 && bien / dentro >= 0.95);

const anillo = lienzo(W, H, (x, y) => {
  const r = Math.hypot(x - 200, y - 200);
  return r > 120 && r < 140 ? [20, 90, 160] : null;
});
const r2 = renderBordadoHDNucleo(anillo, { ladoMayor: 400, anchoMm: 60 });
dentro = 0; bien = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const p = y * W + x;
  if (r2.diag.tipo[p] !== 1) continue;
  dentro++;
  if (difAng(r2.diag.angulo[p], Math.atan2(y - 200, x - 200)) <= 20) bien++; // radial = ⟂ a la curva
}
comprobar(`anillo: satín gira con la curva (radial ±20°) en ${((100 * bien) / dentro).toFixed(1)} % (≥95 %)`, dentro > 0 && bien / dentro >= 0.95);

// 2. Tatami en zonas anchas, con periodicidad de hileras.
const ancho = lienzo(W, H, (x, y) => (x > 40 && x < 360 && y > 40 && y < 360 ? [30, 140, 60] : null));
const r3 = renderBordadoHDNucleo(ancho, { ladoMayor: 400, anchoMm: 40 });
let tat = 0, tot = 0;
for (let p = 0; p < W * H; p++) if (r3.diag.tipo[p]) { tot++; if (r3.diag.tipo[p] === 2) tat++; }
comprobar(`zona ancha va en tatami: ${((100 * tat) / tot).toFixed(1)} % (≥85 %)`, tat / tot >= 0.85);
// autocorrelación del brillo a lo largo de la normal de las hileras (45° → normal 135°)
const muestra: number[] = [];
for (let s = 0; s < 120; s++) {
  const x = Math.round(200 + s * Math.cos((3 * Math.PI) / 4) * 0.5 + s * 0.35);
  const y = Math.round(200 + s * Math.sin((3 * Math.PI) / 4) * 0.5 + s * 0.35);
  muestra.push(r3.imagen.data[(y * W + x) * 4 + 1]);
}
const lin: number[] = [];
for (let s = 0; s < 100; s++) lin.push(r3.imagen.data[((150 + s) * W + 200) * 4 + 1]); // vertical
const media = lin.reduce((a, b) => a + b, 0) / lin.length;
const ac = (lag: number) => {
  let n = 0, d = 0;
  for (let i = 0; i + lag < lin.length; i++) n += (lin[i] - media) * (lin[i + lag] - media);
  for (const v of lin) d += (v - media) ** 2;
  return n / (d || 1);
};
const paso = r3.diag.pxPorMm * 0.42 * Math.SQRT2; // hileras a 45° vistas en vertical
let mejor = -1;
for (let lag = 3; lag < 30; lag++) mejor = Math.max(mejor, ac(lag));
comprobar(`periodicidad del tatami: autocorrelación máx ${mejor.toFixed(2)} (≥0.4, paso≈${paso.toFixed(1)} px)`, mejor >= 0.4);
void muestra;

// 3. Alfa limpio fuera del logo (más allá del alcance de la sombra).
let sucios = 0;
const alc = r3.diag.alcanceSombraPx;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const fuera = x < 40 - alc || x > 360 + alc || y < 40 - alc || y > 360 + alc;
  if (fuera && r3.imagen.data[(y * W + x) * 4 + 3] !== 0) sucios++;
}
comprobar(`alfa = 0 fuera del logo + sombra (${alc.toFixed(1)} px): ${sucios} píxeles sucios`, sucios === 0);

// 4. Colores: cada píxel opaco es el hilo escalado (mismo matiz), sin colores inventados.
let fueraDeMatiz = 0, opacos = 0;
for (let p = 0; p < W * H; p++) {
  if (r1.diag.tipo[p] !== 1) continue;
  const i = p * 4, r = r1.imagen.data[i], g = r1.imagen.data[i + 1], b = r1.imagen.data[i + 2];
  opacos++;
  if (!(r >= g && r >= b)) fueraDeMatiz++; // hilo rojo: el rojo domina
}
comprobar(`tonos salen del hilo: ${fueraDeMatiz}/${opacos} fuera de matiz`, fueraDeMatiz / opacos < 0.01);

// 5. Determinismo.
const a = renderBordadoHDNucleo(diag, { ladoMayor: 400, anchoMm: 60 }).imagen.data;
const b = renderBordadoHDNucleo(diag, { ladoMayor: 400, anchoMm: 60 }).imagen.data;
let iguales = a.length === b.length;
for (let i = 0; iguales && i < a.length; i++) if (a[i] !== b[i]) iguales = false;
comprobar("determinista: mismo arte → mismos bytes", iguales);

// 6. Tiempo: 1000 px de lado mayor con varias regiones.
const mixto = lienzo(500, 400, (x, y) => {
  const r = Math.hypot(x - 250, y - 200);
  if (r < 60) return [230, 180, 40];
  if (r < 180) return [20, 60, 140];
  if (y > 380) return [200, 30, 40];
  return null;
});
const t0 = performance.now();
const r6 = renderBordadoHDNucleo(mixto, { ladoMayor: 1000, anchoMm: 90 });
const ms = performance.now() - t0;
comprobar(`1000 px en ${ms.toFixed(0)} ms (meta < 1500 ms) → ${r6.imagen.width}×${r6.imagen.height}`, ms < 1500);
comprobar("resolución tope 2048", renderBordadoHDNucleo(diag, { ladoMayor: 5000 }).imagen.width === 2048);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nmotor de bordado HD: todo ok");
process.exit(fallas ? 1 : 0);
