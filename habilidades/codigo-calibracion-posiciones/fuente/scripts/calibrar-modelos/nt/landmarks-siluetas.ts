/* LANDMARKS DE SILUETA · dibujos del NT (y fotos para revisar)
 *
 * Corre src/lib/calibracion/silueta-prenda.ts sobre TODOS los dibujos de
 * datos-reales/derivados/nt-dibujos/ y escribe nt-dibujos/landmarks.json.
 * Cada imagen se reduce a 700 px por el lado largo antes de medir (los
 * landmarks van en %, así que no cambia el resultado y los dibujos de 2 500 px
 * no tardan).
 *
 * Uso:
 *   npx tsx scripts/calibrar-modelos/nt/landmarks-siluetas.ts
 *   npx tsx scripts/calibrar-modelos/nt/landmarks-siluetas.ts --pintar <dir> [--fotos SKU-frente,...]
 * Con --pintar deja PNG con los puntos encima (16 dibujos variados y las fotos
 * pedidas, o 16 fotos de frente variadas). Esos PNG van al scratchpad, no al repo.
 */
import { readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";
import sharp from "sharp";
import {
  landmarksDeImagen,
  type Landmarks,
  type ModoSilueta,
  type Punto,
} from "../../../src/lib/calibracion/silueta-prenda";

const DIR = "datos-reales/derivados/nt-dibujos";
const LADO_MAX = 700;

export async function cargar(ruta: string) {
  const img = sharp(ruta).flatten({ background: "#ffffff" }).ensureAlpha();
  const meta = await sharp(ruta).metadata();
  const W0 = meta.width ?? 1;
  const H0 = meta.height ?? 1;
  const k = Math.min(1, LADO_MAX / Math.max(W0, H0));
  const { data, info } = await img
    .resize(Math.round(W0 * k), Math.round(H0 * k))
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8Array(data) };
}

export async function medir(ruta: string, modo: ModoSilueta | "auto"): Promise<Landmarks> {
  return landmarksDeImagen(await cargar(ruta), modo);
}

function listar(dir: string): string[] {
  const out: string[] = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...listar(p));
    else if (/\.(jpe?g|png)$/i.test(f)) out.push(p);
  }
  return out.sort();
}

async function pintar(ruta: string, modo: ModoSilueta, L: Landmarks, salida: string) {
  const meta = await sharp(ruta).metadata();
  const W = meta.width ?? 1;
  const H = meta.height ?? 1;
  const r = Math.max(4, Math.round(Math.max(W, H) / 120));
  const P = (p: Punto | null | undefined, color: string, et: string) =>
    p
      ? `<circle cx="${(p.x / 100) * W}" cy="${(p.y / 100) * H}" r="${r}" fill="${color}" stroke="#000" stroke-width="${r / 4}"/>` +
        `<text x="${(p.x / 100) * W + r * 1.3}" y="${(p.y / 100) * H}" font-size="${r * 2.4}" fill="${color}" stroke="#fff" stroke-width="${r / 5}" font-family="Arial" font-weight="bold">${et}</text>`
      : "";
  const partes: string[] = [];
  const c = L.caja;
  partes.push(
    `<rect x="${(c.x0 / 100) * W}" y="${(c.y0 / 100) * H}" width="${((c.x1 - c.x0) / 100) * W}" height="${((c.y1 - c.y0) / 100) * H}" fill="none" stroke="#999" stroke-dasharray="8 6" stroke-width="${r / 3}"/>`,
  );
  partes.push(
    `<line x1="${(L.eje / 100) * W}" y1="0" x2="${(L.eje / 100) * W}" y2="${H}" stroke="#0a0" stroke-width="${r / 3}" stroke-dasharray="10 6"/>`,
  );
  partes.push(P(L.cuello?.arriba, "#0a0", "cA"), P(L.cuello?.abajo, "#0a0", "cB"));
  partes.push(P(L.hombros.imgIzq, "#e00", "H"), P(L.hombros.imgDer, "#e00", "H"));
  partes.push(P(L.axilas.imgIzq, "#00e", "A"), P(L.axilas.imgDer, "#00e", "A"));
  if (L.bastilla)
    partes.push(
      P(L.bastilla.izq, "#e0e", "B"),
      P(L.bastilla.centro, "#e0e", "B"),
      P(L.bastilla.der, "#e0e", "B"),
    );
  for (const m of [L.mangas.imgIzq, L.mangas.imgDer])
    if (m) {
      partes.push(
        `<line x1="${(m.hombro.x / 100) * W}" y1="${(m.hombro.y / 100) * H}" x2="${(m.punta.x / 100) * W}" y2="${(m.punta.y / 100) * H}" stroke="#f80" stroke-width="${r / 2}"/>`,
      );
      partes.push(P(m.punta, "#f80", "P"));
    }
  partes.push(
    `<text x="10" y="${r * 3}" font-size="${r * 2.4}" fill="#000" font-family="Arial">${modo} · ${L.forma} · torso ${L.anchoTorsoAxilas ?? "?"}%${L.avisos.length ? " · " + L.avisos.length + " aviso(s)" : ""}</text>`,
  );
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${partes.join("")}</svg>`,
  );
  const base = await sharp(ruta)
    .flatten({ background: "#ffffff" })
    .composite([{ input: svg }])
    .png()
    .toBuffer();
  await sharp(base)
    .resize({ width: Math.min(W, 900) })
    .png()
    .toFile(salida);
}

async function main() {
  const args = process.argv.slice(2);
  const iP = args.indexOf("--pintar");
  const dirPintar = iP >= 0 ? args[iP + 1] : null;
  const iF = args.indexOf("--fotos");
  const fotosPedidas = iF >= 0 ? args[iF + 1].split(",") : null;

  const archivos = listar(DIR);
  const res: Record<string, Landmarks> = {};
  for (const ruta of archivos) {
    const clave = relative(DIR, ruta)
      .replace(/\\/g, "/")
      .replace(/\.(jpe?g|png)$/i, "");
    res[clave] = await medir(ruta, "auto");
  }
  const formas: Record<string, number> = {};
  for (const L of Object.values(res)) formas[L.forma] = (formas[L.forma] ?? 0) + 1;
  writeFileSync(
    join(DIR, "landmarks.json"),
    JSON.stringify(
      {
        _fuente:
          "Generado por scripts/calibrar-modelos/nt/landmarks-siluetas.ts con src/lib/calibracion/silueta-prenda.ts. Coordenadas en % del dibujo; lados de la IMAGEN (imgIzq/imgDer).",
        _resumen: { dibujos: archivos.length, formas },
        dibujos: res,
      },
      null,
      1,
    ),
  );
  console.log(`${archivos.length} dibujos →`, formas);

  if (dirPintar) {
    mkdirSync(dirPintar, { recursive: true });
    const paso = Math.max(1, Math.floor(archivos.length / 16));
    const muestra = archivos.filter((_, i) => i % paso === 0).slice(0, 16);
    for (const ruta of muestra) {
      const clave = relative(DIR, ruta)
        .replace(/\\/g, "/")
        .replace(/\.(jpe?g|png)$/i, "");
      await pintar(
        ruta,
        "dibujo",
        res[clave],
        join(dirPintar, "dib-" + clave.replace("/", "-") + ".png"),
      );
    }
    const todas = readdirSync("public/prendas").filter((f) => /-(frente|espalda)\.webp$/.test(f));
    const fotos = fotosPedidas
      ? fotosPedidas.map((f) => f + ".webp")
      : todas.filter((_, i) => i % Math.floor(todas.length / 16) === 0).slice(0, 16);
    for (const f of fotos) {
      const ruta = join("public/prendas", f);
      const L = await medir(ruta, "foto");
      await pintar(ruta, "foto", L, join(dirPintar, "foto-" + f.replace(".webp", ".png")));
    }
    console.log(`pintados ${muestra.length} dibujos y ${fotos.length} fotos en ${dirPintar}`);
  }
}

if (process.argv[1] && /landmarks-siluetas/.test(process.argv[1])) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
