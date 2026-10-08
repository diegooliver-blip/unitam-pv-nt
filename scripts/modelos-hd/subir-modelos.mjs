/* Sube los modelos de la vía HD local a NUESTRO Vercel Blob (público, sólo
 * lectura: los pesos no son secretos) bajo `modelos-hd/v1/<nombre>`.
 *
 *   node scripts/modelos-hd/subir-modelos.mjs <dir-con-los-onnx>
 *
 * Token: `BLOB_READ_WRITE_TOKEN` del entorno o de `.env.local`
 * (`vercel env pull .env.local`). Sin token, no sube nada y lo dice.
 * Cada archivo se verifica contra el sha256 de `src/lib/vector/hd-local/modelos.ts`
 * antes de subir; `allowOverwrite: false` porque los nombres son versionados
 * (un cambio de bytes es `v2/`, nunca reescribir `v1/`). Caché de un año.
 * Al final imprime la URL base para `VITE_HD_MODELOS_URL`. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { put } from "@vercel/blob";

const RAIZ = new URL("../../", import.meta.url);
const PREFIJO = "modelos-hd/v1";
const dir = process.argv[2];
if (!dir) {
  console.error("uso: node scripts/modelos-hd/subir-modelos.mjs <dir-con-los-onnx>");
  process.exit(2);
}

let token = process.env.BLOB_READ_WRITE_TOKEN;
const env = new URL(".env.local", RAIZ);
if (!token && existsSync(env)) {
  const m = readFileSync(env, "utf8").match(/^BLOB_READ_WRITE_TOKEN\s*=\s*"?([^"\r\n]+)"?/m);
  token = m?.[1];
}
if (!token) {
  console.error(
    "PENDIENTE: falta BLOB_READ_WRITE_TOKEN (vercel env pull .env.local). No se subió nada.",
  );
  process.exit(3);
}

/* Archivo y sha256 salen de modelos.ts: una sola fuente de verdad. */
const todo = readFileSync(new URL("src/lib/vector/hd-local/modelos.ts", RAIZ), "utf8");
const fuente = todo.slice(todo.indexOf("EN_NUESTRO_BLOB"), todo.indexOf("RESPALDO_HF"));
const archivos = [
  ...fuente.matchAll(/archivo:\s*"([^"]+)",[\s\S]*?sha256:\s*"([0-9a-f]{64})"/g),
].map((m) => ({ archivo: m[1], sha256: m[2] }));
if (!archivos.length) throw new Error("modelos.ts no declara archivos");

let base = "";
for (const { archivo, sha256 } of archivos) {
  const p = join(dir, archivo);
  if (!existsSync(p)) throw new Error(`falta ${p}`);
  const b = readFileSync(p);
  const s = createHash("sha256").update(b).digest("hex");
  if (s !== sha256) throw new Error(`${archivo}: sha256 ${s} ≠ ${sha256} (modelos.ts)`);
  const t = performance.now();
  try {
    const r = await put(`${PREFIJO}/${archivo}`, b, {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: false,
      cacheControlMaxAge: 31_536_000,
      contentType: "application/octet-stream",
      multipart: b.length > 20e6,
      token,
    });
    base = r.url.slice(0, r.url.lastIndexOf("/"));
    console.log(
      `subido ${archivo} ${(b.length / 1e6).toFixed(1)} MB en ${((performance.now() - t) / 1000).toFixed(1)} s → ${r.url}`,
    );
  } catch (e) {
    if (/already exists/i.test(String(e))) console.log(`ya estaba ${archivo} (no se reescribe)`);
    else throw e;
  }
}
if (base) console.log(`VITE_HD_MODELOS_URL=${base}`);
