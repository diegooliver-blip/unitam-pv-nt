/* LABORATORIO I13 · ¿cómo entra el recuadro de la persona al pipeline?
 *   (A) foto completa sin guía          → i12-sin[padre]
 *   (B) foto completa + `cajaDelUsuario` → i13-b[recorte]  (juzgado con el caso padre)
 *   (C) recuadro +50 % por orilla como entrada + `entradaRecortada` → i13-c[r50-*]
 *   (D) recuadro como entrada, sin bandera → i12-sin[recorte]; (D') con `entradaRecortada` → i12-con
 * Definiciones del juez (`evals/laboratorio/metricas.ts`).
 *
 *   npx tsx evals/logos-de-prueba/recuadro-del-usuario/comparar-i13.ts */

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { CasoDelBanco } from "../../laboratorio/comun";
import { type Resultado, bienDeVerdad, utilParaBordar } from "../../laboratorio/metricas";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RES = join(AQUI, "..", "..", "laboratorio", "resultados");
type Caso = CasoDelBanco & { padre?: string; cortaLaTinta?: boolean; deRecuadro?: string };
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
const F = { sin: filas("i12-sin"), con: filas("i12-con"), b: filas("i13-b"), c: filas("i13-c") };
const recortes = casos.filter((c) => c.padre);
const r50 = (id: string) => `r50-${id.slice(4)}`;
type Par = [Resultado | undefined, Caso];
const variantes: Record<string, (c: Caso) => Par> = {
  "A foto completa": (c) => [F.sin.get(c.padre!), porId.get(c.padre!)!],
  "B foto + cajaDelUsuario": (c) => [F.b.get(c.id), porId.get(c.padre!)!],
  "C recuadro+50 % + entradaRecortada": (c) => [F.c.get(r50(c.id)), porId.get(r50(c.id))!],
  "D recuadro (sin bandera)": (c) => [F.sin.get(c.id), c],
  "D' recuadro + entradaRecortada": (c) => [F.con.get(c.id), c],
};
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)} % (${a}/${b})` : "-");
const med = (x: number[]) => (x.length ? [...x].sort((a, b) => a - b)[Math.floor(x.length / 2)]!.toFixed(3) : "-");
const media = (x: number[]) => (x.length ? (x.reduce((a, b) => a + b, 0) / x.length).toFixed(3) : "-");
for (const [nombre, filtro] of [["todos", () => true], ["margen 5–25 %", (c: Caso) => !c.cortaLaTinta], ["corta la tinta", (c: Caso) => !!c.cortaLaTinta]] as const) {
  const sel = recortes.filter(filtro);
  console.log(`\n## ${nombre} (${sel.length})\n| variante | n | listo | precisión de listo | volver a tomar | útil para bordar | IoU máscara media / mediana (n) | recuadro ampliado |\n|---|---|---|---|---|---|---|---|`);
  for (const [v, sacar] of Object.entries(variantes)) {
    let n = 0, listo = 0, bien = 0, vat = 0, util = 0, utilDe = 0, amp = 0;
    const iou: number[] = [];
    for (const c of sel) {
      const [r, k] = sacar(c);
      if (!r) continue;
      n += 1;
      if (r.estado === "listo") { listo += 1; if (bienDeVerdad(r, k)) bien += 1; }
      if (r.estado === "volver-a-tomar") vat += 1;
      const u = utilParaBordar(r, k);
      if (u !== null) { utilDe += 1; if (u) util += 1; }
      if (r.iouMascara !== null) iou.push(r.iouMascara);
      /* sólo B: la caja hallada sale del recuadro (la tinta que éste cortaba) */
      const q = (c as Caso & { recuadro?: number[] }).recuadro, z = r.caja;
      if (v.startsWith("B") && q && z && (z[0] < q[0]! - 1 || z[1] < q[1]! - 1 || z[2] > q[2]! + 1 || z[3] > q[3]! + 1)) amp += 1;
    }
    console.log(`| ${v} | ${n} | ${pct(listo, n)} | ${pct(bien, listo)} | ${pct(vat, n)} | ${pct(util, utilDe)} | ${media(iou)} / ${med(iou)} (${iou.length}) | ${amp} |`);
  }
}
console.log("\n## caso por caso (estado · IoU máscara)");
const f = (r?: Resultado) => (r ? `${r.estado.slice(0, 8)}${r.iouMascara !== null ? ` ${r.iouMascara.toFixed(2)}` : ""}` : "—").padEnd(14);
for (const c of recortes)
  console.log(`${c.id.padEnd(30)} ${c.cortaLaTinta ? "CORTA" : "     "} ${Object.values(variantes).map((s) => f(s(c)[0])).join(" ")}`);
