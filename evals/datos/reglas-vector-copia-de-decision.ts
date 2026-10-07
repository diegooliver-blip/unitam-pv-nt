/* I4 · LA COPIA DE DECISIÓN (filtro guiado), sintético.
 *
 * El experimento se midió y se APAGÓ (ver `copia-de-decision.ts`); este eval
 * fija lo que sí debe cumplir el instrumento para que la siguiente iteración
 * lo pueda reusar sin sorpresas:
 *   · el conmutador está apagado y, apagado, la copia ES la imagen (mismo objeto);
 *   · con marco limpio (ruido ≤ RUIDO_PARA_FILTRAR) tampoco filtra;
 *   · el guiado baja el ruido gaussiano σ 12 de una tinta plana a menos de la mitad;
 *   · conserva el filo: un escalón 40/220 sigue con salto ≥ 150 entre vecinos;
 *   · un trazo de 1 px de contraste alto (≥ 150) sobrevive con ≥ 60 % de su salto;
 *   · el alfa no se toca. */
import {
  AJUSTE_DE_LA_COPIA,
  FILTRO_EN_LA_COPIA_DE_DECISION,
  copiaDeDecision,
  filtroGuiado,
} from "@/lib/vector/copia-de-decision";

let fallas = 0;
const comprobar = (que: string, ok: boolean, detalle = "") => {
  if (!ok) fallas += 1;
  console.log(`${ok ? "  ok  " : " FALLA"} ${que}${detalle ? ` — ${detalle}` : ""}`);
};

/** Pseudoazar determinista. */
let s = 12345;
const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());

const W = 120;
const H = 80;
function lienzo(ruido: number) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const o = (y * W + x) * 4;
      let v = x < 60 ? 40 : 220;
      if (x === 90) v = 40; // trazo de 1 px oscuro sobre el claro
      const n = ruido ? gauss() * ruido : 0;
      data[o] = data[o + 1] = data[o + 2] = v + n;
      data[o + 3] = y === 0 && x === 0 ? 7 : 255;
    }
  return { data, width: W, height: H };
}
const sigma = (img: { data: Uint8ClampedArray }, x0: number, x1: number) => {
  let a = 0,
    b = 0,
    n = 0;
  for (let y = 10; y < H - 10; y += 1)
    for (let x = x0; x < x1; x += 1) {
      const v = img.data[(y * W + x) * 4]!;
      a += v;
      b += v * v;
      n += 1;
    }
  return Math.sqrt(b / n - (a / n) ** 2);
};
const fila = (img: { data: Uint8ClampedArray }, x: number) => {
  let a = 0;
  for (let y = 10; y < H - 10; y += 1) a += img.data[(y * W + x) * 4]!;
  return a / (H - 20);
};

comprobar(
  "el conmutador está apagado (I4 descartado en calibración)",
  FILTRO_EN_LA_COPIA_DE_DECISION === false,
);
const ruidosa = lienzo(12);
comprobar("apagado, la copia es la misma imagen", copiaDeDecision(ruidosa).imagen === ruidosa);
const limpia = lienzo(0);
comprobar(
  "encendido con marco limpio, no filtra",
  copiaDeDecision(limpia, { activo: true }).imagen === limpia,
);
const enc = copiaDeDecision(ruidosa, { activo: true, ruidoMinimo: -1 });
comprobar("encendido con ruido, filtra", enc.filtrada);
const g = filtroGuiado(ruidosa);
const s0 = sigma(ruidosa, 10, 50);
const s1 = sigma(g, 10, 50);
comprobar(
  "baja el ruido de la tinta plana a menos de la mitad",
  s1 < s0 / 2,
  `σ ${s0.toFixed(1)} → ${s1.toFixed(1)}`,
);
const salto = fila(g, 60) - fila(g, 59);
comprobar("conserva el filo del escalón", salto >= 150, `salto ${salto.toFixed(0)}`);
const trazo = (fila(g, 89) + fila(g, 91)) / 2 - fila(g, 90);
comprobar("el trazo de 1 px sobrevive", trazo >= 0.6 * 180, `contraste ${trazo.toFixed(0)} de 180`);
comprobar("el alfa no se toca", g.data[3] === 7 && g.data[7] === 255);
comprobar(
  "ajuste por omisión = constantes",
  AJUSTE_DE_LA_COPIA.activo === FILTRO_EN_LA_COPIA_DE_DECISION,
);

console.log(fallas ? `\n${fallas} falla(s)` : "\ntodo en verde");
process.exit(fallas ? 1 : 0);
