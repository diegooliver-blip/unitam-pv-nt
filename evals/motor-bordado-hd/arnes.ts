/* Arnés visual del motor de bordado HD (no se enlaza en la app).
 * Uso: tsx evals/motor-bordado-hd/arnes.ts <carpetaSalida> [refPB534.jpg] [PB532.jpg]
 * Pinta lado a lado: referencia Wilcom (PB534), arte plano → render, y logos de
 * evals/logos-de-prueba. Las imágenes del NT NO se comitean: se pasan por ruta. */
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { renderBordadoHDNucleo, type ImagenRGBA } from "../../src/lib/bordado/motor-hd/nucleo";

const [salida, ref, plano] = process.argv.slice(2);
if (!salida) throw new Error("falta carpeta de salida");
mkdirSync(salida, { recursive: true });

// El fondo claro conectado a la orilla lo quita el núcleo (fondo: "auto"); el
// blanco DENTRO del diseño se borda. Aquí ya no se borra blanco a mano.
async function cargar(ruta: string): Promise<ImagenRGBA> {
  const { data, info } = await sharp(ruta, { density: 300 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const d = new Uint8ClampedArray(data);
  return { width: info.width, height: info.height, data: d };
}

async function sobreTela(img: ImagenRGBA): Promise<Buffer> {
  const { width: w, height: h } = img;
  const fondo = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const n = ((i * 2654435761) >>> 0) % 9;
    fondo[i * 3] = 238 + n;
    fondo[i * 3 + 1] = 238 + n;
    fondo[i * 3 + 2] = 236 + n;
  }
  const logo = await sharp(Buffer.from(img.data.buffer), {
    raw: { width: w, height: h, channels: 4 },
  })
    .png()
    .toBuffer();
  return sharp(fondo, { raw: { width: w, height: h, channels: 3 } })
    .composite([{ input: logo }])
    .png()
    .toBuffer();
}

const casos: { nombre: string; ruta: string; mm: number }[] = [];
if (plano) casos.push({ nombre: "PB532", ruta: plano, mm: 90 });
const base = "evals/logos-de-prueba";
for (const f of [
  "trazo-fiel/escudo.svg",
  "trazo-fiel/bordado-sans.svg",
  "trazo-fiel/texas-serif.svg",
  "trazo-fiel/obra808-sans.svg",
  "logo.svg",
  "01-recorte.png",
])
  casos.push({
    nombre: f.replace(/[/.]/g, "_"),
    ruta: join(base, f),
    mm: 90,
  });

const tiles: Buffer[] = [];
for (const c of casos) {
  try {
    const arte = await cargar(c.ruta);
    const t0 = performance.now();
    const { imagen, diag } = renderBordadoHDNucleo(arte, { ladoMayor: 1000, anchoMm: c.mm });
    const ms = performance.now() - t0;
    let sat = 0,
      tat = 0;
    for (const v of diag.tipo) {
      if (v === 1) sat++;
      else if (v === 2) tat++;
    }
    console.log(
      `${c.nombre}: ${imagen.width}x${imagen.height} ${ms.toFixed(0)} ms hilos=${diag.hilos.join(",")} satin=${sat} tatami=${tat}`,
    );
    const png = await sobreTela(imagen);
    await sharp(png).toFile(join(salida, `${c.nombre}.png`));
    // recorte al 100 % para ver hilos
    const cw = Math.min(400, imagen.width),
      ch = Math.min(400, imagen.height);
    await sharp(png)
      .extract({
        left: Math.floor((imagen.width - cw) / 2),
        top: Math.floor((imagen.height - ch) / 2),
        width: cw,
        height: ch,
      })
      .toFile(join(salida, `${c.nombre}-zoom.png`));
    tiles.push(
      await sharp(png).resize(600, 600, { fit: "contain", background: "#ffffff" }).png().toBuffer(),
    );
  } catch (e) {
    console.log(`${c.nombre}: ERROR ${(e as Error).message}`);
  }
}
if (ref)
  tiles.unshift(
    await sharp(ref).resize(600, 600, { fit: "contain", background: "#ffffff" }).png().toBuffer(),
  );
const cols = 4,
  filas = Math.ceil(tiles.length / cols);
await sharp({
  create: { width: cols * 600, height: filas * 600, channels: 3, background: "#ffffff" },
})
  .composite(
    tiles.map((t, i) => ({ input: t, left: (i % cols) * 600, top: Math.floor(i / cols) * 600 })),
  )
  .png()
  .toFile(join(salida, "lado-a-lado.png"));
console.log("ok", salida);
