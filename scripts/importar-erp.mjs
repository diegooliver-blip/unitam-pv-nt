import { readFileSync, existsSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { escribirCompacta } from "./compactar-matriz.mjs";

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

/* LA CLAVE IRIS NO ES EL cve_color. Se creyó hasta el primer volcado real
 * (2026-10-02): `pvcatcolor.cve_color` es un número INTERNO del ERP (01, 02,
 * 17, B4…) y la clave IRIS va DENTRO del nombre ("ROJO 1018", "AZUL MARINO
 * 1042"). Por eso este importador NO reemplaza los 301 hilos de la carta por
 * los 117 del ERP: CRUZA por la clave IRIS leída del nombre y le lleva a cada
 * hilo de la carta el rgb, el nombre en español y el cve_color del ERP. */
const PROCEDENCIA_RGB_ERP = "ERP pvcatcolor 2026-10-02";

/** rgb → { h (0-360), s, l (0-1) }. */
function hsl([r, g, b]) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === R) h = ((G - B) / d) % 6;
  else if (max === G) h = (B - R) / d + 2;
  else h = (R - G) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h, s, l };
}

const entre = (h, a, b) => (a <= b ? h >= a && h <= b : h >= a || h <= b);

/* CRITERIO «nombre-vs-tono v1». El nombre en español que la sucursal le dio al
 * hilo promete un tono; si el rgb guardado cae fuera, el rgb es SOSPECHOSO. No
 * se corrige —Diego: el ERP se equivoca mucho al proponer hilos, y corregirlo
 * a ojo sería inventar el color—, se marca y se reporta. Se aplica la palabra
 * MÁS específica del nombre (MARINO antes que AZUL). Tonos en grados HSL. */
const CRITERIO_TONO = [
  { palabra: "BLANCO", promete: "luminosidad ≥ 90 %", ok: (c) => c.l >= 0.9 },
  { palabra: "NEGRO", promete: "luminosidad ≤ 15 %", ok: (c) => c.l <= 0.15 },
  {
    palabra: "MARINO",
    promete: "azul (200–260°) y oscuro (≤ 30 %)",
    ok: (c) => entre(c.h, 200, 260) && c.l <= 0.3,
  },
  {
    palabra: "REY",
    promete: "azul (210–250°) saturado",
    ok: (c) => entre(c.h, 210, 250) && c.s >= 0.5,
  },
  { palabra: "TURQUEZA", promete: "turquesa (160–200°)", ok: (c) => entre(c.h, 160, 200) },
  { palabra: "OSCURO", promete: "oscuro (≤ 35 %)", ok: (c) => c.l <= 0.35, ademas: true },
  { palabra: "AZUL", promete: "azul (180–260°)", ok: (c) => entre(c.h, 180, 260) },
  {
    palabra: "ROJO",
    promete: "rojo (340–15°), no pastel (≤ 60 %)",
    ok: (c) => entre(c.h, 340, 15) && c.s >= 0.4 && c.l <= 0.6,
  },
  { palabra: "ROSA", promete: "rosa (290–20°)", ok: (c) => entre(c.h, 290, 20) },
  { palabra: "FIUSHA", promete: "fucsia (290–345°)", ok: (c) => entre(c.h, 290, 345) },
  {
    palabra: "VINO",
    promete: "vino (300–20°) oscuro",
    ok: (c) => entre(c.h, 300, 20) && c.l <= 0.35,
  },
  { palabra: "NARANJA", promete: "naranja (10–45°)", ok: (c) => entre(c.h, 10, 45) },
  { palabra: "MELON", promete: "melón (5–40°)", ok: (c) => entre(c.h, 5, 40) },
  { palabra: "AMARILLO", promete: "amarillo (30–70°)", ok: (c) => entre(c.h, 30, 70) },
  { palabra: "OCRE", promete: "ocre (30–55°)", ok: (c) => entre(c.h, 30, 55) },
  { palabra: "MENTA", promete: "verde (70–180°)", ok: (c) => entre(c.h, 70, 180) },
  { palabra: "VERDE", promete: "verde (60–180°)", ok: (c) => entre(c.h, 60, 180) },
  { palabra: "MORADO", promete: "morado (250–330°)", ok: (c) => entre(c.h, 250, 330) },
  { palabra: "VIOLETA", promete: "violeta (250–330°)", ok: (c) => entre(c.h, 250, 330) },
  { palabra: "LILA", promete: "lila (230–330°)", ok: (c) => entre(c.h, 230, 330) },
  { palabra: "GRIS", promete: "sin color (saturación ≤ 25 %)", ok: (c) => c.s <= 0.25 },
  { palabra: "CAFE", promete: "café (0–50°)", ok: (c) => entre(c.h, 0, 50) },
  { palabra: "CAF", promete: "café (0–50°)", ok: (c) => entre(c.h, 0, 50) },
  { palabra: "BRONZE", promete: "bronce (15–50°)", ok: (c) => entre(c.h, 15, 50) },
  { palabra: "BEIGE", promete: "beige (20–55°)", ok: (c) => entre(c.h, 20, 55) },
  { palabra: "CREMA", promete: "crema (30–60°)", ok: (c) => entre(c.h, 30, 60) },
  { palabra: "KAKI", promete: "caqui (20–50°)", ok: (c) => entre(c.h, 20, 50) },
];

/** Devuelve el motivo si el rgb contradice el nombre, o null. */
function rgbContradiceNombre(nombre, rgb) {
  const v = /rgb\((\d+),(\d+),(\d+)\)/.exec(rgb);
  if (!v) return null;
  const c = hsl([+v[1], +v[2], +v[3]]);
  const palabras = norm(nombre)
    .toUpperCase()
    .split(/[^A-Z]+/);
  const fallas = [];
  /* Primero los modificadores que se suman (OSCURO), luego la palabra base
   * más específica en el orden de la tabla. */
  for (const r of CRITERIO_TONO.filter((x) => x.ademas)) {
    if (palabras.includes(r.palabra) && !r.ok(c))
      fallas.push(`«${r.palabra}» promete ${r.promete}`);
  }
  const base = CRITERIO_TONO.find((x) => !x.ademas && palabras.includes(x.palabra));
  if (base && !base.ok(c)) fallas.push(`«${base.palabra}» promete ${base.promete}`);
  if (fallas.length === 0) return null;
  return `${fallas.join("; ")}; el rgb da tono ${Math.round(c.h)}°, saturación ${Math.round(c.s * 100)} %, luminosidad ${Math.round(c.l * 100)} %`;
}

function importarHilos() {
  const ruta = join(DIR, "hilos.csv");
  if (!existsSync(ruta))
    return informe.push(["hilos.csv", "no está", "pendiente #19 sigue abierto"]);
  const filas = leerCsv(ruta);
  const erp = [];
  const malas = [];
  for (const f of filas) {
    const cveColor = campo(f, "cve_color", "clave", "codigo", "cve", "id");
    const nombre = campo(f, "color", "nombre", "descripcion", "descripción");
    if (!cveColor && !nombre) continue;
    const rgb = aRgb(f);
    if (!rgb) {
      malas.push(`${cveColor} (${nombre}): sin valor de color legible`);
      continue;
    }
    const activoCrudo = campo(f, "activo", "vigente", "estatus", "status");
    /* La clave IRIS es el número de cuatro dígitos del nombre. */
    const iris = /(?:^|\D)(\d{4})(?:\D|$)/.exec(nombre)?.[1] ?? null;
    erp.push({
      cveColor,
      nombre: nombre.replace(/\s+/g, " "),
      rgb,
      activo: activoCrudo === "" ? true : verdadero(activoCrudo),
      iris,
    });
  }
  if (erp.length === 0)
    return informe.push(["hilos.csv", `${filas.length} filas, ninguna usable`, malas[0] ?? ""]);

  /* RGB repetido entre claves IRIS distintas: dos hilos distintos no pueden
   * tener el mismo color exacto; alguien copió el valor. */
  const porRgb = new Map();
  for (const h of erp)
    if (h.iris) (porRgb.get(h.rgb) ?? porRgb.set(h.rgb, []).get(h.rgb)).push(h.iris);
  for (const h of erp) {
    const motivos = [];
    const tono = rgbContradiceNombre(h.nombre, h.rgb);
    if (tono) motivos.push(`nombre-vs-tono: ${tono}`);
    const mismos = h.iris ? porRgb.get(h.rgb).filter((x) => x !== h.iris) : [];
    if (mismos.length)
      motivos.push(`rgb-repetido: el mismo ${h.rgb} lo tienen también ${mismos.join(", ")}`);
    h.sospechoso = motivos.length ? motivos.join(" · ") : null;
  }

  const doc = JSON.parse(readFileSync(join(NEGOCIO, "colores-hilo.json"), "utf8"));
  const porClave = new Map(doc.colores.map((c) => [c.clave, c]));
  /* Idempotente: se limpia lo que puso una corrida anterior. */
  for (const c of doc.colores) {
    c.valorColor = null;
    delete c.valorColorOrigen;
    delete c.rgbSospechoso;
    delete c.erp;
  }
  const sinCarta = [];
  const iguales = new Map();
  for (const h of erp) {
    const c = h.iris ? porClave.get(h.iris) : null;
    if (!c) {
      sinCarta.push(`${h.cveColor} ${h.nombre}${h.iris ? "" : " (sin clave IRIS en el nombre)"}`);
      continue;
    }
    if (iguales.has(h.iris)) {
      malas.push(
        `IRIS ${h.iris} aparece dos veces en pvcatcolor (${iguales.get(h.iris)} y ${h.cveColor})`,
      );
      continue;
    }
    iguales.set(h.iris, h.cveColor);
    c.valorColor = h.rgb;
    c.valorColorOrigen = PROCEDENCIA_RGB_ERP;
    c.rgbSospechoso = h.sospechoso;
    c.erp = { cveColor: h.cveColor, nombre: h.nombre, activo: h.activo };
  }
  const conRgb = doc.colores.filter((c) => c.valorColor);
  const sospechosos = conRgb.filter((c) => c.rgbSospechoso);
  doc.fecha = new Date().toISOString().slice(0, 10);
  doc.nota =
    "La carta indica: 'WHEN PLACING ORDERS, PLEASE USE IRIS POLYESTER COLOR NUMBERS' - la clave IRIS es la clave de pedido. NO es el cve_color de pvcatcolor: el volcado real (2026-10-02) mostro que cve_color es un numero interno del ERP (01, 02, 17, B4...) y que la clave IRIS va dentro del nombre ('ROJO 1018'). El cruce se hace por esa clave.";
  doc.confirmacion =
    "Las dos claves del caso real de proceso-02 estan en esta carta y en pvcatcolor: 1018 = FOXY RED = 'ROJO 1018' y 1254 = INTENSE WARM RED = 'NARANJA 1254'. En pvcatcolor el 1254 trae rgb(251,4,4), un rojo puro: por eso el ERP lo propuso donde iba el 1018.";
  doc.esquema.clave =
    "REAL - numero IRIS impreso, es la clave de pedido. Va dentro de pvcatcolor.color, NO en cve_color";
  doc.esquema.valorColor =
    "REAL donde el ERP lo trae: rgb de pvcatcolor cruzado por clave IRIS (valorColorOrigen). null = el ERP no tiene ese hilo, declarado";
  doc.esquema.valorColorOrigen = "de donde salio el rgb";
  doc.esquema.rgbSospechoso =
    "null, o el motivo por el que el rgb del ERP contradice su propio nombre (criterio en criterioRgbSospechoso). No se corrige: se marca y no entra al emparejamiento automatico";
  doc.esquema.erp =
    "{ cveColor (clave interna del ERP, la que guarda pvcatlogohil), nombre en espanol de pvcatcolor.color, activo }";
  doc.criterioRgbSospechoso = {
    nombre: "nombre-vs-tono v1 + rgb-repetido",
    regla:
      "nombre-vs-tono: la palabra de color mas especifica del nombre en espanol (MARINO antes que AZUL; OSCURO se suma) promete un rango de tono/saturacion/luminosidad HSL; si el rgb cae fuera, es sospechoso. rgb-repetido: dos claves IRIS distintas con el mismo rgb exacto.",
    rangos: Object.fromEntries(CRITERIO_TONO.map((r) => [r.palabra, r.promete])),
    implementado: "scripts/importar-erp.mjs (rgbContradiceNombre)",
    porQue:
      "Diego, 2026-10-02: el ERP se equivoca mucho al proponer hilos. No se corrige a ojo: se marca y se reporta.",
  };
  doc.cruceErp = {
    fecha: doc.fecha,
    filasPvcatcolor: erp.length,
    casadosConLaCarta: conRgb.length,
    cartaSinRgb: doc.colores.length - conRgb.length,
    rgbSospechosos: sospechosos.map(
      (c) => `${c.clave} ${c.erp.nombre} ${c.valorColor}: ${c.rgbSospechoso}`,
    ),
    delErpSinLaCarta: sinCarta,
    descartados: malas,
  };
  doc.totales.conValorColorCargado = conRgb.length;
  doc.totales.conValorColorSospechoso = sospechosos.length;
  doc.emparejamientoAutomatico.estado = `CON DATOS PARCIALES: ${conRgb.length - sospechosos.length} hilos con rgb del ERP no sospechoso`;
  doc.emparejamientoAutomatico.bloqueadoPor = `${doc.colores.length - conRgb.length} hilos de la carta sin rgb (el ERP no los tiene) y ${sospechosos.length} con rgb sospechoso`;
  doc.estado = "PARCIAL";
  delete doc.porQueSiguePendiente;
  escribir("colores-hilo.json", doc);
  informe.push([
    "hilos.csv",
    `${erp.length} del ERP · ${conRgb.length} de ${doc.colores.length} hilos de la carta con rgb`,
    `${sospechosos.length} rgb sospechosos · ${sinCarta.length} del ERP sin la carta${malas.length ? ` · ${malas.length} descartados` : ""}`,
  ]);
}

/* ── 2 · telas de muestra ────────────────────────────────────────────────── */
function importarTelas() {
  const ruta = join(DIR, "telas.csv");
  if (!existsSync(ruta))
    return informe.push(["telas.csv", "no está", "pendiente #20 sigue abierto"]);
  const filas = leerCsv(ruta);
  /* La clase sale de IV00101.ITMCLSCD (la misma tabla del join de
   * Spu_SolLogObtineTelaMuestra.sql). Si el volcado ya la trae en telas.csv se
   * usa; si no, se cruza el art (13 o 15) contra tallas-por-modelo.csv, que es
   * ITMCLSCD de IV00101 por modelo de 13. Sin cruce, null declarado. */
  const clasePorModelo = new Map();
  const rutaTallas = join(DIR, "tallas-por-modelo.csv");
  if (existsSync(rutaTallas))
    for (const t of leerCsv(rutaTallas))
      if (t["modelo"] && t["clase"]) clasePorModelo.set(t["modelo"].trim(), t["clase"].trim());
  const claseDe = (f, art) =>
    (f["clase"] || "").trim() ||
    clasePorModelo.get(art) ||
    clasePorModelo.get(art.slice(0, 13)) ||
    null;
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
        clase: claseDe(f, art),
        estado: "REAL",
        fuente: "pvuTipoTela + IV00101.ITMCLSCD, cargado con npm run datos:importar",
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

/* El 12 + 3 que dictó Diego es POR PRENDA, no global (pendiente #24):
 * `pvuRegionPrenda` va por `Id_Clase` × archivo de vista, y el archivo de vista
 * dice el modelo (`vista_frente_polo`, `vista_espalda_polo`). El volcado repite
 * cada región una vez por `Id_TipoPrenda` del join, así que se deduplica por
 * (Id_Clase, vista_nombre, Id_Region). */
const VISTA =
  /^vista_(frente|espalda|lado_izquierdo|lado_derecho|lado_izq|lado_der|derecho|izquierdo|derecha|izquierda)_?(.*)$/;
const ladoDe = (v) => (v === "frente" ? "frente" : v === "espalda" ? "espalda" : "lateral");

function importarRegiones() {
  const ruta = join(DIR, "regiones.csv");
  if (!existsSync(ruta))
    return informe.push(["regiones.csv", "no está", "pendiente #21 sigue abierto"]);
  const filas = leerCsv(ruta);
  const prendas = new Map();
  const vistas = new Set();
  for (const f of filas) {
    const vn = f["vista_nombre"] || "";
    const idClase = f["id_clase"] || "";
    const m = VISTA.exec(vn);
    const lado = m ? ladoDe(m[1]) : "frente";
    const modelo = m ? m[2].replace(/_+/g, "_") || "(base)" : vn;
    const kp = `${idClase}|${modelo}`;
    const p =
      prendas.get(kp) ??
      prendas
        .set(kp, { idClase, modelo, frente: [], espalda: [], lateral: [], tiposPrenda: new Set() })
        .get(kp);
    if (f["id_tipoprenda"]) p.tiposPrenda.add(f["id_tipoprenda"]);
    const kr = `${kp}|${vn}|${f["id_region"]}`;
    if (vistas.has(kr)) continue;
    vistas.add(kr);
    p[lado].push({
      idRegion: num(f["id_region"]),
      vistaNombre: vn,
      nombreRegion: f["nombre_region"] || null,
      poscTop: num(f["posc_top"]),
      poscLeft: num(f["posc_left"]),
    });
  }
  if (prendas.size === 0)
    return informe.push(["regiones.csv", `${filas.length} filas, ninguna usable`, ""]);
  const lista = [...prendas.values()].map((p) => ({
    ...p,
    tiposPrenda: [...p.tiposPrenda].sort(),
  }));
  const doce3 = lista.filter((p) => p.frente.length === 12 && p.espalda.length === 3);
  const otras = lista.filter((p) => !(p.frente.length === 12 && p.espalda.length === 3));

  /* Las ranuras que dibuja la pantalla siguen siendo las de la prenda del
   * catálogo de ajuste (Polo, PT_PLAYERA), que es la que Diego describió y la
   * que da 12 + 3. Las de las demás prendas van completas al derivado. */
  const polo = lista.find((p) => p.idClase === "PT_PLAYERA" && p.modelo === "polo");
  const aRanura = (vista) => (r, i) => ({
    posicion: i + 1,
    vista,
    idRegion: r.idRegion,
    idClase: "PT_PLAYERA",
    vistaNombre: r.vistaNombre,
    nombreRegion: r.nombreRegion,
    poscTop: r.poscTop,
    poscLeft: r.poscLeft,
    clavesCatalogo: [],
    maxAncho: null,
    maxAlto: null,
    maxDiametro: null,
    estado: "REAL",
  });
  const doc = JSON.parse(readFileSync(join(NEGOCIO, "limites-bordado.json"), "utf8"));
  doc.fecha = new Date().toISOString().slice(0, 10);
  if (polo) {
    doc.ranurasPrevisualizacion.frente = polo.frente.map(aRanura("frente"));
    doc.ranurasPrevisualizacion.espalda = polo.espalda.map(aRanura("espalda"));
    doc.ranurasPrevisualizacion.nota =
      "Coordenadas REALES de pvuRegionPrenda (volcado 2026-10-02) para la prenda Polo (PT_PLAYERA, vista_frente_polo / vista_espalda_polo), que es la que Diego dicto y da 12 + 3. Las regiones de TODAS las prendas estan en datos-reales/derivados/regiones-por-prenda.json. El mapeo ranura -> clave del catalogo sigue pendiente.";
    doc.cobertura.previsualizacion.ranurasConocidas = polo.frente.length + polo.espalda.length;
    doc.cobertura.previsualizacion.frente = polo.frente.length;
    doc.cobertura.previsualizacion.espalda = polo.espalda.length;
  }
  doc.cobertura.previsualizacion.prendasConRegiones = lista.length;
  escribir("limites-bordado.json", doc);
  if (!soloVer)
    writeFileSync(
      join(process.cwd(), "datos-reales", "derivados", "regiones-por-prenda.json"),
      `${JSON.stringify(
        {
          origen:
            "pvuRegionPrenda + pvuVistasTiposPrenda, volcado 2026-10-02, cargado con npm run datos:importar",
          estado: "REAL",
          fecha: doc.fecha,
          queEs:
            "Las casillas del dibujo por prenda (Id_Clase x modelo de vista). El conteo NO es global: 12 + 3 es el de la Polo; cada prenda tiene el suyo (pendiente #24).",
          esquema: {
            idClase: "Id_Clase",
            modelo: "el sufijo del archivo de vista (vista_frente_<modelo>)",
            frente: "regiones de las vistas vista_frente_*",
            espalda: "regiones de las vistas vista_espalda_*",
            lateral:
              "regiones de las vistas laterales (lado_izq, derecho, ...): ni frente ni espalda",
            tiposPrenda: "Id_TipoPrenda que comparten esas vistas",
          },
          cobertura: {
            prendas: lista.length,
            con12mas3: doce3.map((p) => `${p.idClase} ${p.modelo}`),
            regionesUnicas: vistas.size,
            filasDelVolcado: filas.length,
          },
          prendas: lista,
        },
        null,
        1,
      )}\n`,
      "utf8",
    );
  const resumen = otras
    .slice(0, 6)
    .map((p) => `${p.idClase} ${p.modelo} ${p.frente.length}+${p.espalda.length}`)
    .join(", ");
  informe.push([
    "regiones.csv",
    `${vistas.size} regiones únicas en ${lista.length} prendas (de ${filas.length} filas)`,
    `${doce3.length} prendas dan 12 + 3 (${doce3.map((p) => `${p.idClase} ${p.modelo}`).join(", ")}); ${otras.length} tienen otro conteo, p. ej. ${resumen}… (lista completa en derivados/regiones-por-prenda.json)`,
  ]);
}

/* ── 4 · posiciones de los demás tipos de prenda ─────────────────────────── */

/* LA LLAVE ES Id_PosicionPrenda, no Lin|SubLin|ClavePosic. La misma clave
 * (08-01-4C) existe en muchos tipos de prenda con medidas DISTINTAS (3 770
 * combinaciones clave × talla difieren entre tipos en el volcado 2026-10-02);
 * juntarlas por clave mezclaba las medidas de un tipo con las de otro. */
function importarPosiciones() {
  const ruta = join(DIR, "posiciones.csv");
  if (!existsSync(ruta))
    return informe.push(["posiciones.csv", "no está", "pendientes #30 y #31 siguen abiertos"]);
  const filas = leerCsv(ruta);

  /* SKU → tipo de prenda (`pvuTiposPrendaDetalle.SKU`,
   * `spu_ValMedLogoXPedido.sql:40`). Sin esta tabla no se escribe nada. */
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
    const id = f["id_posicionprenda"] || `${lin}|${sublin}|${clave}|${f["id_tipoprenda"]}`;
    if (!clave || !lin || !sublin || !talla) continue;
    const p =
      pos.get(id) ??
      pos
        .set(id, {
          idPosicionPrenda: num(f["id_posicionprenda"]),
          linea: lin,
          sublinea: sublin,
          clave,
          descripcion: (f["descripcion"] ?? "").trim(),
          especificacion: (f["especificacion"] ?? "").trim(),
          tipoPrenda: (f["tipoprenda"] ?? "").trim(),
          idTipoPrenda: (f["id_tipoprenda"] ?? "").trim(),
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
        .get(id);
    p.medidas[talla] = {
      ancho: num(f["ancho"]),
      alto: num(f["alto"]),
      diametro: num(f["diametro"]),
    };
  }
  const todas = [...pos.values()].map((p) => ({
    ...p,
    genericos: [...(genericosPorTipo.get(p.idTipoPrenda) ?? [])].sort(),
    variaPorTalla: new Set(Object.values(p.medidas).map((m) => JSON.stringify(m))).size > 1,
  }));
  if (todas.length === 0)
    return informe.push(["posiciones.csv", `${filas.length} filas, ninguna usable`, ""]);
  /* Placeholder honesto: una posición sin ningún SKU no se le muestra a nadie
   * (no sabe a qué modelo aplica), pero tampoco se tira. Se escriben las que
   * sí tienen modelo y las huérfanas quedan declaradas aparte, con su tipo. */
  const lista = todas.filter((p) => p.genericos.length > 0);
  const huerfanas = todas.filter((p) => p.genericos.length === 0);
  const tiposHuerfanos = {};
  for (const p of huerfanas) {
    const k = `${p.idTipoPrenda} ${p.tipoPrenda || "?"}`;
    tiposHuerfanos[k] = (tiposHuerfanos[k] ?? 0) + 1;
  }
  const conModo = lista.filter((p) => p.cDiametro !== "").length;
  const modos = {};
  for (const p of lista) {
    const k = `C_Diametro=${p.cDiametro || "∅"} V_Diametro=${p.vDiametro || "∅"}`;
    modos[k] = (modos[k] ?? 0) + 1;
  }
  /* Incoherencias del propio ERP entre el modo y la medida capturada. */
  const sConAnchoSinDiametro = lista.filter(
    (p) =>
      p.cDiametro === "S" &&
      p.vDiametro === "" &&
      Object.values(p.medidas).some((m) => m.diametro == null),
  ).length;
  const nConDiametro = lista.filter(
    (p) => p.cDiametro === "N" && Object.values(p.medidas).some((m) => m.diametro != null),
  ).length;
  const doc = {
    origen:
      "Vaciado de pvuPosicionPrenda + pvuPosicionPrendaDetalle (volcado del ERP 2026-10-02), cargado con npm run datos:importar",
    estado: huerfanas.length === 0 ? "REAL" : "PARCIAL",
    fecha: new Date().toISOString().slice(0, 10),
    esquema: {
      idPosicionPrenda:
        "Id_PosicionPrenda: la llave. La misma clave Lin-SubLin-ClavePosic se repite en varios tipos de prenda con medidas distintas",
      cDiametro: "C_Diametro: 'S' se mide con aro, 'N' en centímetros libres",
      vDiametro: "V_Diametro: '' el aro va solo, 'W' en el ancho, 'H' en el alto",
      medidas: "talla -> { ancho, alto, diametro } en cm",
    },
    cobertura: {
      posiciones: lista.length,
      combinacionesPosicionTalla: lista.reduce((n, p) => n + Object.keys(p.medidas).length, 0),
      filasDelVolcado: filas.length,
      tiposDePrenda: [...new Set(lista.map((p) => p.tipoPrenda).filter(Boolean))].sort(),
      conModoDeMedidaConfirmado: conModo,
      modosDeMedida: modos,
      incoherenciasDelErp: {
        aroSinDiametroEnAlgunaTalla: sConAnchoSinDiametro,
        centimetrosLibresConDiametro: nConDiametro,
      },
    },
    hallazgo:
      "Volcado completo del ERP (2026-10-02): todas las posiciones traen C_Diametro (S = aro, N = cm libres) y V_Diametro (W/H = el aro va en el ancho/alto). La misma clave de posicion tiene medidas distintas segun el tipo de prenda: el maximo SI depende del tipo de prenda.",
    pendientes: {
      posicionesSinModelo: huerfanas.length,
      porTipoDePrenda: tiposHuerfanos,
      motivo:
        "Su Id_TipoPrenda no tiene ningun SKU en pvuTiposPrendaDetalle: no se sabe a que modelo aplican, asi que no se muestran. Se declaran aqui en vez de inventarles modelo.",
      claves: huerfanas.map(
        (p) => `${p.idPosicionPrenda} ${p.linea}-${p.sublinea}-${p.clave} (${p.tipoPrenda})`,
      ),
    },
    posiciones: lista.map(({ idTipoPrenda, ...p }) => ({ ...p, idTipoPrenda })),
  };
  if (!soloVer)
    writeFileSync(
      join(process.cwd(), "datos-reales", "derivados", "matriz-posiciones.json"),
      `${JSON.stringify(doc, null, 1)}\n`,
      "utf8",
    );
  // La que baja el navegador (hallazgo 49): se rehace siempre con la original.
  if (!soloVer) escribirCompacta();
  informe.push([
    "posiciones.csv",
    `${lista.length} posiciones, ${doc.cobertura.combinacionesPosicionTalla} combinaciones, ${doc.cobertura.tiposDePrenda.length} tipos de prenda`,
    `${huerfanas.length} sin SKU declaradas pendientes (${Object.entries(tiposHuerfanos)
      .map(([k, n]) => `${k}: ${n}`)
      .join(", ")}) · ` +
      (conModo === lista.length
        ? "todas con C_Diametro (#31 cerrado en datos)"
        : `${lista.length - conModo} sin C_Diametro`),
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
