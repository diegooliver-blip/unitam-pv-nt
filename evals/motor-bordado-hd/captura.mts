/* Captura del laboratorio (con `npm run lab:motor-hd` corriendo en :4194):
 *   tsx evals/motor-bordado-hd/captura.mts <prefijoSalida>
 * Saca lado a lado PB534|PB532 al mismo tamaño y acercamientos al 300 %. */
import { chromium } from "playwright";
import sharp from "sharp";
const out = process.argv[2]!;
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1 });
const errores: string[] = [];
pg.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning") errores.push(m.text());
});
await pg.goto("http://localhost:4194/lab.html?pb532=/PB532.jpg&pb534=/PB534.jpg");
await pg.waitForFunction(() => (window as unknown as { __lab?: unknown }).__lab, null, {
  timeout: 180000,
});
const lab = await pg.evaluate(() => (window as unknown as { __lab: unknown }).__lab);
console.log(JSON.stringify(lab, null, 1));
console.log("consola:", errores);
await pg.setViewportSize({ width: 1536, height: 1600 });
await pg.screenshot({ path: `${out}-lab.png`, fullPage: true });
// lado a lado: PB534 y PB532 render en celdas idénticas (mismo tamaño)
const figs = pg.locator("figure");
await figs.nth(0).screenshot({ path: `${out}-pb534.png` });
await figs.nth(1).screenshot({ path: `${out}-pb532.png` });
const a = await sharp(`${out}-pb534.png`).metadata();
await sharp({
  create: { width: a.width! * 2 + 8, height: a.height!, channels: 3, background: "#ffffff" },
})
  .composite([
    { input: `${out}-pb534.png`, left: 0, top: 0 },
    { input: `${out}-pb532.png`, left: a.width! + 8, top: 0 },
  ])
  .png()
  .toFile(`${out}-lado-a-lado.png`);
// acercamiento al 300 % del render HD (dataURL a resolución nativa) en el centro
const src = await figs.nth(1).locator("img").getAttribute("src");
const buf = Buffer.from(src!.split(",")[1]!, "base64");
const m = await sharp(buf).metadata();
const cw = 260,
  ch = 180;
await sharp(buf)
  .flatten({ background: "#efeeea" })
  .extract({
    left: Math.round(m.width! * 0.52),
    top: Math.round(m.height! * 0.3),
    width: cw,
    height: ch,
  })
  .resize(cw * 3, ch * 3, { kernel: "nearest" })
  .toFile(`${out}-zoom300.png`);
await sharp(buf)
  .flatten({ background: "#efeeea" })
  .extract({
    left: Math.round(m.width! * 0.12),
    top: Math.round(m.height! * 0.42),
    width: cw,
    height: ch,
  })
  .resize(cw * 3, ch * 3, { kernel: "nearest" })
  .toFile(`${out}-zoom300-letras.png`);
await b.close();
