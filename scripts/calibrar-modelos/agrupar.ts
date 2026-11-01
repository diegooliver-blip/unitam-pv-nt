/* AGRUPA LAS FOTOS POR SILUETA (calibración por modelo, 2026-10-21).
 *
 * Mismo corte en otro color = misma silueta = mismos puntos. Por vista, la
 * máscara de tela de cada foto (48×64 sobre la caja 3:4, fondo = píxel de la
 * esquina) se compara con la de cada grupo de su misma clase (2 letras); con
 * IoU ≥ 0.92 entra al grupo, si no abre uno nuevo. El primero de cada grupo es
 * su representante: es la foto que se mide (INSTRUCCIONES.md).
 *
 * LATERALES: de lado la manga queda DENTRO de la silueta, así que una polo de
 * manga corta y una playera de manga larga dan la misma máscara (la polo
 * heredaba la manga de la playera). En `lado-der` / `lado-izq` cada grupo se
 * parte además por modelo genérico (10 caracteres, sin color): sólo los
 * colores del mismo modelo comparten medida.
 *
 *   npx tsx scripts/calibrar-modelos/agrupar.ts   → scripts/calibrar-modelos/grupos.json
 */
import sharp from "sharp";
import { readdirSync, writeFileSync } from "node:fs";
const vistas = ["frente", "espalda", "lado-der", "lado-izq"];
const GW = 48,
  GH = 64;
async function mascara(f: string) {
  const { data, info } = await sharp(`public/prendas/${f}`)
    .raw()
    .ensureAlpha()
    .toBuffer({ resolveWithObject: true });
  const W = info.width,
    H = info.height,
    top = (H - (W * 4) / 3) / 2,
    hh = (W * 4) / 3;
  const fo = [data[0]!, data[1]!, data[2]!];
  const m = new Uint8Array(GW * GH);
  for (let gy = 0; gy < GH; gy++)
    for (let gx = 0; gx < GW; gx++) {
      let c = 0,
        n = 0;
      for (let sy = 0; sy < 3; sy++)
        for (let sx = 0; sx < 3; sx++) {
          const x = Math.floor(((gx + (sx + 0.5) / 3) / GW) * W),
            y = Math.floor(top + ((gy + (sy + 0.5) / 3) / GH) * hh);
          const i = (y * W + x) * 4;
          n++;
          if (
            data[i + 3]! > 30 &&
            Math.abs(data[i]! - fo[0]!) +
              Math.abs(data[i + 1]! - fo[1]!) +
              Math.abs(data[i + 2]! - fo[2]!) >
              40
          )
            c++;
        }
      m[gy * GW + gx] = c * 2 > n ? 1 : 0;
    }
  return m;
}
const iou = (a: Uint8Array, b: Uint8Array) => {
  let i = 0,
    u = 0;
  for (let k = 0; k < a.length; k++) {
    i += a[k]! & b[k]!;
    u += a[k]! | b[k]!;
  }
  return u ? i / u : 1;
};
async function main() {
  const files = readdirSync("public/prendas");
  const out: Record<string, string[][]> = {};
  for (const v of vistas) {
    const fs = files.filter((f) => f.endsWith(`-${v}.webp`));
    const reps: { f: string; m: Uint8Array; miembros: string[] }[] = [];
    for (const f of fs) {
      const m = await mascara(f);
      const r = reps.find((r) => f.slice(0, 2) === r.f.slice(0, 2) && iou(r.m, m) >= 0.92);
      if (r) r.miembros.push(f.slice(0, 13));
      else reps.push({ f, m, miembros: [f.slice(0, 13)] });
    }
    out[v] = v.startsWith("lado")
      ? reps.flatMap((r) => {
          const porGenerico = new Map<string, string[]>();
          for (const m of r.miembros)
            porGenerico.set(m.slice(0, 10), [...(porGenerico.get(m.slice(0, 10)) ?? []), m]);
          return [...porGenerico.values()];
        })
      : reps.map((r) => r.miembros);
    console.log(v, fs.length, "fotos →", out[v]!.length, "grupos");
  }
  writeFileSync("scripts/calibrar-modelos/grupos.json", JSON.stringify(out));
}
void main();
