/* La regresión completa en paralelo: batería de reglas, RENO y e2e de los dos
 * proyectos (ipad y horizontal-1920x1080), todo a la vez.
 *
 * En serie tardaba unas tres horas (batería ~25 min, RENO, ipad ~50, 1920 ~49).
 * Aquí: UN build, servido por un `vite preview` por mitad de proyecto
 * (4 servidores), cada mitad con los 3 workers de siempre contra SU servidor.
 * No se suben los workers por servidor: con seis contra uno la suite daba
 * fallas que cambiaban de lugar entre corridas (ver playwright.config.ts).
 *
 *   node scripts/regresion-rapida.mjs <carpeta-de-salida> [--sin-build]
 *
 * Las variables del build y de los servidores son las del `webServer` de
 * playwright.config.ts: si cambian allá, cambian aquí. */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, openSync } from "node:fs";
import { join } from "node:path";
import net from "node:net";

const salida = process.argv[2];
if (!salida) {
  console.error("uso: node scripts/regresion-rapida.mjs <carpeta-de-salida> [--sin-build]");
  process.exit(2);
}
mkdirSync(salida, { recursive: true });
const sinBuild = process.argv.includes("--sin-build");
/* --solo-e2e: sin batería ni RENO (ya corridos), sólo build y pantallas. */
const soloE2e = process.argv.includes("--solo-e2e");
/* --archivos=<lista.txt>: sólo esos specs (uno por renglón), repartidos igual
 * en las 4 partes. Para repetir lo que falló sin correr todo. */
const lista = process.argv.find((a) => a.startsWith("--archivos="))?.slice("--archivos=".length);
const archivos = lista
  ? readFileSync(lista, "utf8")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
  : [];

const ENV_PRUEBAS = {
  ...process.env,
  VITE_ERP_BRIDGE_URL: "",
  VITE_ERP_MODO: "",
  AUTH_MODO: "pruebas",
  IMAGEN_IA_PROVEEDOR: "simulado",
  IMAGEN_IA_SIMULADO_DIR: "e2e/fixtures/reconstruccion",
};
const PARTES = [
  { proyecto: "ipad", shard: "1/2", puerto: 4191 },
  { proyecto: "ipad", shard: "2/2", puerto: 4192 },
  { proyecto: "horizontal-1920x1080", shard: "1/2", puerto: 4193 },
  { proyecto: "horizontal-1920x1080", shard: "2/2", puerto: 4194 },
];

const inicio = Date.now();
const min = () => `${((Date.now() - inicio) / 60000).toFixed(1)} min`;
const estado = [];
const anotar = (l) => {
  estado.push(`${l} (${min()})`);
  console.log(`${l} (${min()})`);
  writeFileSync(join(salida, "estado.log"), estado.join("\n") + "\n");
};

function correr(nombre, comando, args, env = process.env) {
  return new Promise((resolver) => {
    const hijo = spawn(comando, args, { shell: true, env });
    let texto = "";
    hijo.stdout.on("data", (d) => (texto += d));
    hijo.stderr.on("data", (d) => (texto += d));
    hijo.on("close", (codigo) => {
      writeFileSync(join(salida, `${nombre}.log`), texto);
      anotar(`${nombre} exit ${codigo}`);
      resolver(codigo);
    });
  });
}

function puertoAbierto(puerto) {
  return new Promise((r) => {
    const s = net.connect(puerto, "127.0.0.1");
    s.once("connect", () => (s.destroy(), r(true)));
    s.once("error", () => r(false));
  });
}

async function esperarPuerto(puerto, ms = 120_000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (await puertoAbierto(puerto)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`el servidor de pruebas no abrió el puerto ${puerto}`);
}

for (const p of PARTES) {
  if (await puertoAbierto(p.puerto)) {
    console.error(`el puerto ${p.puerto} ya está ocupado: ciérralo antes de correr`);
    process.exit(2);
  }
}

/* Batería y RENO no necesitan el sitio: arrancan ya, junto con el build. */
/* Memoria: con 4 partes de e2e a 3 navegadores más la batería a 8 procesos,
 * una laptop de 32 GB con el editor abierto se quedó sin memoria (21-dic). Por
 * omisión: 2 navegadores por parte y la batería a 3. */
const bateria = soloE2e
  ? Promise.resolve(0)
  : correr("bateria", "npm", ["run", "datos:probar:todo"], {
      ...process.env,
      BATERIA_PARALELO: process.env["BATERIA_PARALELO"] ?? "3",
    });
const reno = soloE2e ? Promise.resolve(0) : correr("reno", "npm", ["run", "evals:reno"]);

if (!sinBuild) {
  const b = await correr("build", "npm", ["run", "build"], ENV_PRUEBAS);
  if (b !== 0) {
    anotar("BUILD FALLÓ: no se corren los e2e");
    await Promise.all([bateria, reno]);
    process.exit(1);
  }
}

/* LA SALIDA DE CADA SERVIDOR VA A SU ARCHIVO. Con la tubería sin leer, al
 * llenarse el búfer el servidor se queda esperando para escribir su próxima
 * línea y deja de contestar (21-dic: CPU en cero, todas las pruebas de esa
 * parte en tiempo agotado). */
const servidores = PARTES.map((p) => {
  const log = openSync(join(salida, `servidor-${p.puerto}.log`), "w");
  return spawn("npx", ["vite", "preview", "--port", String(p.puerto), "--strictPort"], {
    shell: true,
    env: ENV_PRUEBAS,
    stdio: ["ignore", log, log],
  });
});
await Promise.all(PARTES.map((p) => esperarPuerto(p.puerto)));
anotar("servidores arriba");

const e2e = PARTES.map((p) =>
  correr(
    `e2e-${p.proyecto}-${p.shard.replace("/", "de")}`,
    "npx",
    [
      "playwright",
      "test",
      "-c",
      "e2e/puerto.config.ts",
      `--project=${p.proyecto}`,
      `--shard=${p.shard}`,
      ...archivos.map((a) => `"${a}"`),
      `--output="${join(salida, `pw-${p.proyecto}-${p.shard.replace("/", "de")}`)}"`,
    ],
    {
      ...process.env,
      PUERTO: String(p.puerto),
      SERVIDOR_LISTO: "1",
      WORKERS: process.env["WORKERS"] ?? "2",
    },
  ),
);

await Promise.all([...e2e, bateria, reno]);
for (const s of servidores) {
  /* En Windows el preview vive bajo un cmd: se mata el árbol completo. */
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(s.pid), "/T", "/F"]);
  else s.kill();
}

/* Resumen: cuántas pasan, fallan y se saltan por proyecto, y la lista de fallas. */
const resumen = [];
for (const proyecto of ["ipad", "horizontal-1920x1080"]) {
  let pasan = 0,
    fallan = 0,
    saltan = 0;
  const fallas = [];
  for (const p of PARTES.filter((x) => x.proyecto === proyecto)) {
    const log = readFileSync(
      join(salida, `e2e-${proyecto}-${p.shard.replace("/", "de")}.log`),
      "utf8",
    );
    pasan += Number(/(\d+) passed/.exec(log)?.[1] ?? 0);
    fallan += Number(/(\d+) failed/.exec(log)?.[1] ?? 0);
    saltan += Number(/(\d+) skipped/.exec(log)?.[1] ?? 0);
    for (const m of log.matchAll(/^\s+\d+\) \[[^\]]+\] › (.+?)\s*─*$/gm)) fallas.push(m[1]);
  }
  resumen.push(`${proyecto}: ${pasan} pasan, ${fallan} fallan, ${saltan} se saltan`);
  for (const f of fallas) resumen.push(`   ✘ ${f}`);
}
writeFileSync(join(salida, "resumen.log"), resumen.join("\n") + "\n");
anotar("TERMINÓ");
console.log(resumen.join("\n"));
