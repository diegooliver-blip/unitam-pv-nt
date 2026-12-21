/* Fotos SIN FONDO para la parte rotativa del catÃ¡logo (comentario 25 de la
 * tanda 2 de sucursal, 2026-12-21).
 *
 *   npx tsx scripts/fotos-sin-fondo.ts [--max 40] [--hilos 2]
 *
 * 1. Toma la foto de FRENTE (y su miniatura) de los modelos del carrusel, en el
 *    orden del catÃ¡logo (`PRENDAS` que se ofrecen, las con foto primero).
 * 2. Corre IS-Net general-use LOCAL (onnxruntime-node, CPU). El .onnx (Apache-2.0,
 *    el mismo respaldo fijado a commit de `src/lib/vector/hd-local/modelos.ts`)
 *    se baja UNA vez a `modelos/isnet/` (ignorada por git) y se verifica su
 *    sha256 al byte; sin red y sin archivo, se detiene.
 * 3. Escribe `public/prendas/sin-fondo/<modelo>-frente.webp` y `-mini.webp`
 *    (WebP con alfa, mismo tamaÃ±o que la original). Las originales NO se tocan.
 * 4. Control de calidad por imagen (`fotos-sin-fondo-control.mjs`) â†’
 *    `datos-reales/derivados/fotos-sin-fondo.json`.
 * 5. GalerÃ­a para que Diego apruebe â†’ `docs/revision-sin-fondo/index.html`.
 *    El catÃ¡logo sÃ³lo usa lo que estÃ© en
 *    `datos-reales/derivados/fotos-sin-fondo-aprobadas.json` (lo llena Diego
 *    con la exportaciÃ³n de la galerÃ­a). */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as ort from "onnxruntime-node";
import sharp from "sharp";
import { PRENDAS, seOfrece } from "../src/lib/catalogo-oficial";
import { fotoDe } from "../src/lib/fotos";
// @ts-expect-error â€” mÃ³dulo .mjs sin tipos
import { controlar } from "./fotos-sin-fondo-control.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (n: string, d: number) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? Number(process.argv[i + 1]) : d;
};
/** Tope por vuelta (orden 2026-12-21: no mÃ¡s de 40 mientras corre la regresiÃ³n). */
const MAX = arg("max", 40);
const HILOS = arg("hilos", 2);
/** WebP: calidad moderada del color; el alfa un poco mÃ¡s fino (el borde es lo que se ve). */
const CALIDAD = 75;
const CALIDAD_ALFA = 80;

const MODELO = {
  archivo: path.join(RAIZ, "modelos", "isnet", "isnet-general-use.onnx"),
  url: "https://huggingface.co/skillsafe-ai/isnet-general-use/resolve/63a3042f10276918a44e1a3f397440a7107ee398/isnet-general-use.onnx",
  sha256: "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a",
};
const LADO = 1024;
const MEDIA = [0.485, 0.456, 0.406];

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

async function conseguirModelo(): Promise<string> {
  if (!fs.existsSync(MODELO.archivo)) {
    console.log(`bajando IS-Net (una vez) a ${path.relative(RAIZ, MODELO.archivo)}â€¦`);
    const r = await fetch(MODELO.url);
    if (!r.ok) throw new Error(`no se pudo bajar el modelo: HTTP ${r.status}`);
    fs.mkdirSync(path.dirname(MODELO.archivo), { recursive: true });
    fs.writeFileSync(MODELO.archivo, Buffer.from(await r.arrayBuffer()));
  }
  const s = sha(fs.readFileSync(MODELO.archivo));
  if (s !== MODELO.sha256) throw new Error(`sha256 del modelo no coincide: ${s}`);
  return MODELO.archivo;
}

/** Modelos del carrusel en su orden (con foto primero, como el catÃ¡logo). */
function modelosDelCarrusel(): string[] {
  const vistos = new Set<string>();
  const ofrecidas = PRENDAS.filter(seOfrece);
  const orden = [...ofrecidas.filter((p) => p.foto), ...ofrecidas.filter((p) => !p.foto)];
  for (const p of orden) if (p.foto && fotoDe(p.foto) && !vistos.has(p.foto)) vistos.add(p.foto);
  return [...vistos];
}

async function rgba(archivo: string) {
  const { data, info } = await sharp(archivo).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), W: info.width, H: info.height };
}

/** Preproceso de rembg `dis_general_use` (igual que `aTensorIsnet` de nucleo.ts). */
async function tensor(archivo: string) {
  const { data } = await sharp(archivo)
    .removeAlpha()
    .resize(LADO, LADO, { fit: "fill", kernel: "linear" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const n = LADO * LADO;
  let max = 1;
  for (let i = 0; i < data.length; i += 1) max = Math.max(max, data[i]!);
  const t = new Float32Array(3 * n);
  for (let i = 0; i < n; i += 1)
    for (let c = 0; c < 3; c += 1) t[c * n + i] = data[i * 3 + c]! / max - MEDIA[c]!;
  return new ort.Tensor("float32", t, [1, 3, LADO, LADO]);
}

/** MÃ¡scara 1024Â² min-max â†’ gris de 8 bits. */
function mascara(salida: Float32Array): Buffer {
  const n = LADO * LADO;
  let mi = Infinity, ma = -Infinity;
  for (let i = 0; i < n; i += 1) {
    const v = salida[i]!;
    if (v < mi) mi = v;
    if (v > ma) ma = v;
  }
  const r = ma - mi || 1;
  const b = Buffer.alloc(n);
  for (let i = 0; i < n; i += 1) b[i] = Math.round(((salida[i]! - mi) / r) * 255);
  return b;
}

/** Aplica la mÃ¡scara a una foto y descontamina el borde: en un pÃ­xel
 *  semitransparente el color observado es mezcla de prenda y fondo blanco;
 *  F = (C âˆ’ (1âˆ’Î±)Â·255)/Î± quita ese blanco (es lo que hace el halo). */
async function recortar(archivo: string, m1024: Buffer) {
  const o = await rgba(archivo);
  const alfa = await sharp(m1024, { raw: { width: LADO, height: LADO, channels: 1 } })
    .resize(o.W, o.H, { fit: "fill", kernel: "linear" })
    .extractChannel(0) // sharp devuelve 3 canales de un gris crudo: uno solo
    .raw()
    .toBuffer();
  if (alfa.length !== o.W * o.H) throw new Error(`mÃ¡scara de ${alfa.length} B para ${o.W}Ã—${o.H}`);
  const rec = Buffer.alloc(o.W * o.H * 4);
  for (let i = 0; i < o.W * o.H; i += 1) {
    const a = alfa[i]! / 255;
    for (let c = 0; c < 3; c += 1) {
      const C = o.data[i * 4 + c]!;
      rec[i * 4 + c] =
        a > 0.05 && a < 0.98 ? Math.max(0, Math.min(255, Math.round((C - (1 - a) * 255) / a))) : C;
    }
    rec[i * 4 + 3] = alfa[i]!;
  }
  const webp = await sharp(rec, { raw: { width: o.W, height: o.H, channels: 4 } })
    .webp({ quality: CALIDAD, alphaQuality: CALIDAD_ALFA, effort: 4 })
    .toBuffer();
  return { o, webp };
}

const rel = (p: string) => path.relative(RAIZ, p).split(path.sep).join("/");

async function main() {
  const onnx = await conseguirModelo();
  const sesion = await ort.InferenceSession.create(onnx, {
    executionProviders: ["cpu"],
    intraOpNumThreads: HILOS,
    interOpNumThreads: 1,
  });
  const entrada = sesion.inputNames[0]!;
  const salida = sesion.outputNames[0]!;
  const modelos = modelosDelCarrusel().slice(0, MAX);
  const dirSal = path.join(RAIZ, "public", "prendas", "sin-fondo");
  fs.mkdirSync(dirSal, { recursive: true });

  const resultados: Record<string, unknown>[] = [];
  const t0 = Date.now();
  for (const modelo of modelos) {
    const foto = fotoDe(modelo)!;
    const arch = (u: string) => path.join(RAIZ, "public", ...u.split("/").filter(Boolean));
    const frente = arch(foto.principal);
    const mini = arch(foto.mini);
    const ti = Date.now();
    const r = await sesion.run({ [entrada]: await tensor(frente) });
    const m = mascara(r[salida]!.data as Float32Array);
    const tInferencia = Date.now() - ti;

    const sal = { frente: path.join(dirSal, `${modelo}-frente.webp`), mini: path.join(dirSal, `${modelo}-mini.webp`) };
    const f = await recortar(frente, m);
    fs.writeFileSync(sal.frente, f.webp);
    if (fs.existsSync(mini) && mini !== frente) fs.writeFileSync(sal.mini, (await recortar(mini, m)).webp);

    // El control mide lo que de verdad se sirve: el WebP ya comprimido.
    const dec = await rgba(sal.frente);
    const qc = controlar({ orig: f.o.data, rec: dec.data, W: f.o.W, H: f.o.H });
    const kb = (p: string) => +(fs.statSync(p).size / 1024).toFixed(1);
    resultados.push({
      modelo,
      original: { frente: foto.principal, mini: foto.mini },
      sinFondo: { frente: "/" + rel(sal.frente).replace(/^public\//, ""), mini: "/" + rel(sal.mini).replace(/^public\//, "") },
      ancho: f.o.W,
      alto: f.o.H,
      kbOriginal: kb(frente),
      kbSinFondo: kb(sal.frente),
      msInferencia: tInferencia,
      msTotal: Date.now() - ti,
      ...qc,
    });
    console.log(`${modelo}  ${qc.resultado.padEnd(7)}  ${Date.now() - ti} ms  ${qc.motivos.join(" Â· ")}`);
  }

  const pasan = resultados.filter((r) => r.resultado === "pasa").length;
  const media = (k: string) =>
    +(resultados.reduce((s, r) => s + (r[k] as number), 0) / Math.max(1, resultados.length)).toFixed(1);
  const json = {
    generado: new Date().toISOString().slice(0, 10),
    modelo: "IS-Net general-use fp32 (DIS, Apache-2.0), onnxruntime-node CPU",
    sha256Modelo: MODELO.sha256,
    hilos: HILOS,
    nota: "Pasar el control NO aprueba: el catÃ¡logo sÃ³lo usa lo que estÃ¡ en fotos-sin-fondo-aprobadas.json.",
    resumen: {
      procesadas: resultados.length,
      pasan,
      revisar: resultados.length - pasan,
      msPorImagen: media("msTotal"),
      msInferencia: media("msInferencia"),
      kbOriginalMedio: media("kbOriginal"),
      kbSinFondoMedio: media("kbSinFondo"),
      segundos: Math.round((Date.now() - t0) / 1000),
    },
    imagenes: resultados,
  };
  const dirDer = path.join(RAIZ, "datos-reales", "derivados");
  fs.writeFileSync(path.join(dirDer, "fotos-sin-fondo.json"), JSON.stringify(json, null, 2) + "\n");
  const aprob = path.join(dirDer, "fotos-sin-fondo-aprobadas.json");
  if (!fs.existsSync(aprob)) fs.writeFileSync(aprob, JSON.stringify({ aprobadas: [] }, null, 2) + "\n");
  escribirGaleria(json);
  console.log(JSON.stringify(json.resumen));
}

function escribirGaleria(json: { resumen: unknown; imagenes: Record<string, unknown>[] }) {
  const dir = path.join(RAIZ, "docs", "revision-sin-fondo");
  fs.mkdirSync(dir, { recursive: true });
  // Desde docs/revision-sin-fondo/ las fotos estÃ¡n en ../../public/.
  const datos = json.imagenes.map((r) => ({
    modelo: r.modelo,
    resultado: r.resultado,
    motivos: r.motivos,
    medidas: r.medidas,
    original: "../../public" + (r.original as { frente: string }).frente,
    sinFondo: "../../public" + (r.sinFondo as { frente: string }).frente,
  }));
  const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>RevisiÃ³n Â· prendas sin fondo (C25)</title>
<style>
  body{font:15px/1.4 system-ui,sans-serif;margin:0;padding:20px;background:#f4f5f7;color:#081d3e}
  header{display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-bottom:16px}
  h1{font-size:20px;margin:0}
  button{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid #081d3e33;background:#fff;cursor:pointer}
  .fila{display:grid;grid-template-columns:repeat(3,1fr) 260px;gap:10px;background:#fff;border-radius:12px;padding:12px;margin-bottom:12px}
  .cel{aspect-ratio:3/4;border-radius:10px;display:grid;place-items:center;overflow:hidden;position:relative}
  .cel img{width:100%;height:100%;object-fit:contain}
  .cel span{position:absolute;top:6px;left:8px;font-size:12px;opacity:.6}
  .gris{background:#8a8f98}
  .carrusel{background:color-mix(in oklab,#081d3e 4%,#fff)}
  .orig{background:#fff;border:1px solid #0001}
  .pasa{color:#0a7a3d;font-weight:600}.revisar{color:#b4500b;font-weight:600}
  .dec[data-d="aprobada"]{outline:3px solid #0a7a3d}.dec[data-d="rechazada"]{outline:3px solid #b42318}
  ul{padding-left:18px;margin:6px 0}
  code{font-size:12px}
</style></head><body>
<header>
  <h1>Prendas sin fondo Â· revisiÃ³n de Diego</h1>
  <span id="cuenta"></span>
  <button id="exportar">Exportar aprobadas.json</button>
  <small>Las decisiones se guardan en este navegador. Exporta y copia el archivo a
  <code>datos-reales/derivados/fotos-sin-fondo-aprobadas.json</code>: sÃ³lo lo que estÃ© ahÃ­ se usa en el carrusel.</small>
</header>
<p>Resumen del control automÃ¡tico: <code>${JSON.stringify(json.resumen)}</code></p>
<main id="lista"></main>
<script>
const DATOS = ${JSON.stringify(datos)};
const LLAVE = "unitam-c25-sin-fondo";
const dec = JSON.parse(localStorage.getItem(LLAVE) || "{}");
const guardar = () => { localStorage.setItem(LLAVE, JSON.stringify(dec)); pintarCuenta(); };
const pintarCuenta = () => {
  const v = Object.values(dec);
  document.getElementById("cuenta").textContent =
    v.filter(x => x === "aprobada").length + " aprobadas Â· " + v.filter(x => x === "rechazada").length + " rechazadas Â· " + DATOS.length + " en total";
};
const lista = document.getElementById("lista");
for (const d of DATOS) {
  const fila = document.createElement("section");
  fila.className = "fila dec";
  fila.dataset.d = dec[d.modelo] || "";
  const cel = (cls, src, rot) => '<div class="cel ' + cls + '"><span>' + rot + '</span><img loading="lazy" src="' + src + '" alt=""></div>';
  fila.innerHTML =
    cel("orig", d.original, "original") +
    cel("gris", d.sinFondo, "sin fondo Â· gris") +
    cel("carrusel", d.sinFondo, "sin fondo Â· fondo del carrusel") +
    '<div><b>' + d.modelo + '</b><div class="' + d.resultado + '">' + d.resultado + '</div><ul>' +
    d.motivos.map(m => "<li>" + m + "</li>").join("") + '</ul><small><code>' +
    Object.entries(d.medidas).map(([k, v]) => k + "=" + v).join(" ") + '</code></small><p>' +
    '<button data-a="aprobada">Aprobar</button> <button data-a="rechazada">Rechazar</button></p></div>';
  fila.querySelectorAll("button").forEach(b => b.onclick = () => {
    dec[d.modelo] = b.dataset.a; fila.dataset.d = b.dataset.a; guardar();
  });
  lista.appendChild(fila);
}
document.getElementById("exportar").onclick = () => {
  const aprobadas = DATOS.map(d => d.modelo).filter(m => dec[m] === "aprobada");
  const blob = new Blob([JSON.stringify({ aprobadas }, null, 2) + "\\n"], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "fotos-sin-fondo-aprobadas.json"; a.click();
};
pintarCuenta();
</script></body></html>
`;
  fs.writeFileSync(path.join(dir, "index.html"), html);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
