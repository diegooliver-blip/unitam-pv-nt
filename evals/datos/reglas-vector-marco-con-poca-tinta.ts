/* v13 · POCA TINTA EN LA ORILLA NO SIEMBRA EL FONDO.
 *
 * Caso real (validación, foto 07 «SUPER COOL!»): la punta de la estrella toca
 * la orilla en 0.19 % del marco. Con `FRACCION_TINTA_EN_MARCO` = 0.5 % no se
 * ponía el marco postizo, la inundación se sembraba en ese negro y se comía el
 * contorno negro conectado (77 % del negro salía fondo). Aquí, sintético: un
 * contorno negro grueso sobre blanco con una punta que toca la orilla.
 *   · el negro se conserva (≥ 99 % es tinta) con 0.2 % y con 5 % de orilla;
 *   · el aviso «tinta-toca-el-marco» sale con 5 %, no con 0.2 %;
 *   · sin tinta en la orilla, la separación es la de siempre (sin aviso). */
import { separarDelFondoRobusto } from "@/lib/vector/contraformas";

let fallas = 0;
const comprobar = (que: string, ok: boolean, detalle = "") => {
  if (!ok) fallas += 1;
  console.log(`${ok ? "  ok  " : " FALLA"} ${que}${detalle ? ` — ${detalle}` : ""}`);
};

/** Blanco con un aro negro grueso (y un relleno amarillo adentro) y una
 *  punta negra horizontal que llega a la orilla izquierda con `alto` px. */
function lienzo(altoDeLaPunta: number) {
  const W = 400;
  const H = 300;
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  const negro = new Uint8Array(W * H);
  const pinta = (x: number, y: number, r: number, g: number, b: number) => {
    const o = (y * W + x) * 4;
    data[o] = r;
    data[o + 1] = g;
    data[o + 2] = b;
  };
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const d = Math.hypot(x - 220, y - 150);
      if (d < 90) pinta(x, y, 250, 230, 20);
      else if (d < 120) {
        pinta(x, y, 20, 20, 20);
        negro[y * W + x] = 1;
      }
    }
  const y0 = 150 - (altoDeLaPunta >> 1);
  for (let y = y0; y < y0 + altoDeLaPunta; y += 1)
    for (let x = 0; x < 110; x += 1) {
      pinta(x, y, 20, 20, 20);
      negro[y * W + x] = 1;
    }
  return { img: { data, width: W, height: H }, negro, marco: 2 * (W + H) - 4 };
}

for (const [nombre, punta, avisa] of [
  ["sin tinta en la orilla", 0, false],
  ["0.2 % de la orilla", 3, false],
  ["5 % de la orilla", 70, true],
] as const) {
  const { img, negro, marco } = lienzo(punta);
  const s = separarDelFondoRobusto(img);
  let total = 0;
  let tinta = 0;
  for (let i = 0; i < negro.length; i += 1)
    if (negro[i]) {
      total += 1;
      if (s.mascara[i]) tinta += 1;
    }
  const aviso = s.dudas.some((d) => d.id === "tinta-toca-el-marco");
  comprobar(
    `${nombre}: el negro se conserva`,
    tinta / total >= 0.99,
    `${((100 * tinta) / total).toFixed(1)} % del negro es tinta (orilla ${((100 * punta) / marco).toFixed(2)} %)`,
  );
  comprobar(`${nombre}: aviso «tinta-toca-el-marco» ${avisa ? "sí" : "no"}`, aviso === avisa);
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\ntodo en verde");
process.exit(fallas ? 1 : 0);
