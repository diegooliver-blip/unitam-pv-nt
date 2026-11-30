/* EL ÍNDICE SEMÁNTICO DEL CATÁLOGO (v45).
 *
 *   npm run catalogo:embeddings
 *
 * Calcula, con el modelo de `modelos/embeddings/e5-small-es` (sin red), el
 * embedding de cada una de las prendas de `PRENDAS` a partir de
 * `textoDeLaPrenda` (descripción del ERP con sus abreviaturas desplegadas,
 * familia, género, color, material, manga) y lo guarda en
 * `modelos/embeddings/indice-catalogo.json` (int8 por renglón, ~300 KB).
 * Correrlo cada vez que cambie el catálogo (`catalogo-oficial.ts`, fotos,
 * precios); el servidor avisa en su bitácora si la huella no coincide. */

import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";

import { PRENDAS } from "@/lib/catalogo-oficial";
import { PREFIJOS_E5, textoDeLaPrenda } from "@/lib/busqueda-semantica";
import {
  ARCHIVO_INDICE,
  carpetaDeModelos,
  cargarExtractor,
  embeber,
  empacarIndice,
} from "@/server/catalogo/modelo-embeddings.server";

const carpeta = carpetaDeModelos();
if (!carpeta) throw new Error("No está el modelo: corre antes `npm run modelo:embeddings`.");

const textos = PRENDAS.map(textoDeLaPrenda);
const huella = createHash("sha256").update(textos.join("\n")).digest("hex").slice(0, 16);
const t0 = performance.now();
const ext = await cargarExtractor(carpeta);
const t1 = performance.now();
const vectores = await embeber(ext, textos, PREFIJOS_E5.pasaje);
const t2 = performance.now();
const indice = empacarIndice(
  PRENDAS.map((p) => p.sku),
  vectores,
  huella,
);
const ruta = path.join(carpeta, ARCHIVO_INDICE);
writeFileSync(ruta, `${JSON.stringify(indice)}\n`);
console.log(
  `${PRENDAS.length} prendas · modelo ${(t1 - t0).toFixed(0)} ms · embeddings ${(t2 - t1).toFixed(0)} ms · huella ${huella} → ${ruta}`,
);
