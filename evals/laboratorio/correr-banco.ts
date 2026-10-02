/* LABORATORIO · corre el pipeline ACTUAL sobre el banco y lo juzga contra metas.ts.
 *
 *   npx tsx evals/laboratorio/correr-banco.ts --etiqueta base-main --shard 0/8 [--split calibracion]
 *   npx tsx evals/laboratorio/correr-banco.ts --etiqueta base-main --resumir
 *
 * El mismo camino Node que el arnés `evals/datos/reglas-vector-entrenamiento.ts`:
 * detector ONNX (si está el modelo) → `localizarYPreAnalizar` →
 * `prepararDesdeLaLocalizacion` (el pipeline entero, con vector). Cada caso se
 * corre DOS veces (`--repeticiones`) y se compara el sha256 del resultado.
 * Cada shard escribe una línea JSON por caso en
 * `resultados/<etiqueta>.shard-i-de-n.jsonl` (así una corrida cortada deja lo
 * que alcanzó); `--resumir` junta los shards en `resultados/<etiqueta>.json` y
 * `resultados/<etiqueta>.md`. Los casos ya medidos en el jsonl se saltan. */

import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararDesdeLaLocalizacion } from "@/lib/vector/pipeline-logotipo";
import {
  CONTRATO_DEL_DETECTOR,
  SCORE_PARA_GUIAR,
  detectarLogotipos,
  type Ejecutor,
  type SalidaCruda,
} from "@/lib/vector/detector-logotipo";
import type { ImagenRgba } from "@/lib/vector/pre-analisis";
import { type CasoDelBanco, type Caja4, iouCaja, leerMascara } from "./comun";
import * as M from "./metas";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RESULTADOS = join(AQUI, "resultados");
const MODELO = join(AQUI, "..", "..", "public", "modelos", "detector-logotipo.onnx");
mkdirSync(RESULTADOS, { recursive: true });

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i < 0 ? null : (process.argv[i + 1] ?? "");
};
const ETIQUETA = arg("etiqueta") ?? "sin-etiqueta";
const [SHARD, DE] = (arg("shard") ?? "0/1").split("/").map(Number) as [number, number];
const SPLIT = arg("split");
const REPS = Number(arg("repeticiones") ?? 2);
const SOLO = arg("solo");

type Resultado = {
  id: string; split: string; categoria: string; tipo: string;
  hayLogoRef: boolean; nLogosRef: number; nColoresRef: number | null;
  hayLogo: boolean; nLogos: number; caja: Caja4 | null;
  iouCaja: number | null; iouMascara: number | null; motivoSinIouMascara: string | null;
  nColores: number | null; estado: string; detector: string;
  ms: number; sha256: string[]; determinista: boolean; fallo: string | null;
};

async function aRgba(ruta: string): Promise<ImagenRgba> {
  const { data, info } = await sharp(ruta).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}

let ejecutar: Ejecutor | null = null;
async function cargarModelo() {
  if (!existsSync(MODELO)) return console.log(`  AVISO  sin modelo en ${MODELO}: sólo el localizador clásico.`);
  const ort = await import("onnxruntime-node");
  const sesion = await ort.InferenceSession.create(MODELO);
  const nombre = CONTRATO_DEL_DETECTOR.entrada ?? sesion.inputNames[0]!;
  ejecutar = async (entrada, forma) =>
    (await sesion.run({ [nombre]: new ort.Tensor("float32", entrada, forma as number[]) })) as unknown as SalidaCruda;
}

/** Una corrida del pipeline sobre la foto. */
async function una(foto: ImagenRgba) {
  const dets = ejecutar ? await detectarLogotipos(foto, ejecutar) : null;
  const loc = localizarYPreAnalizar(foto, dets, dets ? null : "sin-modelo");
  const r = prepararDesdeLaLocalizacion(loc);
  const p = loc.preAnalisis;
  const c = p.diagnostico.logo.caja;
  const caja: Caja4 | null = c ? [c.x, c.y, c.x + c.ancho, c.y + c.alto] : null;
  const noEncontrado = p.problemas.some((x) => x.id === "logo-no-encontrado");
  const hayLogo = caja !== null && !noEncontrado;
  /* nLogos: con la red, sus cajas que guían (score ≥ SCORE_PARA_GUIAR); sin
   * red, el pipeline sólo sabe de uno. Así lo dice el resultado. */
  const nLogos = !hayLogo ? 0 : loc.deteccion.detector === "red" ? Math.max(1, loc.deteccion.cajas.filter((d) => d.score >= SCORE_PARA_GUIAR).length) : 1;
  const nColores = r.compilado?.resultado?.capas.length ?? null;
  const huella = createHash("sha256")
    .update(JSON.stringify({ caja, estado: r.estado, svg: r.svg, hayLogo, nLogos }))
    .digest("hex");
  return { loc, r, caja, hayLogo, nLogos, nColores, huella };
}

/** La máscara del vector llevada a la foto. Sólo se puede cuando el
 *  pre-análisis no enderezó ni corrigió perspectiva (recorte = escala +
 *  desplazamiento); si no, se declara por qué no se midió. */
function mascaraEnFoto(x: Awaited<ReturnType<typeof una>>, W: number, H: number): { m: Uint8Array | null; motivo: string | null } {
  const p = x.loc.preAnalisis;
  const ac = x.r.alContorno;
  if (!ac) return { m: null, motivo: "sin contorno" };
  if (p.hecho.some((h) => /enderez|perspect|homograf|rectific/i.test(h.que + h.id)))
    return { m: null, motivo: "el pre-análisis deformó la foto: no se lleva la máscara de regreso" };
  let sx = 1, sy = 1, dx = 0, dy = 0;
  if (p.aplicado) {
    const a = p.diagnostico.logo.caja, b = p.cajaEnSalida;
    if (!a || !b) return { m: null, motivo: "sin caja de enlace" };
    sx = a.ancho / b.ancho; sy = a.alto / b.alto; dx = a.x - b.x * sx; dy = a.y - b.y * sy;
  }
  const m = new Uint8Array(W * H);
  const img = ac.imagen;
  const offX = ac.cajaEnEntrada.x - ac.cajaEnSalida.x, offY = ac.cajaEnEntrada.y - ac.cajaEnSalida.y;
  for (let j = 0; j < img.height; j += 1)
    for (let i = 0; i < img.width; i += 1) {
      if (img.data[(j * img.width + i) * 4 + 3]! < 128) continue;
      const u = i + offX, v = j + offY;
      const X0 = Math.floor(u * sx + dx), Y0 = Math.floor(v * sy + dy);
      const X1 = Math.max(X0 + 1, Math.floor((u + 1) * sx + dx)), Y1 = Math.max(Y0 + 1, Math.floor((v + 1) * sy + dy));
      for (let Y = Math.max(0, Y0); Y < Math.min(H, Y1); Y += 1)
        for (let X = Math.max(0, X0); X < Math.min(W, X1); X += 1) m[Y * W + X] = 1;
    }
  return { m, motivo: null };
}

async function correrCaso(c: CasoDelBanco): Promise<Resultado> {
  const base = {
    id: c.id, split: c.split, categoria: c.categoria, tipo: c.tipo,
    hayLogoRef: c.ref.hayLogo, nLogosRef: c.ref.nLogos, nColoresRef: c.ref.nColores,
  };
  try {
    const foto = await aRgba(join(AQUI, c.foto));
    const t0 = performance.now();
    const x = await una(foto);
    const ms = performance.now() - t0;
    const shas = [x.huella];
    for (let k = 1; k < REPS; k += 1) shas.push((await una(foto)).huella);
    let iouMascara: number | null = null, motivo: string | null = c.mascara ? null : "sin máscara de referencia";
    if (c.mascara) {
      const ref = await leerMascara(join(AQUI, c.mascara));
      const pm = x.hayLogo ? mascaraEnFoto(x, ref.w, ref.h) : { m: new Uint8Array(ref.w * ref.h), motivo: null };
      if (pm.m) {
        let i = 0, u = 0;
        for (let k = 0; k < ref.m.length; k += 1) {
          if (ref.m[k] && pm.m[k]) i += 1;
          if (ref.m[k] || pm.m[k]) u += 1;
        }
        iouMascara = u ? i / u : 0;
      } else motivo = pm.motivo;
    }
    return {
      ...base, hayLogo: x.hayLogo, nLogos: x.nLogos, caja: x.caja,
      iouCaja: c.ref.caja ? (x.caja ? iouCaja(x.caja, c.ref.caja) : 0) : null,
      iouMascara, motivoSinIouMascara: motivo, nColores: x.nColores, estado: x.r.estado,
      detector: `${x.loc.deteccion.detector}/${x.loc.deteccion.score?.toFixed(2) ?? "-"}`,
      ms: Math.round(ms), sha256: shas, determinista: shas.every((s) => s === shas[0]), fallo: null,
    };
  } catch (e) {
    return {
      ...base, hayLogo: false, nLogos: 0, caja: null, iouCaja: null, iouMascara: null, motivoSinIouMascara: "falló",
      nColores: null, estado: "fallo", detector: "-", ms: 0, sha256: [], determinista: false,
      fallo: String((e as Error)?.stack ?? e).slice(0, 400),
    };
  }
}

const pct = (a: number, b: number) => (b ? a / b : NaN);
const f = (x: number) => (Number.isNaN(x) ? "—" : `${(x * 100).toFixed(1)} %`);

function resumir() {
  const filas: Resultado[] = [];
  const vistos = new Set<string>();
  for (const a of readdirSync(RESULTADOS).filter((n) => n.startsWith(`${ETIQUETA}.shard-`) && n.endsWith(".jsonl")))
    for (const l of readFileSync(join(RESULTADOS, a), "utf8").split("\n").filter(Boolean)) {
      const r = JSON.parse(l) as Resultado;
      if (!vistos.has(r.id)) { vistos.add(r.id); filas.push(r); }
    }
  const banco = JSON.parse(readFileSync(join(AQUI, "banco.json"), "utf8")) as { casos: CasoDelBanco[] };
  const total = banco.casos.filter((c) => !SPLIT || c.split === SPLIT).length;
  const ok = filas.filter((r) => !r.fallo);
  const sinLogo = ok.filter((r) => !r.hayLogoRef);
  const conCaja = ok.filter((r) => r.iouCaja !== null);
  const conMasc = ok.filter((r) => r.iouMascara !== null);
  const conCol = ok.filter((r) => r.nColoresRef !== null);
  const tiempos = ok.map((r) => r.ms).sort((a, b) => a - b);
  const p95 = tiempos.length ? tiempos[Math.min(tiempos.length - 1, Math.floor(tiempos.length * 0.95))]! : NaN;
  const med = tiempos.length ? tiempos[tiempos.length >> 1]! : NaN;
  const m = {
    hayLogo: pct(ok.filter((r) => r.hayLogo === r.hayLogoRef).length, ok.length),
    inventadosEnSinLogo: sinLogo.filter((r) => r.hayLogo).length,
    iouCaja: pct(conCaja.filter((r) => r.iouCaja! >= M.IOU_CAJA_ACIERTO).length, conCaja.length),
    iouMascara: pct(conMasc.filter((r) => r.iouMascara! >= M.IOU_MASCARA_ACIERTO).length, conMasc.length),
    nColores: pct(conCol.filter((r) => r.nColores === r.nColoresRef).length, conCol.length),
    determinismo: pct(ok.filter((r) => r.determinista).length, ok.length),
    p95Ms: p95, medianaMs: med,
  };
  const metas = [
    ["hayLogo correcto", f(m.hayLogo), `≥ ${M.META_HAY_LOGO * 100} %`, m.hayLogo >= M.META_HAY_LOGO],
    ["inventados en sin-logo", `${m.inventadosEnSinLogo} de ${sinLogo.length}`, `${M.META_INVENTADOS_EN_SIN_LOGO}`, m.inventadosEnSinLogo <= M.META_INVENTADOS_EN_SIN_LOGO],
    [`IoU caja ≥ ${M.IOU_CAJA_ACIERTO}`, `${f(m.iouCaja)} (n=${conCaja.length})`, `≥ ${M.META_IOU_CAJA * 100} %`, m.iouCaja >= M.META_IOU_CAJA],
    [`IoU máscara ≥ ${M.IOU_MASCARA_ACIERTO}`, `${f(m.iouMascara)} (n=${conMasc.length})`, `≥ ${M.META_IOU_MASCARA * 100} %`, m.iouMascara >= M.META_IOU_MASCARA],
    ["nColores correcto", `${f(m.nColores)} (n=${conCol.length})`, `≥ ${M.META_N_COLORES * 100} %`, m.nColores >= M.META_N_COLORES],
    ["determinismo", f(m.determinismo), "100 %", m.determinismo >= M.META_DETERMINISMO],
    ["p95 por caso", `${(p95 / 1000).toFixed(1)} s (mediana ${(med / 1000).toFixed(1)} s)`, `≤ ${M.META_P95_MS / 1000} s`, p95 <= M.META_P95_MS],
    ["texto", "HUECO DECLARADO: sin OCR en el repo", "—", null],
  ] as const;
  const porCat = [...new Set(ok.map((r) => r.categoria))].map((c) => {
    const g = ok.filter((r) => r.categoria === c);
    const gc = g.filter((r) => r.iouCaja !== null);
    return `| ${c} | ${g.length} | ${f(pct(g.filter((r) => r.hayLogo === r.hayLogoRef).length, g.length))} | ${f(pct(gc.filter((r) => r.iouCaja! >= M.IOU_CAJA_ACIERTO).length, gc.length))} |`;
  });
  const md = [
    `# Laboratorio · ${ETIQUETA}`, "",
    `Casos medidos: ${filas.length} de ${total}${filas.length < total ? " (CORRIDA PARCIAL)" : ""}; fallos del pipeline: ${filas.length - ok.length}.`, "",
    "| métrica | medido | meta | cumple |", "|---|---|---|---|",
    ...metas.map(([a, b, c, d]) => `| ${a} | ${b} | ${c} | ${d === null ? "—" : d ? "sí" : "NO"} |`), "",
    "| categoría | n | hayLogo | IoU caja ≥ 0.85 |", "|---|---|---|---|", ...porCat, "",
    `Máscara sin medir (motivo): ${Object.entries(ok.filter((r) => r.iouMascara === null && r.motivoSinIouMascara).reduce<Record<string, number>>((a, r) => ((a[r.motivoSinIouMascara!] = (a[r.motivoSinIouMascara!] ?? 0) + 1), a), {})).map(([k, v]) => `${k}: ${v}`).join("; ")}`,
  ].join("\n");
  writeFileSync(join(RESULTADOS, `${ETIQUETA}.json`), `${JSON.stringify({ etiqueta: ETIQUETA, medidos: filas.length, total, metricas: m, casos: filas }, null, 1)}\n`);
  writeFileSync(join(RESULTADOS, `${ETIQUETA}.md`), `${md}\n`);
  console.log(md);
}

if (process.argv.includes("--resumir")) resumir();
else {
  await cargarModelo();
  const banco = JSON.parse(readFileSync(join(AQUI, "banco.json"), "utf8")) as { casos: CasoDelBanco[] };
  const mios = banco.casos
    .filter((c) => !SPLIT || c.split === SPLIT)
    .filter((c) => !SOLO || c.id.includes(SOLO))
    .filter((_, i) => i % DE === SHARD);
  const salida = join(RESULTADOS, `${ETIQUETA}.shard-${SHARD}-de-${DE}.jsonl`);
  const hechos = new Set(existsSync(salida) ? readFileSync(salida, "utf8").split("\n").filter(Boolean).map((l) => (JSON.parse(l) as Resultado).id) : []);
  console.log(`shard ${SHARD}/${DE}: ${mios.length} casos (${hechos.size} ya medidos)`);
  for (const c of mios) {
    if (hechos.has(c.id)) continue;
    const r = await correrCaso(c);
    appendFileSync(salida, `${JSON.stringify(r)}\n`);
    console.log(`${c.id.padEnd(34)} hay ${r.hayLogo ? "sí" : "no"}/${r.hayLogoRef ? "sí" : "no"} IoU ${r.iouCaja?.toFixed(2) ?? "-"} masc ${r.iouMascara?.toFixed(2) ?? "-"} col ${r.nColores ?? "-"}/${r.nColoresRef ?? "-"} ${r.ms} ms ${r.determinista ? "" : "NO-DET"} ${r.fallo ? `FALLO ${r.fallo.slice(0, 80)}` : ""}`);
  }
}
