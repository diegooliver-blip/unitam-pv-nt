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
import { type Resultado, calcular, resumenMd } from "./metricas";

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
  /* Todas las cajas que guían (para el recall en varios logos); sin red, la única. */
  const guias = loc.deteccion.detector === "red" ? loc.deteccion.cajas.filter((d) => d.score >= SCORE_PARA_GUIAR) : [];
  const cajas: Caja4[] = !hayLogo ? [] : guias.length ? guias.map((d) => [d.caja.x, d.caja.y, d.caja.x + d.caja.ancho, d.caja.y + d.caja.alto] as Caja4) : [caja!];
  const nColores = r.compilado?.resultado?.capas.length ?? null;
  const huella = createHash("sha256")
    .update(JSON.stringify({ caja, estado: r.estado, svg: r.svg, hayLogo, nLogos }))
    .digest("hex");
  return { loc, r, caja, cajas, hayLogo, nLogos, nColores, huella };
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
      ...base, hayLogo: x.hayLogo, nLogos: x.nLogos, caja: x.caja, cajas: x.cajas,
      /* crudo y viejo (envolvente); el resumen recalcula con metricas.ts */
      iouCaja: c.ref.caja ? (x.hayLogo && x.caja ? iouCaja(x.caja, c.ref.caja) : 0) : null,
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

/** Junta los shards y resume con las definiciones de metricas.ts. */
function leerFilas(etiqueta: string): Resultado[] {
  const filas: Resultado[] = [];
  const vistos = new Set<string>();
  for (const a of readdirSync(RESULTADOS).filter((n) => n.startsWith(`${etiqueta}.shard-`) && n.endsWith(".jsonl")))
    for (const l of readFileSync(join(RESULTADOS, a), "utf8").split("\n").filter(Boolean)) {
      const r = JSON.parse(l) as Resultado;
      if (!vistos.has(r.id)) { vistos.add(r.id); filas.push(r); }
    }
  return filas;
}
function resumir() {
  const banco = JSON.parse(readFileSync(join(AQUI, "banco.json"), "utf8")) as { casos: CasoDelBanco[] };
  const casos = banco.casos.filter((c) => !SPLIT || c.split === SPLIT);
  const filas = leerFilas(ETIQUETA).filter((r) => casos.some((c) => c.id === r.id));
  const m = calcular(filas, casos);
  const md = resumenMd(ETIQUETA, m, casos.length);
  writeFileSync(join(RESULTADOS, `${ETIQUETA}.json`), `${JSON.stringify({ etiqueta: ETIQUETA, medidos: filas.length, total: casos.length, metricas: m, casos: filas }, null, 1)}\n`);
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
