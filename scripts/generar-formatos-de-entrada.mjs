/* LOS ARCHIVOS DE PRUEBA DE LA ENTRADA DE IMAGEN · uno por formato.
 *
 * Todos salen del MISMO logotipo de prueba (`evals/logos-de-prueba/01-recorte.png`,
 * 480 × 360, con el blanco vuelto transparente), para que la prueba e2e compare lo mismo en
 * cada formato: si un formato llega distinto, es el formato, no el arte.
 *
 *   node scripts/generar-formatos-de-entrada.mjs
 *
 * El HEIC no lo puede escribir `sharp` (su libvips precompilado solo trae el
 * codificador AV1, no el HEVC). Lo escribe `pillow-heif` con Python, que sí
 * trae libheif + x265: es un HEIC real, no un PNG renombrado. Si no hay
 * Python o `uv`, se avisa y la prueba de HEIC se salta diciendo por qué.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";

const ORIGEN = "evals/logos-de-prueba/01-recorte.png";
const DESTINO = "e2e/fixtures/formatos";
mkdirSync(DESTINO, { recursive: true });

/* El logotipo de prueba es opaco sobre blanco. Para que «PNG con alfa» lo sea
 * de verdad, el blanco se vuelve transparente: así se prueba que la
 * transparencia sobrevive a la puerta (PNG, WEBP, GIF, AVIF, TIFF, HEIC). */
const crudo = await sharp(ORIGEN).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
for (let i = 0; i < crudo.data.length; i += 4) {
  const d = crudo.data;
  if (d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245) d[i + 3] = 0;
}
const png = await sharp(crudo.data, { raw: crudo.info }).png().toBuffer();
const { width: ancho, height: alto } = await sharp(png).metadata();
const escribir = (nombre, buf) => {
  writeFileSync(join(DESTINO, nombre), buf);
  console.log(`  ${nombre.padEnd(22)} ${String(buf.length).padStart(7)} bytes`);
};

console.log(`Desde ${ORIGEN} (${ancho} × ${alto})`);
escribir("logo.png", png);
escribir(
  "logo.jpg",
  await sharp(png).flatten({ background: "#ffffff" }).jpeg({ quality: 92 }).toBuffer(),
);

/* ORIENTACIÓN EXIF 6: los píxeles se guardan girados 90° a la izquierda
 * (360 × 480) y la etiqueta dice «gíralo 90° a la derecha para verlo». Bien
 * leído sale apaisado, 480 × 360; si se ignora la etiqueta sale de pie. Es
 * exactamente lo que hace la cámara de un celular sostenido de lado. */
escribir(
  "logo-exif-6.jpg",
  await sharp(png)
    .flatten({ background: "#ffffff" })
    .rotate(-90)
    .withMetadata({ orientation: 6 })
    .jpeg({ quality: 92 })
    .toBuffer(),
);
escribir("logo.webp", await sharp(png).webp({ lossless: true }).toBuffer());
escribir("logo.gif", await sharp(png).gif().toBuffer());
escribir("logo.avif", await sharp(png).avif({ quality: 70 }).toBuffer());
escribir("logo.tiff", await sharp(png).tiff({ compression: "lzw" }).toBuffer());

/* BMP de 24 bits a mano: `sharp` no escribe BMP y el formato es trivial. */
{
  const { data, info } = await sharp(png)
    .flatten({ background: "#ffffff" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const fila = Math.ceil((info.width * 3) / 4) * 4;
  const cuerpo = fila * info.height;
  const bmp = Buffer.alloc(54 + cuerpo);
  bmp.write("BM", 0, "ascii");
  bmp.writeUInt32LE(54 + cuerpo, 2);
  bmp.writeUInt32LE(54, 10);
  bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(info.width, 18);
  bmp.writeInt32LE(info.height, 22);
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(24, 28);
  bmp.writeUInt32LE(cuerpo, 34);
  for (let y = 0; y < info.height; y++) {
    const fuente = (info.height - 1 - y) * info.width * info.channels;
    for (let x = 0; x < info.width; x++) {
      const i = fuente + x * info.channels;
      const o = 54 + y * fila + x * 3;
      bmp[o] = data[i + 2];
      bmp[o + 1] = data[i + 1];
      bmp[o + 2] = data[i];
    }
  }
  escribir("logo.bmp", bmp);
}

/* SVG ESCRITO A MANO, con lo que un SVG hostil traería: un `<script>`, un
 * `onload` y una referencia externa. El normalizador los tiene que quitar
 * antes de dibujarlo, y el dibujo tiene que salir igual. */
escribir(
  "logo.svg",
  Buffer.from(
    `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="240" height="180" viewBox="0 0 240 180" onload="alert(1)">
  <script>alert("no se ejecuta")</script>
  <image href="https://example.invalid/rastreo.png" width="1" height="1"/>
  <circle cx="90" cy="90" r="70" fill="#143c8c"/>
  <rect x="120" y="50" width="100" height="80" rx="12" fill="#c81414"/>
  <path d="M60 90 L90 60 L120 90 L90 120 Z" fill="#ffffff"/>
</svg>
`,
    "utf8",
  ),
);

/* PDF de una página con el PNG adentro, a 72 dpi: 480 × 360 pt. */
{
  const doc = await PDFDocument.create();
  const imagen = await doc.embedPng(png);
  const pagina = doc.addPage([ancho, alto]);
  pagina.drawImage(imagen, { x: 0, y: 0, width: ancho, height: alto });
  escribir("logo.pdf", Buffer.from(await doc.save()));
}

/* UN PNG DAÑADO: los bytes mágicos dicen PNG y lo demás es basura. (Truncarlo
 * no basta: Chrome dibuja un PNG cortado a medias, con lo que alcanzó a leer.)
 * Es el «archivo dañado» que tiene que dar un mensaje, no una pantalla quieta. */
escribir("logo-danado.png", Buffer.concat([png.subarray(0, 8), Buffer.alloc(192, 0x5a)]));

/* HEIC con Python. */
try {
  execFileSync(
    "uv",
    [
      "run",
      "--quiet",
      "--with",
      "pillow-heif",
      "--with",
      "pillow",
      "python",
      "-c",
      "import sys;from PIL import Image;import pillow_heif;pillow_heif.register_heif_opener();" +
        "Image.open(sys.argv[1]).save(sys.argv[2],quality=85)",
      join(DESTINO, "logo.png"),
      join(DESTINO, "logo.heic"),
    ],
    { stdio: "inherit" },
  );
  if (existsSync(join(DESTINO, "logo.heic"))) console.log("  logo.heic              (pillow-heif)");
} catch {
  console.warn("  logo.heic              NO SE GENERÓ: hace falta `uv` con Python (pillow-heif).");
}
