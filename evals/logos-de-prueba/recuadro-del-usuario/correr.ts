/* LABORATORIO I12 · COPIA de evals/laboratorio/correr-banco.ts con tres cambios: lee
 * `banco-recuadro.json` (junto a este archivo), y con `--entrada-recortada` no
 * corre el detector y pasa `{ entradaRecortada: true }` a `localizarYPreAnalizar`.
 * Vive aquí porque evals/laboratorio/ no es de este dominio (petición al
 * orquestador: llevar `--banco` y `--entrada-recortada` a correr-banco.ts y borrar esta copia).
 *
 *   npx tsx evals/logos-de-prueba/recuadro-del-usuario/correr.ts --etiqueta i12-con --entrada-recortada
 *
 * Lo que sigue es el encabezado original:
 * corre el pipeline ACTUAL sobre el banco y lo juzga contra metas.ts.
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
import { type CasoDelBanco, type Caja4, iouCaja, leerMascara } from "../../laboratorio/comun";
import { type Resultado, type VectorDelCaso, calcular, resumenMd } from "../../laboratorio/metricas";
import { medirVectorEntregado, type Rasterizador } from "@/lib/vector/medir-vector";
import { medirGeometria, type GeometriaDelVector } from "@/lib/compuerta-fidelidad";

const AQUI = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "laboratorio");
/* I14: `--banco <archivo junto a este>` (p. ej. banco-i14b.json); `--estricta` = cajaDelUsuario + guiaEstricta CON la red;
 * `--solo-padres` = sólo los casos sin `padre` (variante A); `--i14a` = recuadroCortaLaTinta sobre la máscara de la foto completa. */
const BANCO_JSON = join(dirname(fileURLToPath(import.meta.url)), process.argv.includes("--banco") ? process.argv[process.argv.indexOf("--banco") + 1]! : "banco-recuadro.json");
const ESTRICTA = process.argv.includes("--estricta");
const SOLO_PADRES = process.argv.includes("--solo-padres");
const I14A = process.argv.includes("--i14a");
const RECORTADA = process.argv.includes("--entrada-recortada");
/* I13 (B): corre el caso PADRE (foto completa) con el recuadro del recorte como `cajaDelUsuario`; el resultado lleva el id del recorte. */
const GUIADA = process.argv.includes("--caja-del-usuario") || ESTRICTA;
let CAJA_DEL_USUARIO: { x: number; y: number; ancho: number; alto: number } | null = null;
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
  /* Tiempos por etapa (I1): la red y la localización se miden aquí alrededor
   * de las llamadas; el resto sale de `r.etapas[].ms`, que emite el pipeline. */
  const t0 = performance.now();
  const dets = ejecutar && !RECORTADA && (!GUIADA || ESTRICTA) ? await detectarLogotipos(foto, ejecutar) : null;
  const t1 = performance.now();
  const loc = GUIADA && CAJA_DEL_USUARIO ? (ESTRICTA ? localizarYPreAnalizar(foto, dets, dets ? null : "sin-modelo", { cajaDelUsuario: CAJA_DEL_USUARIO, guiaEstricta: true }) : localizarYPreAnalizar(foto, null, "sin-modelo", { cajaDelUsuario: CAJA_DEL_USUARIO })) : RECORTADA ? localizarYPreAnalizar(foto, null, "sin-modelo", { entradaRecortada: true }) : localizarYPreAnalizar(foto, dets, dets ? null : "sin-modelo");
  const t2 = performance.now();
  const r = prepararDesdeLaLocalizacion(loc);
  const t3 = performance.now();
  const etapasMs: Record<string, number> = { detector: Math.round(t1 - t0), localizar: Math.round(t2 - t1), pipeline: Math.round(t3 - t2) };
  for (const e of r.etapas ?? []) etapasMs[e.id] = (etapasMs[e.id] ?? 0) + Math.round(e.ms);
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
  return { loc, r, caja, cajas, hayLogo, nLogos, nColores, huella, etapasMs };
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

const rasterizar: Rasterizador = async (svg, ancho, alto) => {
  const { data, info } = await sharp(Buffer.from(svg), { density: 300 })
    .resize(Math.max(1, Math.round(ancho)), Math.max(1, Math.round(alto)), { fit: "fill" })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
};

/** CONTRA LA VERDAD (la misma idea que evals/datos/reglas-vector-linea-base-baja.ts):
 *  la forma verdadera del caso (`c.verdad`, PNG a ×escala con su origen en la
 *  foto) recortada a la caja de la tinta del pipeline, ×AMPLIA, contra el SVG
 *  entregado rasterizado al mismo tamaño. Sólo si el pre-análisis no deformó
 *  la foto (escala + desplazamiento); si no, se declara por qué. */
const AMPLIA = 8;
async function contraLaVerdad(x: Awaited<ReturnType<typeof una>>, c: CasoDelBanco): Promise<{ g: GeometriaDelVector | null; motivo: string | null }> {
  const p = x.loc.preAnalisis, ac = x.r.alContorno;
  if (!c.verdad) return { g: null, motivo: "el caso no trae verdad" };
  if (!ac || !x.r.svg || !x.r.compilado?.resultado) return { g: null, motivo: "sin vector" };
  if (p.hecho.some((h) => /enderez|perspect|homograf|rectific/i.test(h.que + h.id)))
    return { g: null, motivo: "el pre-análisis deformó la foto" };
  let sx = 1, sy = 1, dx = 0, dy = 0;
  if (p.aplicado) {
    const a = p.diagnostico.logo.caja, b = p.cajaEnSalida;
    if (!a || !b) return { g: null, motivo: "sin caja de enlace" };
    sx = a.ancho / b.ancho; sy = a.alto / b.alto; dx = a.x - b.x * sx; dy = a.y - b.y * sy;
  }
  const t = ac.cajaEnEntrada;
  const X0 = t.x * sx + dx, Y0 = t.y * sy + dy;
  const Wv = Math.max(1, Math.round(t.ancho * sx * AMPLIA)), Hv = Math.max(1, Math.round(t.alto * sy * AMPLIA));
  if (Wv * Hv > 6e6) return { g: null, motivo: "tinta demasiado grande para ×8" };
  const ruta = join(AQUI, c.verdad.png);
  const meta = await sharp(ruta).metadata();
  const k = AMPLIA / c.verdad.escala;
  const lw = Math.max(1, Math.round((meta.width ?? 1) * k)), lh = Math.max(1, Math.round((meta.height ?? 1) * k));
  const logo = await sharp(ruta).resize(lw, lh, { fit: "fill" }).ensureAlpha().png().toBuffer();
  const left = Math.round((c.verdad.x - X0) * AMPLIA), top = Math.round((c.verdad.y - Y0) * AMPLIA);
  const L = Math.min(0, left), T = Math.min(0, top);
  const CW = Math.max(Wv, left + lw) - L, CH = Math.max(Hv, top + lh) - T;
  const lienzo = await sharp({ create: { width: CW, height: CH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: logo, left: left - L, top: top - T }]).png().toBuffer();
  const { data, info } = await sharp(lienzo).extract({ left: -L, top: -T, width: Wv, height: Hv }).raw().toBuffer({ resolveWithObject: true });
  const verdad = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  const vec = await rasterizar(x.r.svg, Wv, Hv);
  return { g: medirGeometria(verdad, vec, x.r.compilado.trazo.paleta), motivo: null };
}

/** El vector QUE SE ENTREGA: la compuerta (contra el raster limpio) y, si el
 *  caso trae la forma verdadera, la geometría contra ella. */
async function medirVector(x: Awaited<ReturnType<typeof una>>, c: CasoDelBanco): Promise<VectorDelCaso | null> {
  if (!x.r.svg) return null;
  const v = await medirVectorEntregado(x.r, rasterizar);
  const { g, motivo } = c.ref.hayLogo ? await contraLaVerdad(x, c) : { g: null, motivo: "caso sin logo" };
  return {
    ofrecido: x.r.estado === "listo",
    veredicto: v?.veredicto ?? null,
    nodos: x.r.compilado?.resultado?.nodos ?? null,
    compuerta: v ? { iouSilueta: v.iouSilueta, orillaP95: v.orillaP95, orillaP95Max: v.orillaP95Max, huecos: v.huecos, huecosOriginal: v.huecosOriginal, huecosVector: v.huecosVector } : null,
    verdad: g ? { iouSilueta: g.iouSilueta, orillaMedia: g.orillaMedia, orillaP95: g.orillaP95, orillaP95Max: g.orillaP95Max, huecos: g.huecos, huecosOriginal: g.huecosOriginal, huecosVector: g.huecosVector } : null,
    motivoSinVerdad: motivo,
  };
}

/** Paleta de la VERDAD (I1): los colores opacos del PNG verdadero que cubren
 *  ≥ FRACCION_DE_COLOR_VERDADERO de la tinta (el antialias de las orillas no
 *  es un color del logotipo). Sólo casos con `verdad`. */
const FRACCION_DE_COLOR_VERDADERO = 0.02;
async function paletaDeLaVerdad(c: CasoDelBanco): Promise<string[] | null> {
  if (!c.verdad) return null;
  const { data } = await sharp(join(AQUI, c.verdad.png)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const cuenta = new Map<string, number>();
  let n = 0;
  for (let k = 0; k < data.length; k += 4) {
    if (data[k + 3]! < 250) continue;
    n += 1;
    const hex = `#${[data[k]!, data[k + 1]!, data[k + 2]!].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    cuenta.set(hex, (cuenta.get(hex) ?? 0) + 1);
  }
  return [...cuenta].filter(([, v]) => v >= n * FRACCION_DE_COLOR_VERDADERO).sort((a, b) => b[1] - a[1]).map(([h]) => h);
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
    const vector = await medirVector(x, c);
    return {
      etapasMs: x.etapasMs,
      motivosVolverATomar: x.r.motivosVolverATomar ?? [],
      volverATomar: x.r.volverATomar ?? [],
      problemas: x.loc.preAnalisis.problemas.map((p) => p.id),
      paleta: x.r.compilado?.resultado?.capas.map((k) => k.hex) ?? null,
      paletaVerdad: await paletaDeLaVerdad(c),
      ...base, vector, hayLogo: x.hayLogo, nLogos: x.nLogos, caja: x.caja, cajas: x.cajas,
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
  const banco = JSON.parse(readFileSync(BANCO_JSON, "utf8")) as { casos: CasoDelBanco[] };
  const casos = banco.casos.filter((c) => !SPLIT || c.split === SPLIT);
  const filas = leerFilas(ETIQUETA).filter((r) => casos.some((c) => c.id === r.id));
  const m = calcular(filas, casos);
  const md = resumenMd(ETIQUETA, m, casos.length);
  writeFileSync(join(RESULTADOS, `${ETIQUETA}.json`), `${JSON.stringify({ etiqueta: ETIQUETA, medidos: filas.length, total: casos.length, metricas: m, casos: filas }, null, 1)}\n`);
  writeFileSync(join(RESULTADOS, `${ETIQUETA}.md`), `${md}\n`);
  console.log(md);
}

if (process.argv.includes("--resumir")) resumir();
else if (I14A) {
  await cargarModelo();
  const { recuadroCortaLaTinta } = await import("@/lib/vector/recuadro-corta-tinta");
  type Rec = CasoDelBanco & { padre?: string; recuadro?: Caja4; cortaLaTinta?: boolean };
  const banco = JSON.parse(readFileSync(BANCO_JSON, "utf8")) as { casos: Rec[] };
  const porId = new Map(banco.casos.map((c) => [c.id, c]));
  const mascaras = new Map<string, { m: Uint8Array | null; W: number; H: number }>();
  const salida = join(RESULTADOS, `${ETIQUETA}.jsonl`);
  for (const c of banco.casos.filter((k) => k.padre && k.recuadro)) {
    const p = porId.get(c.padre!)!;
    if (!mascaras.has(p.id)) {
      const foto = await aRgba(join(AQUI, p.foto));
      const x = await una(foto);
      mascaras.set(p.id, { m: x.hayLogo ? mascaraEnFoto(x, foto.width, foto.height).m : null, W: foto.width, H: foto.height });
    }
    const { m, W, H } = mascaras.get(p.id)!;
    const [a, b, x1, y1] = c.recuadro!;
    const rq = { x: a, y: b, ancho: x1 - a, alto: y1 - b };
    const v = m ? recuadroCortaLaTinta({ data: m, ancho: W, alto: H }, rq) : null;
    const t = p.ref.caja!;
    const dentro = (q: { x: number; y: number; ancho: number; alto: number }) => {
      const ix = Math.max(0, Math.min(q.x + q.ancho, t[2]) - Math.max(q.x, t[0])), iy = Math.max(0, Math.min(q.y + q.alto, t[3]) - Math.max(q.y, t[1]));
      return (ix * iy) / ((t[2] - t[0]) * (t[3] - t[1]));
    };
    const fila = { id: c.id, cortaVerdad: !!c.cortaLaTinta, sinMascara: !m, corta: v?.corta ?? false, orillas: v?.orillas ?? [], cubreAntes: dentro(rq), cubreDespues: v ? dentro(v.recuadroAmpliado) : null };
    appendFileSync(salida, `${JSON.stringify(fila)}\n`);
    console.log(JSON.stringify(fila));
  }
}
else {
  await cargarModelo();
  type Rec = CasoDelBanco & { padre?: string; recuadro?: Caja4; deRecuadro?: string };
  const banco = JSON.parse(readFileSync(BANCO_JSON, "utf8")) as { casos: Rec[] };
  const porId = new Map(banco.casos.map((c) => [c.id, c]));
  const mios = (GUIADA ? banco.casos.filter((c) => c.padre && c.recuadro).map((c) => ({ ...porId.get(c.padre!)!, id: c.id, recuadro: c.recuadro })) : banco.casos)
    .filter((c) => !SPLIT || c.split === SPLIT)
    .filter((c) => !SOLO_PADRES || !c.padre)
    /* `--ids <archivo>`: sólo esos ids (I14b: los que la regla estricta no resuelve copiando la caja de hoy). */
    .filter((c) => !arg("ids") || readFileSync(arg("ids")!, "utf8").split(/\r?\n/).includes(c.id))
    .filter((c) => !SOLO || c.id.includes(SOLO))
    .filter((_, i) => i % DE === SHARD);
  const salida = join(RESULTADOS, `${ETIQUETA}.shard-${SHARD}-de-${DE}.jsonl`);
  const hechos = new Set(existsSync(salida) ? readFileSync(salida, "utf8").split("\n").filter(Boolean).map((l) => (JSON.parse(l) as Resultado).id) : []);
  console.log(`shard ${SHARD}/${DE}: ${mios.length} casos (${hechos.size} ya medidos)`);
  for (const c of mios) {
    if (hechos.has(c.id)) continue;
    if (GUIADA) { const [a, b, x1, y1] = c.recuadro!; CAJA_DEL_USUARIO = { x: a, y: b, ancho: x1 - a, alto: y1 - b }; }
    const r = await correrCaso(c);
    appendFileSync(salida, `${JSON.stringify(r)}\n`);
    console.log(`${c.id.padEnd(34)} hay ${r.hayLogo ? "sí" : "no"}/${r.hayLogoRef ? "sí" : "no"} IoU ${r.iouCaja?.toFixed(2) ?? "-"} masc ${r.iouMascara?.toFixed(2) ?? "-"} col ${r.nColores ?? "-"}/${r.nColoresRef ?? "-"} ${r.ms} ms ${r.vector ? `vec ${r.vector.veredicto}/${r.vector.nodos}n${r.vector.verdad ? ` verdad sil ${r.vector.verdad.iouSilueta?.toFixed(2)} p95 ${r.vector.verdad.orillaP95?.toFixed(1)}/${r.vector.verdad.orillaP95Max.toFixed(1)} h ${r.vector.verdad.huecosVector}/${r.vector.verdad.huecosOriginal}` : ""} ` : ""}${r.determinista ? "" : "NO-DET"} ${r.fallo ? `FALLO ${r.fallo.slice(0, 80)}` : ""}`);
  }
}
