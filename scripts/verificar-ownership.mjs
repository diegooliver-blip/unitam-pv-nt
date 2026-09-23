#!/usr/bin/env node
/* Que el mapa de propiedad no se contradiga a sí mismo.
 *
 * Dos agentes que creen ser dueños del mismo archivo es el error que el hook
 * NO puede detectar: cada uno consulta su lista, cada uno pasa, y los dos
 * editan. Por eso se revisa aquí, antes de arrancar, y no en caliente.
 *
 * Además revisa algo más aburrido y más frecuente: archivos del repo que no
 * son de nadie. No es un error —la mayoría del repo no está repartida— pero al
 * cerrar una etapa conviene poder contestar de quién era cada archivo tocado.
 *
 *   node scripts/verificar-ownership.mjs            revisa traslapes
 *   node scripts/verificar-ownership.mjs --diff     además, de quién es lo tocado
 */

import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const mapa = JSON.parse(readFileSync(".claude/ownership.json", "utf8"));
const agentes = Object.entries(mapa).filter(([k]) => !k.startsWith("_"));

let problemas = 0;

/* Dos globs se traslapan si uno puede casar algo que el otro también. Probarlo
 * en general es caro; comparar las cadenas cubre el caso que de verdad pasa:
 * alguien copia una línea de otro agente. */
const vistos = new Map();
for (const [agente, patrones] of agentes) {
  for (const patron of patrones) {
    if (patron.startsWith("!")) continue;
    const duenoPrevio = vistos.get(patron);
    if (duenoPrevio && duenoPrevio !== agente) {
      console.error(`Traslape: "${patron}" lo reclaman ${duenoPrevio} y ${agente}.`);
      problemas++;
    }
    vistos.set(patron, agente);
  }
}

/* Un prefijo que contiene a otro: "src/components/flujo/**" contra
 * "src/components/flujo/Consentimiento.tsx". Es legítimo SOLO si el dueño del
 * glob ancho lo excluyó explícitamente con "!". */
for (const [agente, patrones] of agentes) {
  const anchos = patrones.filter((p) => !p.startsWith("!") && p.endsWith("/**"));
  const excluidos = patrones.filter((p) => p.startsWith("!")).map((p) => p.slice(1));
  for (const ancho of anchos) {
    const base = ancho.slice(0, -3);
    for (const [otro, suyos] of agentes) {
      if (otro === agente) continue;
      for (const p of suyos) {
        if (p.startsWith("!")) continue;
        if (!p.startsWith(base + "/")) continue;
        if (excluidos.includes(p)) continue;
        console.error(
          `Traslape: "${p}" (${otro}) cae dentro de "${ancho}" (${agente}) ` +
            `y ${agente} no lo excluyó con "!${p}".`,
        );
        problemas++;
      }
    }
  }
}

if (process.argv.includes("--diff")) {
  const tocados = execFileSync("git", ["diff", "--name-only", "HEAD"], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
  const sinDueno = tocados.filter(
    (f) =>
      !agentes.some(([, ps]) =>
        ps.some((p) => {
          if (p.startsWith("!")) return false;
          const re = new RegExp(
            "^" +
              p
                .replace(/[.+^${}()|[\]\\]/g, "\\$&")
                .replace(/\*\*\//g, "(?:.*/)?")
                .replace(/\*\*/g, ".*")
                .replace(/\*/g, "[^/]*") +
              "$",
          );
          return re.test(f);
        }),
      ),
  );
  if (sinDueno.length) {
    console.log(`Archivos tocados sin dueño declarado (${sinDueno.length}):`);
    for (const f of sinDueno) console.log(`  ${f}`);
  } else if (tocados.length) {
    console.log(`Los ${tocados.length} archivos tocados tienen dueño.`);
  }
}

if (problemas) {
  console.error(`\n${problemas} problema(s) en el mapa de propiedad.`);
  process.exit(1);
}
console.log(`Mapa de propiedad en orden: ${agentes.length} agentes, sin traslapes.`);
