/* La compuerta de fidelidad mira la FORMA, no sólo el área.
 *
 *   npx tsx evals/datos/reglas-vector-fidelidad-forma.ts
 *
 * Por qué existe: Burger King con orillas en escalera y contraformas rotas sacó
 * 0.994 de parecido y 0.867 de IoU con 1 069 nodos, y la compuerta lo dejó en
 * «revisar» (se enseñaba). Aquí, con letras sintéticas con contraformas (B, O,
 * A, R dibujadas como trazos, sin tipografía ni marca de nadie), se fija:
 *  - el mismo dibujo, con la orilla suave del raster limpio → «fiel»;
 *  - el dibujo con los huecos rellenados → no «fiel» (descartado);
 *  - el dibujo en escalera (pixelado ×12 y ampliado) → no «fiel»;
 *  - un hueco inventado → no «fiel». */

import sharp from "sharp";
import { medirFidelidad, medirGeometria } from "@/lib/compuerta-fidelidad";

let fallos = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "OK   " : "FALLA"}  ${que}${detalle ? `  · ${detalle}` : ""}`);
  if (!ok) fallos += 1;
}

const W = 720;
const H = 240;
const AZUL = { r: 20, g: 40, b: 110 };
const ROJO = { r: 200, g: 30, b: 40 };
const paleta = [AZUL, ROJO];

/* Letras con contraformas. `huecos` decide si se trazan los subtrazos
 * interiores (evenodd); `extra` mete un hueco que el original no tiene. */
function letras(huecos: boolean, extra = false): string {
  const o = huecos ? " M150 80 a30 50 0 1 0 0.1 0 Z" : "";
  const b = huecos
    ? " M235 55 h35 a22 22 0 0 1 0 44 h-35 Z M235 125 h40 a25 25 0 0 1 0 50 h-40 Z"
    : "";
  const a = huecos ? " M420 110 l18 45 h-36 Z" : "";
  const r = huecos ? " M545 55 h35 a22 22 0 0 1 0 44 h-35 Z" : "";
  const inventado = extra ? " M529 150 h12 v12 h-12 Z" : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <path fill="rgb(20,40,110)" fill-rule="evenodd" d="M150 30 a80 100 0 1 0 0.1 0 Z${o}"/>
  <path fill="rgb(20,40,110)" fill-rule="evenodd" d="M215 30 h65 a45 45 0 0 1 20 85 a48 48 0 0 1 -15 95 h-70 Z${b}"/>
  <path fill="rgb(200,30,40)" fill-rule="evenodd" d="M420 30 l70 180 h-35 l-12 -30 h-46 l-12 30 h-35 Z${a}"/>
  <path fill="rgb(200,30,40)" fill-rule="evenodd" d="M525 30 h60 a45 45 0 0 1 10 88 l40 92 h-35 l-36 -88 h-19 v88 h-20 Z${r}${inventado}"/>
</svg>`;
}

async function raster(svg: string, desenfoque = 0) {
  let s = sharp(Buffer.from(svg)).resize(W, H, { fit: "fill" });
  if (desenfoque > 0) s = s.blur(desenfoque);
  const { data, info } = await s.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}

/** Pixelado ×k y ampliado con vecino: la escalera de un trazo sobre una tinta chica. */
async function escalera(svg: string, k: number) {
  const chico = await sharp(Buffer.from(svg))
    .resize(Math.round(W / k), Math.round(H / k), { fit: "fill" })
    .png()
    .toBuffer();
  const { data, info } = await sharp(chico)
    .resize(W, H, { fit: "fill", kernel: "nearest" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}

const original = await raster(letras(true), 0.8);
const bien = await raster(letras(true));
const sinHuecos = await raster(letras(false));
const conInventado = await raster(letras(true, true));
const escalonado = await escalera(letras(true), 12);

const geo = medirGeometria(original, original, paleta);
comprobar(
  "el original sintético trae sus contraformas (O 1, B 2, A 1, R 1 = 5)",
  geo.huecosOriginal === 5,
  `${geo.huecosOriginal}`,
);

const casos = [
  ["bien trazado (mismas letras, orilla nítida)", bien, "fiel"],
  ["contraformas rellenadas", sinHuecos, "no-fiel"],
  ["hueco inventado dentro de la R", conInventado, "no-fiel"],
  ["orillas en escalera (pixelado ×12)", escalonado, "no-fiel"],
] as const;
for (const [que, salida, espera] of casos) {
  const m = medirFidelidad({ original, salida, paleta });
  const g = m.geometria;
  const det = `${m.fidelidad.veredicto} · IoU ${m.fidelidad.iouPorColor?.toFixed(3)} · parecido ${m.fidelidad.perceptual?.toFixed(3)} · orilla ${g.orillaMedia?.toFixed(2)}/${g.orillaP95?.toFixed(1)} px (máx ${g.orillaMediaMax.toFixed(1)}/${g.orillaP95Max.toFixed(1)}) · huecos ${g.huecosOriginal}→${g.huecosVector}`;
  comprobar(
    `${que} → ${espera === "fiel" ? "«fiel»" : "«revisar» o «descartado»"}`,
    espera === "fiel" ? m.fidelidad.veredicto === "fiel" : m.fidelidad.veredicto !== "fiel",
    det,
  );
}
const r = medirFidelidad({ original, salida: sinHuecos, paleta });
comprobar(
  "perder todas las contraformas es «descartado», no «revisar»",
  r.fidelidad.veredicto === "descartado",
  r.fidelidad.motivo.slice(0, 120),
);

/* v11 · SIN LOGOTIPO NO HAY VECTOR. Un rectángulo liso que llena el recorte
 * (el SVG de 4 nodos de baja-48-bar-negro) coincide con un recorte liso; eso
 * no es fidelidad. Ni un vector vacío. */
const liso = await raster(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="rgb(20,40,110)"/></svg>`,
);
const rect = medirFidelidad({ original: liso, salida: liso, paleta: [AZUL] });
comprobar(
  "rectángulo liso que llena el recorte, contra un recorte liso → «descartado»",
  rect.fidelidad.veredicto === "descartado",
  rect.fidelidad.motivo.slice(0, 120),
);
const vacio = await raster(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"></svg>`,
);
const sinTinta = medirFidelidad({ original: vacio, salida: vacio, paleta: [AZUL] });
comprobar(
  "vector sin tinta → no «fiel»",
  sinTinta.fidelidad.veredicto !== "fiel",
  sinTinta.fidelidad.motivo.slice(0, 120),
);
comprobar(
  "las letras bien trazadas siguen «fiel» (no son un rectángulo trivial)",
  medirFidelidad({ original, salida: bien, paleta }).fidelidad.veredicto === "fiel",
);

console.log(fallos ? `\n${fallos} falla(s)` : "\nTodo en verde.");
process.exit(fallos ? 1 : 0);
