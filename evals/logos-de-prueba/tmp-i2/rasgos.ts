import { existsSync, readFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { CONTRATO_DEL_DETECTOR, detectarLogotipos, type Ejecutor, type SalidaCruda } from "@/lib/vector/detector-logotipo";
import { iouCaja, type CasoDelBanco, type Caja4 } from "../../laboratorio/comun";
const LAB = join(process.cwd(), "evals", "laboratorio");
const SAL = process.argv[2]!;
const SOLO = process.argv[3] ?? null;
const banco = JSON.parse(readFileSync(join(LAB, "banco.json"), "utf8"));
const casos: CasoDelBanco[] = banco.casos ?? banco;
const hechos = new Set(existsSync(SAL) ? readFileSync(SAL, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).id) : []);
const ort = await import("onnxruntime-node");
const ses = await ort.InferenceSession.create(join(process.cwd(), "public", "modelos", "detector-logotipo.onnx"));
const nom = CONTRATO_DEL_DETECTOR.entrada ?? ses.inputNames[0]!;
const ej: Ejecutor = async (e, f) => (await ses.run({ [nom]: new ort.Tensor("float32", e, f as number[]) })) as unknown as SalidaCruda;
for (const c of casos) {
  if (hechos.has(c.id)) continue;
  if (SOLO && c.split !== SOLO) continue;
  const { data, info } = await sharp(join(LAB, c.foto)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const foto = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  const t = performance.now();
  const dets = await detectarLogotipos(foto, ej);
  const loc = localizarYPreAnalizar(foto, dets, null);
  const p = loc.preAnalisis, k = p.diagnostico.logo.caja;
  const caja: Caja4 | null = k ? [k.x, k.y, k.x + k.ancho, k.y + k.alto] : null;
  const red = dets.map((d) => ({ s: d.score, c: [d.caja.x, d.caja.y, d.caja.x + d.caja.ancho, d.caja.y + d.caja.alto] as Caja4 }));
  appendFileSync(SAL, JSON.stringify({
    id: c.id, split: c.split, tipo: c.tipo, categoria: c.categoria, W: foto.width, H: foto.height,
    caja, ref: c.ref.caja, hayRef: c.ref.hayLogo,
    iouRef: caja && c.ref.caja ? iouCaja(caja, c.ref.caja) : null,
    veredicto: p.veredicto, confianza: p.confianza, problemas: p.problemas.map((x) => x.id), intacto: p.intacto ?? null,
    detector: loc.deteccion.detector, motivo: loc.deteccion.motivo ?? null,
    red, iouRed: caja && red.length ? Math.max(...red.map((r) => iouCaja(caja, r.c))) : null,
    iouRedTop: caja && red.length ? iouCaja(caja, red[0]!.c) : null, sTop: red[0]?.s ?? null,
    diag: p.diagnostico,
    hecho: p.hecho.map((h) => h.id), ms: Math.round(performance.now() - t),
  }) + "\n");
  console.log(c.id);
}
