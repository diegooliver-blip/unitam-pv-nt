/* I6 · mide sólo la etapa de color (elegirK) sobre calibración, con la máscara verdadera. Temporal, no se versiona. */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { elegirK } from "@/lib/vector/trazar";
const RAIZ = "C:/Users/SISTEMAS 11/Documents/UNITAM PRUEBA 2 PV-NT/evals/laboratorio";
type C = { id: string; split: string; foto: string; mascara: string | null; ref: { nColores: number | null } };
const banco = JSON.parse(readFileSync(join(RAIZ, "banco.json"), "utf8")) as { casos: C[] };
const v17 = new Map<string, number | null>(
  (JSON.parse(readFileSync(join(RAIZ, "resultados/cand-v17.json"), "utf8")).casos as { id: string; nColores: number | null }[]).map((c) => [c.id, c.nColores]),
);
const casos = banco.casos.filter((c) => c.split === "calibracion" && c.ref.nColores != null && c.mascara);
const salida: unknown[] = [];
let ex = 0, uno = 0, mas = 0, menos = 0, exP = 0, unoP = 0, n = 0, dist = 0;
const porCat: Record<string, [number, number]> = {};
for (const c of casos) {
  const { data, info } = await sharp(join(RAIZ, c.foto)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = await sharp(join(RAIZ, c.mascara!)).greyscale().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, MW = m.info.width;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m.data[y * MW + x]! > 127) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) continue;
  const pad = 4; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const d = new Uint8ClampedArray(w * h * 4);
  const masc: boolean[] = new Array<boolean>(w * h);
  let fr = 0, fg = 0, fb = 0, fn = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((y + y0) * W + x + x0) * 4, t = (y * w + x) * 4;
    for (let k = 0; k < 4; k++) d[t + k] = data[s + k]!;
    const tinta = m.data[(y + y0) * MW + x + x0]! > 127;
    masc[y * w + x] = tinta;
    if (!tinta) { fr += d[t]!; fg += d[t + 1]!; fb += d[t + 2]!; fn++; }
  }
  const fondoReal = fn ? { r: fr / fn, g: fg / fn, b: fb / fn } : null;
  const e = elegirK(d, w, h, { mascara: masc, fondoReal });
  const ref = c.ref.nColores!;
  const k = e.k; n++;
  const cat = c.id.split("-")[0]!;
  porCat[cat] ??= [0, 0]; porCat[cat][1]++;
  if (k === ref) { ex++; porCat[cat][0]++; }
  if (Math.abs(k - ref) <= 1) uno++;
  if (k > ref) mas++;
  if (k < ref) menos++;
  dist += Math.abs(k - ref);
  const p = v17.get(c.id) ?? null;
  if (p === ref) exP++;
  if (p != null && Math.abs(p - ref) <= 1) unoP++;
  salida.push({ id: c.id, ref, k, v17: p, paleta: e.paleta.map((q) => [Math.round(q.r), Math.round(q.g), Math.round(q.b)]), descartes: e.descartes.map((q) => q.motivo) });
}
const et = process.argv[2] ?? "x";
writeFileSync(join(import.meta.dirname, `color-${et}.json`), JSON.stringify(salida, null, 1));
console.log(`${et}: n ${n} exacto ${ex} a-un-hilo ${uno} de-mas ${mas} de-menos ${menos} sum|d| ${dist} | pipeline v17 exacto ${exP} a-un-hilo ${unoP}`);
console.log(JSON.stringify(porCat));
