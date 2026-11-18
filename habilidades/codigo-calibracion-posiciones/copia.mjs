/* LA COPIA DEL CÓDIGO DE LA CALIBRACIÓN DE POSICIONES · guardar, verificar y restaurar.
 *
 *   node habilidades/codigo-calibracion-posiciones/copia.mjs guardar     copia el código vivo a fuente/ y escribe MANIFIESTO.json
 *   node habilidades/codigo-calibracion-posiciones/copia.mjs verificar   dice qué archivos del código vivo ya no son la versión guardada
 *   node habilidades/codigo-calibracion-posiciones/copia.mjs restaurar   regresa al repo la versión guardada (sobrescribe)
 *
 * Qué entra: lo que lista `archivos.txt` (rutas o carpetas relativas a la raíz
 * del repo). `fuente/` guarda cada archivo en su misma ruta. */

import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, sep } from "node:path";

const AQUI = import.meta.dirname;
const RAIZ = join(AQUI, "..", "..");
const FUENTE = join(AQUI, "fuente");
const MANIFIESTO = join(AQUI, "MANIFIESTO.json");
const accion = process.argv[2];

const sha = (ruta) => createHash("sha256").update(readFileSync(ruta)).digest("hex");
const aPosix = (p) => p.split(sep).join("/");

function listar() {
  const salida = [];
  const entradas = readFileSync(join(AQUI, "archivos.txt"), "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  const recorrer = (abs) => {
    if (statSync(abs).isDirectory()) for (const h of readdirSync(abs)) recorrer(join(abs, h));
    else salida.push(aPosix(relative(RAIZ, abs)));
  };
  for (const e of entradas) {
    const abs = join(RAIZ, e);
    if (!existsSync(abs)) throw new Error(`No existe ${e} (archivos.txt)`);
    recorrer(abs);
  }
  return [...new Set(salida)].sort();
}

if (accion === "guardar") {
  rmSync(FUENTE, { recursive: true, force: true });
  const archivos = {};
  for (const r of listar()) {
    const destino = join(FUENTE, r);
    mkdirSync(dirname(destino), { recursive: true });
    copyFileSync(join(RAIZ, r), destino);
    archivos[r] = sha(join(RAIZ, r));
  }
  const commit = execSync("git rev-parse --short HEAD", { cwd: RAIZ }).toString().trim();
  writeFileSync(
    MANIFIESTO,
    JSON.stringify({ commit, fecha: new Date().toISOString(), archivos }, null, 2) + "\n",
  );
  console.log(`Guardados ${Object.keys(archivos).length} archivos (commit ${commit}).`);
} else if (accion === "verificar" || accion === "restaurar") {
  const m = JSON.parse(readFileSync(MANIFIESTO, "utf8"));
  const cambiados = Object.entries(m.archivos)
    .filter(([r, h]) => !existsSync(join(RAIZ, r)) || sha(join(RAIZ, r)) !== h)
    .map(([r]) => r);
  if (accion === "verificar") {
    for (const r of cambiados) console.log(`CAMBIÓ  ${r}`);
    console.log(
      cambiados.length
        ? `${cambiados.length} archivo(s) de la calibración difieren de la versión guardada (commit ${m.commit}).`
        : `El código de la calibración es idéntico a la versión guardada (commit ${m.commit}).`,
    );
    process.exit(cambiados.length ? 1 : 0);
  }
  for (const r of cambiados) {
    mkdirSync(dirname(join(RAIZ, r)), { recursive: true });
    copyFileSync(join(FUENTE, r), join(RAIZ, r));
    console.log(`RESTAURADO  ${r}`);
  }
  console.log(`${cambiados.length} archivo(s) regresados a la versión guardada (commit ${m.commit}).`);
} else {
  console.log("Uso: node habilidades/codigo-calibracion-posiciones/copia.mjs guardar|verificar|restaurar");
  process.exit(2);
}
