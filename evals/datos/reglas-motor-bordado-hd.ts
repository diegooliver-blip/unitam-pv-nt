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
    if (difAng(r1.diag.angulo[p]!, Math.PI / 6 + Math.PI / 2) <= 20) bien++;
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
    if (difAng(r2.diag.angulo[p]!, Math.atan2(y - 200, x - 200)) <= 20) bien++; // radial = ⟂ a la curva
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
  muestra.push(r3.imagen.data[(y * W + x) * 4 + 1]!);
}
const lin: number[] = [];
for (let s = 0; s < 100; s++) lin.push(r3.imagen.data[((150 + s) * W + 200) * 4 + 1]!); // vertical
const media = lin.reduce((a, b) => a + b, 0) / lin.length;
const ac = (lag: number) => {
  let n = 0,
    d = 0;
  for (let i = 0; i + lag < lin.length; i++) n += (lin[i]! - media) * (lin[i + lag]! - media);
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
    r = r1.imagen.data[i]!,
    g = r1.imagen.data[i + 1]!,
    b = r1.imagen.data[i + 2]!;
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

// 12. Hueco chico ENCERRADO (interior de la A): tatami a 174°, no satín revuelto.
const conHueco = opaco(400, 400, (x, y) => {
  if (x < 10 || y < 10 || x > 390 || y > 390) return BL;
  const enA = x > 140 && x < 260 && y > 120 && y < 280; // «letra» blanca
  const hueco = x > 180 && x < 220 && y > 170 && y < 230 && y - 170 > Math.abs(x - 200) * 0.6;
  if (enA && !hueco) return BL;
  return AZ;
});
const r12 = renderBordadoHDNucleo(conHueco, { ladoMayor: 400, anchoMm: 90 });
let hTot = 0,
  hTat = 0;
for (let y = 190; y < 228; y++)
  for (let x = 186; x < 214; x++) {
    if (!(y - 170 > Math.abs(x - 200) * 0.6 + 4)) continue;
    const p = y * 400 + x;
    hTot++;
    if (r12.diag.tipo[p] === 2 && difAng(r12.diag.angulo[p]!, (174 * Math.PI) / 180) <= 6) hTat++;
  }
comprobar(
  `hueco encerrado en tatami a 174°: ${((100 * hTat) / Math.max(1, hTot)).toFixed(1)} % (≥95 %)`,
  hTot > 50 && hTat / hTot >= 0.95,
);

// 13. Satín ancho (swoosh que se ensancha): una sola puntada en todo el trazo
// y dirección coherente a ambos lados del eje (sin chevrones).
const RO: [number, number, number] = [200, 30, 40];
const anchoSwoosh = (x: number) => 6 + 30 * ((x - 40) / 520);
const ejeSwoosh = (x: number) => 150 - 60 * Math.sin(((x - 40) / 520) * Math.PI * 0.5);
const swoosh = lienzo(600, 300, (x, y) => {
  if (x < 40 || x > 560) return null;
  return Math.abs(y - ejeSwoosh(x)) < anchoSwoosh(x) ? RO : null;
});
const r13 = renderBordadoHDNucleo(swoosh, { ladoMayor: 600, anchoMm: 60 });
let sSat = 0,
  sTat = 0,
  pares = 0,
  paresOk = 0;
for (let p = 0; p < 600 * 300; p++)
  if (r13.diag.tipo[p] === 1) sSat++;
  else if (r13.diag.tipo[p] === 2) sTat++;
for (let x = 120; x < 520; x += 4) {
  const cy = Math.round(ejeSwoosh(x));
  const off = Math.round(anchoSwoosh(x) * 0.5);
  const a1 = r13.diag.angulo[(cy - off) * 600 + x]!,
    a2 = r13.diag.angulo[(cy + off) * 600 + x]!;
  pares++;
  if (difAng(a1, a2) <= 15) paresOk++;
}
comprobar(
  `satín ancho de una sola puntada: satín ${sSat} / tatami ${sTat} px (0 tatami)`,
  sSat > 0 && sTat === 0,
);
comprobar(
  `satín ancho sin chevrón: ambos lados del eje ±15° en ${((100 * paresOk) / pares).toFixed(1)} % (≥90 %)`,
  paresOk / pares >= 0.9,
);

// 14. Gotitas sueltas: puntos de 1–2 px separados del logo no se bordan.
const gotas = opaco(300, 300, (x, y) => {
  if ((x === 30 && y === 30) || (x >= 50 && x <= 51 && y === 40) || (x === 270 && y === 260))
    return AZ;
  return Math.hypot(x - 150, y - 150) < 80 ? AZ : BL;
});
const r14 = renderBordadoHDNucleo(gotas, { ladoMayor: 300, anchoMm: 60 });
let gotasVivas = 0;
for (let y = 0; y < 300; y++)
  for (let x = 0; x < 300; x++)
    if (Math.hypot(x - 150, y - 150) > 84 && r14.diag.tipo[y * 300 + x]! > 0) gotasVivas++;
comprobar(`gotitas sueltas fuera del logo: ${gotasVivas} px (0)`, gotasVivas === 0);

// 15. Halo oscuro del JPEG alrededor de una estrella: el anillo no queda como hilo.
const AZO: [number, number, number] = [28, 70, 127];
const centros: [number, number][] = [
  [80, 80],
  [200, 120],
  [120, 210],
];
const halo = opaco(300, 300, (x, y) => {
  if (x < 10 || y < 10 || x > 290 || y > 290) return BL;
  for (const [sx, sy] of centros) {
    const r = Math.hypot(x - sx, y - sy);
    if (r <= 4) return BL;
    if (r <= 6) return AZO;
  }
  return AZ;
});
const r15 = renderBordadoHDNucleo(halo, {
  ladoMayor: 300,
  anchoMm: 60,
  hilos: ["#1759a6", "#fafafa", "#1c467f"],
});
let anillo15 = 0;
for (const v of r15.diag.region) if (v === 3) anillo15++;
let estrellas15 = 0;
for (const [sx, sy] of centros) if (r15.diag.region[sy * 300 + sx] === 2) estrellas15++;
comprobar(
  `halo oscuro alrededor de estrellas: ${anillo15} px de hilo de halo (0), estrellas ${estrellas15}/3`,
  anillo15 === 0 && estrellas15 === 3,
);

// 16. Línea fina roja (punteada, 2 px) en arte opaco: conserva el rojo, no gris.
const punteada = opaco(400, 200, (x, y) => {
  const enRaya = x > 40 && x < 360 && x % 8 < 4;
  if (enRaya && y >= 40 && y <= 41) return [214, 60, 70];
  if (enRaya && (y === 39 || y === 42)) return [240, 190, 192]; // antialias
  return x > 100 && x < 300 && y > 100 && y < 180 ? RO : BL;
});
const r16 = renderBordadoHDNucleo(punteada, { ladoMayor: 400, anchoMm: 60 });
let pRoj = 0,
  pTot = 0;
for (let y = 36; y < 46; y++)
  for (let x = 40; x < 360; x++) {
    const p = y * 400 + x;
    if (!r16.diag.tipo[p]) continue;
    pTot++;
    const d = r16.imagen.data;
    const rr = d[p * 4]!,
      mx = Math.max(d[p * 4 + 1]!, d[p * 4 + 2]!);
    if (rr > 70 && rr - mx >= 0.45 * rr) pRoj++; // rojo saturado (no gris)
  }
comprobar(
  `línea punteada roja conserva su color: ${((100 * pRoj) / Math.max(1, pTot)).toFixed(1)} % rojo de ${pTot} px (≥90 %)`,
  pTot > 100 && pRoj / pTot >= 0.9,
);

// 17. Salida chica (160 px): los hilos y el relieve siguen notándose.
const contrasteLocal = (img: ImagenRGBA, tipo: Uint8Array) => {
  let suma = 0,
    n = 0;
  const { width: w, data } = img;
  for (let p = w + 1; p < tipo.length - w - 1; p++) {
    if (tipo[p] !== 2 || tipo[p + w] !== 2 || tipo[p - w] !== 2) continue;
    suma += Math.abs(data[(p + w) * 4 + 1]! - data[(p - w) * 4 + 1]!);
    n++;
  }
  return suma / Math.max(1, n);
};
const r17 = renderBordadoHDNucleo(ancho, { ladoMayor: 160, anchoMm: 40 });
const r17g = renderBordadoHDNucleo(ancho, { ladoMayor: 1000, anchoMm: 40 });
const cChico = contrasteLocal(r17.imagen, r17.diag.tipo),
  cGrande = contrasteLocal(r17g.imagen, r17g.diag.tipo);
let sombraChica = 0;
for (let i = 3; i < r17.imagen.data.length; i += 4)
  if (r17.imagen.data[i]! > 0 && !r17.diag.tipo[(i - 3) / 4]) sombraChica++;
comprobar(
  `a 160 px la puntada se nota: contraste local ${cChico.toFixed(1)} (≥18 y ≥ el de 1000 px, ${cGrande.toFixed(1)}); sombra ${sombraChica} px (>0)`,
  cChico >= 18 && cChico >= cGrande && sombraChica > 0,
);

// 18. fondo:"auto" con arte que YA trae alfa: el blanco que toca la orilla de
// un arte recortado al ras es diseño y se borda.
const alRas = lienzo(300, 200, (x) => {
  if (x < 60) return null; // transparente
  if (x > 220) return BL; // franja blanca del diseño pegada a la orilla derecha
  return AZ;
});
const r18 = renderBordadoHDNucleo(alRas, { ladoMayor: 300, anchoMm: 60 });
let blancoRas = 0,
  blancoRasTot = 0;
for (let y = 5; y < 195; y++)
  for (let x = 225; x < 298; x++) {
    blancoRasTot++;
    if (r18.diag.tipo[y * 300 + x]! > 0) blancoRas++;
  }
comprobar(
  `arte con alfa: blanco al ras de la orilla se borda ${((100 * blancoRas) / blancoRasTot).toFixed(1)} % (≥98 %)`,
  blancoRas / blancoRasTot >= 0.98,
);

// 19. MÁS BRILLO AL HILO (Diego, 2026-11-13: «se ve muy oscuro»): el color
// medio del hilo queda ≈ al del arte (≥ 97 % de su luminancia), las crestas
// más claras que el arte, y el hilo blanco no se quema (tope 0.97).
const Yl = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
const elipse = (col: [number, number, number]) =>
  lienzo(400, 300, (x, y) => {
    const dx = x - 230,
      dy = y - 140;
    return (dx * dx) / (140 * 140) + (dy * dy) / (90 * 90) < 1 ? col : null;
  });
for (const col of [
  [200, 30, 40],
  [20, 60, 160],
  [30, 140, 60],
  [240, 200, 30],
] as [number, number, number][])
  for (const lado of [160, 1000]) {
    const r = renderBordadoHDNucleo(elipse(col), { ladoMayor: lado, anchoMm: 80 });
    const d = r.imagen.data,
      ys: number[] = [];
    for (let p = 0; p < d.length / 4; p++)
      if (r.diag.tipo[p] && d[p * 4 + 3]! >= 250)
        ys.push(Yl(d[p * 4]!, d[p * 4 + 1]!, d[p * 4 + 2]!));
    ys.sort((a, b) => a - b);
    const media = ys.reduce((a, b) => a + b, 0) / ys.length / Yl(...col);
    const p90 = ys[Math.floor(ys.length * 0.9)]! / Yl(...col);
    comprobar(
      `hilo ${col.join(",")} a ${lado} px: luminancia media ${(100 * media).toFixed(1)} % del arte (≥97 %, ≤110 %), cresta ${(100 * p90).toFixed(0)} % (>105 %)`,
      media >= 0.97 && media <= 1.1 && p90 > 1.05,
    );
  }
{
  const r = renderBordadoHDNucleo(elipse([250, 250, 250]), { ladoMayor: 400, anchoMm: 80 });
  const d = r.imagen.data;
  let quemado = 0,
    n = 0;
  for (let p = 0; p < d.length / 4; p++)
    if (r.diag.tipo[p] && d[p * 4 + 3]! >= 250) {
      n++;
      if (d[p * 4]! >= 254 && d[p * 4 + 1]! >= 254 && d[p * 4 + 2]! >= 254) quemado++;
    }
  comprobar(
    `hilo blanco no se quema: ${((100 * quemado) / n).toFixed(1)} % a blanco puro (≤5 %)`,
    quemado / n <= 0.05,
  );
}

// 20. CENTRADO: la caja del render = la caja del arte (el HD se monta con
// object-contain sobre el arte de siempre) y el centro de la tinta del HD
// coincide con el del arte (±1 px). La sombra no cuenta como tinta.
for (const lado of [160, 400, 1000]) {
  const arte = elipse([20, 60, 160]);
  const r = renderBordadoHDNucleo(arte, { ladoMayor: lado, anchoMm: 80 });
  const { width: w, height: h, data: d } = r.imagen;
  const esc = w / arte.width;
  let ax = 0,
    ay = 0,
    an = 0,
    bx = 0,
    by = 0,
    bn = 0;
  for (let y = 0; y < arte.height; y++)
    for (let x = 0; x < arte.width; x++)
      if (arte.data[(y * arte.width + x) * 4 + 3]) {
        ax += x + 0.5;
        ay += y + 0.5;
        an++;
      }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (!r.diag.tipo[p]) continue;
      const a = d[p * 4 + 3]! / 255;
      bx += (x + 0.5) * a;
      by += (y + 0.5) * a;
      bn += a;
    }
  const dx = bx / bn - (ax / an) * esc,
    dy = by / bn - (ay / an) * esc;
  const mismaCaja = Math.abs(w / h - arte.width / arte.height) < 1 / Math.min(w, h) + 1e-9;
  comprobar(
    `a ${lado} px el HD queda centrado: caja ${w}×${h} (proporción del arte), centro de tinta corrido (${dx.toFixed(2)}, ${dy.toFixed(2)}) px (±1)`,
    mismaCaja && Math.abs(dx) <= 1 && Math.abs(dy) <= 1,
  );
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nmotor de bordado HD: todo ok");
process.exit(fallas ? 1 : 0);
