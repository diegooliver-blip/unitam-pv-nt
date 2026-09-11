import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/* Genera src/lib/reno/vocabulario-generado.ts a partir de conocimiento/negocio/.
 *
 * Por qué existe: hasta v30 el vocabulario de UNITAM estaba escrito a mano
 * dentro del prompt de RENO. Eso significaba dos copias del mismo conocimiento
 * —la del negocio y la del modelo— envejeciendo por separado. Ahora el
 * markdown de conocimiento/negocio es la única fuente y RENO lee de ahí.
 *
 * Mismo patrón que scripts/guias-reno.mjs, y por la misma razón: los evals
 * corren en node con tsx, sin bundler, así que un import `?raw` no serviría.
 *
 *   npm run vocabulario:reno
 */

const DIR = join(process.cwd(), "conocimiento", "negocio");
const SALIDA = join(process.cwd(), "src", "lib", "reno", "vocabulario-generado.ts");

const leer = (archivo) => readFileSync(join(DIR, archivo), "utf8").trim();
const cita = (t) => JSON.stringify(t);

const glosario = leer("glosario.md");
const logotipos = leer("logotipos.md");

const ts = `/* ARCHIVO GENERADO — no editar a mano.
 * Fuente: conocimiento/negocio/*.md · regenerar con \\\`npm run vocabulario:reno\\\`.
 *
 * El vocabulario de UNITAM vive en el markdown de conocimiento/negocio, que es
 * fuente de verdad del negocio para el código Y para RENO. Esto es solo su
 * forma importable.
 */

export const GLOSARIO = ${cita(glosario)};

export const LOGOTIPOS = ${cita(logotipos)};
`;

writeFileSync(SALIDA, ts, "utf8");
console.log(
  `vocabulario-generado.ts · glosario ${(glosario.length / 1024).toFixed(1)} KB · ` +
    `logotipos ${(logotipos.length / 1024).toFixed(1)} KB`,
);
