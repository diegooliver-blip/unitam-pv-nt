/* Corre TODA la bateria de reglas leidas del ERP, una por archivo.
 *
 * Existe porque ya son demasiadas para acordarse de una por una, y porque una
 * regla que dejo de probarse es una regla que dejo de existir.
 *
 * Se descubren solas: todo `evals/datos/reglas-*.ts` entra. Algunas avisan sin
 * fallar cuando les falta algo que no es del repo; esos avisos se muestran
 * (p. ej. `reglas-detector-logotipo.ts` sin `public/modelos/detector-logotipo.onnx`
 * se salta la parte con red). */
import { readdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { cpus } from "node:os";

const archivos = readdirSync("evals/datos")
  .filter((f) => f.startsWith("reglas-") && f.endsWith(".ts"))
  .sort();

/* Cada módulo es un proceso aparte que no comparte nada con los demás, así
 * que corren varios a la vez (BATERIA_PARALELO, por omisión la mitad de los
 * núcleos). El reporte sale en el mismo orden de siempre. */
const PARALELO = Math.max(
  1,
  Number(process.env["BATERIA_PARALELO"] ?? Math.floor(cpus().length / 2)),
);

function correr(archivo) {
  return new Promise((resolver) => {
    const hijo = spawn("npx", ["tsx", `evals/datos/${archivo}`], {
      shell: process.platform === "win32",
    });
    let salida = "";
    hijo.stdout.on("data", (d) => (salida += d));
    hijo.stderr.on("data", (d) => (salida += d));
    hijo.on("close", (status) => resolver({ status, salida }));
  });
}

const resultados = new Array(archivos.length);
let siguiente = 0;
await Promise.all(
  Array.from({ length: Math.min(PARALELO, archivos.length) }, async () => {
    while (siguiente < archivos.length) {
      const i = siguiente++;
      resultados[i] = await correr(archivos[i]);
    }
  }),
);

let fallas = 0;
let total = 0;

for (const [i, archivo] of archivos.entries()) {
  const r = resultados[i];
  const salida = r.salida;
  const ok = (salida.match(/ {2}ok {2}/g) ?? []).length;
  total += ok;
  const nombre = archivo.replace(/^reglas-|\.ts$/g, "").padEnd(24);
  if (r.status === 0) {
    console.log(`  ok    ${nombre} ${String(ok).padStart(4)} aserciones`);
    for (const linea of salida.split("\n").filter((l) => /^\s*AVISO\b/.test(l))) {
      console.log(`        ${linea.trim()}`);
    }
  } else {
    fallas += 1;
    console.log(` FALLA  ${nombre}`);
    for (const linea of salida
      .split("\n")
      .filter((l) => /FALLA|Error/.test(l))
      .slice(0, 5)) {
      console.log(`        ${linea.trim()}`);
    }
  }
}

console.log(
  fallas === 0
    ? `\n${archivos.length} modulos, ${total} aserciones. Todo en orden.\n`
    : `\n${fallas} modulo(s) con fallas.\n`,
);
process.exit(fallas === 0 ? 0 : 1);
