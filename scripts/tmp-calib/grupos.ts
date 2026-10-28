import sharp from "sharp";
import { readdirSync, writeFileSync } from "node:fs";
const vistas = ["frente", "espalda", "lado-der", "lado-izq"];
const GW = 48, GH = 64;
async function mascara(f: string) {
  const { data, info } = await sharp(`public/prendas/${f}`).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, top = (H - (W * 4) / 3) / 2, hh = (W * 4) / 3;
  const fo = [data[0]!, data[1]!, data[2]!];
  const m = new Uint8Array(GW * GH);
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    let c = 0, n = 0;
    for (let sy = 0; sy < 3; sy++) for (let sx = 0; sx < 3; sx++) {
      const x = Math.floor(((gx + (sx + 0.5) / 3) / GW) * W), y = Math.floor(top + ((gy + (sy + 0.5) / 3) / GH) * hh);
      const i = (y * W + x) * 4; n++;
      if (data[i + 3]! > 30 && Math.abs(data[i]! - fo[0]!) + Math.abs(data[i + 1]! - fo[1]!) + Math.abs(data[i + 2]! - fo[2]!) > 40) c++;
    }
    m[gy * GW + gx] = c * 2 > n ? 1 : 0;
  }
  return m;
}
const iou = (a: Uint8Array, b: Uint8Array) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { i += a[k]! & b[k]!; u += a[k]! | b[k]!; } return u ? i / u : 1; };
async function main() {
  const files = readdirSync("public/prendas");
  const out: Record<string, string[][]> = {};
  for (const v of vistas) {
    const fs = files.filter((f) => f.endsWith(`-${v}.webp`));
    const reps: { f: string; m: Uint8Array; miembros: string[] }[] = [];
    for (const f of fs) {
      const m = await mascara(f);
      const r = reps.find((r) => f.slice(0, 2) === r.f.slice(0, 2) && iou(r.m, m) >= 0.92);
      if (r) r.miembros.push(f.slice(0, 13)); else reps.push({ f, m, miembros: [f.slice(0, 13)] });
    }
    out[v] = reps.map((r) => r.miembros);
    console.log(v, fs.length, "fotos →", reps.length, "grupos");
  }
  writeFileSync(process.argv[2]!, JSON.stringify(out, null, 1));
}
void main();
