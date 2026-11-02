/* scratch it8 (sin commit): corre casos de un banco json cualquiera con el camino de correr-banco.ts. */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararDesdeLaLocalizacion } from "@/lib/vector/pipeline-logotipo";
import { CONTRATO_DEL_DETECTOR, detectarLogotipos, type Ejecutor, type SalidaCruda } from "@/lib/vector/detector-logotipo";
import { iouCaja, type CasoDelBanco, type Caja4 } from "./comun";

const [bancoRuta, filtro] = [process.argv[2]!, process.argv[3] ?? ""];
const base = dirname(bancoRuta);
const MODELO = join(process.cwd(), "public", "modelos", "detector-logotipo.onnx");
let ejecutar: Ejecutor | null = null;
if (existsSync(MODELO)) {
  const ort = await import("onnxruntime-node");
  const s = await ort.InferenceSession.create(MODELO);
  const n = CONTRATO_DEL_DETECTOR.entrada ?? s.inputNames[0]!;
  ejecutar = async (e, f) => (await s.run({ [n]: new ort.Tensor("float32", e, f as number[]) })) as unknown as SalidaCruda;
}
const banco = JSON.parse(readFileSync(bancoRuta, "utf8")) as { casos: CasoDelBanco[] };
const ids = filtro ? filtro.split(",") : null;
for (const c of banco.casos.filter((c) => !ids || ids.some((i) => c.id.includes(i)))) {
  const { data, info } = await sharp(join(base, c.foto)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const foto = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  const dets = ejecutar ? await detectarLogotipos(foto, ejecutar) : null;
  const loc = localizarYPreAnalizar(foto, dets, dets ? null : "sin-modelo");
  const r = prepararDesdeLaLocalizacion(loc);
  const p = loc.preAnalisis;
  const k = p.diagnostico.logo.caja;
  const caja: Caja4 | null = k ? [k.x, k.y, k.x + k.ancho, k.y + k.alto] : null;
  const no = p.problemas.filter((x) => x.volverATomar).map((x) => x.id);
  const hay = caja !== null && !p.problemas.some((x) => x.id === "logo-no-encontrado");
  const col = r.compilado?.resultado?.capas.length ?? null;
  const iou = c.ref.caja && caja ? iouCaja(caja, c.ref.caja).toFixed(2) : "-";
  console.log(`${c.id.padEnd(30)} hay ${hay ? "si" : "no"}/${c.ref.hayLogo ? "si" : "no"} caja ${JSON.stringify(caja)} ref ${JSON.stringify(c.ref.caja)} IoU ${iou} col ${col}/${c.ref.nColores} ${r.estado} apl=${p.aplicado} ${no.join(",")}`);
}
