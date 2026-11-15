/* v44 · S-H7, S-H8, S-H9 — el movimiento de estos CSS sale de los tokens.
 *
 * Sin milisegundos ni segundos sueltos en transition/animation (salen de
 * var(--duration-*)), ninguna curva suelta (var(--ease-*) o la del sistema),
 * y ninguna animación infinita: la etiqueta del QR se mece una sola vez.
 * Corre: npx tsx evals/datos/reglas-v44-movimiento.ts */
import { readFileSync } from "node:fs";

const ARCHIVOS = [
  "src/components/flujo/paso3/menu-de-tamano.css",
  "src/components/flujo/paso3/revisar-y-confirmar.css",
  "src/components/zoom-al-cursor.css",
  "src/components/erp/bordado/portal/logotipo-tela.css",
];

let fallas = 0;
const ok = (nombre: string, cond: boolean, detalle = "") => {
  console.log(`  ${cond ? "ok   " : "FALLA"}  ${nombre}${detalle ? ` — ${detalle}` : ""}`);
  if (!cond) fallas++;
};

for (const archivo of ARCHIVOS) {
  const css = readFileSync(archivo, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  /* Declaraciones de movimiento, con sus continuaciones de varias líneas. */
  const decl = [...css.matchAll(/(?:transition|animation)(?:-[a-z-]+)?\s*:[^;]*;/g)]
    .map((m) => m[0].replace(/\s+/g, " "))
    .map((d) => ({ d, sinVars: d.replace(/var\([^)]*\)/g, "") }));
  const sueltos = decl.filter(({ sinVars }) => /(?<![\w-])\d*\.?\d+m?s\b/.test(sinVars));
  ok(
    `${archivo}: duraciones con var(--duration-*)`,
    sueltos.length === 0,
    sueltos.map((x) => x.d).join(" | "),
  );
  const curvas = decl.filter(({ sinVars }) =>
    /(?<![\w-])(ease|ease-in|ease-out|ease-in-out|cubic-bezier)(?![\w-])/.test(sinVars),
  );
  ok(
    `${archivo}: curvas con var(--ease-*)`,
    curvas.length === 0,
    curvas.map((x) => x.d).join(" | "),
  );
  /* La única que se repite es la espera de la estación (`lt-descose`): se
   * apaga sola cuando la foto queda lista (`.ba-f-listo`). */
  const infinitas = decl.filter(({ d }) => /infinite/.test(d) && !/lt-descose/.test(d));
  ok(
    `${archivo}: sin animaciones infinitas`,
    infinitas.length === 0,
    infinitas.map((x) => x.d).join(" | "),
  );
}

console.log(fallas ? `\n${fallas} fallas` : "\ntodo ok");
process.exit(fallas ? 1 : 0);
