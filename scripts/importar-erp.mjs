import { readFileSync, existsSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/* Carga los volcados del ERP sin que nadie toque código.
 *
 * Sistemas deja los CSV en datos-reales/importar/ y esto los mete a los archivos
 * de negocio. El formato de cada uno está en datos-reales/importar/README.md,
 * con la consulta SQL que lo produce.
 *
 * LA REGLA QUE ESTE SCRIPT NO ROMPE: un hueco se queda hueco. Si un CSV no está,
 * o viene incompleto, el archivo de negocio se deja como estaba y el estado sigue
 * siendo PENDIENTE. Rellenar para que la pantalla se vea completa es la falla más
 * cara de este proyecto, y aquí no se comete ni por accidente.
 *
 *   npm run datos:importar
 *   npm run datos:importar -- --ver    (dice qué falta y no escribe nada)
 */

const DIR = join(process.cwd(), "datos-reales", "importar");
const NEGOCIO = join(process.cwd(), "datos-reales", "negocio");
const soloVer = process.argv.includes("--ver");

const norm = (s) =>
  String(s ?? "")
    .replace(/^﻿/, "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** CSV con comillas, que es lo que exporta SQL Server. */
function leerCsv(ruta) {
  const texto = readFileSync(ruta, "utf8").replace(/^﻿/, "");
  const filas = [];
  let campo = "";
  let fila = [];
  let entreComillas = false;
  for (let i = 0; i < texto.length; i += 1) {
    const c = texto[i];
    if (entreComillas) {
      if (c === '"' && texto[i + 1] === '"') {
        campo += '"';
        i += 1;
      } else if (c === '"') entreComillas = false;
      else campo += c;
      continue;
    }
    if (c === '"') entreComillas = true;
    else if (c === ",") {
      fila.push(campo);
      campo = "";
    } else if (c === "\n") {
      fila.push(campo);
      filas.push(fila);
      fila = [];
      campo = "";
    } else if (c !== "\r") campo += c;
  }
  if (campo !== "" || fila.length > 0) {
    fila.push(campo);
    filas.push(fila);
  }
  if (filas.length === 0) return [];
  const encabezado = filas[0].map(norm);
  return filas
    .slice(1)
    .filter((f) => f.some((v) => v.trim() !== ""))
    .map((f) => Object.fromEntries(encabezado.map((k, i) => [k, (f[i] ?? "").trim()])));
}

const num = (v) => {
  if (v == null) return null;
  const t = String(v).trim();
  if (t === "" || t.toUpperCase() === "NULL") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

const verdadero = (v) => ["1", "true", "si", "sí", "s", "y"].includes(norm(v));

const informe = [];
const escribir = (archivo, doc) => {
  if (soloVer) return;
  writeFileSync(join(NEGOCIO, archivo), `${JSON.stringify(doc, null, 2)}\n`, "utf8");
};

/* ── 1 · hilos ───────────────────────────────────────────────────────────── */

/** Toma el primer valor no vacío de varios nombres de columna posibles.
 *  El catálogo puede llegar de la base del ERP o de un Excel que alguien
 *  mantiene a mano, y los encabezados no van a coincidir. */
const campo = (fila, ...nombres) => {
  for (const n of nombres) {
    const v = fila[norm(n)];
    if (v != null && String(v).trim() !== "") return String(v).trim();
  }
  return "";
};

/** Normaliza cualquier forma de color a `rgb(r,g,b)`, que es como lo guarda el
 *  ERP y como lo parsea el resto de la plataforma.
 *
 *  Acepta `rgb(196,30,42)`, `#C41E2A`, `#C12`, `196,30,42` y columnas r/g/b
 *  separadas. Devuelve null si no puede: un color mal leído es un hilo mal
 *  bordado, y es preferible descartar la fila y decirlo. */
function aRgb(fila) {
  const crudo = campo(fila, "rgb", "color_rgb", "hex", "hexadecimal", "valor_color", "colorhex");
  const t = crudo.replace(/\s+/g, "");
  let m = /^rgba?\((\d{1,3}),(\d{1,3}),(\d{1,3})/i.exec(t);
  if (!m) m = /^(\d{1,3}),(\d{1,3}),(\d{1,3})$/.exec(t);
  if (!m) {
    const h = /^#?([0-9a-f]{6})$/i.exec(t);
    const c = /^#?([0-9a-f]{3})$/i.exec(t);
    if (h)
      m = [
        null,
        parseInt(h[1].slice(0, 2), 16),
        parseInt(h[1].slice(2, 4), 16),
        parseInt(h[1].slice(4, 6), 16),
      ];
    else if (c)
      m = [
        null,
        parseInt(c[1][0] + c[1][0], 16),
        parseInt(c[1][1] + c[1][1], 16),
        parseInt(c[1][2] + c[1][2], 16),
      ];
  }
  if (!m) {
    const r = num(campo(fila, "r", "rojo", "red"));
    const g = num(campo(fila, "g", "verde", "green"));
    const b = num(campo(fila, "b", "azul", "blue"));
    if (r == null || g == null || b == null) return null;
    m = [null, r, g, b];
  }
  const v = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (v.some((x) => !Number.isFinite(x) || x < 0 || x > 255)) return null;
  return `rgb(${v[0]},${v[1]},${v[2]})`;
}

function importarHilos() {
  const ruta = join(DIR, "hilos.csv");
  if (!existsSync(ruta))
    return informe.push(["hilos.csv", "no está", "pendiente #19 sigue abierto"]);
  const filas = leerCsv(ruta);
  const colores = [];
  const malas = [];
  const vistas = new Set();
  for (const f of filas) {
    const clave = campo(f, "cve_color", "clave", "codigo", "cve", "id");
    const nombre = campo(f, "color", "nombre", "descripcion", "descripción");
    if (!clave && !nombre) continue;
    if (!clave || !nombre) {
      malas.push(`${clave || nombre}: falta ${clave ? "el nombre" : "la clave"}`);
      continue;
    }
    if (vistas.has(clave)) {
      malas.push(`${clave}: clave repetida`);
      continue;
    }
    const rgb = aRgb(f);
    if (!rgb) {
      /* Sin valor de color no hay emparejamiento automático posible: ese hilo
       * solo serviría en el buscador manual, y mezclarlo con los que sí tienen
       * color haría creer que el sistema lo puede proponer. */
      malas.push(`${clave} (${nombre}): sin valor de color legible`);
      continue;
    }
    vistas.add(clave);
    const activoCrudo = campo(f, "activo", "vigente", "estatus", "status");
    colores.push({
      clave,
      nombre,
      rgb,
      /* Si la columna no viene, el hilo se toma como vigente: descartarlo por
       * omisión escondería medio catálogo. */
      activo: activoCrudo === "" ? true : verdadero(activoCrudo),
    });
  }
  if (colores.length === 0) {
    return informe.push([
      "hilos.csv",
      `${filas.length} filas, ninguna usable`,
      malas[0] ?? "revisa que traiga clave, nombre y color",
    ]);
  }
  const doc = JSON.parse(readFileSync(join(NEGOCIO, "colores-hilo.json"), "utf8"));
  doc.estado = malas.length === 0 ? "REAL" : "PARCIAL";
  doc.fecha = new Date().toISOString().slice(0, 10);
  doc.origen = "Catalogo de hilos de UNITAM, cargado con npm run datos:importar";
  doc.colores = colores;
  delete doc.porQueSiguePendiente;
  escribir("colores-hilo.json", doc);
  informe.push([
    "hilos.csv",
    `${colores.length} hilos cargados`,
    malas.length
      ? `${malas.length} descartados, el primero: ${malas[0]}`
      : "catálogo completo y usable",
  ]);
}

/* ── 2 · telas de muestra ────────────────────────────────────────────────── */
function importarTelas() {
  const ruta = join(DIR, "telas.csv");
  if (!existsSync(ruta))
    return informe.push(["telas.csv", "no está", "pendiente #20 sigue abierto"]);
  const filas = leerCsv(ruta);
  const porArt = new Map();
  const restricciones = {};
  for (const f of filas) {
    const art = f["art"];
    if (!art) continue;
    if (!porArt.has(art)) {
      porArt.set(art, {
        clave: f["cve_tela"] || null,
        art,
        descripcion: f["descripcion"] || art,
        clase: null,
        estado: "REAL",
        fuente: "pvuTipoTela, cargado con npm run datos:importar",
      });
    }
    const id = f["id_tipologo"];
    if (id) (restricciones[`idTipoLogo ${id}`] ??= []).push(art);
  }
  if (porArt.size === 0)
    return informe.push(["telas.csv", `${filas.length} filas, ninguna con art`, ""]);
  const doc = JSON.parse(readFileSync(join(NEGOCIO, "telas-muestra.json"), "utf8"));
  doc.fecha = new Date().toISOString().slice(0, 10);
  doc.catalogo = [...porArt.values()];
  doc.catalogoRealCargado = true;
  doc.estado = "REAL";
  /* Lo que cada técnica veía ANTES se conserva: es la lista de reversión. El
   * modo sigue siendo el que esté puesto; este script no decide política. */
  doc.restriccionesErp = { ...doc.restriccionesErp, ...restricciones };
  delete doc.pendiente;
  escribir("telas-muestra.json", doc);
  informe.push([
    "telas.csv",
    `${porArt.size} telas cargadas`,
    `${Object.keys(restricciones).length} restricciones del ERP documentadas para poder revertir`,
  ]);
}

/* ── 3 · regiones del dibujo ─────────────────────────────────────────────── */
function importarRegiones() {
  const ruta = join(DIR, "regiones.csv");
  if (!existsSync(ruta))
    return informe.push(["regiones.csv", "no está", "pendiente #21 sigue abierto"]);
  const filas = leerCsv(ruta);
  const frente = [];
  const espalda = [];
  for (const f of filas) {
    const vista = norm(f["vista_nombre"]) + " " + norm(f["vista"]);
    const destino = /espalda|atras|back/.test(vista) ? espalda : frente;
    destino.push({
      posicion: destino.length + 1,
      vista: destino === espalda ? "espalda" : "frente",
      idRegion: num(f["id_region"]),
      idClase: f["id_clase"] || null,
      vistaNombre: f["vista_nombre"] || null,
      nombreRegion: f["nombre_region"] || null,
      poscTop: num(f["posc_top"]),
      poscLeft: num(f["posc_left"]),
      clavesCatalogo: [],
      maxAncho: null,
      maxAlto: null,
      maxDiametro: null,
      estado: "REAL",
    });
  }
  if (frente.length === 0 && espalda.length === 0)
    return informe.push(["regiones.csv", `${filas.length} filas, ninguna usable`, ""]);
  const doc = JSON.parse(readFileSync(join(NEGOCIO, "limites-bordado.json"), "utf8"));
  doc.fecha = new Date().toISOString().slice(0, 10);
  doc.ranurasPrevisualizacion.frente = frente;
  doc.ranurasPrevisualizacion.espalda = espalda;
  doc.ranurasPrevisualizacion.nota =
    "Cargadas de pvuRegionPrenda con npm run datos:importar. El mapeo ranura -> clave del catálogo sigue pendiente.";
  doc.cobertura.previsualizacion.ranurasConocidas = frente.length + espalda.length;
  doc.cobertura.previsualizacion.frente = frente.length;
  doc.cobertura.previsualizacion.espalda = espalda.length;
  escribir("limites-bordado.json", doc);
  const aviso =
    frente.length === 12 && espalda.length === 3
      ? "coincide con lo que dictó Diego: 12 de frente y 3 de espalda"
      : `OJO: salieron ${frente.length} de frente y ${espalda.length} de espalda; Diego dictó 12 y 3. Revisar el filtro de vista.`;
  informe.push(["regiones.csv", `${frente.length + espalda.length} regiones cargadas`, aviso]);
}

/* ── 4 · posiciones de los demás tipos de prenda ─────────────────────────── */
function importarPosiciones() {
  const ruta = join(DIR, "posiciones.csv");
  if (!existsSync(ruta))
    return informe.push(["posiciones.csv", "no está", "pendientes #30 y #31 siguen abiertos"]);
  const filas = leerCsv(ruta);

  /* SKU → tipo de prenda. Sin esta tabla ninguna posición sabe a qué modelos
   * aplica: el ERP la cruza por los primeros 10 caracteres de la clave
   * (`pvuTiposPrendaDetalle.SKU`, `spu_ValMedLogoXPedido.sql:40`) y la
   * pantalla busca por ese mismo genérico (`posiciones-de-la-prenda.ts:44`).
   * Escribir la matriz sin ella dejaría `genericos: []` en TODAS las
   * posiciones y el Polo Caballero, que hoy sí funciona, perdería las suyas. */
  const rutaTipos = join(DIR, "tipos-prenda-detalle.csv");
  if (!existsSync(rutaTipos))
    return informe.push([
      "posiciones.csv",
      "NO se importó",
      "falta tipos-prenda-detalle.csv (sku,id_tipoprenda): sin él ninguna posición sabría a qué modelo aplica",
    ]);
  const genericosPorTipo = new Map();
  for (const f of leerCsv(rutaTipos)) {
    const sku = (f["sku"] ?? "").trim().slice(0, 10);
    const tipo = (f["id_tipoprenda"] ?? "").trim();
    if (!sku || !tipo) continue;
    (genericosPorTipo.get(tipo) ?? genericosPorTipo.set(tipo, new Set()).get(tipo)).add(sku);
  }

  const pos = new Map();
  for (const f of filas) {
    const clave = f["clavepnosic"] ?? f["clavepposic"] ?? f["claveposic"];
    const lin = f["lin"];
    const sublin = f["sublin"];
    const talla = f["talla"];
    if (!clave || !lin || !sublin || !talla) continue;
    const k = `${lin}|${sublin}|${clave}`;
    const p =
      pos.get(k) ??
      pos
        .set(k, {
          linea: lin,
          sublinea: sublin,
          clave,
          descripcion: (f["descripcion"] ?? "").trim(),
          especificacion: (f["especificacion"] ?? "").trim(),
          tipoPrenda: (f["tipoprenda"] ?? "").trim(),
          idClase: f["id_clase"] || null,
          idRegion: num(f["id_region"]),
          /* Las dos columnas que cierran el pendiente #31. */
          cDiametro: (f["c_diametro"] ?? "").trim(),
          vDiametro: (f["v_diametro"] ?? "").trim(),
          girado: verdadero(f["girado"]),
          estatus: num(f["estatus"]),
          idTipoPrenda: (f["id_tipoprenda"] ?? "").trim(),
          genericos: [],
          medidas: {},
        })
        .get(k);
    p.medidas[talla] = {
      ancho: num(f["ancho"]),
      alto: num(f["alto"]),
      diametro: num(f["diametro"]),
    };
  }
  const lista = [...pos.values()].map(({ idTipoPrenda, ...p }) => ({
    ...p,
    genericos: [...(genericosPorTipo.get(idTipoPrenda) ?? [])].sort(),
    variaPorTalla: new Set(Object.values(p.medidas).map((m) => JSON.stringify(m))).size > 1,
  }));
  if (lista.length === 0)
    return informe.push(["posiciones.csv", `${filas.length} filas, ninguna usable`, ""]);
  /* Candado: una posición sin modelos es invisible para la pantalla. Si
   * alguna quedó así, el volcado viene incompleto y NO se escribe nada. */
  const huerfanas = lista.filter((p) => p.genericos.length === 0);
  if (huerfanas.length > 0)
    return informe.push([
      "posiciones.csv",
      `NO se importó: ${huerfanas.length} de ${lista.length} posiciones sin ningún SKU`,
      `tipos de prenda sin SKU en tipos-prenda-detalle.csv: ${[...new Set(huerfanas.map((p) => p.tipoPrenda || "?"))].join(", ")}`,
    ]);
  const conModo = lista.filter((p) => p.cDiametro !== "").length;
  const doc = {
    origen:
      "Vaciado de pvuPosicionPrenda + pvuPosicionPrendaDetalle, cargado con npm run datos:importar",
    estado: "REAL",
    fecha: new Date().toISOString().slice(0, 10),
    esquema: {
      cDiametro: "C_Diametro: 'S' se mide con aro, 'N' en centímetros libres",
      vDiametro: "V_Diametro: '' el aro va solo, 'W' en el ancho, 'H' en el alto",
      medidas: "talla -> { ancho, alto, diametro } en cm",
    },
    cobertura: {
      posiciones: lista.length,
      combinacionesPosicionTalla: lista.reduce((n, p) => n + Object.keys(p.medidas).length, 0),
      tiposDePrenda: [...new Set(lista.map((p) => p.tipoPrenda).filter(Boolean))].sort(),
      conModoDeMedidaConfirmado: conModo,
    },
    posiciones: lista,
  };
  if (!soloVer)
    writeFileSync(
      join(process.cwd(), "datos-reales", "derivados", "matriz-posiciones.json"),
      `${JSON.stringify(doc, null, 1)}\n`,
      "utf8",
    );
  informe.push([
    "posiciones.csv",
    `${lista.length} posiciones, ${doc.cobertura.combinacionesPosicionTalla} combinaciones`,
    conModo === lista.length
      ? "todas con C_Diametro: el modo de medida deja de ser inferido (#31 cerrado)"
      : `${lista.length - conModo} sin C_Diametro: esas siguen con el modo inferido`,
  ]);
}

/* ── 5 · imágenes de posición ────────────────────────────────────────────── */
function revisarImagenes() {
  const dir = join(process.cwd(), "public", "posiciones");
  if (!existsSync(dir))
    return informe.push(["public/posiciones/", "no existe", "pendiente #29 sigue abierto"]);
  const n = readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).length;
  informe.push([
    "public/posiciones/",
    `${n} imágenes`,
    n === 0 ? "pendiente #29 sigue abierto" : "la previsualización por posición puede dibujarse",
  ]);
}

importarHilos();
importarTelas();
importarRegiones();
importarPosiciones();
revisarImagenes();

console.log(
  soloVer ? "\nQué hay en el buzón (no se escribió nada):\n" : "\nImportación del ERP:\n",
);
const ancho = Math.max(...informe.map(([a]) => a.length));
for (const [archivo, que, nota] of informe) {
  console.log(`  ${archivo.padEnd(ancho)}  ${que}${nota ? `  ·  ${nota}` : ""}`);
}
const faltan = informe.filter(([, que]) => que === "no está" || que === "no existe").length;
console.log(
  faltan === 0
    ? "\nTodo lo que depende del ERP está cargado.\n"
    : `\n${faltan} de 5 volcados siguen sin llegar. Lo que falta se queda PENDIENTE y se declara en pantalla.\n`,
);
