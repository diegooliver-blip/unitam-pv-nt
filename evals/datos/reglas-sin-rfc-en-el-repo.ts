import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { execFileSync } from "node:child_process";
import { CLIENTES, TOTAL_CLIENTES, CLIENTES_SIN_CLAVE } from "@/server/clientes/indice.server";
import {
  MOTIVO_SIN_RFC,
  claveDeCliente,
  conectarOrigenDeRfc,
  hayOrigenDeRfc,
  origenDeRfcConectado,
  rfcDeCliente,
} from "@/lib/rfc-de-cliente";

/* NINGUN RFC VIVE EN ESTE REPOSITORIO.
 *
 * El RFC de persona fisica son 13 caracteres y lleva la fecha de nacimiento
 * embebida: los seis digitos de en medio son el AAMMDD en que nacio esa
 * persona. Habia miles en src/lib/
 * clientes.ts y en los dos logos_norte.xlsx. Salieron el 2026-09-23.
 *
 * Esta prueba existe para que no vuelvan dentro de seis meses, cuando alguien
 * regenere un indice "completo" sin acordarse de por que no lo estaba. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* Persona moral: 3 caracteres + 6 de fecha + 3 de homoclave.
 * Persona fisica: 4 letras + 6 de FECHA DE NACIMIENTO + 3.
 * Los bordes impiden confundirlo con un hash o un SKU largo. */
const RFC = /(?<![A-ZÑ&0-9])[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{2,3}(?![A-Z0-9])/g;

/* LAS UNICAS EXCEPCIONES, UNA POR UNA. No hay comodines: cada permiso nombra
 * su archivo y dice por que no es el dato de una persona real. */
const PERMITIDOS = new Map<string, string>([
  [
    "XAXX010101000",
    "RFC generico del SAT para venta al publico en general. Es publico y no identifica a nadie.",
  ],
  ["XEXX010101000", "RFC generico del SAT para residentes en el extranjero. Mismo caso."],
  [
    "CADI850312H45",
    "Cliente DEMO inventado (src/lib/clientes-demo.ts). Censado como DEMO en procedencia.ts.",
  ],
  [
    "CGO980416TY2",
    "Pedido de ejemplo del PDF (src/lib/pdf/ejemplo.ts). Empresa inventada para la plantilla.",
  ],
]);

function archivosDe(dir: string, acc: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) archivosDe(p, acc);
    else if (/\.(ts|tsx|json|md|csv|txt)$/.test(e)) acc.push(p);
  }
  return acc;
}

console.log("\nEl arbol de src/ · ni un RFC que no este permitido por nombre");
const hallazgos: string[] = [];
for (const ruta of archivosDe(join(process.cwd(), "src"))) {
  const texto = readFileSync(ruta, "utf8");
  for (const m of texto.matchAll(RFC)) {
    if (PERMITIDOS.has(m[0].toUpperCase())) continue;
    const linea = texto.slice(0, m.index).split("\n").length;
    hallazgos.push(`${relative(process.cwd(), ruta)}:${linea} ${m[0]}`);
  }
}
comprobar(
  `src/ limpio (${hallazgos.length} hallazgos)`,
  hallazgos.length === 0,
  hallazgos.slice(0, 5).join(" · "),
);

console.log("\nEl indice de clientes · nombres si, RFC no");
comprobar(`siguen los ${TOTAL_CLIENTES} nombres`, TOTAL_CLIENTES === CLIENTES.length);
comprobar("el indice no perdio clientes", CLIENTES.length >= 4329);
comprobar(
  "cada fila es [nombre, clave] y nada mas",
  CLIENTES.every((c) => c.length === 2),
);
comprobar(
  "ninguna clave tiene forma de RFC",
  CLIENTES.every((c) => !new RegExp(RFC.source).test(c[1])),
  CLIENTES.filter((c) => new RegExp(RFC.source).test(c[1]))
    .slice(0, 3)
    .map((c) => c[1])
    .join(", "),
);
comprobar(
  "ningun nombre viene vacio",
  CLIENTES.every((c) => c[0].trim() !== ""),
);

console.log("\nEl hueco se declara, no se disimula");
const sinClave = CLIENTES.filter((c) => c[1] === "").length;
comprobar(
  `CLIENTES_SIN_CLAVE dice la verdad (${sinClave})`,
  CLIENTES_SIN_CLAVE === sinClave,
  `declara ${CLIENTES_SIN_CLAVE}`,
);
comprobar("y no es todo el indice: quedan claves reales", sinClave < CLIENTES.length);
comprobar(
  "el archivo dice que fue generado y por quien",
  readFileSync(
    join(process.cwd(), "src", "server", "clientes", "indice.server.ts"),
    "utf8",
  ).includes("scripts/generar-clientes.mjs"),
);

console.log("\nEl origen privado · hoy PENDIENTE, y lo dice");
comprobar("no hay origen conectado", !hayOrigenDeRfc());
comprobar("ni nombre de origen", origenDeRfcConectado() === null);
comprobar("sin origen, el RFC es null y no cadena vacia", rfcDeCliente("ZOGAR") === null);
comprobar("la clave perdida tambien es null", claveDeCliente("AARON REYNA SALDAÑA") === null);
comprobar("con clave vacia no revienta", rfcDeCliente("") === null);
comprobar(
  "hay un motivo escrito para la pantalla",
  MOTIVO_SIN_RFC.length > 20 && /captúralo|Captúralo/.test(MOTIVO_SIN_RFC),
);

console.log("\nCuando alguien encienda el origen, tiene que funcionar");
conectarOrigenDeRfc({
  nombre: "prueba:en-memoria",
  rfcDeClave: (c) => (c === "ZOGAR" ? "DEM010101AB2" : null),
  claveDeNombre: (n) => (n === "AARON REYNA SALDAÑA" ? "CLAVE-PRIVADA" : null),
});
comprobar("el origen se reporta conectado", hayOrigenDeRfc());
comprobar("y con nombre", origenDeRfcConectado() === "prueba:en-memoria");
comprobar("devuelve el RFC del origen", rfcDeCliente("ZOGAR") === "DEM010101AB2");
comprobar("respeta espacios alrededor", rfcDeCliente("  ZOGAR  ") === "DEM010101AB2");
comprobar("un desconocido sigue siendo null", rfcDeCliente("NO-EXISTE-XZ") === null);
comprobar(
  "y la clave perdida se recupera",
  claveDeCliente("AARON REYNA SALDAÑA") === "CLAVE-PRIVADA",
);
conectarOrigenDeRfc(null);
comprobar(
  "desconectar deja todo en null otra vez",
  !hayOrigenDeRfc() && rfcDeCliente("ZOGAR") === null,
);

console.log("\nEl Excel con RFC no puede volver al arbol");
let versionados = "";
try {
  versionados = execFileSync("git", ["ls-files"], { encoding: "utf8", cwd: process.cwd() });
} catch {
  versionados = "";
}
comprobar(
  "logos_norte.xlsx no esta versionado",
  versionados !== "" && !/logos_norte\.xlsx/.test(versionados),
);
const ignorados = readFileSync(join(process.cwd(), ".gitignore"), "utf8");
comprobar("y .gitignore cubre la raiz", ignorados.includes("/logos_norte.xlsx"));
comprobar(
  "y la copia de datos-reales/excel/",
  ignorados.includes("/datos-reales/excel/logos_norte.xlsx"),
);

console.log("\nEl generador existe y es reproducible");
const gen = readFileSync(join(process.cwd(), "scripts", "generar-clientes.mjs"), "utf8");
comprobar("lee la fuente fuera del repo", gen.includes("UNITAM_EXCEL_LOGOS"));
comprobar("y acepta --excel=", gen.includes("--excel="));
comprobar("y descarta lo que parece RFC", gen.includes("PARECE_RFC"));
comprobar(
  "el generador no deja RFC en su propio texto",
  [...gen.matchAll(RFC)].every((m) => PERMITIDOS.has(m[0].toUpperCase())),
);

console.log(fallas === 0 ? "\nSin RFC en el repo: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
