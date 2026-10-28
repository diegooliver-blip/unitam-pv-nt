/* Hoja de zooms con rejilla al 1 % (líneas cada 5 rotuladas), realzando contraste. */
import sharp from "sharp";
const [salida, zona, ...fotos] = process.argv.slice(2);
const [x0, y0, x1, y1] = zona!.split(",").map(Number) as [number, number, number, number];
const OW = 450;
async function una(foto: string) {
  const img = sharp(`public/prendas/${foto}.webp`);
  const { width: W = 0, height: H = 0 } = await img.metadata();
  const alto = Math.round((W * 4) / 3);
  const top = Math.max(0, Math.round((H - alto) / 2));
  const caja = await img.extract({ left: 0, top, width: W, height: Math.min(H, alto) }).toBuffer();
  const ex = { left: Math.round((x0 / 100) * W), top: Math.round((y0 / 100) * alto), width: Math.round(((x1 - x0) / 100) * W), height: Math.round(((y1 - y0) / 100) * alto) };
  const OH = Math.round((OW * ex.height) / ex.width);
  const s: string[] = [];
  const px = (x: number) => ((x - x0) / (x1 - x0)) * OW, py = (y: number) => ((y - y0) / (y1 - y0)) * OH;
  for (let x = Math.ceil(x0); x <= x1; x++) { const f = x % 5 === 0; s.push(`<line x1="${px(x)}" y1="0" x2="${px(x)}" y2="${OH}" stroke="${f ? "#f00" : "#f88"}" stroke-width="${f ? 1 : 0.3}"/>`); if (f) s.push(`<text x="${px(x)+1}" y="10" font-size="10" fill="#f00">${x}</text>`); }
  for (let y = Math.ceil(y0); y <= y1; y++) { const f = y % 5 === 0; s.push(`<line x1="0" y1="${py(y)}" x2="${OW}" y2="${py(y)}" stroke="${f ? "#0af" : "#8cf"}" stroke-width="${f ? 1 : 0.3}"/>`); if (f) s.push(`<text x="1" y="${py(y)-1}" font-size="10" fill="#0af">${y}</text>`); }
  s.push(`<text x="4" y="${OH-4}" font-size="11" fill="#ff0">${foto}</text>`);
  return { b: await sharp(caja).extract(ex).resize(OW, OH).normalise().composite([{ input: Buffer.from(`<svg width="${OW}" height="${OH}" xmlns="http://www.w3.org/2000/svg">${s.join("")}</svg>`) }]).png().toBuffer(), OH };
}
async function main() {
  const r = await Promise.all(fotos.map(una));
  const OH = r[0]!.OH, cols = Math.min(4, r.length), filas = Math.ceil(r.length / cols);
  await sharp({ create: { width: cols * OW, height: filas * OH, channels: 3, background: "#fff" } }).composite(r.map((x, i) => ({ input: x.b, left: (i % cols) * OW, top: Math.floor(i / cols) * OH }))).png().toFile(salida!);
}
void main();
