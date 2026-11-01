/* REJILLA PARA MEDIR UNA FOTO DE PRENDA (calibración por modelo, 2026-10-21).
 *
 * Recorta la foto a la caja 3:4 que enseña la pantalla (`object-cover`,
 * franja central) y le pinta una rejilla en % de esa caja: línea cada 5 %
 * (rotulada) y, con `--zoom x0,y0,x1,y1`, sólo esa zona ampliada con línea
 * cada 1 %. Las coordenadas que se leen aquí son las mismas que usa
 * `calibracion-por-modelo.ts` para dibujar.
 *
 *   npx tsx scripts/calibrar-modelos/rejilla.ts <foto sin .webp> <salida.png> [--zoom 0,0,50,40]
 */
import sharp from "sharp";

const [foto, salida, ...resto] = process.argv.slice(2);
const zi = resto.indexOf("--zoom");
const zoom = zi >= 0 ? resto[zi + 1]!.split(",").map(Number) : [0, 0, 100, 100];
const [x0, y0, x1, y1] = zoom as [number, number, number, number];

async function main() {
  const img = sharp(`public/prendas/${foto}.webp`);
  const { width: W = 0, height: H = 0 } = await img.metadata();
  const alto = Math.round((W * 4) / 3);
  const top = Math.round((H - alto) / 2);
  const caja = await img.extract({ left: 0, top, width: W, height: alto }).toBuffer();
  const ex = {
    left: Math.round((x0 / 100) * W),
    top: Math.round((y0 / 100) * alto),
    width: Math.round(((x1 - x0) / 100) * W),
    height: Math.round(((y1 - y0) / 100) * alto),
  };
  const OW = 900;
  const OH = Math.round((OW * ex.height) / ex.width);
  const paso = x1 - x0 <= 40 ? 1 : 5;
  const lineas: string[] = [];
  const px = (x: number) => ((x - x0) / (x1 - x0)) * OW;
  const py = (y: number) => ((y - y0) / (y1 - y0)) * OH;
  for (let x = Math.ceil(x0); x <= x1; x++) {
    if (x % paso) continue;
    const fuerte = x % (paso * 5) === 0;
    lineas.push(
      `<line x1="${px(x)}" y1="0" x2="${px(x)}" y2="${OH}" stroke="${fuerte ? "#e00" : "#f88"}" stroke-width="${fuerte ? 1.4 : 0.6}" opacity="0.8"/>`,
    );
    if (fuerte || paso === 5)
      lineas.push(
        `<text x="${px(x) + 2}" y="12" font-size="11" fill="#c00" font-family="Arial">${x}</text>`,
      );
  }
  for (let y = Math.ceil(y0); y <= y1; y++) {
    if (y % paso) continue;
    const fuerte = y % (paso * 5) === 0;
    lineas.push(
      `<line x1="0" y1="${py(y)}" x2="${OW}" y2="${py(y)}" stroke="${fuerte ? "#00c" : "#88f"}" stroke-width="${fuerte ? 1.4 : 0.6}" opacity="0.8"/>`,
    );
    if (fuerte || paso === 5)
      lineas.push(
        `<text x="2" y="${py(y) - 2}" font-size="11" fill="#00c" font-family="Arial">${y}</text>`,
      );
  }
  await sharp(caja)
    .extract(ex)
    .resize(OW, OH)
    .composite([
      {
        input: Buffer.from(
          `<svg width="${OW}" height="${OH}" xmlns="http://www.w3.org/2000/svg">${lineas.join("")}</svg>`,
        ),
      },
    ])
    .png()
    .toFile(salida!);
}
void main();
