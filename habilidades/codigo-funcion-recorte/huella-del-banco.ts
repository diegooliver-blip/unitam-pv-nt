/* HUELLA DEL BANCO · cómo recorta HOY el código vivo cada logotipo de la carpeta.
 *
 *   npx tsx habilidades/codigo-funcion-recorte/huella-del-banco.ts --guardar
 *   npx tsx habilidades/codigo-funcion-recorte/huella-del-banco.ts            (compara)
 *
 * Corre el mismo camino Node que el laboratorio (detector ONNX → localizar →
 * `prepararDesdeLaLocalizacion`) sobre la carpeta de entrenamiento y saca, por
 * logotipo, la sha256 de la MÁSCARA final (alfa ≥ 128 de `alContorno.imagen`).
 * Con `--guardar` escribe `huella-del-banco.json` (la foto de «así recorta
 * bien»); sin él, compara contra esa foto y sale con código 1 si algún
 * logotipo recorta distinto. Ese diff es la alarma: el recorte cambió.
 *
 * La carpeta se toma de `--entrada` o, por omisión, la de entrenamiento de la
 * PC de UNITAM. Las fotos NO se copian al repo (logotipos de clientes). */

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararDesdeLaLocalizacion } from "@/lib/vector/pipeline-logotipo";
import {
  CONTRATO_DEL_DETECTOR,
  detectarLogotipos,
  type Ejecutor,
  type SalidaCruda,
} from "@/lib/vector/detector-logotipo";
import type { ImagenRgba } from "@/lib/vector/pre-analisis";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i < 0 ? null : (process.argv[i + 1] ?? "");
};
const GUARDAR = process.argv.includes("--guardar");
const ENTRADA =
  arg("entrada") ?? "C:/Users/SISTEMAS 11/Pictures/IMAGENES ESCANEO DE PRENDAS VERSION DEMO";
const AQUI = import.meta.dirname;
const ARCHIVO = join(AQUI, "huella-del-banco.json");
const MODELO = join(AQUI, "..", "..", "public", "modelos", "detector-logotipo.onnx");

async function aRgba(ruta: string): Promise<ImagenRgba> {
  const { data, info } = await sharp(ruta, { animated: false })
    .flatten({ background: "#ffffff" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}

const ort = await import("onnxruntime-node");
const sesion = await ort.InferenceSession.create(MODELO);
const entrada = CONTRATO_DEL_DETECTOR.entrada ?? sesion.inputNames[0]!;
const ejecutar: Ejecutor = async (datos, forma) =>
  (await sesion.run({
    [entrada]: new ort.Tensor("float32", datos, forma as number[]),
  })) as unknown as SalidaCruda;

const huellas: Record<string, string> = {};
const fotos = readdirSync(ENTRADA)
  .filter((f) => /\.(jpe?g|png|gif|webp)$/i.test(f))
  .sort();
for (const f of fotos) {
  try {
    const foto = await aRgba(join(ENTRADA, f));
    const loc = localizarYPreAnalizar(foto, await detectarLogotipos(foto, ejecutar), null);
    const img = prepararDesdeLaLocalizacion(loc).alContorno?.imagen;
    if (!img) {
      huellas[f] = "sin-logotipo";
      continue;
    }
    const mascara = new Uint8Array(img.width * img.height);
    for (let i = 0; i < mascara.length; i++) mascara[i] = img.data[i * 4 + 3]! >= 128 ? 1 : 0;
    huellas[f] = `${img.width}x${img.height}:${createHash("sha256").update(mascara).digest("hex").slice(0, 16)}`;
  } catch (e) {
    huellas[f] = `error:${e instanceof Error ? e.message : String(e)}`.slice(0, 80);
  }
}

if (GUARDAR) {
  writeFileSync(ARCHIVO, JSON.stringify(huellas, null, 2) + "\n");
  console.log(`Guardada la huella de ${fotos.length} logotipos en ${ARCHIVO}`);
} else {
  if (!existsSync(ARCHIVO)) throw new Error("No hay huella guardada: corre con --guardar primero.");
  const base = JSON.parse(readFileSync(ARCHIVO, "utf8")) as Record<string, string>;
  const distintos = Object.keys({ ...base, ...huellas }).filter((k) => base[k] !== huellas[k]);
  for (const k of distintos) console.log(`CAMBIÓ  ${k}: ${base[k] ?? "—"} → ${huellas[k] ?? "—"}`);
  console.log(
    distintos.length
      ? `${distintos.length} de ${fotos.length} logotipos recortan distinto que la versión guardada.`
      : `Los ${fotos.length} logotipos recortan igual que la versión guardada.`,
  );
  process.exit(distintos.length ? 1 : 0);
}
