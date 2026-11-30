import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/* EL MODELO DE EMBEDDINGS EN EL SERVIDOR (v45 · búsqueda semántica).
 *
 * `multilingual-e5-small` (MIT) podado al español (`npm run modelo:embeddings`,
 * 35 MB) corre con transformers.js sobre onnxruntime-node, en CPU, sólo en el
 * servidor. La tablet nunca lo descarga. El sufijo `.server` hace que el build
 * falle si algo del navegador lo importa.
 *
 * Lo usan el servidor (`busqueda-semantica.server.ts`) y el script del índice
 * (`scripts/catalogo-embeddings.ts`), así que la consulta y el índice salen del
 * MISMO modelo, con el mismo texto (`textoDeLaPrenda`) y los mismos prefijos. */

export const NOMBRE_MODELO = "e5-small-es";
export const ARCHIVO_INDICE = "indice-catalogo.json";
const ONNX = path.join(NOMBRE_MODELO, "onnx", "model_quantized.onnx");

/** Dónde está `modelos/embeddings`. En IIS el servidor corre
 *  `.output/server/index.mjs` y la compilación copia ahí los modelos
 *  (`vite.config.ts`); en desarrollo y en los scripts, la raíz del proyecto.
 *  `MODELOS_EMBEDDINGS_DIR` gana si existe. */
export function carpetaDeModelos(): string | null {
  const entrada = process.argv[1] ? path.dirname(process.argv[1]) : "";
  const candidatas = [
    process.env["MODELOS_EMBEDDINGS_DIR"] ?? "",
    entrada && path.join(entrada, "modelos", "embeddings"),
    path.join(process.cwd(), "modelos", "embeddings"),
    path.join(process.cwd(), ".output", "server", "modelos", "embeddings"),
  ].filter(Boolean);
  return candidatas.find((c) => existsSync(path.join(c, ONNX))) ?? null;
}

type Extractor = (
  textos: string[],
  opciones: { pooling: "mean"; normalize: true },
) => Promise<{ tolist: () => unknown }>;

/** Carga el extractor (sin red: `allowRemoteModels = false`). */
export async function cargarExtractor(carpeta: string): Promise<Extractor> {
  const { env, pipeline } = await import("@huggingface/transformers");
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = carpeta.endsWith(path.sep) ? carpeta : `${carpeta}${path.sep}`;
  const ext = await pipeline("feature-extraction", NOMBRE_MODELO, {
    dtype: "q8",
    device: "cpu",
  });
  return ext as unknown as Extractor;
}

/** Embeddings normalizados (norma 1): el producto punto es el coseno. */
export async function embeber(
  ext: Extractor,
  textos: readonly string[],
  prefijo: string,
): Promise<Float32Array[]> {
  const out: Float32Array[] = [];
  for (let i = 0; i < textos.length; i += 32) {
    const r = await ext(
      textos.slice(i, i + 32).map((t) => prefijo + t),
      { pooling: "mean", normalize: true },
    );
    for (const v of r.tolist() as number[][]) out.push(Float32Array.from(v));
  }
  return out;
}

/* ── El índice: int8 por renglón (una escala por prenda), en base64 ───────── */

export type IndiceEnDisco = {
  modelo: string;
  dimension: number;
  creado: string;
  /** Huella del texto de cada prenda: si el catálogo cambia, se nota. */
  huella: string;
  skus: string[];
  escalas: number[];
  vectores: string;
};

export type Indice = { skus: string[]; dimension: number; matriz: Float32Array };

export function empacarIndice(
  skus: string[],
  vectores: Float32Array[],
  huella: string,
): IndiceEnDisco {
  const dim = vectores[0]?.length ?? 0;
  const bytes = new Int8Array(skus.length * dim);
  const escalas = vectores.map((v, i) => {
    const max = v.reduce((m, x) => Math.max(m, Math.abs(x)), 0) || 1;
    for (let k = 0; k < dim; k++) bytes[i * dim + k] = Math.round((v[k]! / max) * 127);
    return max / 127;
  });
  return {
    modelo: NOMBRE_MODELO,
    dimension: dim,
    creado: new Date().toISOString(),
    huella,
    skus,
    escalas,
    vectores: Buffer.from(bytes.buffer).toString("base64"),
  };
}

export function leerIndice(carpeta: string): Indice | null {
  const ruta = path.join(carpeta, ARCHIVO_INDICE);
  if (!existsSync(ruta)) return null;
  const d = JSON.parse(readFileSync(ruta, "utf8")) as IndiceEnDisco;
  const crudo = Buffer.from(d.vectores, "base64");
  const bytes = new Int8Array(crudo.buffer, crudo.byteOffset, crudo.byteLength);
  const matriz = new Float32Array(bytes.length);
  for (let i = 0; i < d.skus.length; i++) {
    const e = d.escalas[i]!;
    let norma = 0;
    for (let k = 0; k < d.dimension; k++) {
      const v = bytes[i * d.dimension + k]! * e;
      matriz[i * d.dimension + k] = v;
      norma += v * v;
    }
    /* Se vuelve a norma 1 tras el redondeo a int8. */
    const n = Math.sqrt(norma) || 1;
    for (let k = 0; k < d.dimension; k++) matriz[i * d.dimension + k]! /= n;
  }
  return { skus: d.skus, dimension: d.dimension, matriz };
}

/** Coseno de la consulta contra cada prenda (los vectores ya vienen normalizados). */
export function similitudes(indice: Indice, consulta: Float32Array): Float32Array {
  const { dimension: dim, matriz, skus } = indice;
  const out = new Float32Array(skus.length);
  for (let i = 0; i < skus.length; i++) {
    let s = 0;
    const base = i * dim;
    for (let k = 0; k < dim; k++) s += matriz[base + k]! * consulta[k]!;
    out[i] = s;
  }
  return out;
}
