/* Une los rasgos de localización con cand-v17 (máscara/colores/estado) y
 * recalcula etiquetas: ¿listo? ¿bien de verdad? por split. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { bienDeVerdad, chequeos, type Resultado } from "../../laboratorio/metricas";
import type { CasoDelBanco } from "../../laboratorio/comun";
const LAB = join(process.cwd(), "evals", "laboratorio");
const banco = JSON.parse(readFileSync(join(LAB, "banco.json"), "utf8"));
const casos: CasoDelBanco[] = banco.casos ?? banco;
const porId = new Map(casos.map((c) => [c.id, c]));
const v17 = JSON.parse(readFileSync(process.argv[3] ?? "", "utf8")).casos as Resultado[];
const r17 = new Map(v17.map((r) => [r.id, r]));
export type Fila = Record<string, any>;
const filas: Fila[] = readFileSync(process.argv[2]!, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const out: Fila[] = [];
for (const f of filas) {
  const c = porId.get(f.id)!;
  const b = r17.get(f.id)!;
  const hayLogo = f.caja !== null && !f.problemas.includes("logo-no-encontrado");
  const r: Resultado = { ...b, hayLogo, caja: hayLogo ? f.caja : null, cajas: undefined } as Resultado;
  const k = chequeos(r, c);
  const listo17 = b.estado === "listo";
  out.push({ ...f, listo17, estado17: b.estado, cajaOk: k.caja, bien: bienDeVerdad(r, c) });
}
console.log(JSON.stringify(out));
