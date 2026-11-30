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
  "temporadas",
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
  // caracteristicas-de-prenda.json (v44 P7, 2026-11-30): dobleces, pliegues,
  // cierres… por modelo. Arranca vacía: un polígono inventado detendría pedidos.
  "caracteristicasDePrenda",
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

// Características de prenda (negocio/caracteristicas-de-prenda.json, v44 P7,
// 2026-11-30). Además de las tres reglas: tipo del catálogo cerrado, vista
// válida, polígono en 0–1 con ≥ 3 puntos (o región completa), y REAL/PROPUESTO
// con quién y cuándo. PENDIENTE puede venir sin polígono: el motor no lo usa.
{
  const c = JSON.parse(readFileSync(join(DIR, "caracteristicas-de-prenda.json"), "utf8"));
  const f = (m) => fallas.push(`negocio/caracteristicas-de-prenda.json: ${m}`);
  const tipos = new Set((c.tiposDeCaracteristica ?? []).map((t) => t.id));
  const SEV = ["informativo", "importante", "impide"];
  const VISTAS = ["Frente", "Espalda", "Lateral derecho", "Lateral izquierdo"];
  const REGIONES = ["pecho", "espalda", "manga", "cuello", "bajo-frente", "costado", "puno"];
  for (const t of c.tiposDeCaracteristica ?? [])
    if (
      !t.id ||
      !t.nombre ||
      !["m", "f"].includes(t.genero) ||
      !SEV.includes(t.severidadPorOmision)
    )
      f(`tipo mal formado: ${JSON.stringify(t)}`);
  if (tipos.size < 17) f("el catálogo cerrado de tipos está incompleto");
  const canonica = c.plantillas?.canonicaDeRoberto?.texto ?? "";
  if (!canonica.startsWith("AVISO: Debes mencionarle al cliente"))
    f("falta la plantilla canónica de Roberto");
  const ids = new Set();
  for (const e of c.caracteristicasDePrenda ?? []) {
    const id = e.id ?? JSON.stringify(e).slice(0, 40);
    if (!e.id || ids.has(e.id)) f(`id vacío o repetido: ${id}`);
    ids.add(e.id);
    if (!tipos.has(e.tipo)) f(`${id}: tipo «${e.tipo}» fuera del catálogo`);
    if (!VISTAS.includes(e.vista)) f(`${id}: vista «${e.vista}» no es VistaDeLaPrenda`);
    if (typeof e.modelo !== "string" || ![10, 13].includes(e.modelo.trim().length))
      f(`${id}: modelo debe ser el SKU sin talla (13) o el genérico (10)`);
    if (!["REAL", "PROPUESTO", "PENDIENTE"].includes(e.estado)) f(`${id}: estado «${e.estado}»`);
    if (e.severidad != null && !SEV.includes(e.severidad)) f(`${id}: severidad «${e.severidad}»`);
    if (e.region != null && !REGIONES.includes(e.region)) f(`${id}: región «${e.region}»`);
    const pol = e.poligono;
    if (pol != null) {
      if (!Array.isArray(pol) || pol.length < 3) f(`${id}: el polígono necesita 3 puntos o más`);
      else
        for (const p of pol)
          if (
            !Array.isArray(p) ||
            p.length !== 2 ||
            !p.every((n) => typeof n === "number" && n >= 0 && n <= 1)
          )
            f(`${id}: punto fuera de 0–1: ${JSON.stringify(p)}`);
    }
    if (e.estado !== "PENDIENTE") {
      if (pol == null && e.region == null) f(`${id}: ${e.estado} sin polígono ni región`);
      if (!e.quien || !/^\d{4}-\d{2}-\d{2}$/.test(e.cuando ?? "")) f(`${id}: sin quién o cuándo`);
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
    if (
      !cves.has(d.cve) ||
      !(d.anchoCm > 0) ||
      !(d.caracteresMax > 0) ||
      ![0, 1, 2].includes(d.mayMin)
    )
      f(`detalle mal formado: ${JSON.stringify(d)}`);
  for (const [cve, filas] of Object.entries(c.caracteres ?? {})) {
    if (!cves.has(cve)) f(`caracteres de una letra que no está en el catálogo: ${cve}`);
    for (const r of filas)
      if (!Array.isArray(r) || typeof r[0] !== "string" || r[0].length !== 1 || !(r[1] >= 0))
        f(`carácter mal formado en ${cve}: ${JSON.stringify(r)}`);
  }
}

// Uso reciente (derivados/uso-reciente-6m.json, 2026-10-21): más vendidos y
// usos por posición exacta en 6 meses, leídos de pvpedmod / pvPedKitLog. Si está
// pendiente no trae valores; si no, trae fuente, ventana con fechas, ranking en
// orden y sólo claves de posición que existen en matriz-posiciones.json.
{
  const dir = join(process.cwd(), "datos-reales", "derivados");
  const c = JSON.parse(readFileSync(join(dir, "uso-reciente-6m.json"), "utf8"));
  const f = (m) => fallas.push(`derivados/uso-reciente-6m.json: ${m}`);
  const m = c._meta ?? {};
  const modelos = c.modelosMasVendidos ?? [];
  const usos = Object.entries(c.usosDePosicion ?? {});
  const fecha = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x ?? "");
  if (m.pendiente === true) {
    if (modelos.length || usos.length) f("pendiente pero trae valores");
    if (!m.motivo) f("pendiente sin motivo");
  } else if (m.pendiente === false) {
    if (!/^REAL:/.test(m.fuente ?? "")) f("sin fuente REAL");
    if (!fecha(m.desde) || !fecha(m.hasta) || !fecha(m.generado)) f("ventana sin fechas");
    if (modelos.length === 0 || usos.length === 0) f("no pendiente pero vacío");
    const vistos = new Set();
    let antes = Infinity;
    for (const x of modelos) {
      if (
        typeof x.modelo !== "string" ||
        x.modelo.length !== 13 ||
        !(Number.isInteger(x.piezas) && x.piezas > 0)
      )
        f(`modelo mal formado: ${JSON.stringify(x)}`);
      if (vistos.has(x.modelo)) f(`modelo repetido: ${x.modelo}`);
      if (x.piezas > antes) f(`ranking fuera de orden en ${x.modelo}`);
      vistos.add(x.modelo);
      antes = x.piezas;
    }
    const matriz = JSON.parse(readFileSync(join(dir, "matriz-posiciones.json"), "utf8"));
    const claves = new Set(matriz.posiciones.map((p) => `${p.linea}${p.sublinea}${p.clave}`));
    for (const [k, n] of usos) {
      if (!claves.has(k)) f(`clave de posición que no está en la matriz: ${k}`);
      if (!(Number.isInteger(n) && n > 0)) f(`usos mal formados en ${k}: ${n}`);
    }
  } else f("_meta.pendiente no es booleano");
}

// Catálogos del ERP que el SP exigía y estaban PENDIENTES (base viva, 2026-10-06):
// telas de muestra, posiciones por tipo de prenda, plazos de entrega, peso por
// SKU, precios de logotipo y digitalización. Cada uno trae fuente, fecha y un
// conteo que tiene que cuadrar con lo que trae: si alguien recorta o rellena el
// archivo a mano, el conteo deja de coincidir y el build se detiene.
{
  const leerDerivado = (n) =>
    JSON.parse(readFileSync(join(process.cwd(), "datos-reales", "derivados", n), "utf8"));
  const checar = (n, fn) => {
    const c = leerDerivado(n);
    const f = (m) => fallas.push(`derivados/${n}: ${m}`);
    if (c.estado !== "REAL" || !c.fuente || !/^\d{4}-\d{2}-\d{2}$/.test(c.fecha ?? ""))
      f("sin estado REAL, fuente o fecha");
    fn(c, f);
  };
  checar("erp-telas-de-muestra.json", (c, f) => {
    if (c.filas.length !== c.conteo.filas || c.filas.length === 0) f("conteo de filas no cuadra");
    const ids = new Set(c.tiposLogo.map((t) => t.id));
    const pares = new Set();
    // El ERP trae filas con Cve_tela vacía: se conservan como están y se cuentan,
    // para que una clave vacía nueva no entre sin que el conteo lo diga.
    if (c.filas.filter((r) => r.clave === "").length !== c.conteo.sinClaveEnErp)
      f("conteo de filas sin clave no cuadra");
    for (const r of c.filas) {
      if (!ids.has(r.idTipoLogo) || typeof r.clave !== "string" || !r.art)
        f(`fila mal formada: ${JSON.stringify(r)}`);
      const k = `${r.idTipoLogo}|${r.art}|${r.clave}`;
      if (pares.has(k)) f(`par repetido: ${k}`);
      pares.add(k);
    }
  });
  checar("erp-posiciones-por-tipo-prenda.json", (c, f) => {
    if (c.filas.length !== c.conteo.posicionesActivas || c.filas.length === 0)
      f("conteo no cuadra");
    const tipos = new Set(c.tiposPrenda.map((t) => t.id));
    const vistos = new Set();
    for (const r of c.filas) {
      if (
        r.length !== c.columnas.length ||
        !Number.isInteger(r[0]) ||
        !r[1] ||
        !r[2] ||
        !tipos.has(r[5])
      )
        f(`posición mal formada: ${JSON.stringify(r)}`);
      if (vistos.has(r[0])) f(`Id_PosicionPrenda repetido: ${r[0]}`);
      vistos.add(r[0]);
    }
  });
  checar("erp-plazos-de-entrega.json", (c, f) => {
    const claves = new Set(c.catalogo.map((e) => e.clave));
    if (claves.size !== c.conteo.plazos || c.porSucursal.length !== c.conteo.filasSucursal)
      f("conteo no cuadra");
    for (const r of c.porSucursal)
      if (!claves.has(r.clave) || !r.sucursal || !(r.dias >= 0))
        f(`plazo mal formado: ${JSON.stringify(r)}`);
    if (c.omisionMostrador?.estado !== "PENDIENTE" && !c.omisionMostrador?.fuente)
      f("la omisión de mostrador se declara PENDIENTE o trae fuente");
  });
  checar("erp-peso-por-sku.json", (c, f) => {
    if (c.modelos.length !== c.conteo.modelosCatalogo) f("conteo de modelos no cuadra");
    let con = 0;
    for (const m of c.modelos)
      for (const t of m.tallas) {
        if (t.gramos !== null && !(t.gramos > 0)) f(`peso inválido en ${m.modelo}${t.talla}`);
        if (t.gramos !== null) con++;
      }
    if (con !== c.conteo.skusConPeso) f("conteo de SKU con peso no cuadra");
  });
  checar("erp-precios-logotipo.json", (c, f) => {
    if (c.filas.length !== c.conteo.filas || c.filas.length === 0) f("conteo no cuadra");
    for (const r of c.filas)
      if (!/^LG/.test(r.sku) || !r.lista || !(r.precio >= 0))
        f(`precio mal formado: ${JSON.stringify(r)}`);
  });
  checar("erp-digitalizacion.json", (c, f) => {
    if (c.xml?.nodo !== "Digit/Item" || !c.xml?.atributos?.logo) f("falta el contrato del XML");
    if (c.skus.length !== c.conteo.skus || c.skus.some((s) => !/^DIGIT/.test(s.sku)))
      f("SKU DIGIT mal formados");
    for (const r of c.reglas ?? []) if (!r.fuente || !r.error) f(`regla sin fuente: ${r.id}`);
  });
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
