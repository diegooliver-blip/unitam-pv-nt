/* Superpone zonas, puntos y obstáculos de calibracion-por-modelo.generado sobre cada foto. */
import sharp from "sharp";
import { MEDIDAS_POR_FOTO } from "../../src/lib/calibracion-por-modelo.generado";
const [salida, ...fotos] = process.argv.slice(2);
const OW = 360, OH = 480;
async function una(foto: string) {
  const img = sharp(`public/prendas/${foto}.webp`);
  const { width: W = 0, height: H = 0 } = await img.metadata();
  const alto = Math.round((W * 4) / 3);
  const top = Math.max(0, Math.round((H - alto) / 2));
  const base = await img.extract({ left: 0, top, width: W, height: Math.min(H, alto) }).resize(OW, OH, { fit: "fill" }).png().toBuffer();
  const m = (MEDIDAS_POR_FOTO as any)[foto] ?? {};
  const s: string[] = [];
  for (let g = 10; g < 100; g += 10) {
    s.push(`<line x1="${g*3.6}" y1="0" x2="${g*3.6}" y2="${OH}" stroke="#0a0" stroke-width="0.5" opacity="0.6"/>`);
    s.push(`<line x1="0" y1="${g*4.8}" x2="${OW}" y2="${g*4.8}" stroke="#0a0" stroke-width="0.5" opacity="0.6"/>`);
    s.push(`<text x="${g*3.6+1}" y="9" font-size="8" fill="#060">${g}</text><text x="1" y="${g*4.8-1}" font-size="8" fill="#060">${g}</text>`);
  }
  for (const o of m.obstaculos ?? []) s.push(`<rect x="${o.x0*3.6}" y="${o.y0*4.8}" width="${(o.x1-o.x0)*3.6}" height="${(o.y1-o.y0)*4.8}" fill="#f00" fill-opacity="0.18" stroke="#f00" stroke-width="1"/><text x="${o.x0*3.6+1}" y="${o.y1*4.8-2}" font-size="7" fill="#b00">${o.tipo}</text>`);
  const caja = (k: string, p: any, c: string) => {
    if (!p) return;
    const a = p.ancho ?? 5, w = a*3.6, h = a*3.6; // logotipo cuadrado en px
    s.push(`<rect x="${p.x*3.6-w/2}" y="${p.y*4.8-h/2}" width="${w}" height="${h}" fill="none" stroke="${c}" stroke-width="1.5" transform="rotate(${p.giro??0} ${p.x*3.6} ${p.y*4.8})"/><text x="${p.x*3.6-w/2}" y="${p.y*4.8-h/2-1}" font-size="7" fill="${c}">${k}</text>`);
  };
  for (const [k, p] of Object.entries(m)) if (k !== "zonas" && k !== "obstaculos" && k !== "manga") caja(k, p, "#00f");
  for (const [k, p] of Object.entries(m.zonas ?? {})) caja(k, p, "#f0f");
  s.push(`<text x="4" y="${OH-4}" font-size="11" fill="#000" stroke="#fff" stroke-width="0.3">${foto}</text>`);
  return sharp(base).composite([{ input: Buffer.from(`<svg width="${OW}" height="${OH}" xmlns="http://www.w3.org/2000/svg">${s.join("")}</svg>`) }]).png().toBuffer();
}
async function main() {
  const bufs = await Promise.all(fotos.map(una));
  const cols = Math.min(4, bufs.length), filas = Math.ceil(bufs.length / cols);
  await sharp({ create: { width: cols*OW, height: filas*OH, channels: 3, background: "#fff" } })
    .composite(bufs.map((b, i) => ({ input: b, left: (i%cols)*OW, top: Math.floor(i/cols)*OH }))).png().toFile(salida!);
}
void main();
