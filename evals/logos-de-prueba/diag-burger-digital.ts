/* DIAGNÓSTICO · el logotipo tipo «Burger King» SUBIDO COMO ARTE DIGITAL.
 *
 *   npx tsx evals/logos-de-prueba/diag-burger-digital.ts
 *
 * Diego (2026-11-13) subió un Burger King y «no lo recortó correctamente».
 * La foto 06 del entrenamiento (logotipo impreso fotografiado) pasa todo;
 * lo que no había en el banco era el ARTE DIGITAL: un PNG/JPG bajado de
 * internet, con pan claro sobre blanco, letras rojas con contorno blanco,
 * arco azul y ™ chico. Aquí se dibuja un SINTÉTICO de esa familia (no es la
 * marca: formas propias, colores del caso 06 de la bitácora) y se corre el
 * pipeline REAL (`localizarYPreAnalizar` → `prepararDesdeLaLocalizacion`).
 * Deja PNG en `salida-burger/` (no se sube). */

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { existsSync } from "node:fs";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import {
  CONTRATO_DEL_DETECTOR,
  detectarLogotipos,
  type Ejecutor,
  type SalidaCruda,
} from "@/lib/vector/detector-logotipo";
import { prepararDesdeLaLocalizacion } from "@/lib/vector/pipeline-logotipo";
import type { ImagenRgba } from "@/lib/vector/pre-analisis";
import { variantesBurger } from "../datos/sinteticos-burger";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SALIDA = join(AQUI, "salida-burger");
mkdirSync(SALIDA, { recursive: true });

async function aRgba(buf: Buffer): Promise<ImagenRgba> {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}
const png = (i: ImagenRgba, f: string) =>
  sharp(Buffer.from(i.data.buffer), { raw: { width: i.width, height: i.height, channels: 4 } })
    .png()
    .toFile(join(SALIDA, f));

const MODELO = join(AQUI, "..", "..", "public", "modelos", "detector-logotipo.onnx");
let ejecutar: Ejecutor | null = null;
if (existsSync(MODELO)) {
  const ort = await import("onnxruntime-node");
  const sesion = await ort.InferenceSession.create(MODELO);
  const nombre = CONTRATO_DEL_DETECTOR.entrada ?? sesion.inputNames[0]!;
  ejecutar = async (entrada, forma) =>
    (await sesion.run({
      [nombre]: new ort.Tensor("float32", entrada, forma as number[]),
    })) as unknown as SalidaCruda;
}

for (const v of await variantesBurger()) {
  const foto = await aRgba(v.buffer);
  const dets = ejecutar ? await detectarLogotipos(foto, ejecutar) : null;
  const loc = localizarYPreAnalizar(foto, dets, dets ? null : "sin-modelo");
  const r = prepararDesdeLaLocalizacion(loc);
  const c = loc.preAnalisis.diagnostico.logo.caja;
  console.log(
    v.id,
    r.estado,
    loc.deteccion.detector,
    loc.deteccion.score?.toFixed(2),
    "caja",
    c ? [c.x, c.y, c.x + c.ancho, c.y + c.alto].join(",") : "-",
    "verdad",
    v.caja.join(","),
    "recorte",
    `${r.recorte.width}x${r.recorte.height}`,
    "problemas",
    loc.preAnalisis.problemas.map((p) => p.id).join("|"),
    r.motivoSinVector ?? "",
  );
  await png(foto, `${v.id}-0-subido.png`);
  await png(r.recorte, `${v.id}-1-recorte.png`);
  if (r.alContorno) await png(r.alContorno.imagen, `${v.id}-2-limpio.png`);
}
