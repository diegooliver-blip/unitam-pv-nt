/* LABORATORIO I12 · compara la foto completa (padre) contra el recuadro del
 * usuario, sin y con `entradaRecortada`, con las definiciones del juez
 * (`evals/laboratorio/metricas.ts`).
 *
 *   npx tsx evals/logos-de-prueba/recuadro-del-usuario/comparar.ts <etiqueta-sin> <etiqueta-con>
 *
 * Lee `evals/laboratorio/resultados/<etiqueta>.shard-*.jsonl` (los escribe
 * `correr.ts`). */

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { CasoDelBanco } from "../../laboratorio/comun";
import { type Resultado, utilParaBordar } from "../../laboratorio/metricas";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RES = join(AQUI, "..", "..", "laboratorio", "resultados");
const [SIN, CON] = process.argv.slice(2) as [string, string];
type Caso = CasoDelBanco & { padre?: string; cortaLaTinta?: boolean };
const casos = (JSON.parse(readFileSync(join(AQUI, "banco-recuadro.json"), "utf8")) as { casos: Caso[] }).casos;
const porId = new Map(casos.map((c) => [c.id, c]));

function filas(et: string) {
  const m = new Map<string, Resultado>();
  for (const a of readdirSync(RES).filter((n) => n.startsWith(`${et}.shard-`)))
    for (const l of readFileSync(join(RES, a), "utf8").split("\n").filter(Boolean)) {
      const r = JSON.parse(l) as Resultado;
      m.set(r.id, r);
    }
  return m;
}
const sin = filas(SIN), con = filas(CON);
const recortes = casos.filter((c) => c.padre);

type Linea = { n: number; listo: number; vat: number; util: number; utilDe: number; iou: number[]; motivos: Record<string, number> };
const vacia = (): Linea => ({ n: 0, listo: 0, vat: 0, util: 0, utilDe: 0, iou: [], motivos: {} });
function suma(l: Linea, r: Resultado | undefined, c: Caso) {
  if (!r) return;
  l.n += 1;
  if (r.estado === "listo") l.listo += 1;
  if (r.estado === "volver-a-tomar") {
    l.vat += 1;
    for (const m of r.motivosVolverATomar?.length ? r.motivosVolverATomar : ["sin motivo"]) l.motivos[m] = (l.motivos[m] ?? 0) + 1;
  }
  const u = utilParaBordar(r, c);
  if (u !== null) { l.utilDe += 1; if (u) l.util += 1; }
  if (r.iouMascara !== null) l.iou.push(r.iouMascara);
}
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)} %` : "-");
const med = (x: number[]) => (x.length ? [...x].sort((a, b) => a - b)[Math.floor(x.length / 2)]!.toFixed(3) : "-");
const media = (x: number[]) => (x.length ? (x.reduce((a, b) => a + b, 0) / x.length).toFixed(3) : "-");

for (const [nombre, filtro] of [["todos", () => true], ["margen 5–25 %", (c: Caso) => !c.cortaLaTinta], ["corta la tinta", (c: Caso) => !!c.cortaLaTinta]] as const) {
  const sel = recortes.filter(filtro);
  const L = { padre: vacia(), sin: vacia(), con: vacia() };
  for (const c of sel) {
    suma(L.padre, sin.get(c.padre!), porId.get(c.padre!)!);
    suma(L.sin, sin.get(c.id), c);
    suma(L.con, con.get(c.id), c);
  }
  console.log(`\n## ${nombre} (${sel.length} recortes)`);
  console.log("| corrida | n | listo | volver a tomar | útil para bordar | IoU máscara media / mediana (n) | motivos de volver a tomar |");
  console.log("|---|---|---|---|---|---|---|");
  for (const [k, l] of Object.entries(L))
    console.log(`| ${k === "padre" ? "foto completa" : k === "sin" ? "recuadro, sin bandera" : "recuadro, entradaRecortada"} | ${l.n} | ${pct(l.listo, l.n)} | ${pct(l.vat, l.n)} | ${pct(l.util, l.utilDe)} (${l.util}/${l.utilDe}) | ${media(l.iou)} / ${med(l.iou)} (${l.iou.length}) | ${Object.entries(l.motivos).map(([m, v]) => `${m} ${v}`).join(", ") || "-"} |`);
}
console.log("\n## caso por caso (estado · IoU máscara)");
for (const c of recortes) {
  const f = (r?: Resultado) => (r ? `${r.estado}${r.iouMascara !== null ? ` ${r.iouMascara.toFixed(2)}` : ""}${r.estado === "volver-a-tomar" ? ` [${(r.motivosVolverATomar ?? []).join(",")}]` : ""}` : "—");
  console.log(`${c.id.padEnd(30)} ${c.cortaLaTinta ? "CORTA " : "      "} completa: ${f(sin.get(c.padre!)).padEnd(34)} sin: ${f(sin.get(c.id)).padEnd(34)} con: ${f(con.get(c.id))}`);
}
