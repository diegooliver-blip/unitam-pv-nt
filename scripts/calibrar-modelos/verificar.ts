/* HOJA DE VERIFICACIÓN de las medidas por modelo: pinta cada punto medido
 * (cuello, manga, puño, atrás del cuello) como la caja que ocuparía el
 * logotipo, sobre la caja 3:4 de su foto.
 *
 *   npx tsx scripts/calibrar-modelos/verificar.ts <medidas.json> <salida.jpg> [foto1,foto2,...]
 */
import sharp from "sharp";
import { readFileSync } from "node:fs";

type Pt = { x: number; y: number; ancho?: number; giro?: number } | null | undefined;
const [archivo, salida, lista] = process.argv.slice(2);
const medidas = JSON.parse(readFileSync(archivo!, "utf8")) as Record<string, Record<string, unknown>>;
const fotos = lista ? lista.split(",") : Object.keys(medidas);
const W = 300;
const H = 400;
const COLOR: Record<string, string> = {
  cuelloDer: "#00b000", cuelloIzq: "#00b000", cuelloAtras: "#00b000",
  mangaDer: "#e00000", mangaIzq: "#e00000", manga: "#e00000",
  punoDer: "#0040ff", punoIzq: "#0040ff", puno: "#0040ff",
};
async function main() {
  const tiles: sharp.OverlayOptions[] = [];
  for (const [i, foto] of fotos.entries()) {
    const m = medidas[foto] ?? {};
    const img = sharp(`public/prendas/${foto}.webp`);
    const { width: FW = 0, height: FH = 0 } = await img.metadata();
    const alto = Math.round((FW * 4) / 3);
    const cajas: string[] = [];
    for (const [k, v] of Object.entries(m)) {
      const p = v as Pt;
      if (!p || typeof p !== "object" || typeof p.x !== "number") continue;
      const w = ((p.ancho ?? 5) / 100) * W;
      const h = w * 0.75;
      const cx = (p.x / 100) * W;
      const cy = (p.y / 100) * H;
      const c = COLOR[k] ?? "#ff00ff";
      cajas.push(`<rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" fill="none" stroke="${c}" stroke-width="2" transform="rotate(${p.giro ?? 0} ${cx} ${cy})"/><circle cx="${cx}" cy="${cy}" r="2" fill="${c}"/>`);
    }
    const tipo = typeof m.manga === "string" ? ` · ${m.manga}` : "";
    const buf = await img
      .extract({ left: 0, top: Math.round((FH - alto) / 2), width: FW, height: alto })
      .resize(W, H)
      .composite([{ input: Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><rect width="${W}" height="16" fill="white" opacity="0.8"/><text x="3" y="12" font-size="11" font-family="Arial">${foto}${tipo}</text>${cajas.join("")}</svg>`) }])
      .png()
      .toBuffer();
    tiles.push({ input: buf, left: (i % 4) * W, top: Math.floor(i / 4) * H });
  }
  const filas = Math.ceil(fotos.length / 4);
  await sharp({ create: { width: 4 * W, height: filas * H, channels: 3, background: "white" } })
    .composite(tiles)
    .jpeg({ quality: 82 })
    .toFile(salida!);
}
void main();
