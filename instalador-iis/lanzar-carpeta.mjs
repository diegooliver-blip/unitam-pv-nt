/* LEVANTA UNA CARPETA «INSTALADORES Vn» COMO EN EL SERVIDOR, para probarla antes de entregarla.
 *
 *   node instalador-iis/lanzar-carpeta.mjs "<carpeta>" "<carpeta de trabajo>"
 *
 * Web (3197), bridge (8797) y simulador de IIS (50897) con el node.exe, el sitio y el bridge DE LA
 * CARPETA. El bridge lee el ERP real pero no escribe: alta de clientes y logotipos simulados, sin
 * buzón ni puente remoto. Su ProgramData vive en la carpeta de trabajo, así que la firma de prueba
 * sale de <trabajo>/programdata/unitam-bridge/sesion.secreto (scripts/firmar-sesion-de-prueba.ts).
 * Al terminar: matar los tres procesos y borrar <carpeta>/bridge/dist/.snapshot (datos del ERP).
 * Guion completo: docs/ARMAR-CARPETA-IIS.md */
import { spawn } from "node:child_process";
import { readFileSync, mkdirSync, openSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [D, S] = process.argv.slice(2);
if (!D || !S) {
  console.error(
    "uso: node instalador-iis/lanzar-carpeta.mjs <carpeta INSTALADORES Vn> <carpeta de trabajo>",
  );
  process.exit(2);
}
const [PIIS, PWEB, PBR] = [50897, 3197, 8797];
const leer = (f) =>
  Object.fromEntries(
    readFileSync(f, "utf8")
      .split(/\r?\n/)
      .filter((l) => /^[A-Z_][A-Z0-9_]*=/.test(l))
      .map((l) => {
        const i = l.indexOf("=");
        return [l.slice(0, i), l.slice(i + 1).replace(/^"(.*)"$/, "$1")];
      }),
  );
const pd = join(S, "programdata");
mkdirSync(pd, { recursive: true });
const base = { ...process.env, ProgramData: pd, PROGRAMDATA: pd };
const node = join(D, "node", "node.exe");
const log = (n) => openSync(join(S, `${n}.log`), "w");

const envBridge = {
  ...base,
  ...leer(join(D, "config", "bridge.env")),
  ERP_BRIDGE_PUERTO: String(PBR),
  ERP_BRIDGE_HOST: "127.0.0.1",
  ERP_PUENTE_REMOTO: "0",
  BUZON_PV_LLAVE: "",
  ERP_ALTA_CLIENTE_REAL: "0",
  ERP_LOGOTIPOS_SIMULAR: "1",
  ERP_BRIDGE_LEGADO_SIN_LLAVE: "0",
};
const envWeb = {
  ...base,
  ...leer(join(D, "config", "servidor.env")),
  PORT: String(PWEB),
  HOST: "127.0.0.1",
  NODE_ENV: "production",
  ERP_BRIDGE_URL_INTERNA: `http://127.0.0.1:${PBR}`,
};
const b = spawn(node, ["dist/bridge.mjs"], {
  cwd: join(D, "bridge"),
  env: envBridge,
  stdio: ["ignore", log("bridge"), log("bridge-err")],
});
const w = spawn(node, ["--import=./sostener-conexiones.mjs", "server/index.mjs"], {
  cwd: join(D, "sitio"),
  env: envWeb,
  stdio: ["ignore", log("web"), log("web-err")],
});
const aqui = dirname(fileURLToPath(import.meta.url));
const iis = spawn(
  node,
  [join(aqui, "simulador-iis.mjs"), D, String(PIIS), String(PWEB), `http://127.0.0.1:${PBR}`],
  { env: base, stdio: ["ignore", log("iis"), log("iis-err")] },
);
console.log(`pids bridge=${b.pid} web=${w.pid} iis=${iis.pid}`);
for (const p of [b, w, iis]) p.on("exit", (c) => console.log(`salió pid ${p.pid} código ${c}`));
