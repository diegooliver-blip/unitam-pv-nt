/* VERIFICAR A OJO LA TRADUCCIÓN REGIÓN DEL NT → DIBUJO (2026-11-18).
 *
 * Pinta cada región de pvuRegionPrenda sobre su dibujo del NT con `deRegionNtAPixelDibujo`
 * (rojo = control en ejecución 426×315.25, el que usa la app) y, para comparar, con las
 * hipótesis descartadas (azul = 568×388 del Designer sin reescalar; verde = 426×291, reescalado
 * parejo 0.75). Escribe PNG a <salida>/<Clase>__<vista>.png.
 *
 *   npx tsx scripts/calibrar-modelos/nt/verificar-dibujos-nt.ts <salida> [Clase/vista ...]
 */
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CONTROL_DISENO, CONTROL_NT, deRegionNtAPixelDibujo } from "../../../src/lib/calibracion/nt-dibujo";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const sharp = createRequire(`${RAIZ}/package.json`)("sharp");
const j = JSON.parse(readFileSync(`${RAIZ}/datos-reales/derivados/nt-regiones.json`, "utf8"));
const salida = process.argv[2];
if (!salida) throw new Error("falta carpeta de salida");
const POR_OMISION = [
  "PT_CAMISA/vista_frente_camisa",
  "PT_CAMISA/vista_espalda_camisa",
  "PT_BLUSA/vista_frente",
  "PT_PLAYERA/vista_frente_polo",
  "PT_PLAYERA/vista_espalda_polo_ml",
  "PT_OVEROL/vista_frente_overol",
  "PT_OVEROL/vista_espalda_overol",
  "PT_RESTAUR/vista_frente_filipina_basica",
  "PT_HOSPITA/vista_frente_quirur_basico_cab",
  "PT_BATA/vista_espalda_lab",
  "PT_CHAMARR/vista_frente_cazadora",
  "PT_HOSPITA/vista_frente_cubreboca",
];
const lista = process.argv.slice(3).length ? process.argv.slice(3) : POR_OMISION;
const HIPOTESIS = [
  { color: "#e00000", control: CONTROL_NT },
  { color: "#0050ff", control: CONTROL_DISENO },
  { color: "#00a000", control: { ancho: 426, alto: 291 } },
];

mkdirSync(salida, { recursive: true });
for (const k of lista) {
  const d = j.dibujos[k];
  if (!d?.archivo) {
    console.log("sin dibujo", k);
    continue;
  }
  const W = 900;
  const esc = W / d.ancho;
  const H = Math.round(d.alto * esc);
  const regs = (j.regiones as { Id_Clase: string; vista_nombre: string; NombreRegion: string; PoscTop: number; PoscLeft: number; Id_Region: number }[]).filter(
    (r) => `${r.Id_Clase}/${r.vista_nombre}` === k,
  );
  let svg = "";
  for (const [i, h] of HIPOTESIS.entries()) {
    for (const r of regs) {
      const p = deRegionNtAPixelDibujo(r, d.ancho, d.alto, h.control);
      const x = p.px * esc;
      const y = p.py * esc;
      svg += `<circle cx="${x}" cy="${y}" r="${i === 0 ? 7 : 4}" fill="${h.color}" fill-opacity="${i === 0 ? 0.85 : 0.6}"/>`;
      if (i === 0) {
        const t = `${r.Id_Region} ${r.NombreRegion}`.replace(/&/g, "&amp;").replace(/</g, "&lt;");
        svg += `<text x="${x + 9}" y="${y + 4}" font-size="14" font-family="Arial" fill="#000" stroke="#fff" stroke-width="3" paint-order="stroke">${t}</text>`;
        console.log(k, r.Id_Region, r.NombreRegion, `x=${p.x.toFixed(1)}% y=${p.y.toFixed(1)}%`, p.fuera ? "FUERA" : "");
      }
    }
  }
  const capa = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${svg}</svg>`);
  const out = `${salida}/${k.replace("/", "__")}.png`;
  await sharp(`${RAIZ}/datos-reales/derivados/nt-dibujos/${d.archivo}`)
    .resize(W, H)
    .flatten({ background: "#fff" })
    .composite([{ input: capa }])
    .png()
    .toFile(out);
}
