import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararDesdeLaLocalizacion } from "@/lib/vector/pipeline-logotipo";
import { CONTRATO_DEL_DETECTOR, detectarLogotipos, type Ejecutor, type SalidaCruda } from "@/lib/vector/detector-logotipo";
const DIR = process.argv[2]!;
const b = JSON.parse(readFileSync(join(DIR, "banco-digital-a-sangre.json"), "utf8"));
const MODELO = "public/modelos/detector-logotipo.onnx";
let ej: Ejecutor | null = null;
if (existsSync(MODELO)) {
  const ort = await import("onnxruntime-node");
  const s = await ort.InferenceSession.create(MODELO);
  const n = CONTRATO_DEL_DETECTOR.entrada ?? s.inputNames[0]!;
  ej = async (e, f) => (await s.run({ [n]: new ort.Tensor("float32", e, f as number[]) })) as unknown as SalidaCruda;
}
for (const c of b.casos) {
  const { data, info } = await sharp(join(DIR, c.foto)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const foto = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  const dets = ej ? await detectarLogotipos(foto, ej) : null;
  const loc = localizarYPreAnalizar(foto, dets, dets ? null : "sin-modelo");
  const r: any = prepararDesdeLaLocalizacion(loc);
  const p = loc.preAnalisis;
  console.log(c.id, "estado", r.estado, "caja", JSON.stringify(p.diagnostico.logo.caja), "problemas", p.problemas.map((x: any) => x.id).join(","), "| ref k", c.ref.nColores, "|", p.resumen);
}
