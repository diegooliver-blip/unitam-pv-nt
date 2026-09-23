#!/usr/bin/env node
/* El portero de la agencia.
 *
 * POR QUÉ EXISTE. Varios agentes trabajan a la vez sobre el mismo repo. La
 * forma en que eso se echa a perder no es dramática: es un agente que "de
 * paso" arregla algo en un archivo de otro, y dos horas después nadie sabe de
 * quién era el cambio que rompió la prueba. El acuerdo de no tocar archivos
 * ajenos no se sostiene pidiéndolo en un prompt; se sostiene negándolo.
 *
 * CÓMO LO SABE. Claude Code no le pasa al hook el nombre del agente, así que
 * cada agente lo declara en su propio frontmatter:
 *
 *     hooks:
 *       PreToolUse:
 *         - matcher: "Edit|Write|NotebookEdit"
 *           hooks:
 *             - type: command
 *               command: node scripts/hook-ownership.mjs magia-logo
 *
 * QUÉ HACE CON LA RUTA. La normaliza contra la raíz del repo antes de comparar,
 * para que dé igual si vino absoluta, relativa o con barras de Windows.
 *
 * QUÉ PASA SI ALGO FALLA. Deja pasar. Un portero que se rompe y bloquea todas
 * las ediciones es peor que no tener portero: el trabajo se detiene por una
 * razón que nadie entiende. Los errores se escriben en stderr, donde se ven.
 */

import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

const agente = process.argv[2];

function permitir() {
  process.stdout.write("{}");
  process.exit(0);
}

function negar(motivo) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: motivo,
      },
    }),
  );
  process.exit(0);
}

/* Glob a expresión regular. Solo lo que de verdad usamos:
 *   **  cualquier cosa, incluidas barras
 *   *   cualquier cosa menos barras
 *   ?   un carácter que no sea barra
 * Todo lo demás se escapa: un punto en "relay-logo.ts" tiene que ser un punto,
 * no "cualquier carácter". */
function aRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        re += ".*";
        i++;
        if (glob[i + 1] === "/") i++; // "src/**/x" también casa con "src/x"
      } else {
        re += "[^/]*";
      }
    } else if (c === "?") {
      re += "[^/]";
    } else if ("\\^$.|+()[]{}".includes(c)) {
      re += "\\" + c;
    } else {
      re += c;
    }
  }
  return new RegExp("^" + re + "$");
}

function raizDelRepo(cwd) {
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd,
      encoding: "utf8",
    }).trim();
  } catch {
    return cwd;
  }
}

let entrada = "";
try {
  entrada = readFileSync(0, "utf8");
} catch {
  permitir();
}

let evento;
try {
  evento = JSON.parse(entrada);
} catch (e) {
  console.error(`[ownership] no pude leer el evento: ${e.message}`);
  permitir();
}

const archivo = evento?.tool_input?.file_path ?? evento?.tool_input?.notebook_path;
if (!archivo) permitir();

if (!agente) {
  console.error("[ownership] falta el nombre del agente; reviso nada y dejo pasar.");
  permitir();
}

let mapa;
const cwd = evento?.cwd ?? process.cwd();
const raiz = raizDelRepo(cwd);
try {
  mapa = JSON.parse(readFileSync(path.join(raiz, ".claude", "ownership.json"), "utf8"));
} catch (e) {
  console.error(`[ownership] no pude leer ownership.json: ${e.message}`);
  permitir();
}

const patrones = mapa[agente];
if (!Array.isArray(patrones)) {
  console.error(`[ownership] "${agente}" no está en ownership.json; dejo pasar.`);
  permitir();
}

/* Relativa a la raíz, con barras normales. Si la ruta cae fuera del repo, no
 * es asunto de este portero. */
const relativa = path.relative(raiz, path.resolve(raiz, archivo)).split(path.sep).join("/");
if (relativa.startsWith("..")) permitir();

let permitida = false;
let excluida = null;
for (const patron of patrones) {
  if (patron.startsWith("!")) {
    if (aRegExp(patron.slice(1)).test(relativa)) excluida = patron.slice(1);
  } else if (aRegExp(patron).test(relativa)) {
    permitida = true;
  }
}

if (excluida) {
  negar(
    `"${relativa}" está excluido de tu dominio (${excluida}): pertenece a otro agente. ` +
      `Pídeselo al orquestador en vez de editarlo.`,
  );
}

if (!permitida) {
  negar(
    `"${relativa}" está fuera del dominio de "${agente}". ` +
      `Tu dominio es: ${patrones.filter((p) => !p.startsWith("!")).join(", ")}. ` +
      `Si el cambio es necesario, decláralo como petición al orquestador y detente en esa pieza.`,
  );
}

permitir();
