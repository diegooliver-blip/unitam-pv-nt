/* I4c · LA LETRA CLARA SOBRE TELA GRIS NO SE QUEMA.
 *
 * Caso real (calibración, bordado-tela-oscura 02, 03, 06, 10): símbolo de color
 * + renglón de letra blanca sobre tela gris. El renglón ocupa menos del 10 % de
 * la caja, así que el p90 de la caja es la tela; «niveles» (pre-analisis.ts)
 * subía la tela a blanco ×1.5–1.9 y la letra quedaba quemada contra ella:
 * `separarDelFondoRobusto` ya no la veía y la máscara se quedaba sólo con el
 * símbolo (IoU 0.40–0.52). Sintético:
 *   · S1 símbolo azul + renglón blanco sobre tela gris → el renglón queda en la
 *     máscara (≥ 15 % de la tinta, como en la verdad: ≈ 18 %);
 *   · K1 letra NEGRA sobre la misma tela y K2 logotipo oscuro sobre papel
 *     blanco: la imagen del pre-análisis sale idéntica con la regla apagada y
 *     encendida (la regla sólo toca la tinta MÁS CLARA que el soporte). */
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { separarDelFondoRobusto } from "@/lib/vector/contraformas";
import { TINTA_CLARA_SOBRE_EL_SOPORTE } from "@/lib/vector/pre-analisis";

let fallas = 0;
const comprobar = (que: string, ok: boolean, detalle = "") => {
  if (!ok) fallas += 1;
  console.log(`${ok ? "  ok  " : " FALLA"} ${que}${detalle ? ` — ${detalle}` : ""}`);
};

/** Ruido determinista (la foto no debe parecer arte digital plano). */
let semilla = 7;
const azar = () => {
  semilla = (semilla * 1103515245 + 12345) & 0x7fffffff;
  return semilla / 0x7fffffff;
};

function foto(tela: number, letra: [number, number, number], conSimbolo: boolean) {
  semilla = 7;
  const W = 900;
  const H = 700;
  const data = new Uint8ClampedArray(W * H * 4);
  for (let p = 0; p < W * H; p += 1) {
    const x = p % W;
    /* Luz un poco despareja de izquierda a derecha, como en la foto. */
    const v = tela * (0.92 + 0.12 * (x / W)) + (azar() - 0.5) * 10;
    data[p * 4] = v;
    data[p * 4 + 1] = v;
    data[p * 4 + 2] = v * 1.02;
    data[p * 4 + 3] = 255;
  }
  const pinta = (x0: number, y0: number, w: number, h: number, c: readonly number[]) => {
    for (let y = y0; y < y0 + h; y += 1)
      for (let x = x0; x < x0 + w; x += 1) {
        const o = (y * W + x) * 4;
        for (let k = 0; k < 3; k += 1) data[o + k] = c[k]! + (azar() - 0.5) * 8;
      }
  };
  if (conSimbolo)
    for (const [dx, dy] of [
      [0, 0],
      [60, 0],
      [0, 60],
      [60, 60],
    ] as const)
      pinta(390 + dx, 200 + dy, 55, 55, [30, 90, 210]);
  /* El renglón: 20 letras de 6 × 22 px, separadas 12 px. */
  for (let i = 0; i < 20; i += 1) pinta(330 + i * 12, 340, 6, 22, letra);
  return { data, width: W, height: H };
}

/** Parte de la máscara que NO es azul (el renglón), sobre la imagen del
 *  pre-análisis. */
function parteDelRenglon(img: { data: Uint8ClampedArray; width: number; height: number }) {
  const m = separarDelFondoRobusto(img).mascara;
  let tinta = 0;
  let renglon = 0;
  for (let p = 0; p < m.length; p += 1) {
    if (!m[p]) continue;
    tinta += 1;
    if (img.data[p * 4 + 2]! - img.data[p * 4]! < 40) renglon += 1;
  }
  return tinta ? renglon / tinta : 0;
}

function conRegla(activo: boolean, f: ReturnType<typeof foto>) {
  TINTA_CLARA_SOBRE_EL_SOPORTE.activo = activo;
  const loc = localizarYPreAnalizar(f, null, "sin-modelo");
  TINTA_CLARA_SOBRE_EL_SOPORTE.activo = true;
  return loc.preAnalisis;
}

{
  const f = foto(120, [235, 235, 235], true);
  const antes = conRegla(false, f);
  const despues = conRegla(true, f);
  const a = parteDelRenglon(antes.imagen);
  const d = parteDelRenglon(despues.imagen);
  comprobar(
    "S1 símbolo azul + renglón blanco sobre tela gris: el renglón queda en la máscara",
    d >= 0.15,
    `renglón ${(a * 100).toFixed(1)} % → ${(d * 100).toFixed(1)} % de la tinta (verdad ≈ 18 %); hecho: ${despues.hecho.map((h) => h.id).join(",")}`,
  );
}

const iguales = (x: Uint8ClampedArray, y: Uint8ClampedArray) =>
  x.length === y.length && x.every((v, i) => v === y[i]);
for (const [nombre, f] of [
  ["K1 letra negra sobre la misma tela", foto(120, [25, 25, 25], true)],
  ["K2 logotipo oscuro sobre papel blanco", foto(200, [20, 20, 60], true)],
] as const) {
  const a = conRegla(false, f).imagen;
  const b = conRegla(true, f).imagen;
  comprobar(`${nombre}: la regla no cambia ni un píxel`, iguales(a.data, b.data));
}

console.log(fallas ? `\n${fallas} falla(s)` : "\nVERDE, 0 fallas");
process.exit(fallas ? 1 : 0);
