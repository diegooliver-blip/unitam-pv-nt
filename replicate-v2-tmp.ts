/* UNA llamada real (temporal, no se versiona): arte limpio de e2e-logo.png →
 * color con sangrado → Replicate «General - v3» ×4 → alfa aparte → compuerta. */
import Replicate from "replicate";
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { separarColorYAlfa, alfaSuave } from "@/server/logotipos/hd-servicio";
import { compuertaHD } from "@/lib/logo-hd";

const [banco] = process.argv.slice(2) as [string];
const tok = /REPLICATE_API_TOKEN=(.*)/.exec(fs.readFileSync(".env.local", "utf8"))![1]!.trim().replace(/"/g, "");
const rep = new Replicate({ auth: tok });
const limpio = fs.readFileSync(path.join(banco, "e2e-logo.png.limpio.png"));
const arte = (await separarColorYAlfa(sharp as never, limpio))!;
const m = await rep.models.get("xinntao", "realesrgan");
const t0 = Date.now();
const out = (await rep.run(`xinntao/realesrgan:${m.latest_version!.id}`, {
  input: { img: `data:image/png;base64,${arte.color.toString("base64")}`, version: "General - v3", scale: 4, face_enhance: false },
})) as unknown;
const ms = Date.now() - t0;
const url = String(Array.isArray(out) ? out[0] : out);
const hdBuf = Buffer.from(await (await fetch(url)).arrayBuffer());
const { data: rgb, info } = await sharp(hdBuf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const a = await alfaSuave(sharp as never, arte.alfa, arte.ancho, arte.alto, info.width, info.height);
const png = await sharp(rgb, { raw: { width: info.width, height: info.height, channels: 3 } })
  .joinChannel(a, { raw: { width: info.width, height: info.height, channels: 1 } })
  .png()
  .toBuffer();
fs.writeFileSync(path.join(banco, "v2", "replicate-general-e2e-logo.png"), png);
const ref = await sharp(limpio).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const hd = await sharp(png).raw().toBuffer({ resolveWithObject: true });
const c = compuertaHD(
  { ancho: hd.info.width, alto: hd.info.height, d: new Uint8ClampedArray(hd.data) },
  { ancho: ref.info.width, alto: ref.info.height, d: new Uint8ClampedArray(ref.data) },
  null,
);
console.log(JSON.stringify({ ms, res: `${info.width}x${info.height}`, ...c }));
