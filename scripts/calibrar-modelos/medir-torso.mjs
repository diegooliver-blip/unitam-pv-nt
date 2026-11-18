/* MIDE EL TORSO DE CADA FOTO DE FRENTE · escribe src/lib/torso-medido.generado.ts
 *
 * Para qué: el bordado se pinta a escala de la foto (%/cm). La polo de
 * referencia (PLCSTPCJ6310C) mide 59.3 % del ancho bajo las axilas y con eso
 * se fijó `PCT_POR_CM_FRENTE`. Las familias sin medir se pintaban con el
 * encuadre de su posición, que es un TOPE de espacio y no una escala: el pecho
 * izquierdo de camisa ejecutiva, bata o filipina salía 28–35 % chico (Diego,
 * 2026-11-16: «en la camisa se ve más chico el logotipo»).
 *
 * Cómo mide (sharp, sin ojo humano):
 *  - Fondo = transparente o casi blanco (> 245 en los tres canales).
 *  - Manga corta: filas 46–54 % de la foto; sólo cuenta si la fila es UN solo
 *    bloque (no hay brazos al lado) y mide < 70 % del ancho.
 *  - Manga larga: filas 66–76 %; los brazos cuelgan junto al cuerpo, así que
 *    la fila trae 3 bloques (brazo, torso, brazo) y se toma el del centro.
 *  - Huecos menores a 2 % del ancho se unen (la tapeta, una costura clara).
 *  - Se queda la mediana de las filas válidas (al menos 2) y sólo si cae en
 *    42–66 %: fuera de eso la silueta no se leyó (prenda blanca sobre blanco,
 *    foto de corte raro) y la foto queda SIN medida.
 *
 * Uso: node scripts/calibrar-modelos/medir-torso.mjs */
import { readdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const DIR = "public/prendas";
const MIN = 42;
const MAX = 66;

function bloques(data, W, y) {
  const fondo = (x) => {
    const i = (y * W + x) * 4;
    return data[i + 3] < 20 || (data[i] > 245 && data[i + 1] > 245 && data[i + 2] > 245);
  };
  const runs = [];
  let s = -1;
  for (let x = 0; x < W; x++) {
    const f = fondo(x);
    if (!f && s < 0) s = x;
    if ((f || x === W - 1) && s >= 0) {
      runs.push([s, x]);
      s = -1;
    }
  }
  const m = [];
  for (const r of runs) {
    if (m.length && r[0] - m[m.length - 1][1] < W * 0.02) m[m.length - 1][1] = r[1];
    else m.push([...r]);
  }
  return m;
}

const mediana = (xs) => {
  const v = xs.filter((x) => x != null).sort((a, b) => a - b);
  return v.length >= 2 ? v[Math.floor(v.length / 2)] : null;
};

const fotos = readdirSync(DIR)
  .filter((f) => f.endsWith("-frente.webp"))
  .sort();
const medidas = {};
for (const f of fotos) {
  const sku = f.replace("-frente.webp", "");
  const { data, info } = await sharp(`${DIR}/${f}`)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const centro = (pct, conBrazos) => {
    const m = bloques(data, W, Math.round((H * pct) / 100));
    const c = m.find(([a, b]) => a <= W / 2 && b >= W / 2);
    if (!c) return null;
    if (conBrazos ? m.length < 3 : m.length !== 1) return null;
    const v = ((c[1] - c[0]) / W) * 100;
    return conBrazos || v < 70 ? v : null;
  };
  const sinBrazos = mediana([46, 48, 50, 52, 54].map((p) => centro(p, false)));
  const conBrazos = mediana([66, 68, 70, 72, 74, 76].map((p) => centro(p, true)));
  const v = conBrazos ?? sinBrazos;
  if (v != null && v >= MIN && v <= MAX) medidas[sku] = Math.round(v * 10) / 10;
}

const lineas = Object.entries(medidas).map(([k, v]) => `  ${JSON.stringify(k)}: ${v},`);
writeFileSync(
  "src/lib/torso-medido.generado.ts",
  `/* ARCHIVO GENERADO — no lo edites a mano. Lo escribe scripts/calibrar-modelos/medir-torso.mjs.
 * Ancho del torso en la foto de frente, en % del ancho de la foto (la polo de
 * referencia PLCSTPCJ6310C mide 59.3). ${Object.keys(medidas).length} de ${fotos.length} fotos medidas; las
 * demás no se leyeron con limpieza y usan la mediana de su familia. */
export const TORSO_MEDIDO_PCT: Readonly<Record<string, number>> = {
${lineas.join("\n")}
};
`,
);
console.log(`${Object.keys(medidas).length} de ${fotos.length} fotos medidas`);
