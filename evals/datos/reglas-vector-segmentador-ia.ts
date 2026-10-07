/* SEGMENTADOR POR IA · FASE 0 (iteración I5): medir antes de integrar.
 *
 *   npx tsx evals/datos/reglas-vector-segmentador-ia.ts                 (reglas puras + 1 caso)
 *   SEG_MODELOS=<dir> SEG_RAIZ=<checkout>/evals/laboratorio SEG_BANCO=muestra \
 *     npx tsx evals/datos/reglas-vector-segmentador-ia.ts               (≤ 80 casos del banco)
 *   SEG_BANCO=validacion ...                                            (las 7 fotos, sólo validación)
 *
 * Corre el MISMO camino que `evals/laboratorio/correr-banco.ts` (detector ONNX →
 * `localizarYPreAnalizar` → `prepararDesdeLaLocalizacion`) y, aparte, la
 * máscara guía de EfficientSAM-Ti con la caja del pipeline como prompt. Por caso:
 * IoU de la IA contra la verdad (si el caso trae `.mask.png`), contra la máscara
 * actual del pipeline, la misma IA con la caja de referencia (separa el error
 * del detector del de la IA), contraformas en la caja (¿rellena los ojos de las
 * letras?), ms de encoder/decoder y RSS. REGLA: el resultado del pipeline no
 * cambia por medir (sha256 igual con y sin segmentador).
 *
 * Los ONNX no viven en git (SEG_MODELOS; por omisión ~/Documents/modelos-ia/
 * efficientsam-ti). Sin ellos, las reglas puras corren y la medición avisa. */

import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararDesdeLaLocalizacion } from "@/lib/vector/pipeline-logotipo";
import {
  CONTRATO_DEL_DETECTOR,
  detectarLogotipos,
  type Ejecutor,
  type SalidaCruda,
} from "@/lib/vector/detector-logotipo";
import type { ImagenRgba } from "@/lib/vector/pre-analisis";
import {
  MODELO_SEGMENTADOR,
  aTensorSegmentador,
  contarContraformas,
  mascaraGuia,
  type EjecutorSegmentador,
} from "@/lib/vector/segmentador-ia";

type Caja4 = [number, number, number, number];
type Caso = {
  id: string;
  split: string;
  categoria: string;
  tipo: string;
  foto: string;
  mascara: string | null;
  ref: { hayLogo: boolean; caja: Caja4 | null };
};

const AQUI = dirname(fileURLToPath(import.meta.url));
const LAB = join(AQUI, "..", "laboratorio");
const RAIZ = process.env.SEG_RAIZ ?? LAB;
const MODELOS =
  process.env.SEG_MODELOS ?? join(homedir(), "Documents", "modelos-ia", "efficientsam-ti");
const DETECTOR = join(AQUI, "..", "..", "public", "modelos", "detector-logotipo.onnx");
const BANCO = process.env.SEG_BANCO ?? "";
const SALIDA = process.env.SEG_SALIDA ?? null;

let fallos = 0;
const ok = (cond: boolean, que: string) => {
  console.log(`  ${cond ? "OK   " : "FALLA"}  ${que}`);
  if (!cond) fallos += 1;
};

/* ── 1. Reglas puras ──────────────────────────────────────────────────────── */
console.log("Reglas puras del segmentador");
{
  /* Un anillo (la «O»): 1 contraforma; un disco: 0; el fondo que toca el borde no cuenta. */
  const W = 20,
    H = 20,
    anillo = new Uint8Array(W * H),
    disco = new Uint8Array(W * H);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const r = Math.hypot(x - 9.5, y - 9.5);
      if (r <= 7 && r >= 3.5) anillo[y * W + x] = 1;
      if (r <= 7) disco[y * W + x] = 1;
    }
  ok(contarContraformas(anillo, W, H) === 1, "un anillo tiene 1 contraforma");
  ok(contarContraformas(disco, W, H) === 0, "un disco no tiene contraformas");
  const img: ImagenRgba = {
    data: new Uint8ClampedArray(2048 * 1000 * 4).fill(255),
    width: 2048,
    height: 1000,
  };
  const t = aTensorSegmentador(img);
  ok(
    t.ancho === 1024 && t.alto === 500 && Math.abs(t.tensor[0]! - 1) < 1e-6,
    "el tensor baja el lado mayor a 1024 y queda en [0,1]",
  );
}

/* ── 2. Runtimes (Node) ───────────────────────────────────────────────────── */
async function aRgba(ruta: string): Promise<ImagenRgba> {
  const { data, info } = await sharp(ruta)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}
const ort = await import("onnxruntime-node");
let detector: Ejecutor | null = null;
if (existsSync(DETECTOR)) {
  const s = await ort.InferenceSession.create(DETECTOR);
  const nombre = CONTRATO_DEL_DETECTOR.entrada ?? s.inputNames[0]!;
  detector = async (e, f) =>
    (await s.run({
      [nombre]: new ort.Tensor("float32", e, f as number[]),
    })) as unknown as SalidaCruda;
}
let seg: EjecutorSegmentador | null = null;
let cargaMs = 0;
const rss0 = process.memoryUsage().rss;
if (existsSync(join(MODELOS, "efficient_sam_vitt_encoder.onnx"))) {
  const t0 = performance.now();
  const enc = await ort.InferenceSession.create(join(MODELOS, "efficient_sam_vitt_encoder.onnx"));
  const dec = await ort.InferenceSession.create(join(MODELOS, "efficient_sam_vitt_decoder.onnx"));
  cargaMs = performance.now() - t0;
  seg = {
    codificar: async (img, forma) => {
      const t = (
        await enc.run({ batched_images: new ort.Tensor("float32", img, forma as number[]) })
      ).image_embeddings!;
      return { data: t.data as Float32Array, dims: t.dims };
    },
    decodificar: async (emb, puntos, etiquetas, [h, w]) => {
      const o = await dec.run({
        image_embeddings: new ort.Tensor("float32", emb.data as Float32Array, emb.dims as number[]),
        batched_point_coords: new ort.Tensor("float32", puntos, [1, 1, etiquetas.length, 2]),
        batched_point_labels: new ort.Tensor("float32", etiquetas, [1, 1, etiquetas.length]),
        orig_im_size: new ort.Tensor("int64", BigInt64Array.from([BigInt(h), BigInt(w)]), [2]),
      });
      const m = o.output_masks!,
        i = o.iou_predictions!;
      return {
        mascaras: { data: m.data as Float32Array, dims: m.dims },
        iou: { data: i.data as Float32Array, dims: i.dims },
      };
    },
  };
  console.log(
    `\nSegmentador ${MODELO_SEGMENTADOR}: cargado en ${Math.round(cargaMs)} ms, RSS +${Math.round((process.memoryUsage().rss - rss0) / 2 ** 20)} MB`,
  );
} else
  console.log(`\nAVISO  sin los ONNX de ${MODELO_SEGMENTADOR} en ${MODELOS}: sólo reglas puras.`);

/* ── 3. El pipeline (mismo camino que correr-banco.ts) ────────────────────── */
async function una(foto: ImagenRgba) {
  const dets = detector ? await detectarLogotipos(foto, detector) : null;
  const loc = localizarYPreAnalizar(foto, dets, dets ? null : "sin-modelo");
  const r = prepararDesdeLaLocalizacion(loc);
  const p = loc.preAnalisis,
    c = p.diagnostico.logo.caja;
  const caja: Caja4 | null = c ? [c.x, c.y, c.x + c.ancho, c.y + c.alto] : null;
  const hayLogo = caja !== null && !p.problemas.some((x) => x.id === "logo-no-encontrado");
  const huella = createHash("sha256")
    .update(JSON.stringify({ caja, estado: r.estado, svg: r.svg, hayLogo }))
    .digest("hex");
  return { loc, r, caja, hayLogo, huella };
}
/** Copia de `mascaraEnFoto` de correr-banco.ts (no se exporta de allí). */
function mascaraEnFoto(
  x: Awaited<ReturnType<typeof una>>,
  W: number,
  H: number,
): Uint8Array | null {
  const p = x.loc.preAnalisis,
    ac = x.r.alContorno;
  if (!ac || p.hecho.some((h) => /enderez|perspect|homograf|rectific/i.test(h.que + h.id)))
    return null;
  let sx = 1,
    sy = 1,
    dx = 0,
    dy = 0;
  if (p.aplicado) {
    const a = p.diagnostico.logo.caja,
      b = p.cajaEnSalida;
    if (!a || !b) return null;
    sx = a.ancho / b.ancho;
    sy = a.alto / b.alto;
    dx = a.x - b.x * sx;
    dy = a.y - b.y * sy;
  }
  const m = new Uint8Array(W * H),
    img = ac.imagen;
  const offX = ac.cajaEnEntrada.x - ac.cajaEnSalida.x,
    offY = ac.cajaEnEntrada.y - ac.cajaEnSalida.y;
  for (let j = 0; j < img.height; j += 1)
    for (let i = 0; i < img.width; i += 1) {
      if (img.data[(j * img.width + i) * 4 + 3]! < 128) continue;
      const u = i + offX,
        v = j + offY;
      const X0 = Math.floor(u * sx + dx),
        Y0 = Math.floor(v * sy + dy);
      const X1 = Math.max(X0 + 1, Math.floor((u + 1) * sx + dx)),
        Y1 = Math.max(Y0 + 1, Math.floor((v + 1) * sy + dy));
      for (let Y = Math.max(0, Y0); Y < Math.min(H, Y1); Y += 1)
        for (let X = Math.max(0, X0); X < Math.min(W, X1); X += 1) m[Y * W + X] = 1;
    }
  return m;
}
async function leerMascara(ruta: string) {
  const { data, info } = await sharp(ruta).greyscale().raw().toBuffer({ resolveWithObject: true });
  const m = new Uint8Array(info.width * info.height);
  for (let i = 0; i < m.length; i += 1) m[i] = data[i * info.channels]! > 127 ? 1 : 0;
  return m;
}

/* ── 4. La medición ───────────────────────────────────────────────────────── */
async function guiaEnFoto(foto: ImagenRgba, c4: Caja4) {
  const mw = (c4[2] - c4[0]) * 0.1,
    mh = (c4[3] - c4[1]) * 0.1;
  const X0 = Math.max(0, Math.floor(c4[0] - mw)),
    Y0 = Math.max(0, Math.floor(c4[1] - mh));
  const X1 = Math.min(foto.width, Math.ceil(c4[2] + mw)),
    Y1 = Math.min(foto.height, Math.ceil(c4[3] + mh));
  const w = Math.max(1, X1 - X0),
    h = Math.max(1, Y1 - Y0);
  const rec = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1)
    rec.set(
      foto.data.subarray(((Y0 + y) * foto.width + X0) * 4, ((Y0 + y) * foto.width + X0 + w) * 4),
      y * w * 4,
    );
  const g = await mascaraGuia({ data: rec, width: w, height: h }, seg!, {
    x: c4[0] - X0,
    y: c4[1] - Y0,
    ancho: c4[2] - c4[0],
    alto: c4[3] - c4[1],
  });
  const m = new Uint8Array(foto.width * foto.height);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) if (g.mascara[y * w + x]) m[(Y0 + y) * foto.width + X0 + x] = 1;
  return { m, g, region: [X0, Y0, X1, Y1] as Caja4 };
}
const iouM = (a: Uint8Array, b: Uint8Array) => {
  let i = 0,
    u = 0;
  for (let k = 0; k < a.length; k += 1) {
    if (a[k] && b[k]) i += 1;
    if (a[k] || b[k]) u += 1;
  }
  return u ? i / u : null;
};
function huecosEn(m: Uint8Array, W: number, r: Caja4) {
  const w = r[2] - r[0],
    h = r[3] - r[1],
    s = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) s[y * w + x] = m[(r[1] + y) * W + r[0] + x]!;
  return contarContraformas(s, w, h);
}

type Medida = {
  id: string;
  familia: string;
  hayLogoRef: boolean;
  hayLogo: boolean;
  pipelineVsVerdad: number | null;
  iaVsVerdad: number | null;
  iaCajaRefVsVerdad: number | null;
  iaVsPipeline: number | null;
  huecos: { verdad: number | null; ia: number | null; pipeline: number | null };
  score: number | null;
  msEnc: number | null;
  msDec: number | null;
  rssMb: number;
  mismoPipeline: boolean;
  motivo: string | null;
};
async function medir(c: Caso): Promise<Medida> {
  const foto = await aRgba(join(RAIZ, c.foto));
  const x = await una(foto);
  const W = foto.width,
    H = foto.height;
  const ref = c.mascara ? await leerMascara(join(RAIZ, c.mascara)) : null;
  const pm = x.hayLogo ? mascaraEnFoto(x, W, H) : null;
  const o: Medida = {
    id: c.id,
    familia: c.categoria === "sintetico" ? `sintetico/${c.tipo}` : c.categoria,
    hayLogoRef: c.ref.hayLogo,
    hayLogo: x.hayLogo,
    pipelineVsVerdad: ref ? (pm ? iouM(ref, pm) : x.hayLogo ? null : 0) : null,
    iaVsVerdad: null,
    iaCajaRefVsVerdad: null,
    iaVsPipeline: null,
    huecos: { verdad: null, ia: null, pipeline: null },
    score: null,
    msEnc: null,
    msDec: null,
    rssMb: 0,
    mismoPipeline: true,
    motivo: x.hayLogo
      ? pm
        ? null
        : "máscara del pipeline no se lleva a la foto (deformó o sin contorno)"
      : "el pipeline no encontró logo",
  };
  if (x.hayLogo && x.caja) {
    const ia = await guiaEnFoto(foto, x.caja);
    o.score = ia.g.score;
    o.msEnc = Math.round(ia.g.ms.codificar);
    o.msDec = Math.round(ia.g.ms.decodificar);
    if (ref) o.iaVsVerdad = iouM(ref, ia.m);
    if (pm) o.iaVsPipeline = iouM(pm, ia.m);
    o.huecos = {
      verdad: ref ? huecosEn(ref, W, ia.region) : null,
      ia: huecosEn(ia.m, W, ia.region),
      pipeline: pm ? huecosEn(pm, W, ia.region) : null,
    };
  }
  if (ref && c.ref.caja) o.iaCajaRefVsVerdad = iouM(ref, (await guiaEnFoto(foto, c.ref.caja)).m);
  o.mismoPipeline = (await una(foto)).huella === x.huella;
  o.rssMb = Math.round(process.memoryUsage().rss / 2 ** 20);
  return o;
}

/** Muestra fija: cuotas por familia en el orden del banco, sin `val-`/`var-`. */
const CUOTAS: Record<string, number> = {
  "bordado-tela-oscura|prenda-bordada": 14,
  "baja-resolucion|pantalla": 5,
  "baja-resolucion|papel": 5,
  "baja-resolucion|prenda-estampada": 5,
  "digital-a-sangre|pantalla": 6,
  "sintetico|tarjeta": 8,
  "sintetico|papel": 8,
  "sintetico|prenda-bordada": 6,
  "sintetico|prenda-estampada": 4,
  "sintetico|letrero": 3,
  "sintetico|pantalla": 4,
  "varios|varias-marcas": 6,
  "sin-logo|sin-logo": 6,
};
function seleccion(casos: Caso[]): Caso[] {
  if (BANCO === "validacion") return casos.filter((c) => c.id.startsWith("val-"));
  if (BANCO === "uno")
    return casos.filter((c) => c.categoria === "sintetico" && c.tipo === "tarjeta").slice(0, 1);
  const usados: Record<string, number> = {};
  return casos.filter((c) => {
    if (c.id.startsWith("val-") || c.id.startsWith("var-")) return false;
    const k = `${c.categoria}|${c.tipo}`;
    usados[k] = (usados[k] ?? 0) + 1;
    return usados[k]! <= (CUOTAS[k] ?? 0);
  });
}

function resumen(ms: Medida[]) {
  const med = (v: (number | null)[]) => {
    const s = v.filter((x): x is number => x !== null).sort((a, b) => a - b);
    return s.length ? s[Math.floor(s.length / 2)]!.toFixed(2) : "-";
  };
  const grupos = new Map<string, Medida[]>();
  for (const m of ms) grupos.set(m.familia, [...(grupos.get(m.familia) ?? []), m]);
  const fila = (k: string, g: Medida[]) => {
    const pv = g.filter((m) => m.pipelineVsVerdad !== null && m.iaVsVerdad !== null);
    const gana = pv.filter((m) => m.iaVsVerdad! > m.pipelineVsVerdad! + 0.02).length;
    const pierde = pv.filter((m) => m.iaVsVerdad! < m.pipelineVsVerdad! - 0.02).length;
    const sum = (f: (m: Medida) => number | null) =>
      g.reduce(
        (a, m) => a + (m.huecos.verdad !== null && m.huecos.ia !== null ? (f(m) ?? 0) : 0),
        0,
      );
    return `| ${k} | ${g.length} | ${med(g.map((m) => m.pipelineVsVerdad))} | ${med(g.map((m) => m.iaVsVerdad))} | ${med(g.map((m) => m.iaCajaRefVsVerdad))} | ${gana}/${pierde} de ${pv.length} | ${med(g.map((m) => m.iaVsPipeline))} | ${sum((m) => m.huecos.verdad)}/${sum((m) => m.huecos.ia)}/${sum((m) => m.huecos.pipeline)} | ${med(g.map((m) => (m.msEnc === null ? null : m.msEnc + m.msDec!)))} |`;
  };
  const l = [
    "| familia | n | IoU pipeline | IoU IA (caja pipeline) | IoU IA (caja ref) | IA gana/pierde ±0.02 | IoU IA↔pipeline | huecos verdad/IA/pipeline | ms enc+dec (med) |",
    "|---|---|---|---|---|---|---|---|---|",
    ...[...grupos.entries()].sort().map(([k, g]) => fila(k, g)),
    fila("**total**", ms),
  ];
  return l.join("\n");
}

if (seg) {
  const banco = JSON.parse(readFileSync(join(LAB, "banco.json"), "utf8")) as { casos: Caso[] };
  const casos = seleccion(banco.casos.filter((c) => BANCO || c.categoria === "sintetico")).filter(
    (c) => existsSync(join(RAIZ, c.foto)),
  );
  const lista = BANCO ? casos : casos.slice(0, 1);
  if (!lista.length)
    console.log(`AVISO  sin fotos del banco en ${RAIZ} (viven fuera de git): usa SEG_RAIZ.`);
  console.log(`\nMidiendo ${lista.length} casos (${BANCO || "uno"})`);
  const medidas: Medida[] = [];
  if (SALIDA) writeFileSync(SALIDA, "");
  for (const c of lista) {
    const m = await medir(c);
    medidas.push(m);
    if (SALIDA) appendFileSync(SALIDA, `${JSON.stringify(m)}\n`);
    const f = (v: number | null) => (v === null ? "  -  " : v.toFixed(3));
    console.log(
      `  ${c.id.padEnd(30)} pip ${f(m.pipelineVsVerdad)} ia ${f(m.iaVsVerdad)} iaRef ${f(m.iaCajaRefVsVerdad)} ia↔pip ${f(m.iaVsPipeline)} huecos ${m.huecos.verdad ?? "-"}/${m.huecos.ia ?? "-"}/${m.huecos.pipeline ?? "-"} ${m.msEnc ?? "-"}+${m.msDec ?? "-"} ms ${m.rssMb} MB${m.motivo ? ` (${m.motivo})` : ""}`,
    );
  }
  if (medidas.length) {
    console.log(
      `\n${resumen(medidas)}\n\ncarga ${Math.round(cargaMs)} ms · RSS pico ${Math.max(...medidas.map((m) => m.rssMb))} MB`,
    );
    ok(
      medidas.every((m) => m.mismoPipeline),
      "medir con el segmentador no cambia el resultado del pipeline (sha256 igual)",
    );
    ok(
      medidas.every((m) => m.msEnc === null || m.score !== null),
      "cada caso con caja trae máscara IA con score",
    );
  }
}

console.log(fallos ? `\n${fallos} regla(s) en falla` : "\nTodas las reglas en verde");
process.exit(fallos ? 1 : 0);
