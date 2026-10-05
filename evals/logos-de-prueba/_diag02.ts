import sharp from "sharp";
import { readFileSync } from "node:fs";
import { separarDelFondoRobusto, tintaEnElMarco, sinEmpaquePegadoAlMarco } from "@/lib/vector/contraformas";
import { sinHalo } from "@/lib/vector/compilar";
import { sinRayaDeLaOrilla } from "@/lib/vector/sin-reflejo";
const B = "evals/logos-de-prueba/entrenamiento-herramienta-logo/";
const V = JSON.parse(readFileSync(B + "verdad.json", "utf8"));
const id = process.env.DIAG_FOTO ?? "02";
const f = V.fotos.find((x: any) => x.archivo.startsWith(id));
const [x0, y0, x1, y1] = f.caja;
const mx = 0.08 * (x1 - x0), my = 0.08 * (y1 - y0);
const m = await sharp(B + "fotos/" + f.archivo).metadata();
const L = Math.max(0, Math.round(x0 - mx)), T = Math.max(0, Math.round(y0 - my));
const R = Math.min(m.width!, Math.round(x1 + mx)), Bo = Math.min(m.height!, Math.round(y1 + my));
const { data, info } = await sharp(B + "fotos/" + f.archivo).removeAlpha().extract({ left: L, top: T, width: R - L, height: Bo - T }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const img = { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
const W = img.width, H = img.height;
console.log("recorte", W, H, "verdad", x0 - L, y0 - T, x1 - L, y1 - T);
const tm = tintaEnElMarco(img);
console.log("marco", tm.fraccion.toFixed(3), tm.dominante);
const sep = separarDelFondoRobusto(img);
const halo = sinHalo(img, sep.mascara);
const raya = sinRayaDeLaOrilla(W, H, halo).mascara;
const n = (q: ArrayLike<boolean>) => Array.from(q).filter(Boolean).length;
console.log(sep.metodo, "separar", n(sep.mascara), "halo", n(halo), "raya", n(raya));
const emp = sinEmpaquePegadoAlMarco(W, H, raya);
console.log("empaque", n(emp));
if (process.env.SOLO_EMP) {
  const o = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = emp[i] ? data[i * 4 + k]! : k === 1 ? 0 : 255;
  await sharp(o, { raw: { width: W, height: H, channels: 3 } }).png().toFile(B + "salida/emp-" + id + ".png");
  process.exit(0);
}
const lab = new Int32Array(W * H).fill(-1);
const comps: any[] = [];
for (let p = 0; p < W * H; p++)
  if (raya[p] && lab[p] < 0) {
    const k = comps.length;
    const st = [p];
    lab[p] = k;
    const c = { n: 0, x0: W, y0: H, x1: 0, y1: 0, borde: 0 };
    while (st.length) {
      const q = st.pop()!;
      const x = q % W, y = (q / W) | 0;
      c.n++;
      c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y);
      if (x == 0 || y == 0 || x == W - 1 || y == H - 1) c.borde++;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          const r = Y * W + X;
          if (raya[r] && lab[r] < 0) { lab[r] = k; st.push(r); }
        }
    }
    comps.push(c);
  }
comps.map((c, i) => ({ i, ...c })).sort((a, b) => b.n - a.n).slice(0, 8).forEach((c) => console.log(JSON.stringify(c)));
const panel = async (q: ArrayLike<boolean>) => {
  const o = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = q[i] ? data[i * 4 + k]! : k === 1 ? 0 : 255;
  return sharp(o, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
};
const ps = [await panel(Array.from({ length: W * H }, () => true)), await panel(sep.mascara), await panel(halo), await panel(raya)];
await sharp({ create: { width: W * 4 + 24, height: H, channels: 3, background: "#202020" } })
  .composite(ps.map((p, i) => ({ input: p, left: i * (W + 8), top: 0 })))
  .png()
  .toFile(B + "salida/diag-recorte-" + id + ".png");
