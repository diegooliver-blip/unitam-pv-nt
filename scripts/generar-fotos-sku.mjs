/* Genera las fotos de prenda del catálogo y el módulo src/lib/fotos.ts.
 *
 * Dos orígenes, los dos fuera del repo y SOLO LECTURA:
 *
 *  1. DRIVE — la carpeta que mandó mercadotecnia el 2026-10-10, bajada entera a
 *     "UNITAM Agente Marketing/05-DRIVE-MERCADOTECNIA". MANDA: si un modelo viene
 *     en Drive, sus fotos sustituyen a las del acervo. Dentro de Drive:
 *       · "PROYECTO 360/<…>/<MODELO>/" — la sesión nueva, una carpeta por modelo
 *         con Frente, Espalda y Lateral 1/2 (o Derecha/Izquierda). Gana siempre.
 *       · "Fotos productos para bordados/" — la sesión de 2000x3000 con el SKU de
 *         15 caracteres en el nombre y la vista al final (-Logo-Frente/Atras/Der/
 *         Izq). "Entrega/" gana a la copia suelta. Los acercamientos (600x600) van
 *         aparte, como foto extra del modelo.
 *     Lo que el nombre no dice (fotos «+2», SKU sin vista) se decidió viendo la
 *     foto y está en scripts/fotos-drive-manual.json.
 *  2. ACERVO — "04-SKUS-COMPLETOS", el de antes. Solo cubre lo que Drive no trae
 *     o trae vacío (hay archivos de 0 bytes en el propio Drive).
 *
 * El bordado se dibuja con porcentajes sobre la foto (`encuadreEnVista`), así que
 * la foto de PROYECTO 360 —otra sesión, con la prenda más chica en los laterales—
 * se lleva al encuadre del acervo: la prenda crece hasta su caja, centrada. Solo
 * se agranda y solo si pasa del 3 %. «Para bordados» es la sesión del acervo
 * retocada y ya viene en su encuadre: no se toca.
 *
 *   npm run fotos:generar
 *
 * Es idempotente. Nunca se copian los JPG originales al repo.
 *
 * TANDAS (desde 2026-12-11) — mercadotecnia manda fotos nuevas por carpetas de
 * Drive, una carpeta por modelo: <MODELO>.jpg es el frente y el resto dice su
 * vista (_espalda, _lateral_derecho, _lateral_izq). Una tanda SE SUMA a lo que
 * ya hay, sin borrar nada y sin necesitar los dos orígenes de arriba:
 *
 *   npm run fotos:tanda -- "<carpeta de la tanda>"
 *
 * Las tandas aplicadas quedan anotadas en scripts/fotos-tandas.json. Ojo: la
 * regeneración completa (`fotos:generar`) borra public/prendas; después de
 * correrla hay que volver a aplicar cada tanda de esa lista.
 */
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
/* La copia local se mudó el 2026-11 a PROYECTOS\\01-UNITAM\\AGENTE-MARKETING. */
const MARKETING =
  process.env.FOTOS_MARKETING ??
  "C:\\Users\\SISTEMAS 11\\Documents\\PROYECTOS\\01-UNITAM\\AGENTE-MARKETING";

const ACERVO = process.env.FOTOS_ORIGEN ?? join(MARKETING, "04-SKUS-COMPLETOS");
const DRIVE = process.env.FOTOS_DRIVE ?? join(MARKETING, "05-DRIVE-MERCADOTECNIA");
const MANUAL = JSON.parse(readFileSync(join(RAIZ, "scripts", "fotos-drive-manual.json"), "utf8"));
const DESTINO = join(RAIZ, "public", "prendas");
const MODULO = join(RAIZ, "src", "lib", "fotos.ts");
const REPORTE = join(RAIZ, "datos-reales", "fotos-reporte.md");

/* Vista -> sufijo del archivo generado, etiqueta de la UI y nombre en el acervo. */
const VISTAS = [
  { sufijo: "frente", etiqueta: "Frente", acervo: "FRENTE" },
  { sufijo: "espalda", etiqueta: "Espalda", acervo: "ESPALDA" },
  { sufijo: "lado-der", etiqueta: "Lateral derecho", acervo: "LADO-DERECHO" },
  { sufijo: "lado-izq", etiqueta: "Lateral izquierdo", acervo: "LADO-IZQUIERDO" },
];

const GRANDE = { ancho: 900, alto: 1200, calidad: 78 };
const MINI = { ancho: 420, alto: 560, calidad: 72 };
const ACERCA = { ancho: 600, alto: 600, calidad: 78 };

/* La caja donde cabe la prenda en el acervo (mediana medida sobre 30 modelos):
 * fracción del ancho y del alto de la foto. */
const CAJA = {
  frente: { w: 0.945, h: 0.818 },
  espalda: { w: 0.945, h: 0.815 },
  "lado-der": { w: 0.945, h: 0.96 },
  "lado-izq": { w: 0.945, h: 0.96 },
};

const MODELO = /^[A-Z]{2}[A-Z0-9]{11}/;
/* «ChamarraGorro -Logo-Frente.jpg» también son 13 letras: un modelo real lleva
 * dígitos (tela y color), un nombre de mercadotecnia no. */
const esModelo = (m) => MODELO.test(m) && (m.slice(0, 13).match(/\d/g) ?? []).length >= 2;

/* ── Índice de Drive ─────────────────────────────────────────────────────── */

function vistaDelNombre(nombre) {
  const s = nombre.toLowerCase();
  if (s.includes("frente")) return "frente";
  if (/espalda|atras/.test(s)) return "espalda";
  if (/lateral\s*1|derecha|-der\b|\sder\b/.test(s)) return "lado-der";
  if (/lateral\s*2|izquierda|izq/.test(s)) return "lado-izq";
  return null;
}

async function* recorrer(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const ruta = join(dir, e.name);
    if (e.isDirectory()) yield* recorrer(ruta);
    else yield ruta;
  }
}

const ignorada = (rel) =>
  Object.keys(MANUAL.ignorar).some((p) => rel === p || rel.startsWith(p + "/"));

async function indiceDrive() {
  const fotos = [];
  const vacias = [];
  const sinSku = [];
  for await (const ruta of recorrer(DRIVE)) {
    const rel = relative(DRIVE, ruta).split(sep).join("/");
    const nombre = rel.split("/").pop();
    if (nombre.startsWith(".") || !/\.(jpe?g|png)$/i.test(nombre) || ignorada(rel)) continue;
    if ((await stat(ruta)).size === 0) {
      vacias.push(rel);
      continue;
    }
    const p360 = rel.startsWith("PROYECTO 360/");
    let modelo = null;
    if (p360) {
      /* En PROYECTO 360 el modelo es la carpeta: hay archivos que se llaman
       * solo «Frente.jpg» o «Lateral 1 derecha azul celeste.jpg». */
      const carpeta = rel
        .split("/")
        .slice(0, -1)
        .reverse()
        .find((c) => esModelo(c));
      modelo = carpeta?.slice(0, 13) ?? null;
    } else {
      const m = nombre.toUpperCase().replace(/\s+/g, "").match(MODELO)?.[0];
      modelo = m && esModelo(m) ? m : null;
    }
    if (!modelo) {
      sinSku.push(rel);
      continue;
    }
    const acercamiento = rel.includes("/Acercamientos para bordados/");
    const vista = MANUAL.vista[rel] ?? (acercamiento ? "acercamiento" : vistaDelNombre(nombre));
    if (!vista) {
      sinSku.push(rel);
      continue;
    }
    /* «+2», «-2», « 2 », «-Logo-Izq -Logo-Izq»: otra toma de la misma vista. */
    const variante = !MANUAL.vista[rel] && /\+\d|-\d\.|\s\d\s|-\d\s|-Logo-\w+\s+-Logo/.test(nombre);
    fotos.push({
      rel,
      ruta,
      modelo,
      vista,
      fuente: p360 ? "drive-360" : "drive-bordados",
      rango: (p360 ? 0 : 10) + (rel.includes("/Entrega/") ? 0 : 1) + (variante ? 5 : 0),
    });
  }
  return { fotos, vacias, sinSku };
}

/* ── Encuadre ────────────────────────────────────────────────────────────── */

/** Caja de la prenda (lo que no es fondo blanco) en fracciones de la foto. */
async function cajaDeLaPrenda(entrada, fondoGris = false) {
  const { data, info } = await sharp(entrada)
    .rotate()
    .greyscale()
    .resize({ width: 300, height: 450, fit: "inside" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  /* Fondo blanco: 235. Con `fondoGris` (fotos de tienda con fondo gris claro) el
   * umbral se mide en las cuatro esquinas, que siempre son fondo. */
  let umbral = 235;
  if (fondoGris) {
    const e = [0, info.width - 1, (info.height - 1) * info.width, info.height * info.width - 1].map(
      (i) => data[i],
    );
    umbral = Math.min(235, Math.min(...e) - 14);
  }
  let x0 = info.width,
    y0 = info.height,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (data[y * info.width + x] < umbral) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  return {
    x0: x0 / info.width,
    y0: y0 / info.height,
    x1: (x1 + 1) / info.width,
    y1: (y1 + 1) / info.height,
  };
}

/** La foto de Drive llevada a la caja del acervo, como pipeline de sharp. */
async function encuadrada(entrada, vista, fondoGris = false) {
  const base = sharp(entrada).rotate();
  const caja = CAJA[vista] && (await cajaDeLaPrenda(entrada, fondoGris));
  if (!caja) return { img: base, escala: 1 };
  const w = caja.x1 - caja.x0;
  const h = caja.y1 - caja.y0;
  const escala = Math.min(CAJA[vista].w / w, CAJA[vista].h / h);
  /* Solo se agranda: una prenda larga (bata, overol) llena la foto con razón. */
  if (escala < 1.03) return { img: base, escala: 1 };

  /* sharp ordena sus pasos a su modo (recorta antes de extender): cada paso va
   * a su propio buffer para que se apliquen en este orden. */
  const girada = await base.toBuffer();
  const { width: W, height: H } = await sharp(girada).metadata();
  const cx = ((caja.x0 + caja.x1) / 2) * W;
  const cy = ((caja.y0 + caja.y1) / 2) * H;
  const nw = Math.round(W / escala);
  const nh = Math.round(H / escala);
  const left = Math.round(cx - nw / 2);
  const top = Math.round(cy - nh / 2);
  /* Lo que el recorte pide fuera de la foto se rellena con el fondo blanco. */
  const ext = {
    left: Math.max(0, -left),
    top: Math.max(0, -top),
    right: Math.max(0, left + nw - W),
    bottom: Math.max(0, top + nh - H),
    background: fondoGris ? await colorDeFondo(girada) : "#ffffff",
  };
  const extendida = await sharp(girada).extend(ext).toBuffer();
  const plano = await sharp(extendida)
    .extract({ left: Math.max(0, left), top: Math.max(0, top), width: nw, height: nh })
    .toBuffer();
  return { img: sharp(plano), escala };
}

/** Color de la esquina superior izquierda: con él se rellena lo que el recorte pide de más. */
async function colorDeFondo(buffer) {
  const { data } = await sharp(buffer)
    .extract({ left: 2, top: 2, width: 4, height: 4 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { r: data[0], g: data[1], b: data[2] };
}

async function escribir(img, salida, { ancho, alto, calidad }) {
  await img
    .clone()
    .resize({ width: ancho, height: alto, fit: "inside", withoutEnlargement: true })
    .webp({ quality: calidad, effort: 5 })
    .toFile(salida);
  return (await stat(salida)).size;
}

/* ── Principal ───────────────────────────────────────────────────────────── */

async function main() {
  for (const o of [ACERVO, DRIVE]) {
    if (!existsSync(o)) {
      console.error(`No encuentro el origen: ${o}`);
      process.exit(1);
    }
  }

  const { fotos: drive, vacias, sinSku } = await indiceDrive();

  /* Acervo: carpeta <SKU 15>/<SKU 15>_<VISTA>.jpg; la llave es el modelo de 13. */
  const acervo = new Map();
  for (const carpeta of (await readdir(ACERVO, { withFileTypes: true }))
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort()) {
    const modelo = carpeta.slice(0, 13);
    if (acervo.has(modelo)) continue;
    const vistas = {};
    for (const v of VISTAS) {
      const ruta = join(ACERVO, carpeta, `${carpeta}_${v.acervo}.jpg`);
      if (existsSync(ruta)) vistas[v.sufijo] = ruta;
    }
    acervo.set(modelo, vistas);
  }

  /* Por modelo: si PROYECTO 360 lo trae, solo PROYECTO 360 (no se mezclan
   * sesiones en la vuelta de 4 vistas). Si no, «para bordados». Por vista gana
   * el rango más bajo; la que Drive no trae se queda la del acervo. */
  const porModelo = new Map();
  for (const f of drive) {
    if (!porModelo.has(f.modelo)) porModelo.set(f.modelo, []);
    porModelo.get(f.modelo).push(f);
  }
  const modelos = [...new Set([...porModelo.keys(), ...acervo.keys()])].sort();

  await rm(DESTINO, { recursive: true, force: true });
  await mkdir(DESTINO, { recursive: true });

  const salida = [];
  const conservadas = [];
  const sinFrente = [];
  const reencuadradas = [];
  let escritas = 0;
  let bytes = 0;

  for (const modelo of modelos) {
    const deDrive = porModelo.get(modelo) ?? [];
    const hay360 = deDrive.some((f) => f.fuente === "drive-360");
    const candidatas = deDrive.filter((f) => !hay360 || f.fuente === "drive-360");
    const elegir = (vista) =>
      candidatas.filter((f) => f.vista === vista).sort((a, b) => a.rango - b.rango)[0];

    const vistas = [];
    for (const v of VISTAS) {
      const f = elegir(v.sufijo);
      if (f) vistas.push({ ...v, ruta: f.ruta, fuente: f.fuente });
      else if (acervo.get(modelo)?.[v.sufijo]) {
        vistas.push({ ...v, ruta: acervo.get(modelo)[v.sufijo], fuente: "acervo" });
        if (deDrive.length > 0) conservadas.push(`${modelo} ${v.etiqueta}`);
      }
    }
    if (!vistas.some((v) => v.sufijo === "frente")) {
      sinFrente.push(`${modelo} (${deDrive.map((f) => f.vista).join(", ") || "sin fotos"})`);
      continue;
    }

    for (const v of vistas) {
      const { img, escala } =
        v.fuente === "drive-360"
          ? await encuadrada(v.ruta, v.sufijo)
          : { img: sharp(v.ruta).rotate(), escala: 1 };
      if (escala !== 1) reencuadradas.push(`${modelo} ${v.etiqueta} ×${escala.toFixed(2)}`);
      bytes += await escribir(img, join(DESTINO, `${modelo}-${v.sufijo}.webp`), GRANDE);
      escritas++;
      if (v.sufijo === "frente") {
        bytes += await escribir(img, join(DESTINO, `${modelo}-mini.webp`), MINI);
        escritas++;
      }
    }

    const acerca = elegir("acercamiento") ?? deDrive.find((f) => f.vista === "acercamiento");
    if (acerca) {
      bytes += await escribir(
        sharp(acerca.ruta).rotate(),
        join(DESTINO, `${modelo}-acercamiento.webp`),
        ACERCA,
      );
      escritas++;
    }

    const fuentes = [...new Set(vistas.map((v) => v.fuente))];
    salida.push({
      modelo,
      vistas: vistas.map((v) => [v.etiqueta, v.sufijo]),
      acercamiento: Boolean(acerca),
      origen: fuentes.length === 1 ? fuentes[0] : "mixto",
    });
    if (salida.length % 50 === 0) console.log(`  ${salida.length} modelos…`);
  }

  await writeFile(MODULO, moduloTs(salida), "utf8");

  const cuenta = (o) => salida.filter((s) => s.origen === o).length;
  const resumen = {
    "Modelos con foto": salida.length,
    "· de PROYECTO 360": cuenta("drive-360"),
    "· de «para bordados»": cuenta("drive-bordados"),
    "· Drive + acervo (vista que Drive no trae)": cuenta("mixto"),
    "· solo acervo anterior": cuenta("acervo"),
    "Con las 4 vistas": salida.filter((s) => s.vistas.length === 4).length,
    "Con acercamiento": salida.filter((s) => s.acercamiento).length,
    "Imágenes escritas": escritas,
    "Peso total (MB)": (bytes / 1024 / 1024).toFixed(1),
  };
  for (const [k, v] of Object.entries(resumen)) console.log(`${k.padEnd(44)} ${v}`);

  const lista = (titulo, xs) =>
    xs.length ? `\n## ${titulo} (${xs.length})\n\n${xs.map((x) => `- ${x}`).join("\n")}\n` : "";
  const incompletos = salida
    .filter((s) => s.vistas.length < 4)
    .map(
      (s) =>
        `${s.modelo}: falta ${VISTAS.filter((v) => !s.vistas.some((x) => x[1] === v.sufijo))
          .map((v) => v.etiqueta)
          .join(", ")}`,
    );
  await writeFile(
    REPORTE,
    `# Reporte de fotos de prenda

Lo escribe \`npm run fotos:generar\` (\`scripts/generar-fotos-sku.mjs\`). No se edita a mano.
Origen principal: carpeta de Drive de mercadotecnia (2026-10-10), copia local en
\`UNITAM Agente Marketing/05-DRIVE-MERCADOTECNIA\`.

${Object.entries(resumen)
  .map(([k, v]) => `- **${k}:** ${v}`)
  .join("\n")}
${lista("Archivos vacíos (0 bytes) en el propio Drive — hay que pedirlos de nuevo", vacias)}${lista(
      "Vistas que se quedaron del acervo anterior porque Drive no las trae o vienen vacías",
      conservadas,
    )}${lista("Modelos con menos de 4 vistas (la vuelta omite la que falta)", incompletos)}${lista(
      "Modelos que no entran: sin foto de frente",
      sinFrente,
    )}${lista("Fotos sin SKU en el nombre — no se asignan a ojo", sinSku)}${lista(
      "Fotos llevadas al encuadre del acervo",
      reencuadradas,
    )}`,
    "utf8",
  );
  console.log(`\nReporte: ${relative(RAIZ, REPORTE)}`);
}

function moduloTs(fotos) {
  const entradas = fotos
    .map(({ modelo, vistas, acercamiento, origen }) => {
      const lineas = vistas
        .map(([etiqueta, sufijo]) => `      ["${etiqueta}", "/prendas/${modelo}-${sufijo}.webp"],`)
        .join("\n");
      return [
        `  ${modelo}: {`,
        `    principal: "/prendas/${modelo}-frente.webp",`,
        `    mini: "/prendas/${modelo}-mini.webp",`,
        `    vistas: [`,
        lineas,
        `    ],`,
        ...(acercamiento ? [`    acercamiento: "/prendas/${modelo}-acercamiento.webp",`] : []),
        `    origen: "${origen}",`,
        `  },`,
      ].join("\n");
    })
    .join("\n");

  return `/* ARCHIVO GENERADO — no lo edites a mano. Lo escribe scripts/generar-fotos-sku.mjs.
 * Origen: la carpeta de Drive de mercadotecnia (2026-10-10) — «PROYECTO 360» primero,
 * luego «Fotos productos para bordados» — y, solo donde Drive no trae la vista o la
 * trae vacía, el acervo anterior "04-SKUS-COMPLETOS". El detalle (huecos, archivos
 * vacíos, fotos sin SKU) está en datos-reales/fotos-reporte.md.
 * La llave es el modelo de 13 caracteres. La talla del SKU se descarta: la foto es del
 * modelo y su color, no de la talla. Una vista que no existe no se rellena.
 */
import { FOTOS_PROVISIONALES } from "./fotos-provisionales";

export type FotoModelo = {
  principal: string; // la de frente, dentro de 900x1200
  mini: string; // la de la reja del catálogo, dentro de 420x560
  vistas: ReadonlyArray<readonly [string, string]>;
  acercamiento?: string; // el acercamiento de mercadotecnia a la zona del bordado, 600x600
  origen:
    | "drive-360"
    | "drive-bordados"
    | "acervo"
    | "mixto"
    | "drive-tanda"
    | "tienda-frente"
    | "provisional"; // 2026-12-28: NO es foto del modelo (fotos-provisionales.ts)
};

export const FOTOS: Readonly<Record<string, FotoModelo>> = {
${entradas}
};

export const MODELOS_CON_FOTO = ${fotos.length};

/** La foto real del modelo y, si no la hay, la PROVISIONAL (Diego, 2026-12-28): un modelo hermano
 *  o el dibujo de referencia del ERP, siempre con `origen: "provisional"` (ver `esFotoProvisional`). */
export function fotoDe(modelo: string): FotoModelo | null {
  return FOTOS[modelo] ?? FOTOS_PROVISIONALES[modelo]?.foto ?? null;
}

/** ¿La imagen de este modelo es provisional (no es su foto)? La pantalla lo dice: «Foto de referencia». */
export function esFotoProvisional(modelo: string): boolean {
  return !FOTOS[modelo] && Boolean(FOTOS_PROVISIONALES[modelo]);
}

/** El modelo cuya FOTO se enseña (y cuyas medidas de foto valen): el mismo, o el hermano de la provisional. */
export function modeloDeLaImagen(modelo: string): string {
  return FOTOS[modelo] ? modelo : (FOTOS_PROVISIONALES[modelo]?.de ?? modelo);
}
`;
}

/* ── Tanda: sumar una carpeta nueva a lo que ya está publicado ────────────── */

function vistaDeTanda(nombre, carpeta) {
  const base = nombre.replace(/\.(jpe?g|png)$/i, "");
  if (base.toUpperCase() === carpeta.toUpperCase()) return "frente";
  const s = base.toLowerCase();
  if (s.includes("frente")) return "frente";
  if (/espalda|atras/.test(s)) return "espalda";
  if (/derech/.test(s)) return "lado-der";
  if (/izq/.test(s)) return "lado-izq";
  if (/acercamiento/.test(s)) return "acercamiento";
  return null;
}

/** Lo que ya dice src/lib/fotos.ts, para reescribirlo con la tanda sumada. */
function fotosPublicadas() {
  const texto = readFileSync(MODULO, "utf8");
  const out = [];
  for (const m of texto.matchAll(/^  ([A-Z0-9]{13}): \{\n([\s\S]*?)^  \},$/gm)) {
    const vistas = [
      ...m[2].matchAll(/\["([^"]+)", "\/prendas\/[A-Z0-9]{13}-([a-z-]+)\.webp"\]/g),
    ].map((v) => [v[1], v[2]]);
    out.push({
      modelo: m[1],
      vistas,
      acercamiento: /acercamiento:/.test(m[2]),
      origen: m[2].match(/origen: "([^"]+)"/)[1],
    });
  }
  return out;
}

async function tanda(
  carpetaTanda,
  { origen = "drive-tanda", sinEncuadre = false, fondoGris = false } = {},
) {
  if (!carpetaTanda || !existsSync(carpetaTanda)) {
    console.error(`No encuentro la carpeta de la tanda: ${carpetaTanda}`);
    process.exit(1);
  }
  const nombreTanda = carpetaTanda.split(/[\\/]/).filter(Boolean).pop();
  const publicadas = fotosPublicadas();
  const antes = publicadas.length;
  const porModelo = new Map(publicadas.map((p) => [p.modelo, p]));
  await mkdir(DESTINO, { recursive: true });

  const nuevos = [];
  const sustituidos = [];
  const sinModelo = [];
  const sinVista = [];
  const sinFrente = [];
  let fotosTomadas = 0;
  let escritas = 0;

  for (const carpeta of (await readdir(carpetaTanda, { withFileTypes: true }))
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort()) {
    const manual = MANUAL.tandas?.[`${nombreTanda}/${carpeta}`];
    const modelo = manual ?? (carpeta.length === 13 && esModelo(carpeta) ? carpeta : null);
    if (!modelo) {
      sinModelo.push(carpeta);
      continue;
    }
    const porVista = {};
    for (const nombre of (await readdir(join(carpetaTanda, carpeta))).sort()) {
      if (!/\.(jpe?g|png)$/i.test(nombre)) continue;
      const ruta = join(carpetaTanda, carpeta, nombre);
      if ((await stat(ruta)).size === 0) continue;
      const vista = vistaDeTanda(nombre, carpeta);
      if (!vista || porVista[vista]) sinVista.push(`${carpeta}/${nombre}`);
      else porVista[vista] = ruta;
    }
    if (!porVista.frente) {
      sinFrente.push(carpeta);
      continue;
    }
    const vistas = VISTAS.filter((v) => porVista[v.sufijo]);
    for (const v of vistas) {
      const { img } = sinEncuadre
        ? { img: sharp(porVista[v.sufijo]).rotate() }
        : await encuadrada(porVista[v.sufijo], v.sufijo, fondoGris);
      await escribir(img, join(DESTINO, `${modelo}-${v.sufijo}.webp`), GRANDE);
      escritas++;
      if (v.sufijo === "frente") {
        await escribir(img, join(DESTINO, `${modelo}-mini.webp`), MINI);
        escritas++;
      }
      fotosTomadas++;
    }
    if (porVista.acercamiento) {
      await escribir(
        sharp(porVista.acercamiento).rotate(),
        join(DESTINO, `${modelo}-acercamiento.webp`),
        ACERCA,
      );
      escritas++;
    }
    const previa = porModelo.get(modelo);
    (previa ? sustituidos : nuevos).push(modelo);
    porModelo.set(modelo, {
      modelo,
      vistas: vistas.map((v) => [v.etiqueta, v.sufijo]),
      acercamiento: Boolean(porVista.acercamiento) || (previa?.acercamiento ?? false),
      origen,
    });
  }

  const salida = [...porModelo.values()].sort((a, b) => (a.modelo < b.modelo ? -1 : 1));
  await writeFile(MODULO, moduloTs(salida), "utf8");

  const registro = join(RAIZ, "scripts", "fotos-tandas.json");
  const tandas = existsSync(registro) ? JSON.parse(readFileSync(registro, "utf8")) : { tandas: [] };
  tandas.tandas = tandas.tandas.filter((t) => t.nombre !== nombreTanda);
  tandas.tandas.push({
    nombre: nombreTanda,
    fotos: fotosTomadas,
    origen,
    modelos: [...nuevos, ...sustituidos].sort(),
    sinAsignar: [...sinModelo, ...sinFrente, ...sinVista],
  });
  await writeFile(registro, JSON.stringify(tandas, null, 2) + "\n", "utf8");

  const resumen = {
    tanda: nombreTanda,
    fotosTomadas,
    imagenesEscritas: escritas,
    modelosNuevos: nuevos.length,
    modelosSustituidos: sustituidos.length,
    modelosConFotoAntes: antes,
    modelosConFotoAhora: salida.length,
    conLas4Vistas: salida.filter((s) => s.vistas.length === 4).length,
    sinModelo,
    sinFrente,
    sinVista,
  };
  console.log(JSON.stringify(resumen, null, 2));
}

const iTanda = process.argv.indexOf("--tanda");
if (iTanda >= 0) {
  const iOrigen = process.argv.indexOf("--origen");
  await tanda(process.argv[iTanda + 1], {
    origen: iOrigen >= 0 ? process.argv[iOrigen + 1] : "drive-tanda",
    sinEncuadre: process.argv.includes("--sin-encuadre"),
    fondoGris: process.argv.includes("--fondo-gris"),
  });
} else await main();
