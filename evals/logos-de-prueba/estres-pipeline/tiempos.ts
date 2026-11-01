/* Diagnóstico: dónde se va el tiempo del pipeline según el tamaño de la foto.
 *   npx tsx evals/logos-de-prueba/estres-pipeline/tiempos.ts */
import sharp from "sharp";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararDesdeLaLocalizacion } from "@/lib/vector/pipeline-logotipo";
import { prepararTrazador } from "@/lib/vector/compilar";

await prepararTrazador();
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="240"><circle cx="120" cy="120" r="120" fill="#C8102E"/><text x="260" y="150" font-family="Arial" font-size="96" font-weight="bold">UNIT</text></svg>`;
const logo = await sharp(Buffer.from(svg)).resize(600, 240).png().toBuffer();
/* Desglose de «quitar-fondo» sobre la foto de 1200 × 900. */
{
  const { separarDelFondoRobusto, sinEmpaqueEnElMarco } = await import("@/lib/vector/contraformas");
  const { sinRayaDeLaOrilla, sinReflejo } = await import("@/lib/vector/sin-reflejo");
  const { sinHalo } = await import("@/lib/vector/compilar");
  const b = await sharp({
    create: {
      width: 1200,
      height: 900,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite([{ input: logo, left: 120, top: 140 }])
    .raw()
    .toBuffer({ resolveWithObject: true });
  const img = { data: new Uint8ClampedArray(b.data), width: 1200, height: 900 };
  let t = performance.now();
  const s = separarDelFondoRobusto(img);
  console.log("separar", (performance.now() - t).toFixed(0), s.metodo);
  t = performance.now();
  const h = sinHalo(img, s.mascara);
  console.log("sinHalo", (performance.now() - t).toFixed(0));
  t = performance.now();
  const r = sinRayaDeLaOrilla(1200, 900, h).mascara;
  console.log("sinRaya", (performance.now() - t).toFixed(0));
  t = performance.now();
  const e = sinEmpaqueEnElMarco(img, r);
  console.log("sinEmpaque", (performance.now() - t).toFixed(0));
  t = performance.now();
  sinReflejo(img, e);
  console.log("sinReflejo", (performance.now() - t).toFixed(0));
}

for (const [W, H] of [
  [1200, 900],
  [2400, 1800],
] as const) {
  const b = await sharp({
    create: { width: W, height: H, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
  })
    .composite([{ input: logo, left: 120, top: 140 }])
    .raw()
    .toBuffer({ resolveWithObject: true });
  const foto = { data: new Uint8ClampedArray(b.data), width: W, height: H };
  let t = performance.now();
  const loc = localizarYPreAnalizar(foto, null, "sin-modelo");
  console.log(
    W,
    "localizar",
    (performance.now() - t).toFixed(0),
    "ms · recorte",
    loc.preAnalisis.imagen.width,
    loc.preAnalisis.imagen.height,
  );
  t = performance.now();
  const r = prepararDesdeLaLocalizacion(loc);
  console.log(
    "  pipeline",
    (performance.now() - t).toFixed(0),
    "ms ·",
    r.etapas.map((e) => `${e.id}:${e.ms.toFixed(0)}`).join(" "),
  );
}
