import { mapasDelBordado } from "../../src/lib/probador-telas/mapas";
import { faseDelSatin } from "../../src/lib/probador-telas/render/preparar";
// Caso trivial: barra vertical de 4 mm. Hilos horizontales, valles horizontales.
const W = 200;
const H = 400;
const rgba = new Uint8ClampedArray(W * H * 4);
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const barra = x >= 80 && x < 120 && y >= 50 && y < 350;
    rgba[i] = barra ? 20 : 255;
    rgba[i + 1] = barra ? 30 : 255;
    rgba[i + 2] = barra ? 80 : 255;
    rgba[i + 3] = 255;
  }
const m = mapasDelBordado({ ancho: W, alto: H, rgba }, { anchoCm: 2, altoCm: 4 });
const sx = m.ancho / W;
const at = (x: number, y: number) => Math.round(y * sx) * m.ancho + Math.round(x * sx);
const c = at(100, 200);
console.log(
  "mapa",
  m.ancho,
  m.alto,
  "tipo",
  m.tipo[c],
  "angulo°",
  ((m.angulo[c] ?? 0) * 180) / Math.PI,
);
for (const x of [84, 92, 100, 108, 116])
  console.log(
    " x",
    x,
    "ang°",
    (((m.angulo[at(x, 200)] ?? 0) * 180) / Math.PI).toFixed(1),
    "tipo",
    m.tipo[at(x, 200)],
  );
const porPx = (m.cmPorPx * 10) / 0.22;
const f = faseDelSatin(m.tipo, m.region, m.angulo, m.ancho, m.alto, porPx, 1);
console.log(
  "dφ/dx",
  (f.fase[c + 1]! - f.fase[c]!).toFixed(3),
  "dφ/dy",
  (f.fase[c + m.ancho]! - f.fase[c]!).toFixed(3),
  "esperado",
  porPx.toFixed(3),
);
for (const y of [100, 200, 300])
  console.log(
    "y",
    y,
    "φ a lo ancho",
    [84, 92, 100, 108, 116].map((x) => f.fase[at(x, y)]!.toFixed(1)).join(" "),
  );
for (const x of [113, 115, 116, 117, 118, 119]) {
  const i = 100 * m.ancho + x;
  console.log(
    x,
    "t",
    m.tipo[i],
    "r",
    m.region[i],
    "a",
    m.angulo[i]?.toFixed(3),
    "tx",
    f.tx[i]?.toFixed(2),
    "φ",
    f.fase[i]?.toFixed(1),
  );
}
const regs = new Map<number, number>();
const angs = new Map<string, number>();
for (let i = 0; i < m.ancho * m.alto; i++)
  if (m.tipo[i]) {
    regs.set(m.region[i]!, (regs.get(m.region[i]!) ?? 0) + 1);
    const k = (((m.angulo[i] ?? 0) * 180) / Math.PI).toFixed(0) + "/t" + m.tipo[i];
    angs.set(k, (angs.get(k) ?? 0) + 1);
  }
console.log(
  "regiones",
  [...regs.entries()].slice(0, 10),
  "ángulos",
  [...angs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
);
console.log(
  "x=100 por y",
  [40, 60, 100, 150, 200, 250, 300, 340]
    .map(
      (y) =>
        `${y}:${m.tipo[at(100, y)]}/${(((m.angulo[at(100, y)] ?? 0) * 180) / Math.PI).toFixed(0)}/φ${f.fase[at(100, y)]!.toFixed(1)}`,
    )
    .join(" "),
);
