/* I6 · re-corre elegirK sobre la entrada capturada del pipeline, con variantes. Temporal. */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { elegirK } from "@/lib/vector/trazar";
const CACHE = join(import.meta.dirname, "cache");
type Caso = { id: string; ref: number; capas: number | null; estado: string; ancho: number; alto: number; mascara: string | null; fondoReal: { r: number; g: number; b: number } | null };
const casos: (Caso & { datos: Uint8ClampedArray })[] = [];
for (const f of readdirSync(CACHE).filter((x) => x.endsWith(".json"))) {
  const c = JSON.parse(readFileSync(join(CACHE, f), "utf8")) as Caso;
  if (!c.ancho) continue;
  casos.push({ ...c, datos: new Uint8ClampedArray(readFileSync(join(CACHE, f.replace(".json", ".bin")))) });
}
const variantes = (process.argv[2] ?? "0:0").split(",");
const detalle = process.argv.includes("--detalle");
for (const v of variantes) {
  const [t, p] = v.split(":").map(Number) as [number, number];
  let ex = 0, uno = 0, mas = 0, menos = 0, d = 0, exCapas = 0, unoCapas = 0, cambian = 0;
  const lineas: string[] = [];
  for (const c of casos) {
    const masc = c.mascara ? Array.from(c.mascara, (x) => x === "1") : undefined;
    const e = elegirK(c.datos, c.ancho, c.alto, { ...(masc ? { mascara: masc } : {}), fondoReal: c.fondoReal, reduccion: { deltaE00: t, pesoMinimo: p } });
    const k = e.k;
    if (k === c.ref) ex++;
    if (Math.abs(k - c.ref) <= 1) uno++;
    if (k > c.ref) mas++;
    if (k < c.ref) menos++;
    d += Math.abs(k - c.ref);
    if (c.capas === c.ref) exCapas++;
    if (c.capas != null && Math.abs(c.capas - c.ref) <= 1) unoCapas++;
    if (k !== c.capas) cambian++;
    if (detalle && (k !== c.ref || k !== c.capas)) lineas.push(`${c.id.padEnd(36)} ref ${c.ref} capas(v18) ${c.capas} k ${k} ${e.paleta.map((q) => `#${[q.r, q.g, q.b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")}`).join(" ")} [${e.descartes.map((q) => q.motivo).join(",")}]`);
  }
  console.log(`T ${t} P ${p}: n ${casos.length} exacto ${ex} a-un-hilo ${uno} de-mas ${mas} de-menos ${menos} sum|d| ${d} | capas-base exacto ${exCapas} a-un-hilo ${unoCapas} | k≠capas ${cambian}`);
  if (detalle) console.log(lineas.join("\n"));
}
