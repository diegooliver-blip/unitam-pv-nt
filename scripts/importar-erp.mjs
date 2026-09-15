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
function importarHilos() {
  const ruta = join(DIR, "hilos.csv");
  if (!existsSync(ruta))
    return informe.push(["hilos.csv", "no está", "pendiente #19 sigue abierto"]);
  const filas = leerCsv(ruta);
  const colores = [];
  const malas = [];
  for (const f of filas) {
    const clave = f["cve_color"];
    const nombre = f["color"];
    const rgb = f["rgb"];
    if (!clave || !nombre) {
      malas.push(`sin clave o sin nombre: ${JSON.stringify(f)}`);
      continue;
    }
    if (!/^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i.test(rgb ?? "")) {
      malas.push(`${clave}: rgb "${rgb}" no tiene el formato rgb(r,g,b)`);
      continue;
    }
    colores.push({ clave, nombre, rgb, activo: verdadero(f["activo"]) });
  }
  if (colores.length === 0) {
    return informe.push(["hilos.csv", `${filas.length} filas, ninguna usable`, malas[0] ?? ""]);
  }
  const doc = JSON.parse(readFileSync(join(NEGOCIO, "colores-hilo.json"), "utf8"));
  doc.estado = malas.length === 0 ? "REAL" : "PARCIAL";
  doc.fecha = new Date().toISOString().slice(0, 10);
  doc.origen = "Vaciado de pvcatcolor del ERP, cargado con npm run datos:importar";
  doc.colores = colores;
  delete doc.porQueSiguePendiente;
  escribir("colores-hilo.json", doc);
  informe.push([
    "hilos.csv",
    `${colores.length} hilos cargados`,
    malas.length ? `${malas.length} descartados: ${malas[0]}` : "catálogo real completo",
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
  const lista = [...pos.values()].map((p) => ({
    ...p,
    variaPorTalla: new Set(Object.values(p.medidas).map((m) => JSON.stringify(m))).size > 1,
  }));
  if (lista.length === 0)
    return informe.push(["posiciones.csv", `${filas.length} filas, ninguna usable`, ""]);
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
