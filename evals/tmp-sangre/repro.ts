import { existsSync } from "node:fs";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararDesdeLaLocalizacion } from "@/lib/vector/pipeline-logotipo";
import { CONTRATO_DEL_DETECTOR, detectarLogotipos, type Ejecutor, type SalidaCruda } from "@/lib/vector/detector-logotipo";
const W = 300, H = 100;
const d = new Uint8ClampedArray(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const c = x < 100 ? [196, 30, 42] : x < 200 ? [28, 58, 122] : [246, 200, 42];
  const i = (y * W + x) * 4; d[i] = c[0]!; d[i + 1] = c[1]!; d[i + 2] = c[2]!; d[i + 3] = 255;
}
const foto = { data: d, width: W, height: H };
const MODELO = "public/modelos/detector-logotipo.onnx";
let ej: Ejecutor | null = null;
if (existsSync(MODELO) && !process.argv.includes("--sin-red")) {
  const ort = await import("onnxruntime-node");
  const s = await ort.InferenceSession.create(MODELO);
  const n = CONTRATO_DEL_DETECTOR.entrada ?? s.inputNames[0]!;
  ej = async (e, f) => (await s.run({ [n]: new ort.Tensor("float32", e, f as number[]) })) as unknown as SalidaCruda;
}
const dets = ej ? await detectarLogotipos(foto, ej) : null;
console.log("dets", JSON.stringify(dets));
const loc = localizarYPreAnalizar(foto, dets, dets ? null : "sin-modelo");
const p = loc.preAnalisis;
console.log("logo", JSON.stringify(p.diagnostico.logo), "\nproblemas", JSON.stringify(p.problemas));
try {
  const r: any = prepararDesdeLaLocalizacion(loc);
  console.log(JSON.stringify(r, (k, v) => (typeof v === "string" && v.length > 120 ? v.slice(0, 120) : v instanceof Uint8ClampedArray || ArrayBuffer.isView(v) ? "[buf]" : v)).slice(0, 1500));
} catch (e) { console.log("ERR", e); }
