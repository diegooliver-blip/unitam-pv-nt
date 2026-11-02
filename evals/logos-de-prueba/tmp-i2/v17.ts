import { readFileSync } from "node:fs";
import { join } from "node:path";
import { bienDeVerdad, chequeos, type Resultado } from "../../laboratorio/metricas";
import type { CasoDelBanco } from "../../laboratorio/comun";
const LAB = join(process.cwd(), "evals", "laboratorio");
const banco = JSON.parse(readFileSync(join(LAB, "banco.json"), "utf8"));
const casos: CasoDelBanco[] = banco.casos ?? banco;
const porId = new Map(casos.map((c) => [c.id, c]));
const v = JSON.parse(readFileSync(process.argv[2]!, "utf8")).casos as Resultado[];
const t: Record<string, { listo: number; bien: number; malCaja: number; malOtro: number }> = {};
for (const r of v) {
  const c = porId.get(r.id)!;
  if (r.estado !== "listo") continue;
  const s = (t[r.split] ??= { listo: 0, bien: 0, malCaja: 0, malOtro: 0 });
  s.listo++;
  if (bienDeVerdad(r, c)) s.bien++;
  else if (chequeos(r, c).caja === false || !c.ref.hayLogo) s.malCaja++;
  else s.malOtro++;
}
console.log(t);
