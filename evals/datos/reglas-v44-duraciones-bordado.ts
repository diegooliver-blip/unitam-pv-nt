/* v44 · S-H8 · Las transiciones de color de `styles-bordado.css` salen del
 * token `--duration-instant` (packages/design-system/tokens.css), no de un
 * número suelto. Sólo color, fondo y borde; las de transform/opacity siguen
 * su propia duración (la sombra con pseudo-elemento se descartó).
 *
 *   npx tsx evals/datos/reglas-v44-duraciones-bordado.ts */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(process.cwd(), "src/styles-bordado.css"), "utf8");
const malas: string[] = [];
css.split("\n").forEach((l, i) => {
  if (/(^|[\s:,])(color|background-color|border-color)\s+\d+m?s\b/.test(l)) {
    malas.push(`${i + 1}: ${l.trim()}`);
  }
});

if (malas.length) {
  console.error(`✘ ${malas.length} transiciones de color con duración literal:`);
  for (const m of malas) console.error("   " + m);
  process.exit(1);
}
console.log("✓ transiciones de color de styles-bordado.css con --duration-instant");
