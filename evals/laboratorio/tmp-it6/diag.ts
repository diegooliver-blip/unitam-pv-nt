import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { preAnalizar } from "@/lib/vector/pre-analisis";
import { CONTRATO_DEL_DETECTOR, detectarLogotipos, type SalidaCruda } from "@/lib/vector/detector-logotipo";
import { iouCaja } from "../comun";
const AQUI = join(process.cwd(), "evals/laboratorio");
const ids = process.argv.slice(2);
const banco = JSON.parse(readFileSync(join(AQUI, "banco.json"), "utf8"));
const ort = await import("onnxruntime-node");
const ses = await ort.InferenceSession.create(join(process.cwd(), "public/modelos/detector-logotipo.onnx"));
const nombre = CONTRATO_DEL_DETECTOR.entrada ?? ses.inputNames[0]!;
const ej = async (e: Float32Array, f: readonly number[]) =>
  (await ses.run({ [nombre]: new ort.Tensor("float32", e, f as number[]) })) as unknown as SalidaCruda;
const b4 = (c: any) =>
  c ? ([Math.round(c.x), Math.round(c.y), Math.round(c.x + c.ancho), Math.round(c.y + c.alto)] as [number, number, number, number]) : null;
const io = (a: any, r: any) => (a && r ? iouCaja(a, r).toFixed(2) : "-");
for (const c of banco.casos.filter((c: any) => ids.includes(c.id))) {
  const { data, info } = await sharp(join(AQUI, c.foto)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const foto = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  const dets = await detectarLogotipos(foto, ej);
  const log: string[] = [];
  const base = preAnalizar(foto, {});
  const loc = localizarYPreAnalizar(foto, dets, null, { depurar: (s: string) => log.push(s) });
  const p = loc.preAnalisis;
  const f = b4(p.diagnostico.logo.caja);
  const ref = c.ref.caja;
  console.log(`\n== ${c.id} ${c.tipo} ${info.width}x${info.height} ref=${JSON.stringify(ref)} final=${JSON.stringify(f)} IoU=${io(f, ref)} ver=${p.veredicto}`);
  console.log(`  red: ${dets.slice(0, 4).map((d) => `${d.score.toFixed(2)}${JSON.stringify(b4(d.caja))}iou${io(b4(d.caja), ref)}`).join(" ")}`);
  console.log(`  clasico: ${JSON.stringify(b4(base.diagnostico.logo.caja))} iou ${io(b4(base.diagnostico.logo.caja), ref)} ${base.veredicto} ${base.problemas.map((x) => x.id).join(",")}`);
  console.log(`  det: ${loc.deteccion.detector} ${loc.deteccion.resumen}`);
  console.log(`  hecho: ${p.hecho.map((h) => h.id).join(",")} | prob: ${p.problemas.map((x) => x.id).join(",")} | ruido ${p.diagnostico.ruido.toFixed(2)} p98 ${p.diagnostico.exposicion.p98} media ${p.diagnostico.exposicion.media.toFixed(0)}`);
  if (log.length) console.log(`  log: ${log.slice(-4).join(" | ")}`);
}
