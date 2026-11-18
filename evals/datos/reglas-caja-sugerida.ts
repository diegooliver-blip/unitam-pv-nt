/* LA CAJA SUGERIDA DE «MARCA TU LOGOTIPO» · caso real FIRESA del 2026-11-16
 * (C36): la sugerencia encerraba sólo «FIRESA / SISTEMAS CONTRA INCENDIO» y
 * dejaba fuera el escudo con la flama (la mitad de arriba). Regla:
 * `cajaSugeridaDe` (src/lib/vector/caja-sugerida.ts).
 *   1. FIRESA (con la red si existe el .onnx, si no, sin red): la caja sugerida
 *      cubre ≥ 95 % de la silueta de tinta, escudo incluido.
 *   2. Sin basura lejana: una mancha lejos del logotipo no entra en la caja.
 *   3. Fondo que no es liso: la caja no cambia.
 *
 *   npx tsx evals/datos/reglas-caja-sugerida.ts */
import { existsSync } from "node:fs";
import sharp from "sharp";
import {
  CONTRATO_DEL_DETECTOR,
  detectarLogotipos,
  type Deteccion,
  type SalidaCruda,
} from "@/lib/vector/detector-logotipo";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { cajaALaTintaVecina, cajaSugeridaDe } from "@/lib/vector/caja-sugerida";
import type { Caja, ImagenRgba } from "@/lib/vector/pre-analisis";

let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas++;
}

const RUTA = "evals/logos-de-prueba/escudo-flama-rociador.jpeg";
const MODELO = "public/modelos/detector-logotipo.onnx";
const LADO_MAXIMO = 2400;

const m = await sharp(RUTA).metadata();
const esc = Math.min(1, LADO_MAXIMO / Math.max(m.width!, m.height!));
const { data, info } = await sharp(RUTA)
  .resize(Math.round(m.width! * esc))
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const foto: ImagenRgba = {
  width: info.width,
  height: info.height,
  data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
};

/** Parte de la tinta (lejos del blanco) que cae dentro de la caja. */
function cobertura(img: ImagenRgba, c: Caja): number {
  let total = 0;
  let dentro = 0;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      if (Math.min(img.data[i]!, img.data[i + 1]!, img.data[i + 2]!) > 195) continue;
      total++;
      if (x >= c.x && x < c.x + c.ancho && y >= c.y && y < c.y + c.alto) dentro++;
    }
  return total ? dentro / total : 0;
}

let dets: Deteccion[] | null = null;
if (existsSync(MODELO)) {
  const ort = await import("onnxruntime-node");
  const sesion = await ort.InferenceSession.create(MODELO);
  const nombre = CONTRATO_DEL_DETECTOR.entrada ?? sesion.inputNames[0]!;
  dets = await detectarLogotipos(
    foto,
    async (e, f) =>
      (await sesion.run({
        [nombre]: new ort.Tensor("float32", e, f as number[]),
      })) as unknown as SalidaCruda,
  );
} else console.log("  AVISO  sin modelo: FIRESA se corre sin red");

for (const [ruta, d] of [
  ["con la red", dets],
  ["sin red", null],
] as const) {
  if (ruta === "con la red" && !d) continue;
  const loc = localizarYPreAnalizar(foto, d, d ? null : "sin-modelo");
  const antes = loc.preAnalisis.diagnostico.logo.caja;
  const despues = cajaSugeridaDe(loc.preAnalisis);
  const cA = antes ? cobertura(foto, antes) : 0;
  const cD = despues ? cobertura(foto, despues) : 0;
  console.log(
    `  ${ruta}: caja del pre-análisis ${JSON.stringify(antes)} cubre ${(cA * 100).toFixed(1)} %; sugerida ${JSON.stringify(despues)} cubre ${(cD * 100).toFixed(1)} %`,
  );
  comprobar(`FIRESA ${ruta}: la caja sugerida cubre ≥ 95 % de la tinta`, cD >= 0.95);
  if (despues)
    comprobar(
      `FIRESA ${ruta}: la caja sugerida no es la foto entera`,
      despues.ancho * despues.alto < 0.95 * foto.width * foto.height,
    );
}

/* 2 y 3: sintéticos. */
function lienzo(w: number, h: number, fondo: (x: number, y: number) => number): ImagenRgba {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = fondo(x, y);
      d.set([v, v, v, 255], (y * w + x) * 4);
    }
  return { data: d, width: w, height: h };
}
function rect(img: ImagenRgba, x0: number, y0: number, x1: number, y1: number) {
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) img.data.set([20, 20, 20, 255], (y * img.width + x) * 4);
}
const sint = lienzo(1000, 800, () => 250);
rect(sint, 300, 100, 600, 300); // emblema
rect(sint, 280, 320, 620, 380); // texto, a 20 px del emblema
rect(sint, 940, 740, 960, 760); // basura lejana
const s = cajaALaTintaVecina(sint, { x: 280, y: 320, ancho: 340, alto: 60 });
comprobar(
  `sintético: junta emblema y texto (${JSON.stringify(s)})`,
  s.y <= 100 && s.y + s.alto >= 380 && s.x <= 280 && s.x + s.ancho >= 620,
);
comprobar("sintético: la mancha lejana queda fuera", s.x + s.ancho < 940 && s.y + s.alto < 740);
const rayado = lienzo(1000, 800, (x) => (x % 20 < 10 ? 40 : 230));
const c0 = { x: 280, y: 320, ancho: 340, alto: 60 };
comprobar(
  "fondo no liso: la caja no cambia",
  JSON.stringify(cajaALaTintaVecina(rayado, c0)) === JSON.stringify(c0),
);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden");
process.exit(fallas ? 1 : 0);
