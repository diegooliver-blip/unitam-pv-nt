/* Genera las fotos de prenda del catálogo y el módulo src/lib/fotos.ts.
 *
 * Lee la carpeta de SKUs completos del acervo de fotografía (fuera del repo),
 * recomprime cada vista a WebP dentro de public/prendas y reescribe fotos.ts.
 * Es idempotente: se puede correr las veces que haga falta.
 *
 *   npm run fotos:generar
 *
 * El origen es SOLO LECTURA. Nunca se copian los JPG originales al repo.
 */
import { existsSync } from "node:fs";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");

const ORIGEN =
  process.env.FOTOS_ORIGEN ??
  "C:\\Users\\SISTEMAS 11\\Documents\\UNITAM Agente Marketing\\04-SKUS-COMPLETOS";
const DESTINO = join(RAIZ, "public", "prendas");
const MODULO = join(RAIZ, "src", "lib", "fotos.ts");

/* Vista del origen -> sufijo del archivo generado + etiqueta que muestra la UI. */
const VISTAS = [
  { origen: "FRENTE", sufijo: "frente", etiqueta: "Frente" },
  { origen: "ESPALDA", sufijo: "espalda", etiqueta: "Espalda" },
  { origen: "LADO-DERECHO", sufijo: "lado-der", etiqueta: "Lateral derecho" },
  { origen: "LADO-IZQUIERDO", sufijo: "lado-izq", etiqueta: "Lateral izquierdo" },
];

const GRANDE = { ancho: 900, alto: 1200, calidad: 78 };
const MINI = { ancho: 420, alto: 560, calidad: 72 };

async function recomprimir(entrada, salida, { ancho, alto, calidad }) {
  await sharp(entrada)
    .rotate()
    .resize({ width: ancho, height: alto, fit: "inside", withoutEnlargement: true })
    .webp({ quality: calidad, effort: 5 })
    .toFile(salida);
  return (await stat(salida)).size;
}

async function main() {
  if (!existsSync(ORIGEN)) {
    console.error(`No encuentro el origen: ${ORIGEN}`);
    process.exit(1);
  }

  const carpetas = (await readdir(ORIGEN, { withFileTypes: true }))
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

  /* public/prendas se rehace entero: lo que no genere este script no debe quedar. */
  await rm(DESTINO, { recursive: true, force: true });
  await mkdir(DESTINO, { recursive: true });

  const fotos = [];
  const incompletos = [];
  const colisiones = [];
  let escritas = 0;
  let bytes = 0;

  for (const carpeta of carpetas) {
    const modelo = carpeta.slice(0, 13);
    if (fotos.some((f) => f.modelo === modelo)) {
      colisiones.push(`${carpeta} repite el modelo ${modelo}`);
      continue;
    }

    const faltan = [];
    const rutas = new Map();
    for (const vista of VISTAS) {
      const ruta = join(ORIGEN, carpeta, `${carpeta}_${vista.origen}.jpg`);
      if (existsSync(ruta)) rutas.set(vista.origen, ruta);
      else faltan.push(vista.origen);
    }
    if (faltan.length > 0) {
      incompletos.push(`${carpeta}: falta ${faltan.join(", ")}`);
      continue;
    }

    for (const vista of VISTAS) {
      bytes += await recomprimir(
        rutas.get(vista.origen),
        join(DESTINO, `${modelo}-${vista.sufijo}.webp`),
        GRANDE,
      );
      escritas++;
    }
    bytes += await recomprimir(rutas.get("FRENTE"), join(DESTINO, `${modelo}-mini.webp`), MINI);
    escritas++;

    fotos.push({ modelo });
    if (fotos.length % 25 === 0) console.log(`  ${fotos.length} modelos…`);
  }

  await writeFile(MODULO, moduloTs(fotos), "utf8");

  const mb = (bytes / 1024 / 1024).toFixed(1);
  console.log(`\nCarpetas leídas:   ${carpetas.length}`);
  console.log(`Modelos con foto:  ${fotos.length}`);
  console.log(`Imágenes escritas: ${escritas}`);
  console.log(`Peso total:        ${mb} MB`);
  if (incompletos.length > 0) {
    console.log(`\nSKUs sin sus 4 vistas (${incompletos.length}) — declarados, no rellenados:`);
    for (const linea of incompletos) console.log(`  ${linea}`);
  } else {
    console.log("Sin SKUs incompletos.");
  }
  if (colisiones.length > 0) {
    console.log(`\nModelos repetidos (${colisiones.length}):`);
    for (const linea of colisiones) console.log(`  ${linea}`);
  }
}

function moduloTs(fotos) {
  const entradas = fotos
    .map(({ modelo }) => {
      const vistas = VISTAS.map(
        (v) => `      ["${v.etiqueta}", "/prendas/${modelo}-${v.sufijo}.webp"],`,
      ).join("\n");
      return [
        `  ${modelo}: {`,
        `    principal: "/prendas/${modelo}-frente.webp",`,
        `    mini: "/prendas/${modelo}-mini.webp",`,
        `    vistas: [`,
        vistas,
        `    ],`,
        `  },`,
      ].join("\n");
    })
    .join("\n");

  return `/* ARCHIVO GENERADO — no lo edites a mano. Lo escribe scripts/generar-fotos-sku.mjs.
 * Origen: "UNITAM Agente Marketing/04-SKUS-COMPLETOS", el acervo de fotografía de producto.
 * Son los 261 SKUs que tienen sus 4 vistas completas, de un universo de 401 según el
 * LEEME.md del origen: 36 SKUs están incompletos y 104 no tienen ninguna foto todavía.
 * Los originales son JPG de 2000x3000; aquí van recomprimidos a WebP, sin recortar.
 * La llave es el modelo de 13 caracteres. La talla del SKU se descarta: la foto es del
 * modelo y su color, no de la talla.
 */
export type FotoModelo = {
  principal: string; // la de frente, dentro de 900x1200
  mini: string; // la de la reja del catálogo, dentro de 420x560
  vistas: ReadonlyArray<readonly [string, string]>;
};

export const FOTOS: Readonly<Record<string, FotoModelo>> = {
${entradas}
};

export const MODELOS_CON_FOTO = ${fotos.length};

export function fotoDe(modelo: string): FotoModelo | null {
  return FOTOS[modelo] ?? null;
}
`;
}

await main();
