/* EL MODELO DE EMBEDDINGS, DESCARGADO UNA VEZ Y PODADO AL ESPAÑOL (v45).
 *
 *   npm run modelo:embeddings
 *
 * Baja `Xenova/multilingual-e5-small` (ONNX cuantizado int8, 118 MB; licencia
 * MIT del original `intfloat/multilingual-e5-small`) en una revisión fija de
 * Hugging Face y le quita las filas del vocabulario que el español y el
 * catálogo no usan nunca: de 250 037 tokens (chino, árabe, hindi…) a los que
 * salen al tokenizar 50 000 palabras de español, 50 000 de inglés (marcas
 * del catálogo: DRY ACTION, FORT LAUDER) y todas las descripciones del
 * catálogo. Las capas del modelo no se tocan; una palabra que estaba en esa
 * lista se tokeniza IGUAL que antes (la mejor segmentación sigue disponible),
 * así que sus embeddings son los mismos.
 *
 * Resultado en `modelos/embeddings/e5-small-es/` (se sube a git: el servidor de
 * IIS no tiene internet garantizado y lo lee de ahí). Requiere internet y
 * Python con `onnx` sólo aquí, una vez; compilar y servir no lo requieren.
 * Después: `npm run catalogo:embeddings` (el índice del catálogo). */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { AutoTokenizer, env } from "@huggingface/transformers";

import { PRENDAS } from "@/lib/catalogo-oficial";
import { textoDeLaPrenda } from "@/lib/busqueda-semantica";

const REPO = "Xenova/multilingual-e5-small";
const REVISION = "761b726dd34fb83930e26aab4e9ac3899aa1fa78";
const PALABRAS =
  "https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018";
const ARCHIVOS = [
  "config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "special_tokens_map.json",
  "onnx/model_quantized.onnx",
];

const raiz = path.resolve("modelos/embeddings");
const descarga = path.join(raiz, ".descarga", "multilingual-e5-small");
const destino = path.join(raiz, "e5-small-es");

async function bajar(url: string, archivo: string) {
  if (existsSync(archivo)) return;
  mkdirSync(path.dirname(archivo), { recursive: true });
  process.stdout.write(`  bajando ${url}\n`);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  writeFileSync(archivo, Buffer.from(await r.arrayBuffer()));
}

for (const f of ARCHIVOS)
  await bajar(`https://huggingface.co/${REPO}/resolve/${REVISION}/${f}`, path.join(descarga, f));
for (const l of ["es", "en"])
  await bajar(`${PALABRAS}/${l}/${l}_50k.txt`, path.join(raiz, ".descarga", `${l}_50k.txt`));

/* ── Qué tokens se quedan ───────────────────────────────────────────────── */
env.allowRemoteModels = false;
env.localModelPath = path.dirname(descarga);
const tok = await AutoTokenizer.from_pretrained(path.basename(descarga));

const sinAcentos = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "");
const formas = (w: string) => {
  const b = [w, sinAcentos(w)];
  return [
    ...new Set(
      b.flatMap((x) => [x.toLowerCase(), x.toUpperCase(), x[0]!.toUpperCase() + x.slice(1)]),
    ),
  ];
};
const textos: string[] = [];
for (const l of ["es", "en"]) {
  const lineas = readFileSync(path.join(raiz, ".descarga", `${l}_50k.txt`), "utf8").split(/\r?\n/);
  for (const li of lineas) {
    const w = li.split(" ")[0]?.trim();
    if (w) textos.push(...formas(w));
  }
}
for (const p of PRENDAS) {
  const t = textoDeLaPrenda(p);
  textos.push(t, t.toLowerCase(), sinAcentos(t).toLowerCase(), p.descripcion);
}
/* Caracteres sueltos del español y dígitos: cualquier cosa que se teclee en
 * mostrador se puede armar con ellos aunque no esté en la lista. */
const sueltos = "abcdefghijklmnñopqrstuvwxyzáéíóúü0123456789.,;:/-_%#&()¿?¡!'\"+*";
for (const c of sueltos) textos.push(c, c.toUpperCase(), `a${c}`, `${c}a`);

const ids = new Set<number>([0, 1, 2, 3, 250001]);
for (let i = 0; i < textos.length; i += 2000) {
  for (const t of textos.slice(i, i + 2000))
    for (const id of tok.encode(t, { add_special_tokens: false })) ids.add(id);
}
const lista = [...ids].sort((a, b) => a - b);
console.log(`tokens que se quedan: ${lista.length} de 250 002`);
mkdirSync(destino, { recursive: true });
const ruta = path.join(raiz, ".descarga", "tokens.json");
writeFileSync(ruta, JSON.stringify(lista));

/* ── La poda (Python + onnx) ────────────────────────────────────────────── */
execFileSync(
  process.env["PYTHON"] ?? "python",
  ["-I", path.resolve("scripts/podar-vocabulario.py"), descarga, ruta, destino],
  { stdio: "inherit" },
);
for (const f of ["tokenizer_config.json", "special_tokens_map.json"])
  copyFileSync(path.join(descarga, f), path.join(destino, f));

const huella = (f: string) =>
  createHash("sha256").update(readFileSync(f)).digest("hex").slice(0, 16);
const onnx = path.join(destino, "onnx", "model_quantized.onnx");
writeFileSync(
  path.join(destino, "PROCEDENCIA.json"),
  `${JSON.stringify(
    {
      original: `https://huggingface.co/${REPO}`,
      revision: REVISION,
      base: "intfloat/multilingual-e5-small",
      licencia: "MIT",
      poda: `${lista.length} de 250002 tokens (español + inglés 50k de hermitdave/FrequencyWords + catálogo)`,
      bytes: statSync(onnx).size,
      sha256_16: huella(onnx),
    },
    null,
    2,
  )}\n`,
);
console.log(`listo: ${destino} (${(statSync(onnx).size / 1e6).toFixed(1)} MB)`);
