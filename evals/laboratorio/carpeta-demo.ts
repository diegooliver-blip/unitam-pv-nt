/* LABORATORIO · corre el pipeline de la app sobre una CARPETA de fotos reales
 * y deja una lámina por foto para revisarla a ojo.
 *
 *   npx tsx evals/laboratorio/carpeta-demo.ts --entrada "<carpeta>" --salida "<carpeta>" [--solo nombre]
 *
 * El mismo camino Node que `correr-banco.ts` (detector ONNX → localizar →
 * `prepararDesdeLaLocalizacion`), y después lo que viaja al NT: la máscara del
 * limpio → `contornoDe` (≤ 8 vértices) y los hilos con `leerColoresDeDatos`.
 *
 * Lámina: [foto con la caja del logo] | [limpio sobre magenta + contorno al NT]
 * | [colores planos + paleta]. Más `resumen.json` con las cifras por foto. */

import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import sharp from "sharp";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararDesdeLaLocalizacion } from "@/lib/vector/pipeline-logotipo";
import {
  CONTRATO_DEL_DETECTOR,
  detectarLogotipos,
  type Ejecutor,
  type SalidaCruda,
} from "@/lib/vector/detector-logotipo";
import type { ImagenRgba } from "@/lib/vector/pre-analisis";
import { leerColoresDeDatos } from "@/lib/leer-colores";
import { aColoresPlanos, rgbDeHilo } from "@/lib/paquete-arte/diseno";
import { contornoDe, mascaraDe } from "@/lib/logo-trazo";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i < 0 ? null : (process.argv[i + 1] ?? "");
};
const ENTRADA = arg("entrada")!;
const SALIDA = arg("salida")!;
const SOLO = arg("solo");
mkdirSync(SALIDA, { recursive: true });
const MODELO = join(import.meta.dirname, "..", "..", "public", "modelos", "detector-logotipo.onnx");

async function aRgba(ruta: string): Promise<ImagenRgba> {
  const { data, info } = await sharp(ruta, { animated: false })
    .flatten({ background: "#ffffff" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}

const ort = await import("onnxruntime-node");
const sesion = await ort.InferenceSession.create(MODELO);
const nombre = CONTRATO_DEL_DETECTOR.entrada ?? sesion.inputNames[0]!;
const ejecutar: Ejecutor = async (entrada, forma) =>
  (await sesion.run({
    [nombre]: new ort.Tensor("float32", entrada, forma as number[]),
  })) as unknown as SalidaCruda;

const ALTO = 360;
const png = (img: ImagenRgba) =>
  sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), {
    raw: { width: img.width, height: img.height, channels: 4 },
  });
const panel = async (b: sharp.Sharp, fondo = "#ff00ff") =>
  sharp(await b.png().toBuffer())
    .resize({ height: ALTO, width: ALTO, fit: "contain", background: fondo })
    .flatten({ background: fondo })
    .png()
    .toBuffer();

const fotos = readdirSync(ENTRADA).filter((f) => /\.(jpe?g|png|gif|webp)$/i.test(f));
const resumen: Record<string, unknown>[] = [];
for (const f of fotos) {
  if (SOLO && !f.includes(SOLO)) continue;
  const id = (basename(f, extname(f)) + extname(f).replace(".", "-"))
    .replace(/[^\w-]+/g, "_")
    .slice(0, 40);
  try {
    const foto = await aRgba(join(ENTRADA, f));
    const t0 = performance.now();
    const dets = await detectarLogotipos(foto, ejecutar);
    const loc = localizarYPreAnalizar(foto, dets, null);
    const r = prepararDesdeLaLocalizacion(loc);
    const ms = Math.round(performance.now() - t0);
    const p = loc.preAnalisis;
    const c = p.diagnostico.logo.caja;

    /* Panel 1: la foto con la caja que se tomó como logotipo. */
    const W = foto.width,
      H = foto.height;
    const caja = c
      ? `<rect x="${c.x}" y="${c.y}" width="${c.ancho}" height="${c.alto}" fill="none" stroke="#00c800" stroke-width="${Math.max(2, W / 150)}"/>`
      : "";
    const p1 = await panel(
      png(foto).composite([
        { input: Buffer.from(`<svg width="${W}" height="${H}">${caja}</svg>`) },
      ]),
      "#ffffff",
    );

    /* Panel 2: el limpio y el contorno que viaja al NT. */
    const ac = r.alContorno;
    let p2: Buffer, p3: Buffer;
    let hilos: string[] = [];
    let vertices = 0;
    let tintaFrac = 0;
    if (ac) {
      const img = ac.imagen;
      const tinta = Array.from(
        { length: img.width * img.height },
        (_, i) => img.data[i * 4 + 3]! >= 128,
      );
      tintaFrac = tinta.filter(Boolean).length / tinta.length;
      const k = contornoDe(mascaraDe(img.width, img.height, tinta));
      vertices = k.vertices.length;
      const poli = k.vertices.map((v) => `${v.x},${v.y}`).join(" ");
      const sw = Math.max(2, img.width / 120);
      const puntos = k.vertices
        .map(
          (v) =>
            `<circle cx="${v.x}" cy="${v.y}" r="${sw * 2}" fill="#ffd400" stroke="#000" stroke-width="${sw / 2}"/>`,
        )
        .join("");
      p2 = await panel(
        png(img).composite([
          {
            input: Buffer.from(
              `<svg width="${img.width}" height="${img.height}"><polygon points="${poli}" fill="none" stroke="#ffd400" stroke-width="${sw}"/>${puntos}</svg>`,
            ),
          },
        ]),
      );
      const mapa = leerColoresDeDatos({
        data: new Uint8ClampedArray(img.data),
        width: img.width,
        height: img.height,
        colorSpace: "srgb",
      } as ImageData);
      hilos = (mapa?.areas ?? []).map((a) => `${a.hiloRgb}`);
      const paleta = (mapa?.areas ?? [])
        .map((a) => rgbDeHilo(a.hiloRgb))
        .filter((x): x is [number, number, number] => x !== null);
      const planos = paleta.length ? aColoresPlanos(img, paleta) : img;
      const muestras = paleta
        .map(
          (rgb, i) =>
            `<rect x="${4 + i * 30}" y="4" width="26" height="26" fill="rgb(${rgb.join(",")})" stroke="#000"/>`,
        )
        .join("");
      p3 = await sharp(await panel(png(planos), "#ffffff"))
        .composite([
          {
            input: Buffer.from(`<svg width="${ALTO}" height="34">${muestras}</svg>`),
            top: 0,
            left: 0,
          },
        ])
        .png()
        .toBuffer();
    } else {
      p2 = await panel(png(r.recorte), "#888888");
      p3 = await panel(png(r.recorte), "#888888");
    }
    const ancho1 = (await sharp(p1).metadata()).width!;
    const ancho2 = (await sharp(p2).metadata()).width!;
    const ancho3 = (await sharp(p3).metadata()).width!;
    await sharp({
      create: {
        width: ancho1 + ancho2 + ancho3 + 20,
        height: ALTO,
        channels: 3,
        background: "#333",
      },
    })
      .composite([
        { input: p1, left: 0, top: 0 },
        { input: p2, left: ancho1 + 10, top: 0 },
        { input: p3, left: ancho1 + ancho2 + 20, top: 0 },
      ])
      .png()
      .toFile(join(SALIDA, `${id}.png`));
    const fila = {
      id,
      archivo: f,
      estado: r.estado,
      ruta: loc.deteccion.detector,
      caja: c ? [c.x, c.y, c.ancho, c.alto] : null,
      foto: [W, H],
      limpio: ac ? [ac.imagen.width, ac.imagen.height] : null,
      tintaFrac: Number(tintaFrac.toFixed(3)),
      vertices,
      hilos,
      problemas: p.problemas.map((x) => x.id),
      ms,
    };
    resumen.push(fila);
    console.log(
      `${id.padEnd(40)} ${r.estado.padEnd(14)} tinta ${(100 * tintaFrac).toFixed(0).padStart(3)}% v${vertices} hilos ${hilos.length} ${ms}ms`,
    );
  } catch (e) {
    resumen.push({ id, archivo: f, error: String(e) });
    console.log(`${id.padEnd(40)} ERROR ${String(e).slice(0, 120)}`);
  }
}
writeFileSync(
  join(SALIDA, SOLO ? `resumen-${SOLO.replace(/[^\w-]+/g, "_")}.json` : "resumen.json"),
  JSON.stringify(resumen, null, 2),
);
