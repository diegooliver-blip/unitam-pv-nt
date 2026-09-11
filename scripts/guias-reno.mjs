import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/* Genera src/lib/reno/guias-generado.ts a partir de los .md de al lado.
 *
 * Por qué existe en vez de importar los .md con `?raw`: ese import solo lo
 * entiende Vite, y las guías también se leen desde node —el set de evaluación
 * vivo corre con tsx, sin bundler—. Con un módulo generado, el markdown sigue
 * siendo la única fuente que se edita a mano y las dos orillas leen lo mismo.
 *
 *   npm run guias:reno
 */

const DIR = join(process.cwd(), "src", "lib", "reno", "guias");
const SALIDA = join(process.cwd(), "src", "lib", "reno", "guias-generado.ts");

const ARCHIVO = {
  flujo: "flujo-4-pasos.md",
  tallas: "tallas.md",
  bordado: "bordado.md",
  logo: "subir-logo.md",
  entrega: "entrega-y-pago.md",
  precios: "precios-y-cargos.md",
  sitio: "faq-sitio.md",
  limites: "no-se-puede.md",
  objeciones: "objeciones-y-dinero.md",
  giros: "giros-y-recomendaciones.md",
  problemas: "problemas-y-correcciones.md",
};

const leer = (n) => readFileSync(join(DIR, n), "utf8").replace(/\r\n/g, "\n").trimEnd();
const cita = (t) =>
  "`" + t.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${") + "`";

const presentes = new Set(readdirSync(DIR).filter((f) => f.endsWith(".md")));
const faltan = ["INDEX.md", ...Object.values(ARCHIVO)].filter((f) => !presentes.has(f));
if (faltan.length > 0) {
  console.error("Faltan guías:", faltan.join(", "));
  process.exit(1);
}

const cuerpo = Object.entries(ARCHIVO)
  .map(([tema, archivo]) => `  ${tema}: ${cita(leer(archivo))},`)
  .join("\n");

const ts = `/* ARCHIVO GENERADO — no editar a mano.
 * Fuente: src/lib/reno/guias/*.md · regenerar con \`npm run guias:reno\`.
 * El markdown es lo que se edita; esto es solo su forma importable.
 */

export const INDICE = ${cita(leer("INDEX.md"))};

export const GUIAS: Record<string, string> = {
${cuerpo}
};
`;

writeFileSync(SALIDA, ts, "utf8");
const total = Object.values(ARCHIVO).reduce((n, f) => n + leer(f).length, 0);
console.log(
  `guias-generado.ts · ${Object.keys(ARCHIVO).length} guías + índice · ${(total / 1024).toFixed(1)} KB`,
);
