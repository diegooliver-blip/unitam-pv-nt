import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LOGICA_DE_FOTOS_VERSION, PASOS_DE_LA_LOGICA } from "@/lib/vector/logica-de-fotos";

/* LA LÓGICA DE TRATAMIENTO DE FOTOS · el documento y el código dicen lo mismo.
 *
 *   npx tsx evals/datos/reglas-logica-de-fotos.ts
 *
 * `conocimiento/logotipo/10-logica-de-tratamiento-de-fotos.md` es la fuente de
 * verdad del proceso foto → logotipo; `src/lib/vector/logica-de-fotos.ts` es su
 * tabla en código. Esta prueba falla si se separan:
 *   · un id de la tabla de pasos del documento no está en PASOS_DE_LA_LOGICA, o
 *     al revés, o el orden difiere;
 *   · un paso implementado/parcial cita un archivo que no existe o una función
 *     que no aparece en ese archivo (en el código Y en la tabla del documento);
 *   · el estado del documento no es el del código;
 *   · la versión del documento ≠ LOGICA_DE_FOTOS_VERSION. */

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DOC = join(RAIZ, "conocimiento", "logotipo", "10-logica-de-tratamiento-de-fotos.md");

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/** ¿Aparece `funcion` como identificador en el archivo? */
function citaValida(archivo: string, funcion: string): string | null {
  const ruta = join(RAIZ, archivo);
  if (!existsSync(ruta)) return `no existe ${archivo}`;
  const texto = readFileSync(ruta, "utf8");
  const definida = new RegExp(`(function\\*?\\s+${funcion}\\b|(const|let)\\s+${funcion}\\b)`).test(
    texto,
  );
  return definida ? null : `${funcion} no está definida en ${archivo}`;
}

console.log("\nEl documento existe y declara su versión");
comprobar("existe el documento", existsSync(DOC), DOC);
const md = existsSync(DOC) ? readFileSync(DOC, "utf8") : "";
const version = /\*\*Versión:\*\*\s*(v\d+)/.exec(md)?.[1] ?? null;
comprobar(
  "versión del documento = LOGICA_DE_FOTOS_VERSION",
  version === LOGICA_DE_FOTOS_VERSION,
  `doc ${version} · código ${LOGICA_DE_FOTOS_VERSION}`,
);

/* La tabla de pasos: filas `| n | \`id\` | citas | estado |` de la sección 3. */
const seccion = md.split(/^## 3\. /m)[1]?.split(/^### /m)[0] ?? "";
type Fila = {
  n: number;
  id: string;
  citas: { archivo: string; funcion: string }[];
  estado: string;
};
const filas: Fila[] = [];
for (const linea of seccion.split("\n")) {
  const m = /^\|\s*(\d+)\s*\|\s*`([a-z-]+)`\s*\|(.*)\|\s*([a-z]+)\s*\|\s*$/.exec(linea);
  if (!m) continue;
  const citas = [...m[3]!.matchAll(/`([\w./-]+\.tsx?):(\w+)`/g)].map((c) => ({
    archivo: c[1]!,
    funcion: c[2]!,
  }));
  filas.push({ n: Number(m[1]), id: m[2]!, citas, estado: m[4]! });
}

console.log("\nLos mismos pasos, en el mismo orden");
comprobar("la tabla del documento tiene 15 pasos", filas.length === 15, String(filas.length));
comprobar(
  "el código tiene 15 pasos",
  PASOS_DE_LA_LOGICA.length === 15,
  String(PASOS_DE_LA_LOGICA.length),
);
const idsDoc = filas.map((f) => f.id);
const idsCod = PASOS_DE_LA_LOGICA.map((p) => p.id);
const faltanEnCodigo = idsDoc.filter((id) => !idsCod.includes(id));
const faltanEnDoc = idsCod.filter((id) => !idsDoc.includes(id));
comprobar(
  "todo id del documento está en PASOS_DE_LA_LOGICA",
  faltanEnCodigo.length === 0,
  faltanEnCodigo.join(", "),
);
comprobar(
  "todo id de PASOS_DE_LA_LOGICA está en el documento",
  faltanEnDoc.length === 0,
  faltanEnDoc.join(", "),
);
comprobar(
  "el orden es el mismo",
  idsDoc.join(",") === idsCod.join(","),
  idsDoc.join(",") === idsCod.join(",")
    ? ""
    : `doc ${idsDoc.join(",")} · código ${idsCod.join(",")}`,
);
comprobar(
  "la numeración es 1..15 en los dos",
  filas.every((f, i) => f.n === i + 1) && PASOS_DE_LA_LOGICA.every((p, i) => p.n === i + 1),
);
comprobar("los ids no se repiten", new Set(idsCod).size === idsCod.length);
comprobar(
  "cada paso tiene su sección ### en el documento",
  idsCod.every((id) => new RegExp(`^### 3\\.\\d+ \`${id}\``, "m").test(md)),
  idsCod.filter((id) => !new RegExp(`^### 3\\.\\d+ \`${id}\``, "m").test(md)).join(", "),
);

console.log("\nEl estado del documento es el del código");
for (const p of PASOS_DE_LA_LOGICA) {
  const f = filas.find((x) => x.id === p.id);
  comprobar(
    `${p.id}: estado ${p.estado}`,
    f?.estado === p.estado,
    f ? `doc dice ${f.estado}` : "sin fila",
  );
  if (p.estado !== "implementado")
    comprobar(`${p.id}: dice qué falta`, Boolean(p.falta && p.falta.trim()));
}

console.log("\nLo citado existe: archivo y función");
for (const p of PASOS_DE_LA_LOGICA) {
  if (p.estado === "falta") continue;
  comprobar(`${p.id}: cita al menos una implementación`, p.implementa.length > 0);
  for (const { archivo, funcion } of p.implementa) {
    const error = citaValida(archivo, funcion);
    comprobar(`${p.id} (código): ${archivo}:${funcion}`, error === null, error ?? "");
  }
  const f = filas.find((x) => x.id === p.id);
  if (!f) continue;
  for (const { archivo, funcion } of f.citas) {
    const error = citaValida(archivo, funcion);
    comprobar(`${p.id} (documento): ${archivo}:${funcion}`, error === null, error ?? "");
  }
  const delCodigo = p.implementa
    .map((x) => `${x.archivo}:${x.funcion}`)
    .sort()
    .join(" ");
  const delDoc = f.citas
    .map((x) => `${x.archivo}:${x.funcion}`)
    .sort()
    .join(" ");
  comprobar(
    `${p.id}: el documento cita lo mismo que el código`,
    delCodigo === delDoc,
    delCodigo === delDoc ? "" : `doc [${delDoc}] · código [${delCodigo}]`,
  );
}

const cuenta = (e: string) => PASOS_DE_LA_LOGICA.filter((p) => p.estado === e).length;
console.log(
  `\n${cuenta("implementado")} implementado · ${cuenta("parcial")} parcial · ${cuenta("falta")} falta`,
);
console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
