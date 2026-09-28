import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

/* Genera src/server/clientes/indice.server.ts desde el volcado de logotipos
 * del ERP.
 *
 * VIVE DEL LADO DEL SERVIDOR (auditoría H4, 2026-09-27). Antes era
 * src/lib/clientes.ts y la pantalla lo importaba en diferido: los 4 329
 * nombres —muchos de personas físicas— viajaban en un chunk del navegador que
 * cualquiera podía descargar. Ahora el sufijo `.server.ts` hace que el build
 * FALLE si algo del navegador lo importa, y la pantalla pregunta por
 * `buscarClientesDelERP` (src/server/clientes/directorio.ts), que devuelve
 * como mucho 20 coincidencias.
 *
 * POR QUÉ EXISTE: src/lib/clientes.ts decía "ARCHIVO GENERADO" y el generador
 * no estaba en el repo. Nadie podía regenerarlo, así que nadie podía
 * corregirlo: era un dato real sin forma de volver a su fuente.
 *
 * LA REGLA QUE ESTE SCRIPT NO ROMPE: el RFC no entra al repositorio.
 * La columna `clave_cliente` del ERP trae dos cosas mezcladas — claves de
 * cliente de verdad ("ZOGAR", "AARONCARDIEL") y RFC usados como clave
 * (cuatro letras y luego la fecha). El RFC de persona física son 13
 * caracteres y lleva la fecha de nacimiento embebida —los seis dígitos de en
 * medio, AAMMDD, son el día en que nació esa persona—. Por eso
 * toda clave con forma de RFC se descarta aquí y el cliente queda SIN clave en
 * el repo, no con una clave inventada. Su clave y su RFC viven en el origen
 * privado (src/lib/rfc-de-cliente.ts), que hoy es un PENDIENTE declarado.
 *
 * LA FUENTE VIVE FUERA DEL REPO. El Excel ya no se versiona:
 *
 *   node scripts/generar-clientes.mjs --excel="D:/privado/logos_norte.xlsx"
 *   UNITAM_EXCEL_LOGOS="D:/privado/logos_norte.xlsx" node scripts/generar-clientes.mjs
 *   node scripts/generar-clientes.mjs --ver     (cuenta y no escribe nada)
 *
 * Por omisión busca en ~/Documents/UNITAM-DATOS-PRIVADOS/logos_norte.xlsx.
 */

const POR_OMISION = join(homedir(), "Documents", "UNITAM-DATOS-PRIVADOS", "logos_norte.xlsx");
const SALIDA = join(process.cwd(), "src", "server", "clientes", "indice.server.ts");

const argExcel = process.argv.find((a) => a.startsWith("--excel="));
const RUTA = resolve(
  argExcel ? argExcel.slice("--excel=".length) : (process.env.UNITAM_EXCEL_LOGOS ?? POR_OMISION),
);
const soloVer = process.argv.includes("--ver");

/* ── Lector de XLSX sin dependencias ──────────────────────────────────────
 * Un .xlsx es un ZIP de XML. No se agrega una librería al package.json por
 * leer dos columnas: el formato que se necesita cabe en 60 líneas y así el
 * generador corre en cualquier máquina que tenga node, sin npm install. */

/** Descomprime un ZIP a un mapa nombre → Buffer, leyendo el directorio central. */
function abrirZip(buf) {
  let fin = buf.length - 22;
  while (fin >= 0 && buf.readUInt32LE(fin) !== 0x06054b50) fin -= 1;
  if (fin < 0) throw new Error("no parece un .xlsx (no se encontró el fin del ZIP)");
  const cuantos = buf.readUInt16LE(fin + 10);
  let p = buf.readUInt32LE(fin + 16);
  const salida = new Map();
  for (let i = 0; i < cuantos; i += 1) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const metodo = buf.readUInt16LE(p + 10);
    const comprimido = buf.readUInt32LE(p + 20);
    const largoNombre = buf.readUInt16LE(p + 28);
    const largoExtra = buf.readUInt16LE(p + 30);
    const largoComentario = buf.readUInt16LE(p + 32);
    const desplazamiento = buf.readUInt32LE(p + 42);
    const nombre = buf.toString("utf8", p + 46, p + 46 + largoNombre);
    const nl = buf.readUInt16LE(desplazamiento + 26);
    const el = buf.readUInt16LE(desplazamiento + 28);
    const inicio = desplazamiento + 30 + nl + el;
    const crudo = buf.subarray(inicio, inicio + comprimido);
    salida.set(nombre, metodo === 8 ? inflateRawSync(crudo) : Buffer.from(crudo));
    p += 46 + largoNombre + largoExtra + largoComentario;
  }
  return salida;
}

const ENTIDADES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const desescapar = (s) =>
  s.replace(/&(amp|lt|gt|quot|apos|#x?[0-9A-Fa-f]+);/g, (todo, e) => {
    if (ENTIDADES[e]) return ENTIDADES[e];
    return String.fromCodePoint(
      e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10),
    );
  });

/** Texto de un <si> de sharedStrings: puede venir partido en varios <t>. */
const textoDe = (xml) =>
  desescapar([...xml.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));

/** Filas de la primera hoja, como arreglos de celdas en orden de columna. */
function leerHoja(zip) {
  const cadenas = zip.has("xl/sharedStrings.xml")
    ? [
        ...zip
          .get("xl/sharedStrings.xml")
          .toString("utf8")
          .matchAll(/<si>([\s\S]*?)<\/si>/g),
      ].map((m) => textoDe(m[1]))
    : [];
  const hoja = [...zip.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
  if (!hoja) throw new Error("el .xlsx no trae hojas");
  const xml = zip.get(hoja).toString("utf8");
  const filas = [];
  for (const f of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const celdas = [];
    for (const c of f[1].matchAll(/<c\s([^>]*?)\/>|<c\s([^>]*?)>([\s\S]*?)<\/c>/g)) {
      const attrs = c[1] ?? c[2] ?? "";
      const cuerpo = c[3] ?? "";
      const ref = /r="([A-Z]+)\d+"/.exec(attrs)?.[1] ?? "";
      let col = 0;
      for (const ch of ref) col = col * 26 + (ch.charCodeAt(0) - 64);
      const tipo = /t="([^"]+)"/.exec(attrs)?.[1] ?? "n";
      const v = /<v>([\s\S]*?)<\/v>/.exec(cuerpo)?.[1] ?? "";
      let valor = "";
      if (tipo === "s") valor = cadenas[Number(v)] ?? "";
      else if (tipo === "inlineStr") valor = textoDe(cuerpo);
      else valor = desescapar(v);
      celdas[col > 0 ? col - 1 : celdas.length] = valor;
    }
    filas.push(celdas);
  }
  return filas;
}

/* ── La regla del RFC ─────────────────────────────────────────────────────
 * Persona moral: 3 caracteres + 6 dígitos de fecha + 3 de homoclave.
 * Persona física: 4 letras + 6 dígitos de FECHA DE NACIMIENTO + 3.
 * El ERP admite claves con sufijo: el RFC entero y luego "-1", "-N", "-M" o
 * " PR". El sufijo no salva a la clave: el RFC sigue ahí, legible completo.
 * Por eso se busca el RFC EN CUALQUIER PARTE de la clave, no solo al
 * principio, y se exige que no esté pegado a más letras o dígitos — así
 * "ZULEIMAALEJAND" o "ZONA18" no se confunden con uno. */
export const PARECE_RFC = /(?<![A-ZÑ&0-9])[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{2,3}(?![A-Z0-9])/i;

/* LAS VARIANTES QUE EL PATRÓN DE ARRIBA NO VEÍA (2026-09-27).
 *
 *  · Con separadores: "FOPL-750925-956", "OHC 041007 981", "MACJ8812277-9".
 *    Es el RFC completo, con la fecha de nacimiento, partido por guiones o
 *    espacios. Se quitan los separadores y se busca otra vez.
 *  · Pegado a más caracteres: "<RFC>E", "A<RFC>", "<RFC>PC". La purga del
 *    2026-09-24 vació 41 a mano en el archivo generado; sin esta regla, volver
 *    a correr el generador los habría devuelto. Aquí se busca sin bordes, pero
 *    exigiendo que los seis dígitos sean una FECHA (mes 01-12, día 01-31):
 *    así "NORT112857" o "ZONA18" no se confunden con uno. Se tolera UN dígito
 *    de más antes de la fecha ("CAR0<AAMMDD>…"): es el RFC mal tecleado, y
 *    sigue llevando la fecha de nacimiento completa. */
const FECHA = String.raw`\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])`;
/* En la parte de letras se aceptan 0 y 1 porque así se teclean O e I:
 * "H0S…" es "HOS…". */
const RFC_SIN_BORDES = new RegExp(String.raw`[A-ZÑ&01]{3,4}\d?${FECHA}[A-Z0-9]{2,3}`, "i");
/* Cuatro iniciales y una fecha, SIN homoclave: es media RFC de persona física
 * y ya trae la fecha de nacimiento ("XXXX<AAMMDD>"). */
const INICIALES_Y_FECHA = new RegExp(String.raw`[A-ZÑ&]{4}${FECHA}(?!\d)`, "i");
const sinSeparadores = (c) => c.replace(/[\s._-]/g, "");
export const tieneRfc = (c) =>
  PARECE_RFC.test(c) ||
  RFC_SIN_BORDES.test(sinSeparadores(c)) ||
  INICIALES_Y_FECHA.test(sinSeparadores(c));

/* CLAVES QUE SON UN TELÉFONO. En el ERP hay clientes dados de alta con su
 * número como clave ("8333660582", "833 150 6421", "2159310"): es un dato de
 * contacto de una persona, no un identificador. Siete dígitos o más, y nada
 * más que dígitos y separadores. Se vacían igual que las de RFC. */
export const esTelefono = (c) => /^[\d\s().+-]+$/.test(c) && c.replace(/\D/g, "").length >= 7;

/* Una clave de puros signos ("......."), tampoco es clave. */
const esBasura = (c) => c !== "" && !/[A-Za-z0-9ÑñÁÉÍÓÚáéíóú]/.test(c);

/** Por qué una clave del ERP no entra al índice; `null` si sí entra. */
export function motivoParaVaciar(c) {
  if (!c) return null;
  if (tieneRfc(c)) return "rfc";
  if (esTelefono(c)) return "telefono";
  if (esBasura(c)) return "basura";
  return null;
}

const norm = (s) => String(s ?? "").trim();

/* Cuentas genéricas del ERP, no clientes: la venta de mostrador se carga a
 * "CLIENTE MOSTRADOR <sucursal>", y hay filas con "0" y "NULL" de cargas
 * viejas. Ofrecerlas en el autocompletado sería sugerir un cliente que no
 * existe, así que no entran al índice. */
const esCuentaGenerica = (n) => n === "0" || n.toUpperCase() === "NULL" || /^CLIENTE/i.test(n);

function generar(filas) {
  const enc = filas[0].map((c) => norm(c).toLowerCase());
  const iNombre = enc.indexOf("nombre_cliente");
  const iClave = enc.indexOf("clave_cliente");
  if (iNombre < 0 || iClave < 0)
    throw new Error(`el Excel no trae nombre_cliente / clave_cliente; trae: ${enc.join(", ")}`);

  /* Un cliente puede aparecer en decenas de logotipos. Se queda con la primera
   * clave no vacía que no tenga forma de RFC. */
  const porNombre = new Map();
  let conFormaDeRfc = 0;
  let telefonos = 0;
  for (const f of filas.slice(1)) {
    const nombre = norm(f[iNombre]);
    if (!nombre || esCuentaGenerica(nombre)) continue;
    const clave = norm(f[iClave]);
    const motivo = motivoParaVaciar(clave);
    if (motivo === "rfc") conFormaDeRfc += 1;
    if (motivo === "telefono") telefonos += 1;
    const vale = motivo === null;
    const previa = porNombre.get(nombre);
    if (previa === undefined) porNombre.set(nombre, vale ? clave : "");
    else if (previa === "" && vale && clave !== "") porNombre.set(nombre, clave);
  }

  const clientes = [...porNombre.entries()].sort((a, b) => a[0].localeCompare(b[0], "es"));
  const sinClave = clientes.filter(([, c]) => c === "").length;
  return { clientes, sinClave, conFormaDeRfc, telefonos };
}

/* Cita como lo haría prettier: comillas dobles, salvo que el texto traiga
 * dobles y no simples — hay un cliente que se llama ... FRIGORIFICOS "EL NIÑO".
 * Así el archivo generado pasa `npm run lint` sin que nadie lo reformatee a
 * mano, que es justo como un archivo generado deja de ser reproducible. */
const esc = (s) => (s.includes('"') && !s.includes("'") ? `'${s}'` : JSON.stringify(s));

function escribir({ clientes, sinClave }) {
  const cuerpo = clientes.map(([n, c]) => `  [${esc(n)}, ${esc(c)}],`).join("\n");
  const texto = `/* ARCHIVO GENERADO por scripts/generar-clientes.mjs — no editar a mano.
 *
 * Base de clientes real del ERP: ${clientes.length} nombres, ${clientes.length - sinClave} con clave.
 *
 * SOLO SERVIDOR. El sufijo \`.server.ts\` hace que el build falle si algo del
 * navegador lo importa. La pantalla consulta \`buscarClientesDelERP\` y
 * \`revisarClaveEnDirectorio\` (src/server/clientes/directorio.ts), que
 * devuelven como mucho 20 filas o un sí/no. Nunca se manda el índice entero.
 *
 * NO HAY RFC EN ESTE ARCHIVO, Y NO PUEDE HABERLO. El RFC de persona física
 * lleva la fecha de nacimiento embebida, así que salió del repositorio junto
 * con el Excel que lo traía. Lo vigila evals/datos/reglas-sin-rfc-en-el-repo.ts.
 *
 * LO QUE SE PERDIÓ AL SACARLO, DICHO EN VOZ ALTA: en el ERP, ${sinClave} de estos
 * clientes tienen su RFC COMO clave (o su teléfono: también se vacía).
 * Sacarlo les quitó también la clave, así que aquí su clave viene vacía.
 * Vacía significa "no lo sabemos en el repo", no "no tiene". Se resuelve encendiendo el origen privado de
 * src/lib/rfc-de-cliente.ts; hasta entonces es un hueco declarado y la pantalla
 * lo dice: el campo se captura a mano, como con un cliente nuevo.
 *
 * Para regenerarlo hace falta el Excel, que vive fuera del repo:
 *   node scripts/generar-clientes.mjs --excel="<ruta>/logos_norte.xlsx"
 */
export type FilaCliente = readonly [nombre: string, clave: string];

export const CLIENTES: readonly FilaCliente[] = [
${cuerpo}
];

export const TOTAL_CLIENTES = ${clientes.length};

/** Clientes cuya clave en el ERP era su RFC y por eso aquí viene vacía.
 * No es un defecto del dato: es el precio declarado de sacar el RFC. */
export const CLIENTES_SIN_CLAVE = ${sinClave};

export function buscarClientes(q: string, limite = 8): FilaCliente[] {
  const t = q.trim().toLowerCase();
  if (t.length < 3) return [];
  const empiezan: FilaCliente[] = [];
  const contienen: FilaCliente[] = [];
  for (const c of CLIENTES) {
    const n = c[0].toLowerCase();
    if (n.startsWith(t)) empiezan.push(c);
    else if (n.includes(t) || c[1].toLowerCase().includes(t)) contienen.push(c);
    if (empiezan.length >= limite) break;
  }
  return [...empiezan, ...contienen].slice(0, limite);
}
`;
  writeFileSync(SALIDA, texto, "utf8");
}

if (!existsSync(RUTA)) {
  console.error(`No está el Excel de origen: ${RUTA}`);
  console.error(`Pásalo con --excel=<ruta> o con la variable UNITAM_EXCEL_LOGOS.`);
  console.error(`No se versiona: trae RFC. Pídeselo a Sistemas y déjalo fuera del repo.`);
  process.exit(1);
}

const filas = leerHoja(abrirZip(readFileSync(RUTA)));
const r = generar(filas);
console.log(`  origen           ${RUTA}`);
console.log(`  filas de logo    ${filas.length - 1}`);
console.log(`  claves con forma de RFC, descartadas   ${r.conFormaDeRfc}`);
console.log(`  claves que son un teléfono, descartadas ${r.telefonos}`);
console.log(`  clientes         ${r.clientes.length}  (${r.sinClave} sin clave en el repo)`);
if (soloVer) console.log(`  --ver: no se escribió nada.`);
else {
  escribir(r);
  console.log(`  escrito          ${SALIDA}`);
}
