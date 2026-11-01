/* VELOCIDAD DEL PIPELINE, etapa por etapa (orden de Diego 2026-10-20: «la
 * animación tarda mucho»). Mide en Node lo mismo que el navegador recorre
 * (`localizarYPreAnalizar` → `etapasDelPipeline`) e imprime ms por etapa y un
 * sha256 del PNG centrado + SVG: un cambio de velocidad que deba dar los mismos
 * bytes se compara con este hash antes y después.
 *
 *   npx tsx evals/datos/reglas-vector-velocidad.ts <foto.png> */
import { createHash } from "node:crypto";
import sharp from "sharp";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { etapasDelPipeline } from "@/lib/vector/pipeline-logotipo";
const ruta = process.argv[2] ?? "public/logo-unitam.png";
const { data, info } = await sharp(ruta).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const img = {
  width: info.width,
  height: info.height,
  data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
} as Parameters<typeof localizarYPreAnalizar>[0];
let t = performance.now();
const loc = localizarYPreAnalizar(
  img,
  null,
  "sin-modelo" as Parameters<typeof localizarYPreAnalizar>[2],
);
console.log(
  "foto",
  info.width,
  info.height,
  "localizar ms",
  (performance.now() - t).toFixed(0),
  "recorte",
  loc.preAnalisis.imagen.width,
  loc.preAnalisis.imagen.height,
);
t = performance.now();
const it = etapasDelPipeline(loc, {});
let r = it.next();
let prev = performance.now();
while (!r.done) {
  const a = r.value as { tipo?: string; id?: string; etapa?: { id?: string } };
  const n = performance.now();
  console.log(a.tipo, a.id ?? a.etapa?.id, (n - prev).toFixed(0));
  prev = n;
  r = it.next();
}
const v = r.value;
const h = createHash("sha256");
if (v.alContorno) h.update(v.alContorno.imagen.data);
h.update(v.svg ?? "");
console.log("total", (performance.now() - t).toFixed(0), v.estado, h.digest("hex").slice(0, 16));
