/* LABORATORIO · calibración del rescate `rescateGiradoEnTela` (v13).
 *
 *   npx tsx evals/laboratorio/calibrar-tela-oscura.ts
 *
 * (El criterio relativo de «tela oscura» se probó y se rechazó el 2026-10-05;
 * ver la bitácora. Esta herramienta queda para la siguiente iteración.)
 *
 * Sólo la familia sintética `bordado-tela-oscura` (generar-banco.ts --solo
 * bordado-tela-oscura): las 7 fotos del negocio son validación. Simula lo que
 * pasa en la foto 03: la red ve SÓLO el símbolo de color. La caja del símbolo
 * sale de la máscara verdadera (los puntos con croma alto); se llama al
 * rescate con ella y se mide la caja que devuelve contra la verdad. */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { rescateGiradoEnTela } from "@/lib/vector/localizar-logotipo";
import { preAnalizar } from "@/lib/vector/pre-analisis";
import { type CasoDelBanco, iouCaja, leerMascara } from "./comun";

const AQUI = dirname(fileURLToPath(import.meta.url));
const banco = JSON.parse(readFileSync(join(AQUI, "banco.json"), "utf8")) as {
  casos: CasoDelBanco[];
};
const casos = banco.casos.filter((c) => c.categoria === "bordado-tela-oscura");
let aceptados = 0;
let buenos = 0;
for (const c of casos) {
  const { data, info } = await sharp(join(AQUI, c.foto))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const foto = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  const m = await leerMascara(join(AQUI, c.mascara!));
  let x0 = m.w,
    y0 = m.h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < m.h; y += 1)
    for (let x = 0; x < m.w; x += 1) {
      if (!m.m[y * m.w + x]) continue;
      const o = (y * m.w + x) * 4;
      const r = data[o]!,
        g = data[o + 1]!,
        b = data[o + 2]!;
      if (Math.max(r, g, b) - Math.min(r, g, b) < 50) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  const caja = { x: x0, y: y0, ancho: x1 - x0 + 1, alto: y1 - y0 + 1 };
  const t = rescateGiradoEnTela(foto, caja, preAnalizar(foto));
  const ct = t?.diagnostico.logo.caja ?? null;
  const iou = ct ? iouCaja([ct.x, ct.y, ct.x + ct.ancho, ct.y + ct.alto], c.ref.caja!) : null;
  if (ct) aceptados += 1;
  if (iou !== null && iou >= 0.8) buenos += 1;
  console.log(`${c.id}  ${t ? `rescate IoU ${iou!.toFixed(2)}` : "se negó"}   ${c.que}`);
}
console.log(
  `\nrescate aceptado ${aceptados}/${casos.length}, IoU ≥ 0.80 ${buenos}/${casos.length}`,
);
