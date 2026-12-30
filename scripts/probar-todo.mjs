/* Corre TODA la bateria de reglas leidas del ERP, una por archivo.
 *
 * Existe porque ya son demasiadas para acordarse de una por una, y porque una
 * regla que dejo de probarse es una regla que dejo de existir.
 *
 * Se descubren solas: todo `evals/datos/reglas-*.ts` entra. Algunas avisan sin
 * fallar cuando les falta algo que no es del repo; esos avisos se muestran
 * (p. ej. `reglas-detector-logotipo.ts` sin `public/modelos/detector-logotipo.onnx`
 * se salta la parte con red). */
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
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

/* Las que miden tiempo (metas en ms) corren SOLAS al final: con la máquina
 * cargada por las demás fallarían por unos ms sin que nada esté mal. */
const MIDEN_TIEMPO = new Set([
  "reglas-bordado-realista.ts",
  "reglas-buscador-universal.ts",
  "reglas-busqueda-semantica.ts",
  "reglas-combinaciones-de-hilo-en-pantalla.ts",
  "reglas-motor-bordado-hd.ts",
  "reglas-personalizar-piezas.ts",
  "reglas-probador-mapas.ts",
  "reglas-svg-seguro.ts",
]);
const resultados = new Array(archivos.length);

/* SI ALGO LA CORTA, SIGUE DONDE IBA (Diego, 2026-12-30). Cada módulo se guarda
 * al terminar. La corrida siguiente retoma SÓLO si la anterior quedó a medias
 * y el código es el mismo (commit + cambios + archivos nuevos); con cualquier
 * cambio, o si la anterior terminó, se corre todo. Lo que falló se repite
 * siempre. `--desde-cero` ignora lo guardado. */
const AVANCE = "node_modules/.cache/bateria-avance.json";
/* Fuera de la huella: el grafo y lo que una regla vuelve a generar al correr
 * (`reglas-probador-telas.ts`); si contara, la propia batería se invalidaría. */
const FUERA = [":!graphify-out", ":!datos-reales/derivados/probador-telas.json"];
function huellaDelCodigo() {
  const git = (...a) => execFileSync("git", a, { maxBuffer: 1024 ** 3 });
  const h = createHash("sha256").update(process.version).update(git("rev-parse", "HEAD"));
  h.update(git("diff", "HEAD", "--binary", "--", ".", ...FUERA));
  const nuevos = git("ls-files", "-z", "--others", "--exclude-standard", "--", ".", ...FUERA);
  for (const n of nuevos.toString("utf8").split("\0").filter(Boolean)) {
    const e = statSync(n);
    h.update(`${n}|${e.size}|${e.mtimeMs}`);
  }
  return h.digest("hex");
}
const huella = huellaDelCodigo();
let avance = { huella, terminada: false, modulos: {} };
if (!process.argv.includes("--desde-cero")) {
  try {
    const previo = JSON.parse(readFileSync(AVANCE, "utf8"));
    if (previo.huella === huella && previo.terminada === false) avance = previo;
  } catch {
    /* sin avance guardado: se corre todo */
  }
}
function guardarAvance() {
  mkdirSync("node_modules/.cache", { recursive: true });
  writeFileSync(`${AVANCE}.tmp`, JSON.stringify(avance));
  renameSync(`${AVANCE}.tmp`, AVANCE);
}
for (const [i, a] of archivos.entries())
  if (avance.modulos[a]?.status === 0) resultados[i] = avance.modulos[a];
let hechos = resultados.filter(Boolean).length;
if (hechos > 0) console.log(`Retoma: ${hechos} de ${archivos.length} ya habían pasado.`);
async function correrYGuardar(i) {
  const t = Date.now();
  resultados[i] = avance.modulos[archivos[i]] = await correr(archivos[i]);
  guardarAvance();
  hechos += 1;
  console.log(
    `[${hechos}/${archivos.length}] ${resultados[i].status === 0 ? "ok   " : "FALLA"} ${archivos[i]} ${((Date.now() - t) / 1000).toFixed(0)} s`,
  );
}
const enParalelo = archivos
  .map((_, i) => i)
  .filter((i) => !resultados[i] && !MIDEN_TIEMPO.has(archivos[i]));
const solas = archivos
  .map((_, i) => i)
  .filter((i) => !resultados[i] && MIDEN_TIEMPO.has(archivos[i]));
let siguiente = 0;
await Promise.all(
  Array.from({ length: Math.min(PARALELO, enParalelo.length) }, async () => {
    while (siguiente < enParalelo.length) {
      await correrYGuardar(enParalelo[siguiente++]);
    }
  }),
);
for (const i of solas) await correrYGuardar(i);
avance.terminada = true;
guardarAvance();
console.log("");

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
