import sharp from "sharp";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { fotoDe } from "@/lib/fotos";
import { posicionDeClave, vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { ELECCION_INICIAL } from "@/lib/calculo";
import { encuadreEnVista } from "@/lib/bordado";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";

const skus = process.argv[3]!.split(",");
const out = process.argv[2]!;
const W = 300, H = 400;
async function main() {
  const tiles: sharp.OverlayOptions[] = [];
  let row = 0;
  for (const sku of skus) {
    const p = PRENDAS.find((x) => x.sku === sku)!;
    const foto = fotoDe(p.foto || sku)!;
    const porVista = new Map<string, string[]>();
    for (const x of posicionesDeLaPrenda(sku, { soloBordado: true }).posiciones) {
      const clave = `${x.linea}${x.sublinea}${x.clave}`;
      const pos = posicionesParaDibujar({ [clave]: ELECCION_INICIAL }, sku)[0]; if (!pos) continue;
      const n = (pos as { calibradaPara?: string }).calibradaPara ?? pos.nombre;
      if (!/Manga|Puño|Cuello/.test(n)) continue;
      const v = vistaDeLaPosicion(pos);
      const propia = foto.vistas.find((q) => q[0] === v);
      const mv = propia ? v : "Frente";
      const e = encuadreEnVista(pos, mv);
      const col = /Manga/.test(n) ? "red" : /Puño/.test(n) ? "blue" : "lime";
      const w = (e.anchoMaxPct / 100) * W, h = w * 0.75;
      const cx = (e.xPct / 100) * W, cy = (e.yPct / 100) * H;
      const r = `<rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" fill="none" stroke="${col}" stroke-width="2" transform="rotate(${e.giroGrados} ${cx} ${cy})"/>`;
      (porVista.get(mv) ?? porVista.set(mv, []).get(mv)!).push(r);
    }
    let col = 0;
    for (const [v, src] of foto.vistas) {
      if (!["Frente", "Espalda", "Lateral izquierdo", "Lateral derecho"].includes(v)) continue;
      const img = await sharp(`public${src}`).resize(W, H, { fit: "cover" }).composite([{ input: Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${(porVista.get(v) ?? []).join("")}<text x="4" y="14" font-size="12" fill="black">${sku} ${v}</text></svg>`) }]).png().toBuffer();
      tiles.push({ input: img, left: col * W, top: row * H }); col++;
    }
    row++;
  }
  await sharp({ create: { width: 4 * W, height: row * H, channels: 3, background: "white" } }).composite(tiles).jpeg({ quality: 80 }).toFile(out);
}
void main();
