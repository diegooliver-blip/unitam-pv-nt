import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/* Valida los recipientes de datos de negocio de datos-reales/negocio/.
 *
 * Existe por una sola razón: la falla más cara de este proyecto no es que falte
 * un dato, es que alguien lo rellene con algo plausible para que la pantalla se
 * vea completa. Este script hace que eso rompa el build en vez de pasar
 * desapercibido.
 *
 * Las tres reglas que aplica:
 *   1. Un archivo marcado REAL no puede estar vacío.
 *   2. Un archivo marcado PENDIENTE no puede traer valores.
 *   3. Toda entrada marcada REAL tiene que traer su fuente escrita. Lo mismo
 *      vale para EXTERNO, que además tiene que declarar que UNITAM no lo
 *      confirmó.
 *
 *   npm run datos:validar
 */

const DIR = join(process.cwd(), "datos-reales", "negocio");
const ESTADOS = ["REAL", "PARCIAL", "PENDIENTE"];

/** Los arreglos que llevan los valores de cada archivo. Lo demás (esquema,
 * notas, encabezado) no cuenta como valor. */
const COLECCIONES = [
  "equivalencias",
  "posiciones",
  "tecnicas",
  "tamanos",
  "colores",
  "servicios",
  "plazos",
  // Recipientes abiertos el 2026-09-23. Se registran aquí para que las tres
  // reglas los vigilen de verdad: un recipiente cuya colección no está en esta
  // lista se puede llenar de datos plausibles sin que nadie se entere.
  "umbrales",
  "textos",
  "telas",
  // telas-muestra.json guarda las telas en `catalogo` (pvuTipoTela, 2026-10-02).
  "catalogo",
  "existencias",
  "sucursalesLibres",
  // reglas-digitalizacion.json (v40, 2026-10-04): las reglas de cobro como datos.
  "reglas",
];

const fallas = [];
const cuenta = { REAL: 0, PARCIAL: 0, PENDIENTE: 0 };
let entradasReales = 0;
let entradasExternas = 0;

const archivos = readdirSync(DIR)
  .filter((f) => f.endsWith(".json"))
  .sort();
if (archivos.length === 0) fallas.push(`${DIR} está vacío: faltan los recipientes de datos`);

for (const archivo of archivos) {
  const ruta = join(DIR, archivo);
  let doc;
  try {
    doc = JSON.parse(readFileSync(ruta, "utf8"));
  } catch (e) {
    fallas.push(`${archivo}: no es JSON válido — ${e.message}`);
    continue;
  }

  for (const campo of ["origen", "estado", "fecha"]) {
    if (!doc[campo]) fallas.push(`${archivo}: falta el campo de procedencia "${campo}"`);
  }
  if (!ESTADOS.includes(doc.estado)) {
    fallas.push(`${archivo}: estado "${doc.estado}" no es REAL, PARCIAL ni PENDIENTE`);
    continue;
  }
  if (!doc.esquema) fallas.push(`${archivo}: sin esquema, nadie sabría cómo llenarlo`);
  cuenta[doc.estado] += 1;

  const valores = COLECCIONES.flatMap((k) => (Array.isArray(doc[k]) ? doc[k] : []));

  // Regla 1 — un REAL vacío es un dato que dijimos tener y no tenemos.
  if (doc.estado === "REAL" && valores.length === 0) {
    fallas.push(`${archivo}: marcado REAL pero no tiene un solo valor`);
  }

  // Regla 2 — un PENDIENTE con valores es exactamente lo que este prompt prohíbe.
  if (doc.estado === "PENDIENTE" && valores.length > 0) {
    fallas.push(
      `${archivo}: marcado PENDIENTE pero trae ${valores.length} valor(es). ` +
        `Si el dato ya se confirmó, cambia el estado a PARCIAL o REAL y escribe la fuente. ` +
        `Si no, bórralo: un dato inventado es peor que un hueco.`,
    );
  }

  // Regla 3 — un valor REAL sin fuente no es un valor REAL.
  //
  // EXTERNO se agregó el 2026-09-23 y la misma exigencia le aplica: es un valor
  // que viene de fuente publicada de terceros (no de UNITAM), y sin el documento
  // escrito no se distingue de uno inventado. No cuenta como dato confirmado.
  for (const v of valores) {
    if (!v || typeof v !== "object") continue;
    if (v.estado === "REAL" || v.estado === "EXTERNO") {
      const id = v.nombre ?? v.clave ?? v.letra ?? JSON.stringify(v).slice(0, 40);
      if (v.estado === "REAL") entradasReales += 1;
      else entradasExternas += 1;
      if (!v.fuente) {
        fallas.push(`${archivo}: la entrada "${id}" dice ${v.estado} y no trae fuente`);
      }
      // Un EXTERNO tiene que decir en el propio renglón que nadie de UNITAM lo
      // confirmó. Sin esa marca acaba citándose como si fuera regla del ERP.
      if (v.estado === "EXTERNO" && v.confirmadoConUnitam !== false) {
        fallas.push(
          `${archivo}: la entrada "${id}" dice EXTERNO y no declara "confirmadoConUnitam": false`,
        );
      }
    }
  }
}

// El catálogo de letras del ERP (derivados/erp-catalogo-letras.json, 2026-10-06):
// sale de pvcatletras, pvcatLetrasDetalle y pvletrasTamanio. Se valida su forma
// para que una descarga cortada o editada a mano no llegue a la pantalla.
{
  const ruta = join(process.cwd(), "datos-reales", "derivados", "erp-catalogo-letras.json");
  const c = JSON.parse(readFileSync(ruta, "utf8"));
  const f = (m) => fallas.push(`derivados/erp-catalogo-letras.json: ${m}`);
  if (!c.fuente || !/^\d{4}-\d{2}-\d{2}$/.test(c.fecha ?? "")) f("sin fuente o sin fecha");
  const cves = new Set();
  for (const l of c.letras ?? []) {
    if (!/^\d{2}$/.test(l.cve) || !l.nombre || !(l.longitud > 0) || typeof l.activa !== "boolean")
      f(`letra mal formada: ${JSON.stringify(l)}`);
    if (cves.has(l.cve)) f(`cve_letra repetida: ${l.cve}`);
    cves.add(l.cve);
  }
  if (cves.size === 0) f("no trae letras");
  for (const d of c.detalle ?? [])
    if (!cves.has(d.cve) || !(d.anchoCm > 0) || !(d.caracteresMax > 0) || ![0, 1, 2].includes(d.mayMin))
      f(`detalle mal formado: ${JSON.stringify(d)}`);
  for (const [cve, filas] of Object.entries(c.caracteres ?? {})) {
    if (!cves.has(cve)) f(`caracteres de una letra que no está en el catálogo: ${cve}`);
    for (const r of filas)
      if (!Array.isArray(r) || typeof r[0] !== "string" || r[0].length !== 1 || !(r[1] >= 0))
        f(`carácter mal formado en ${cve}: ${JSON.stringify(r)}`);
  }
}

if (fallas.length > 0) {
  console.error("\nDATOS DE NEGOCIO INVÁLIDOS — el build se detiene:\n");
  for (const f of fallas) console.error(`  · ${f}`);
  console.error(
    "\nRegla de procedencia: ningún dato de negocio existe sin que conste de dónde salió.\n" +
      "Ver datos-reales/REGISTRO-DE-DATOS.md\n",
  );
  process.exit(1);
}

console.log(
  `Datos de negocio válidos: ${archivos.length} archivos ` +
    `(${cuenta.REAL} REAL, ${cuenta.PARCIAL} PARCIAL, ${cuenta.PENDIENTE} PENDIENTE) · ` +
    `${entradasReales} entradas confirmadas con fuente` +
    (entradasExternas > 0
      ? ` · ${entradasExternas} entradas de fuente externa documentada, sin confirmar con UNITAM.`
      : "."),
);
