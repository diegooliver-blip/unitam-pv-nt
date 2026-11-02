/* I6 · corre el pipeline UNA vez por caso de calibración y guarda la entrada de elegirK. Temporal. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararDesdeLaLocalizacion } from "@/lib/vector/pipeline-logotipo";
import { CONTRATO_DEL_DETECTOR, detectarLogotipos, type Ejecutor, type SalidaCruda } from "@/lib/vector/detector-logotipo";
import { prepararTrazador } from "@/lib/vector/compilar";
const RAIZ = "C:/Users/SISTEMAS 11/Documents/UNITAM PRUEBA 2 PV-NT/evals/laboratorio";
const MODELO = "C:/Users/SISTEMAS 11/Documents/UNITAM PRUEBA 2 PV-NT/public/modelos/detector-logotipo.onnx";
const SAL = join(import.meta.dirname, "cache");
mkdirSync(SAL, { recursive: true });
type C = { id: string; split: string; foto: string; mascara: string | null; ref: { nColores: number | null } };
const banco = JSON.parse(readFileSync(join(RAIZ, "banco.json"), "utf8")) as { casos: C[] };
const casos = banco.casos.filter((c) => c.split === "calibracion" && c.ref.nColores != null);
const ort = await import("onnxruntime-node");
const sesion = await ort.InferenceSession.create(MODELO);
const nombre = CONTRATO_DEL_DETECTOR.entrada ?? sesion.inputNames[0]!;
const ejecutar: Ejecutor = async (entrada, forma) =>
  (await sesion.run({ [nombre]: new ort.Tensor("float32", entrada, forma as number[]) })) as unknown as SalidaCruda;
await prepararTrazador();
const g = globalThis as unknown as { __I6?: { datos: Uint8ClampedArray; ancho: number; alto: number; mascara: boolean[] | null; fondoReal: unknown }[] };
for (const c of casos) {
  const f = join(SAL, `${c.id}.json`);
  if (existsSync(f)) continue;
  const { data, info } = await sharp(join(RAIZ, c.foto)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const foto = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  const dets = await detectarLogotipos(foto, ejecutar);
  const loc = localizarYPreAnalizar(foto, dets, null);
  g.__I6 = [];
  const r = prepararDesdeLaLocalizacion(loc);
  const ultimo = g.__I6.at(-1);
  g.__I6 = undefined;
  writeFileSync(join(SAL, `${c.id}.bin`), ultimo ? Buffer.from(ultimo.datos.buffer) : Buffer.alloc(0));
  writeFileSync(f, JSON.stringify({ id: c.id, ref: c.ref.nColores, capas: r.compilado?.resultado?.capas.length ?? null, estado: r.estado, ancho: ultimo?.ancho ?? 0, alto: ultimo?.alto ?? 0, mascara: ultimo?.mascara ? ultimo.mascara.map((b) => (b === false ? 0 : 1)).join("") : null, fondoReal: ultimo?.fondoReal ?? null }));
  console.log(c.id, c.ref.nColores, r.compilado?.resultado?.capas.length ?? null, r.estado);
}
