/* LABORATORIO I14b · recuadros simulados SÓLO donde el detector se equivoca:
 * casos del banco principal con logo, de un solo logotipo, cuya caja en
 * base-i1 tiene IoU < 0.5 con la verdad (`iouDelCaso`). Recuadro = caja
 * verdadera + margen 10–20 % por orilla ± 5 % de ruido (semilla fija).
 *   npx tsx evals/logos-de-prueba/recuadro-del-usuario/generar-i14b.ts   (necesita resultados/base-i1.json) */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { iouDelCaso, type Resultado } from "../../laboratorio/metricas";
import type { CasoDelBanco } from "../../laboratorio/comun";
import sharp from "sharp";

const AQUI = dirname(fileURLToPath(import.meta.url));
const LAB = join(AQUI, "..", "..", "laboratorio");
const SEMILLA = 14;
let s = SEMILLA;
const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const banco = JSON.parse(readFileSync(join(LAB, "banco.json"), "utf8")).casos as CasoDelBanco[];
const porId = new Map(banco.map((c) => [c.id, c]));
const base = JSON.parse(readFileSync(join(LAB, "resultados", "base-i1.json"), "utf8")).casos as Resultado[];
const padres: CasoDelBanco[] = [], recortes: unknown[] = [];
for (const r of base) {
  const c = porId.get(r.id)!;
  if (!c.ref.hayLogo || !c.ref.caja || c.categoria === "varios") continue;
  const i = iouDelCaso(r, c);
  if (i === null || i >= 0.5) continue;
  const { width: W = 0, height: H = 0 } = await sharp(join(LAB, c.foto)).metadata();
  const [a, b, x1, y1] = c.ref.caja, w = x1 - a, h = y1 - b;
  const m = [0, 1, 2, 3].map((k) => (0.1 + 0.1 * rnd() + (rnd() * 0.1 - 0.05)) * (k % 2 ? h : w));
  const q = [Math.max(0, Math.round(a - m[0]!)), Math.max(0, Math.round(b - m[1]!)), Math.min(W, Math.round(x1 + m[2]!)), Math.min(H, Math.round(y1 + m[3]!))];
  padres.push(c);
  recortes.push({ ...c, id: `g14-${c.id}`, padre: c.id, recuadro: q, iouBaseI1: i });
}
writeFileSync(join(AQUI, "banco-i14b.json"), `${JSON.stringify({ _que_es: "I14b: recuadro simulado donde base-i1 tiene IoU < 0.5 (generar-i14b.ts)", semilla: SEMILLA, recortes: recortes.length, casos: [...padres, ...recortes] }, null, 1)}\n`);
console.log(`${recortes.length} casos`);
