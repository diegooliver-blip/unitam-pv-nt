/**
 * Compara caso por caso un shard del banco contra una corrida completa de base
 * (hayLogo, IoU de caja, veredicto del vector, huella). Sólo imprime.
 *   npx tsx evals/logos-de-prueba/comparar-shard.ts <base.jsonl> <candidato.jsonl>
 */
import { readFileSync } from "node:fs";

type R = {
  id: string;
  categoria: string;
  hayLogo: boolean;
  hayLogoRef: boolean;
  iouCaja: number | null;
  huella?: string;
  vector?: { veredicto?: string } | null;
};
const leer = (f: string) =>
  new Map(
    readFileSync(f, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l) as R)
      .map((r) => [r.id, r]),
  );
const base = leer(process.argv[2]!);
const cand = leer(process.argv[3]!);
let iguales = 0,
  mejor = 0,
  peor = 0;
const fp = { base: 0, cand: 0 };
for (const [id, c] of cand) {
  const b = base.get(id);
  if (!b) {
    console.log(`${id}: sin base`);
    continue;
  }
  if (!c.hayLogoRef) {
    fp.base += b.hayLogo ? 1 : 0;
    fp.cand += c.hayLogo ? 1 : 0;
  }
  const di = (c.iouCaja ?? 0) - (b.iouCaja ?? 0);
  const mismo =
    c.hayLogo === b.hayLogo &&
    Math.abs(di) < 1e-6 &&
    (c.vector?.veredicto ?? null) === (b.vector?.veredicto ?? null);
  if (mismo) {
    iguales += 1;
    continue;
  }
  if (di > 0) mejor += 1;
  else peor += 1;
  console.log(
    `${id.padEnd(34)} ${c.categoria} hay ${b.hayLogo}->${c.hayLogo} IoU ${(b.iouCaja ?? 0).toFixed(2)}->${(c.iouCaja ?? 0).toFixed(2)} vec ${b.vector?.veredicto ?? "-"}->${c.vector?.veredicto ?? "-"}`,
  );
}
console.log(
  `${cand.size} casos: ${iguales} idénticos, ${mejor} mejor, ${peor} peor · FP sin logo ${fp.base} -> ${fp.cand}`,
);
