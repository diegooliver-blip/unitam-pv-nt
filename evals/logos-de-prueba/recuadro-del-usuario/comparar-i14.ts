/* LABORATORIO I14 · juez de las dos hipótesis (definiciones de evals/laboratorio/metricas.ts).
 *   I14b: (A) foto completa sin guía vs (B) `cajaDelUsuario` + `guiaEstricta`, en los casos donde
 *         base-i1 se equivoca (banco-i14b.json) y en la familia de 52 (donde el detector acierta).
 *   I14a: `recuadroCortaLaTinta` sobre la máscara de la foto completa (resultados/i14a.jsonl).
 *   npx tsx evals/logos-de-prueba/recuadro-del-usuario/comparar-i14.ts */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { CasoDelBanco } from "../../laboratorio/comun";
import { type Resultado, bienDeVerdad, iouDelCaso, utilParaBordar } from "../../laboratorio/metricas";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RES = join(AQUI, "..", "..", "laboratorio", "resultados");
type Caso = CasoDelBanco & { padre?: string; cortaLaTinta?: boolean };
const leerBanco = (n: string) => (JSON.parse(readFileSync(join(AQUI, n), "utf8")) as { casos: Caso[] }).casos;
function filas(et: string) {
  const m = new Map<string, Resultado>();
  for (const a of readdirSync(RES).filter((n) => n.startsWith(`${et}.shard-`)))
    for (const l of readFileSync(join(RES, a), "utf8").split("\n").filter(Boolean)) { const r = JSON.parse(l) as Resultado; m.set(r.id, r); }
  return m;
}
const baseI1 = new Map((JSON.parse(readFileSync(join(RES, "base-i1.json"), "utf8")).casos as Resultado[]).map((r) => [r.id, r]));
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)} % (${a}/${b})` : "-");
const media = (x: number[]) => (x.length ? (x.reduce((a, b) => a + b, 0) / x.length).toFixed(3) : "-");
const med = (x: number[]) => (x.length ? [...x].sort((a, b) => a - b)[Math.floor(x.length / 2)]!.toFixed(3) : "-");
function tabla(titulo: string, casos: Caso[], vars: Record<string, (c: Caso) => Resultado | undefined>) {
  const porId = new Map(casos.map((c) => [c.id, c]));
  const rec = casos.filter((c) => c.padre);
  console.log(`\n## ${titulo} (${rec.length})\n| variante | n | listo | precisión de listo | útil | IoU caja ≥ 0.5 | IoU máscara media / mediana (n) |\n|---|---|---|---|---|---|---|`);
  for (const [v, sacar] of Object.entries(vars)) {
    let n = 0, listo = 0, bien = 0, util = 0, utilDe = 0, caja = 0;
    const iou: number[] = [];
    for (const c of rec) {
      const r = sacar(c), k = porId.get(c.padre!)!;
      if (!r) continue;
      n += 1;
      if (r.estado === "listo") { listo += 1; if (bienDeVerdad(r, k)) bien += 1; }
      const u = utilParaBordar(r, k);
      if (u !== null) { utilDe += 1; if (u) util += 1; }
      if ((iouDelCaso(r, k) ?? 0) >= 0.5) caja += 1;
      if (r.iouMascara !== null) iou.push(r.iouMascara);
    }
    console.log(`| ${v} | ${n} | ${pct(listo, n)} | ${pct(bien, listo)} | ${pct(util, utilDe)} | ${pct(caja, n)} | ${media(iou)} / ${med(iou)} (${iou.length}) |`);
  }
}
const enDesacuerdo = new Set(readFileSync(join(RES, "ids-desacuerdo.txt"), "utf8").split(String.fromCharCode(10)).map((x) => x.trim()));
const b14 = leerBanco("banco-i14b.json"), A14 = filas("i14b-a"), B14 = filas("i14b-b");
tabla("I14b · donde base-i1 se equivoca", b14, {
  "A base-i1 (registrada)": (c) => baseI1.get(c.padre!),
  ...(A14.size ? { "A foto completa (re-corrida)": (c: Caso) => A14.get(c.padre!) } : {}),
  /* Donde la caja de hoy coincide con el recuadro (IoU ≥ 0.5) la regla estricta devuelve lo de hoy tal cual
   * (sólo se corrieron los ids de resultados/ids-desacuerdo.txt). */
  "B estricta": (c) => B14.get(c.id) ?? (enDesacuerdo.has(c.id) ? undefined : baseI1.get(c.padre!)),
});
const fam = leerBanco("banco-recuadro.json"), S = filas("i12-sin"), F = filas("i14b-fam"), B13 = filas("i13-b");
tabla("I14b · familia de 52 (el detector acierta)", fam, { "A foto completa": (c) => S.get(c.padre!), "B I13 (laxa)": (c) => B13.get(c.id), "B estricta": (c) => F.get(c.id) ?? (enDesacuerdo.has(c.id) ? undefined : S.get(c.padre!)) });
let igual = 0, n = 0;
for (const c of fam.filter((k) => k.padre)) { const a = S.get(c.padre!), b = F.get(c.id) ?? (enDesacuerdo.has(c.id) ? undefined : a); if (a && b) { n += 1; if (JSON.stringify(a.caja) === JSON.stringify(b.caja)) igual += 1; } }
console.log(`familia: la estricta deja la caja del detector en ${pct(igual, n)}`);
const f14a = join(RES, "i14a.jsonl");
if (existsSync(f14a)) {
  const L = readFileSync(f14a, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { id: string; cortaVerdad: boolean; corta: boolean; sinMascara: boolean; cubreAntes: number; cubreDespues: number | null });
  const si = L.filter((x) => x.cortaVerdad), no = L.filter((x) => !x.cortaVerdad);
  console.log(`\n## I14a · recuadroCortaLaTinta\n| subgrupo | n | avisa | sin máscara | cubre la caja verdadera antes → después (media) |\n|---|---|---|---|---|`);
  for (const [nom, g] of [["corta la tinta", si], ["no corta", no]] as const)
    console.log(`| ${nom} | ${g.length} | ${pct(g.filter((x) => x.corta).length, g.length)} | ${g.filter((x) => x.sinMascara).length} | ${media(g.map((x) => x.cubreAntes))} → ${media(g.map((x) => x.cubreDespues ?? x.cubreAntes))} |`);
  for (const x of L) if (x.corta !== x.cortaVerdad) console.log(`  ${x.cortaVerdad ? "NO DETECTADO" : "FALSO AVISO "} ${x.id} cubre ${x.cubreAntes.toFixed(3)}`);
}
