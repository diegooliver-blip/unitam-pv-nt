/**
 * Diagnóstico de la familia `baja-resolucion` del banco (iteración D): por
 * caso, tamaño, cajas de la red (score@IoU con la verdad), detector elegido,
 * caja final, IoU y veredicto/motivos. No cambia nada; sólo imprime.
 *   npx tsx evals/logos-de-prueba/diag-baja-resolucion.ts [prefijo]
 */
import sharp from "sharp";
import { readFileSync } from "node:fs";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { detectarLogotipos, type Ejecutor } from "@/lib/vector/detector-logotipo";
import { iouCaja, type Caja4 } from "../laboratorio/comun";

const ort = await import("onnxruntime-node");
const ses = await ort.InferenceSession.create("public/modelos/detector-logotipo.onnx");
const ej: Ejecutor = async (e, f) =>
  (await ses.run({ input: new ort.Tensor("float32", e, f as number[]) })) as never;
const banco = JSON.parse(readFileSync("evals/laboratorio/banco.json", "utf8"));
const casos = (banco.casos ?? banco).filter((c: { id: string }) =>
  c.id.startsWith(process.argv[2] ?? "baja-"),
);
const k4 = (c: { x: number; y: number; ancho: number; alto: number }): Caja4 => [
  c.x,
  c.y,
  c.x + c.ancho,
  c.y + c.alto,
];
for (const c of casos) {
  const { data, info } = await sharp("evals/laboratorio/" + c.foto)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const foto = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  const dets = await detectarLogotipos(foto, ej);
  const v = c.ref.caja as Caja4 | null;
  const iv = (k: Caja4) => (v ? iouCaja(k, v) : 0);
  const top = dets
    .slice(0, 3)
    .map((d) => `${d.score.toFixed(2)}@${iv(k4(d.caja)).toFixed(2)}`)
    .join(" ");
  const best = dets.reduce((m, d) => Math.max(m, iv(k4(d.caja))), 0);
  const loc = localizarYPreAnalizar(foto, dets, null);
  const p = loc.preAnalisis;
  const cj = p.diagnostico.logo.caja;
  const iou = cj ? iv(k4(cj)) : 0;
  const r = (n: number) => Math.round(n);
  console.log(
    `${c.id.padEnd(22)} ${info.width}x${info.height} v ${v ? v.join(",") : "-"} red[${top}] mejorRed ${best.toFixed(2)} ` +
      `det ${loc.deteccion.detector} caja ${cj ? `${r(cj.x)},${r(cj.y)},${r(cj.x + cj.ancho)},${r(cj.y + cj.alto)}` : "-"} ` +
      `IoU ${iou.toFixed(2)} ${p.veredicto} ${p.problemas.map((x) => x.id).join(",")}`,
  );
}
