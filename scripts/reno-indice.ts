import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { trocear, type Trozo } from "../src/lib/reno/conocimiento/trocear";
import { FUENTES_DEL_CONOCIMIENTO } from "../src/lib/reno/conocimiento/fuentes";
import type { IndiceEnDisco } from "../src/lib/reno/conocimiento/recuperar";
import {
  NOMBRE_MODELO,
  carpetaDeModelos,
  cargarExtractor,
  embeber,
} from "../src/server/catalogo/modelo-embeddings.server";

/* EL ÍNDICE DEL RAG DE RENO · `npm run reno:indice`.
 *
 * Trocea las fuentes (`fuentes.ts`), calcula un embedding por trozo con el
 * MISMO modelo que la búsqueda del catálogo (e5-small podado, prefijo
 * «passage: ») y escribe `src/lib/reno/conocimiento/indice.json`, que el
 * servidor importa tal cual. Sin el modelo en `modelos/embeddings` (o con
 * `--sin-modelo`) el índice sale sólo léxico y RENO sigue buscando por BM25.
 *
 * Correrlo cada vez que cambie `conocimiento/`, lo DEFINIDO, el glosario o las
 * guías: la huella del índice delata si quedó viejo
 * (`npm run datos:probar:reno-rag` lo revisa). */

const RAIZ = process.cwd();
const SALIDA = path.join(RAIZ, "src", "lib", "reno", "conocimiento", "indice.json");

function archivosDe(rel: string): string[] {
  const abs = path.join(RAIZ, rel);
  if (statSync(abs).isFile()) return [rel];
  return readdirSync(abs)
    .flatMap((n) => archivosDe(path.posix.join(rel, n)))
    .filter((f) => f.endsWith(".md"));
}

export function leerFuentes(): { trozos: Trozo[]; huella: string } {
  const h = createHash("sha256");
  const trozos: Trozo[] = [];
  for (const rel of FUENTES_DEL_CONOCIMIENTO.flatMap(archivosDe).sort()) {
    const contenido = readFileSync(path.join(RAIZ, rel), "utf8");
    h.update(rel).update(contenido.replace(/\r\n/g, "\n"));
    trozos.push(...trocear(rel, contenido));
  }
  return { trozos, huella: h.digest("hex").slice(0, 16) };
}

async function main() {
  const t0 = Date.now();
  const { trozos, huella } = leerFuentes();
  const carpeta = process.argv.includes("--sin-modelo") ? null : carpetaDeModelos();
  let escalas: number[] = [];
  let vectores = "";
  let dimension = 0;
  if (carpeta) {
    const ext = await cargarExtractor(carpeta);
    const vs = await embeber(
      ext,
      trozos.map((t) => `${t.seccion}\n${t.texto}`),
      "passage: ",
    );
    dimension = vs[0]?.length ?? 0;
    const bytes = new Int8Array(trozos.length * dimension);
    escalas = vs.map((v, i) => {
      const max = v.reduce((m, x) => Math.max(m, Math.abs(x)), 0) || 1;
      for (let k = 0; k < dimension; k++)
        bytes[i * dimension + k] = Math.round((v[k]! / max) * 127);
      return max / 127;
    });
    vectores = Buffer.from(bytes.buffer).toString("base64");
  } else {
    console.warn("Sin modelo de embeddings: el índice sale sólo léxico.");
  }
  const indice: IndiceEnDisco = {
    modelo: carpeta ? NOMBRE_MODELO : null,
    dimension,
    creado: new Date().toISOString(),
    huella,
    trozos,
    escalas,
    vectores,
  };
  writeFileSync(SALIDA, JSON.stringify(indice));
  const kb = Math.round(JSON.stringify(indice).length / 1024);
  console.log(
    `Índice de RENO: ${trozos.length} trozos de ${new Set(trozos.map((t) => t.archivo)).size} archivos · ${indice.modelo ?? "léxico"} · ${kb} KB · huella ${huella} · ${Math.round((Date.now() - t0) / 1000)} s`,
  );
}

if (process.argv[1] && /reno-indice/.test(process.argv[1])) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
