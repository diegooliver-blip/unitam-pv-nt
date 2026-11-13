/* Motor de bordado HD (Diego, 2026-11-13): métricas medibles.
 * Regla: src/lib/bordado/motor-hd/nucleo.ts. Artes sintéticos, sin logos del NT. */
import { renderBordadoHDNucleo, type ImagenRGBA } from "../../src/lib/bordado/motor-hd/nucleo";

let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas++;
}

function lienzo(
  w: number,
  h: number,
  pinta: (x: number, y: number) => [number, number, number] | null,
): ImagenRGBA {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = pinta(x, y);
      if (!c) continue;
      const i = (y * w + x) * 4;
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
    }
  return { width: w, height: h, data: d };
}
const difAng = (a: number, b: number) => {
  let d = Math.abs(a - b) % Math.PI;
  if (d > Math.PI / 2) d = Math.PI - d;
  return (d * 180) / Math.PI;
};

// 1. Satín perpendicular al eje: trazo diagonal angosto (30°) y anillo curvo.
const W = 400,
  H = 400;
const diag = lienzo(W, H, (x, y) => {
  const dx = x - 200,
    dy = y - 200;
  const t = dx * Math.cos(Math.PI / 6) + dy * Math.sin(Math.PI / 6);
  const n = -dx * Math.sin(Math.PI / 6) + dy * Math.cos(Math.PI / 6);
  return Math.abs(n) < 14 && Math.abs(t) < 150 ? [200, 30, 40] : null;
});
const r1 = renderBordadoHDNucleo(diag, { ladoMayor: 400, anchoMm: 60 });
let dentro = 0,
  bien = 0;
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const p = y * W + x;
    if (r1.diag.tipo[p] !== 1) continue;
    const dx = x - 200,
      dy = y - 200;
    const t = dx * Math.cos(Math.PI / 6) + dy * Math.sin(Math.PI / 6);
    const n = -dx * Math.sin(Math.PI / 6) + dy * Math.cos(Math.PI / 6);
    if (Math.abs(t) > 120 || Math.abs(n) > 10) continue; // lejos de las puntas
    dentro++;
    if (difAng(r1.diag.angulo[p], Math.PI / 6 + Math.PI / 2) <= 20) bien++;
  }
comprobar(
  `trazo recto: satín ⟂ al eje ±20° en ${((100 * bien) / dentro).toFixed(1)} % (≥95 %)`,
  dentro > 0 && bien / dentro >= 0.95,
);

const anillo = lienzo(W, H, (x, y) => {
  const r = Math.hypot(x - 200, y - 200);
  return r > 120 && r < 140 ? [20, 90, 160] : null;
});
const r2 = renderBordadoHDNucleo(anillo, { ladoMayor: 400, anchoMm: 60 });
dentro = 0;
bien = 0;
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const p = y * W + x;
    if (r2.diag.tipo[p] !== 1) continue;
    dentro++;
    if (difAng(r2.diag.angulo[p], Math.atan2(y - 200, x - 200)) <= 20) bien++; // radial = ⟂ a la curva
  }
comprobar(
  `anillo: satín gira con la curva (radial ±20°) en ${((100 * bien) / dentro).toFixed(1)} % (≥95 %)`,
  dentro > 0 && bien / dentro >= 0.95,
);

// 2. Tatami en zonas anchas, con periodicidad de hileras.
const ancho = lienzo(W, H, (x, y) =>
  x > 40 && x < 360 && y > 40 && y < 360 ? [30, 140, 60] : null,
);
const r3 = renderBordadoHDNucleo(ancho, { ladoMayor: 400, anchoMm: 40 });
let tat = 0,
  tot = 0;
for (let p = 0; p < W * H; p++)
  if (r3.diag.tipo[p]) {
    tot++;
    if (r3.diag.tipo[p] === 2) tat++;
  }
comprobar(
  `zona ancha va en tatami: ${((100 * tat) / tot).toFixed(1)} % (≥85 %)`,
  tat / tot >= 0.85,
);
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
  let n = 0,
    d = 0;
  for (let i = 0; i + lag < lin.length; i++) n += (lin[i] - media) * (lin[i + lag] - media);
  for (const v of lin) d += (v - media) ** 2;
  return n / (d || 1);
};
const paso = r3.diag.pxPorMm * 0.42 * Math.SQRT2; // hileras a 45° vistas en vertical
let mejor = -1;
for (let lag = 3; lag < 30; lag++) mejor = Math.max(mejor, ac(lag));
comprobar(
  `periodicidad del tatami: autocorrelación máx ${mejor.toFixed(2)} (≥0.4, paso≈${paso.toFixed(1)} px)`,
  mejor >= 0.4,
);
void muestra;

// 3. Alfa limpio fuera del logo (más allá del alcance de la sombra).
let sucios = 0;
const alc = r3.diag.alcanceSombraPx;
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const fuera = x < 40 - alc || x > 360 + alc || y < 40 - alc || y > 360 + alc;
    if (fuera && r3.imagen.data[(y * W + x) * 4 + 3] !== 0) sucios++;
  }
comprobar(
  `alfa = 0 fuera del logo + sombra (${alc.toFixed(1)} px): ${sucios} píxeles sucios`,
  sucios === 0,
);

// 4. Colores: cada píxel opaco es el hilo escalado (mismo matiz), sin colores inventados.
let fueraDeMatiz = 0,
  opacos = 0;
for (let p = 0; p < W * H; p++) {
  if (r1.diag.tipo[p] !== 1) continue;
  const i = p * 4,
    r = r1.imagen.data[i],
    g = r1.imagen.data[i + 1],
    b = r1.imagen.data[i + 2];
  opacos++;
  if (!(r >= g && r >= b)) fueraDeMatiz++; // hilo rojo: el rojo domina
}
comprobar(
  `tonos salen del hilo: ${fueraDeMatiz}/${opacos} fuera de matiz`,
  fueraDeMatiz / opacos < 0.01,
);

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
// Mejor de 3 (la 1.ª corrida paga el JIT). El tiempo real en navegador lo mide
// evals/motor-bordado-hd/lab.ts con el worker compilado por Vite.
let ms = Infinity;
let r6 = renderBordadoHDNucleo(mixto, { ladoMayor: 1000, anchoMm: 90 });
for (let i = 0; i < 3; i++) {
  const t0 = performance.now();
  r6 = renderBordadoHDNucleo(mixto, { ladoMayor: 1000, anchoMm: 90 });
  ms = Math.min(ms, performance.now() - t0);
}
comprobar(
  `1000 px en ${ms.toFixed(0)} ms (meta < 1500 ms) → ${r6.imagen.width}×${r6.imagen.height}`,
  ms < 1500,
);
comprobar(
  "resolución tope 2048",
  renderBordadoHDNucleo(diag, { ladoMayor: 5000 }).imagen.width === 2048,
);

// 7. Blanco interior: arte opaco sobre fondo blanco (JPEG típico). El blanco
// conectado a la orilla es tela; el blanco DENTRO del disco es hilo.
const opaco = (
  w: number,
  h: number,
  pinta: (x: number, y: number) => [number, number, number],
): ImagenRGBA => lienzo(w, h, (x, y) => pinta(x, y));
const BL: [number, number, number] = [250, 250, 250];
const AZ: [number, number, number] = [23, 89, 166];
const disco = opaco(400, 400, (x, y) => {
  const r = Math.hypot(x - 200, y - 200);
  if (r >= 170) return BL;
  if (Math.abs(y - 200) < 22 && Math.abs(x - 200) < 110) return BL; // «letras» blancas
  return AZ;
});
const r7 = renderBordadoHDNucleo(disco, { ladoMayor: 400, anchoMm: 90 });
let blancoBordado = 0,
  blancoTotal = 0,
  fondoSucio = 0;
for (let y = 0; y < 400; y++)
  for (let x = 0; x < 400; x++) {
    const p = y * 400 + x;
    if (Math.abs(y - 200) < 18 && Math.abs(x - 200) < 105) {
      blancoTotal++;
      if (r7.diag.tipo[p]! > 0 && r7.imagen.data[p * 4]! > 120) blancoBordado++;
    }
    if (Math.hypot(x - 200, y - 200) > 175 && r7.diag.tipo[p]! > 0) fondoSucio++;
  }
comprobar(
  `blanco interior se borda: ${((100 * blancoBordado) / blancoTotal).toFixed(1)} % (≥98 %); fondo claro conectado bordado: ${fondoSucio} px (0)`,
  blancoBordado / blancoTotal >= 0.98 && fondoSucio === 0,
);

// 8. El blanco brilla con sombras de hilo: hay valles más oscuros dentro del blanco.
let minB = 255,
  maxB = 0;
for (let x = 120; x < 280; x++) {
  const v = r7.imagen.data[(200 * 400 + x) * 4]!;
  minB = Math.min(minB, v);
  maxB = Math.max(maxB, v);
}
comprobar(
  `hilo blanco con relieve: valle ${minB} / cresta ${maxB} (contraste ≥ 40)`,
  maxB - minB >= 40,
);

// 9. Estrellas pequeñas (radio 3 px) dentro de un fondo azul: no se borran.
const estrellas: [number, number][] = [];
for (let i = 0; i < 12; i++) estrellas.push([60 + ((i * 97) % 280), 60 + ((i * 53) % 280)]);
const cielo = opaco(400, 400, (x, y) => {
  if (x < 20 || y < 20 || x > 380 || y > 380) return BL;
  for (const [sx, sy] of estrellas) if (Math.hypot(x - sx, y - sy) <= 3.2) return BL;
  return AZ;
});
const r9 = renderBordadoHDNucleo(cielo, { ladoMayor: 400, anchoMm: 90 });
let vivas = 0;
for (const [sx, sy] of estrellas) {
  const p = sy * 400 + sx;
  if (r9.diag.tipo[p]! > 0 && r9.imagen.data[p * 4]! > 120) vivas++;
}
comprobar(`estrellas pequeñas bordadas: ${vivas}/${estrellas.length}`, vivas === estrellas.length);
// …y el fondo que las rodea no se vuelve satín revuelto («gusanos»).
let satAz = 0,
  totAz = 0;
for (let y = 40; y < 360; y++)
  for (let x = 40; x < 360; x++) {
    const p = y * 400 + x;
    if (estrellas.some(([sx, sy]) => Math.hypot(x - sx, y - sy) < 8)) continue;
    totAz++;
    if (r9.diag.tipo[p] === 1) satAz++;
  }
comprobar(
  `fondo con estrellas en tatami: satín ${((100 * satAz) / totAz).toFixed(1)} % (≤2 %)`,
  satAz / totAz <= 0.02,
);

// 10. Texto sobre fondo ancho: barras blancas («letras») sobre azul ancho; el azul
// entre letras no es satín incoherente, y el tatami va a ~174° (medido en PB534).
const texto = opaco(600, 300, (x, y) => {
  if (x < 10 || y < 10 || x > 590 || y > 290) return BL;
  if (y > 110 && y < 190 && x > 80 && x < 520 && (x - 80) % 60 < 22) return BL;
  return AZ;
});
const r10 = renderBordadoHDNucleo(texto, { ladoMayor: 600, anchoMm: 120 });
let revuelto = 0,
  satinAzul = 0,
  tatAzul = 0,
  angOk = 0;
for (let y = 12; y < 288; y++)
  for (let x = 12; x < 588; x++) {
    const p = y * 600 + x;
    const azul = r10.imagen.data[p * 4 + 2]! > r10.imagen.data[p * 4]! + 40;
    if (!azul) continue;
    if (r10.diag.tipo[p] === 1) {
      satinAzul++;
      if (r10.diag.coherencia[p]! < 0.5) revuelto++;
    } else if (r10.diag.tipo[p] === 2) {
      tatAzul++;
      if (difAng(r10.diag.angulo[p]!, (174 * Math.PI) / 180) <= 4) angOk++;
    }
  }
comprobar(
  `texto sobre fondo ancho: satín revuelto ${revuelto} px de ${satinAzul + tatAzul} (≤0.5 %)`,
  revuelto / (satinAzul + tatAzul) <= 0.005,
);
comprobar(
  `tatami a 174° ±4° (PB534): ${((100 * angOk) / tatAzul).toFixed(1)} % (≥95 %)`,
  angOk / tatAzul >= 0.95,
);

// 11. Arte ya recortado (alfa): un contorno blanco pegado a lo transparente NO es fondo.
const conContorno = lienzo(300, 300, (x, y) => {
  const r = Math.hypot(x - 150, y - 150);
  if (r < 100) return AZ;
  if (r < 112) return BL;
  return null;
});
const r11 = renderBordadoHDNucleo(conContorno, { ladoMayor: 300, anchoMm: 60 });
let contorno = 0,
  contornoTot = 0;
for (let y = 0; y < 300; y++)
  for (let x = 0; x < 300; x++) {
    const r = Math.hypot(x - 150, y - 150);
    if (r > 102 && r < 110) {
      contornoTot++;
      if (r11.diag.tipo[y * 300 + x]! > 0) contorno++;
    }
  }
comprobar(
  `contorno blanco de arte con alfa se borda: ${((100 * contorno) / contornoTot).toFixed(1)} % (≥98 %)`,
  contorno / contornoTot >= 0.98,
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nmotor de bordado HD: todo ok");
process.exit(fallas ? 1 : 0);
