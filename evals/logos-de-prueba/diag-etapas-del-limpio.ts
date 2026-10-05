/* Diagnóstico: la máscara del limpio etapa por etapa (separar → sinHalo →
 * sinRayaDeLaOrilla) sobre una foto de validación, para ver en cuál se
 * pierde tinta. Uso: DIAG_FOTO=07 npx tsx evals/logos-de-prueba/diag-etapas-del-limpio.ts
 * Sale en .../entrenamiento-herramienta-logo/salida/etapas-NN.png (no se sube). */
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { separarDelFondoRobusto } from "@/lib/vector/contraformas";
import { sinHalo } from "@/lib/vector/compilar";
import { sinRayaDeLaOrilla } from "@/lib/vector/sin-reflejo";

const AQUI = dirname(fileURLToPath(import.meta.url));
const BASE = join(AQUI, "entrenamiento-herramienta-logo");
const id = process.env.DIAG_FOTO ?? "07";
const { data, info } = await sharp(join(BASE, "fotos", `${id}.jpeg`))
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const img = { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
const sep = separarDelFondoRobusto(img);
const halo = sinHalo(img, sep.mascara);
const raya = sinRayaDeLaOrilla(img.width, img.height, halo).mascara;
const n = (m: ArrayLike<boolean>) => Array.from(m).filter(Boolean).length;
console.log(`método ${sep.metodo} · mediana ${sep.pasadasDeMediana}`);
console.log(
  `tinta: separar ${n(sep.mascara)} · sinHalo ${n(halo)} · sinRaya ${n(raya)} de ${img.width * img.height}`,
);
const panel = async (m: ArrayLike<boolean>) => {
  const o = Buffer.alloc(img.width * img.height * 3);
  for (let i = 0; i < img.width * img.height; i += 1)
    for (let k = 0; k < 3; k += 1) o[i * 3 + k] = m[i] ? data[i * 4 + k]! : k === 1 ? 0 : 255;
  return sharp(o, { raw: { width: img.width, height: img.height, channels: 3 } })
    .png()
    .toBuffer();
};
const ps = [await panel(sep.mascara), await panel(halo), await panel(raya)];
await sharp({
  create: { width: img.width * 3 + 16, height: img.height, channels: 3, background: "#202020" },
})
  .composite(ps.map((p, i) => ({ input: p, left: i * (img.width + 8), top: 0 })))
  .png()
  .toFile(join(BASE, "salida", `etapas-${id}.png`));
