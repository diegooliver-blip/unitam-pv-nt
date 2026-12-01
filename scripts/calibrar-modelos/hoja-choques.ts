/* HOJA DE CONTACTO DE LOS CHOQUES: la foto (caja 3:4) con las cajas de obstáculos (rojo), el
 * cuello (naranja) y el logotipo por omisión (azul; verde si no choca), para revisar a ojo.
 *
 *   npx tsx scripts/calibrar-modelos/hoja-choques.ts <carpeta> [MODELO ...] [--todas] [--solo-choques] */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { medidasDeLaVista } from "@/lib/calibracion-por-modelo";
import type { VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import { rectanguloGirado } from "@/lib/avisos-prenda/geometria";
import { auditar, cuelloDeLaFoto, type Caso } from "./auditar-choques";

const W = 450;
const H = 600;

async function hoja(
  foto: string,
  vista: VistaDeLaPrenda,
  sku: string,
  casos: Caso[],
  salida: string,
) {
  const img = sharp(`public/prendas/${foto}.webp`);
  const { width: w = 0, height: h = 0 } = await img.metadata();
  const alto = Math.round((w * 4) / 3);
  const base = await img
    .extract({
      left: 0,
      top: Math.max(0, Math.round((h - alto) / 2)),
      width: w,
      height: Math.min(h, alto),
    })
    .resize(W, H, { fit: "fill" })
    .png()
    .toBuffer();
  const px = (x: number) => (x * W) / 100;
  const py = (y: number) => (y * H) / 100;
  const els: string[] = [];
  for (let g = 10; g < 100; g += 10)
    els.push(
      `<line x1="${px(g)}" y1="0" x2="${px(g)}" y2="${H}" stroke="#888" stroke-width="0.5" stroke-dasharray="2,4"/>`,
      `<line x1="0" y1="${py(g)}" x2="${W}" y2="${py(g)}" stroke="#888" stroke-width="0.5" stroke-dasharray="2,4"/>`,
      `<text x="${px(g) + 1}" y="9" font-size="8" fill="#555">${g}</text><text x="1" y="${py(g) - 1}" font-size="8" fill="#555">${g}</text>`,
    );
  for (const o of medidasDeLaVista(sku, vista)?.obstaculos ?? [])
    els.push(
      `<rect x="${px(o.x0)}" y="${py(o.y0)}" width="${px(o.x1 - o.x0)}" height="${py(o.y1 - o.y0)}" fill="rgba(255,0,0,0.12)" stroke="red" stroke-width="1"/>`,
      `<text x="${px(o.x0) + 2}" y="${py(o.y0) + 9}" font-size="9" fill="red">${o.tipo}</text>`,
    );
  const c = cuelloDeLaFoto(sku, vista);
  if (c)
    els.push(
      `<rect x="${px(c[0])}" y="${py(c[1])}" width="${px(c[2] - c[0])}" height="${py(c[3] - c[1])}" fill="none" stroke="orange" stroke-width="1.5" stroke-dasharray="4,2"/>`,
    );
  for (const k of casos) {
    const r = rectanguloGirado(k.caja.cx, k.caja.cy, k.caja.ancho, k.caja.alto * 1, k.caja.giro);
    /* rectanguloGirado en % de ancho/alto (aquí basta: giro chico en torso). */
    const color = k.choques.length ? "#0050ff" : "#00a050";
    els.push(
      `<polygon points="${r.map(([x, y]) => `${px(x)},${py(y)}`).join(" ")}" fill="none" stroke="${color}" stroke-width="2"/>`,
      `<circle cx="${px(k.caja.cx)}" cy="${py(k.caja.cy)}" r="3" fill="${color}"/>`,
      `<text x="${px(k.caja.cx) - 18}" y="${py(k.caja.cy) - 4}" font-size="9" fill="${color}">${k.clave}</text>`,
    );
  }
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${els.join("")}</svg>`,
  );
  await sharp(base)
    .composite([{ input: svg }])
    .png()
    .toFile(salida);
}

async function main() {
  const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const carpeta = args[0]!;
  const modelos = args.slice(1);
  mkdirSync(carpeta, { recursive: true });
  const casos = await auditar({
    todas: process.argv.includes("--todas"),
    modelos: modelos.length ? modelos : undefined,
  });
  const porFoto = new Map<string, Caso[]>();
  for (const c of casos) porFoto.set(c.foto, [...(porFoto.get(c.foto) ?? []), c]);
  for (const [foto, cs] of porFoto) {
    if (process.argv.includes("--solo-choques") && !cs.some((c) => c.choques.length)) continue;
    await hoja(foto, cs[0]!.vista, cs[0]!.sku, cs, join(carpeta, `${foto}.png`));
  }
  console.log(`${porFoto.size} fotos`);
}
void main();
