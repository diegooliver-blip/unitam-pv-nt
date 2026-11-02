/* Banco v2 (temporal, no se versiona): arte limpio → sangrado → Real-ESRGAN ×4
 * (ONNX CPU) + alfa ×4 aparte → compuerta v2. Uso: tsx medir-hd-v2-tmp.ts <modelo> <banco> <modelos> */
import * as ort from "onnxruntime-node";
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { mejorarConEjecutores, varianzaLaplaciano } from "@/lib/vector/hd-local/nucleo";
import { compuertaHD } from "@/lib/logo-hd";

const [modelo, banco, modelos] = process.argv.slice(2) as [string, string, string];
const salida = path.join(banco, "v2", modelo);
fs.mkdirSync(salida, { recursive: true });

async function main() {
  const s = await ort.InferenceSession.create(path.join(modelos, `${modelo}.onnx`));
  const correr = async (d: Float32Array, forma: readonly number[]) => {
    const r = await s.run({ input: new ort.Tensor("float32", d, forma as number[]) });
    const o = r.output!;
    return { data: o.data as Float32Array, dims: o.dims };
  };
  const archivos = fs.readdirSync(banco).filter((f) => f.endsWith(".limpio.png"));
  const filas = [];
  for (const f of archivos) {
    const id = f.replace(".limpio.png", "");
    const { data, info } = await sharp(path.join(banco, f))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const img = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
    const t0 = Date.now();
    const r = await mejorarConEjecutores(img, { superres: correr, modeloSuperres: modelo });
    const ms = Date.now() - t0;
    const hd = { ancho: r.ancho, alto: r.alto, d: r.rgba };
    const ref = { ancho: info.width, alto: info.height, d: img.data };
    const c = compuertaHD(hd, ref, null, r.ancho * r.alto);
    const sobreBlanco = new Uint8ClampedArray(r.rgba.length);
    for (let i = 0; i < r.rgba.length; i += 4) {
      const a = r.rgba[i + 3]! / 255;
      for (let k = 0; k < 3; k++) sobreBlanco[i + k] = r.rgba[i + k]! * a + 255 * (1 - a);
      sobreBlanco[i + 3] = 255;
    }
    const lap = varianzaLaplaciano({ data: sobreBlanco, width: r.ancho, height: r.alto });
    await sharp(Buffer.from(r.rgba.buffer), { raw: { width: r.ancho, height: r.alto, channels: 4 } })
      .png()
      .toFile(path.join(salida, `${id}.hd.png`));
    const fila = {
      id,
      modelo,
      limpio: `${info.width}x${info.height}`,
      hd: `${r.ancho}x${r.alto}`,
      ms,
      pasa: c.pasa,
      deltaE: c.deltaE,
      bordes: c.bordes,
      iou: c.iou,
      tintaNueva: c.tintaNueva,
      chamfer: c.chamfer,
      lap,
      motivo: c.motivo,
    };
    console.log(JSON.stringify(fila));
    filas.push(fila);
  }
  fs.writeFileSync(path.join(salida, "filas.json"), JSON.stringify(filas, null, 1));
}
void main();
