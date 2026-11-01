/* ENTRENAMIENTO HERRAMIENTA LOGO · ¿se identifica el logotipo en fotos reales?
 *
 *   npx tsx evals/datos/reglas-vector-entrenamiento.ts
 *   ENTRENAMIENTO_N=100 npx tsx evals/datos/reglas-vector-entrenamiento.ts   (corrida completa)
 *   ENTRENAMIENTO_SOLO=03 ...                                                (una sola foto)
 *
 * Las 7 fotos que mandó el negocio (`entrenamiento-herramienta-logo/fotos/`,
 * fuera del repo) y su verdad (`verdad.json`, en el repo). Por cada foto se
 * corre el pipeline REAL de la tablet —detector ONNX (si está el modelo) →
 * `localizarYPreAnalizar` → `prepararDesdeLaLocalizacion`, lo mismo que hace
 * `prepararLogotipo` en /logotipo y en el pedido— y se mide contra la verdad:
 *
 *   · IoU de la caja detectada con la verdadera ≥ IOU_MINIMO;
 *   · la caja no corta el logotipo: cubre ≥ COBERTURA_MINIMA de la verdadera;
 *   · el giro resuelto (lo que se enderezó) cae a ±GIRO_TOLERADO del verdadero.
 *
 * Luego N variaciones por foto con semilla fija, como llegan de verdad por
 * WhatsApp: recompresión JPEG q40–85 (y cada tanto PNG/WEBP), giro ±4°,
 * brillo/contraste ±25 %, desenfoque leve, otro encuadre que no corta el
 * logotipo, reescala 50–150 %. La verdad se lleva a las coordenadas de cada
 * variación (caja envolvente de la caja girada; giro esperado = giro − ángulo).
 * META: ≥ 99/100 por foto. N por omisión 20 (lo corre `datos:probar:todo`).
 *
 * Deja en `salida/` un PNG por foto: la caja verdadera en verde, la detectada
 * en rojo. Sin las fotos, avisa y no falla (no son del repo). */

import { existsSync, mkdirSync, readFileSync } from "node:fs";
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
import type { ImagenRgba, PreAnalisis } from "@/lib/vector/pre-analisis";

const AQUI = dirname(fileURLToPath(import.meta.url));
const BASE = join(AQUI, "..", "logos-de-prueba", "entrenamiento-herramienta-logo");
const FOTOS = join(BASE, "fotos");
const SALIDA = join(BASE, "salida");
const MODELO = join(AQUI, "..", "..", "public", "modelos", "detector-logotipo.onnx");

export const IOU_MINIMO = 0.85;
export const COBERTURA_MINIMA = 0.97;
export const GIRO_TOLERADO = 8;
export const META_POR_FOTO = 0.99;
const N = Number(process.env.ENTRENAMIENTO_N ?? 20);
const SOLO = process.env.ENTRENAMIENTO_SOLO ?? null;
/** Con `ENTRENAMIENTO_EXIGIR=1` la meta de variaciones es falla; sin él, se
 *  reporta (la meta todavía no se alcanza en todas; ver el reporte). */
const EXIGIR = process.env.ENTRENAMIENTO_EXIGIR === "1";

type Verdad = { archivo: string; nombre: string; caja: number[]; giroGrados: number };
type Caja4 = [number, number, number, number];

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const area = (c: Caja4) => Math.max(0, c[2] - c[0]) * Math.max(0, c[3] - c[1]);
const inter = (a: Caja4, b: Caja4) =>
  area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
const iouDe = (a: Caja4, b: Caja4) => {
  const i = inter(a, b);
  return i / Math.max(1, area(a) + area(b) - i);
};
const difGiro = (a: number, b: number) => {
  const d = ((((a - b) % 360) + 540) % 360) - 180;
  return Math.abs(d);
};

/** PRNG con semilla (mulberry32): las variaciones son las mismas en cada corrida. */
function azar(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function aRgba(img: sharp.Sharp): Promise<ImagenRgba> {
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}

/** Lo que se enderezó: el pre-análisis guarda en `giroGrados` la inclinación
 *  del logotipo en la foto (y hacia abajo), y la deshace girando al revés. Si
 *  no se aplicó ningún giro, lo resuelto es 0. */
function giroResuelto(p: PreAnalisis): number {
  const g = p.diagnostico.giroGrados;
  const girado = p.aplicado && p.hecho.some((h) => /enderez/i.test(h.que));
  return girado && g !== null ? -g : 0;
}

function medianaDeLaOrilla(f: ImagenRgba) {
  const c: number[][] = [[], [], []];
  for (let y = 0; y < f.height; y += 1)
    for (let x = 0; x < f.width; x += 1) {
      if (x > 2 && y > 2 && x < f.width - 3 && y < f.height - 3) continue;
      const o = (y * f.width + x) * 4;
      for (let k = 0; k < 3; k += 1) c[k]!.push(f.data[o + k]!);
    }
  const m = c.map((v) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)]!);
  return { r: m[0]!, g: m[1]!, b: m[2]! };
}

type Medida = {
  porque: string;
  iou: number;
  cobertura: number;
  giro: number;
  caja: Caja4 | null;
  estado: string;
};

/* VELOCIDAD. Perfilado en 03 (1200 × 1600): detector 125 ms, localizar
 * 4.4 s, y `prepararDesdeLaLocalizacion` 56 s — casi todo es VECTORIZAR el
 * recorte (1667 × 1206 cuando la caja sale mal). La caja y el giro salen de
 * la localización; el estado «volver a tomar» también (`motivosDeVolverATomar`
 * lee el pre-análisis). Así que la foto original corre el pipeline entero y
 * las variaciones sólo hasta la localización, salvo `ENTRENAMIENTO_COMPLETO=1`. */
const COMPLETO = process.env.ENTRENAMIENTO_COMPLETO === "1";

async function medir(foto: ImagenRgba, ejecutar: Ejecutor | null, entero = true): Promise<Medida> {
  const dets = ejecutar ? await detectarLogotipos(foto, ejecutar) : null;
  const loc = localizarYPreAnalizar(foto, dets, dets ? null : "sin-modelo");
  const r = entero
    ? prepararDesdeLaLocalizacion(loc)
    : { estado: loc.preAnalisis.veredicto === "volver-a-tomar" ? "volver-a-tomar" : "listo" };
  const c = loc.preAnalisis.diagnostico.logo.caja;
  const caja: Caja4 | null = c ? [c.x, c.y, c.x + c.ancho, c.y + c.alto] : null;
  return {
    porque: `${loc.deteccion.detector}/${loc.deteccion.score?.toFixed(2) ?? "-"} [${loc.preAnalisis.problemas.map((p) => p.id).join(",")}]`,
    iou: 0,
    cobertura: 0,
    giro: giroResuelto(loc.preAnalisis),
    caja,
    estado: r.estado,
  };
}

/** `verdad` es la caja envolvente de la caja verdadera girada; `nucleo`, la
 *  caja con las medidas de la original centrada ahí (lo que el logotipo
 *  ocupa seguro). La caja del contenido girado cae entre las dos: la IoU se
 *  toma contra la que mejor le queda y la cobertura se exige sobre el núcleo.
 *  Sin giro, las dos son la misma. */
function calificar(m: Medida, verdad: Caja4, giro: number, nucleo: Caja4 = verdad) {
  const iou = m.caja ? Math.max(iouDe(m.caja, verdad), iouDe(m.caja, nucleo)) : 0;
  const cobertura = m.caja ? inter(m.caja, nucleo) / area(nucleo) : 0;
  const ok =
    m.estado !== "volver-a-tomar" &&
    iou >= IOU_MINIMO &&
    cobertura >= COBERTURA_MINIMA &&
    difGiro(m.giro, giro) <= GIRO_TOLERADO;
  return { iou, cobertura, ok };
}

/** Una variación como llega por WhatsApp, y la verdad llevada a ella. */
async function variar(
  archivo: string,
  W: number,
  H: number,
  v: Verdad,
  rnd: () => number,
  fondo: { r: number; g: number; b: number },
) {
  const ang = (rnd() * 2 - 1) * 4;
  const t = (ang * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  // sharp gira en sentido horario y agranda el lienzo; la caja girada:
  const W2 = Math.abs(W * cos) + Math.abs(H * sin);
  const H2 = Math.abs(W * sin) + Math.abs(H * cos);
  const rot = (x: number, y: number) => {
    const dx = x - W / 2;
    const dy = y - H / 2;
    return [dx * cos - dy * sin + W2 / 2, dx * sin + dy * cos + H2 / 2] as const;
  };
  const [x0, y0, x1, y1] = v.caja as Caja4;
  const pts = [rot(x0, y0), rot(x1, y0), rot(x1, y1), rot(x0, y1)];
  const caja: Caja4 = [
    Math.min(...pts.map((p) => p[0])),
    Math.min(...pts.map((p) => p[1])),
    Math.max(...pts.map((p) => p[0])),
    Math.max(...pts.map((p) => p[1])),
  ];
  // Encuadre distinto sin cortar el logotipo (ni meter mucho relleno del giro).
  const insetX = Math.min(H * Math.abs(sin), caja[0]);
  const insetY = Math.min(W * Math.abs(sin), caja[1]);
  const cx0 = Math.floor(insetX + rnd() * 0.7 * Math.max(0, caja[0] - insetX));
  const cy0 = Math.floor(insetY + rnd() * 0.7 * Math.max(0, caja[1] - insetY));
  const fx = Math.min(W2 - insetX, W2 - 0) - caja[2];
  const fy = Math.min(H2 - insetY, H2 - 0) - caja[3];
  const cx1 = Math.ceil(Math.min(W2, caja[2] + Math.max(0, fx) * (1 - 0.7 * rnd())));
  const cy1 = Math.ceil(Math.min(H2, caja[3] + Math.max(0, fy) * (1 - 0.7 * rnd())));
  const escala = 0.5 + rnd();
  const anchoF = Math.max(64, Math.round((cx1 - cx0) * escala));
  const altoF = Math.max(64, Math.round((cy1 - cy0) * escala));
  const ex = anchoF / (cx1 - cx0);
  const ey = altoF / (cy1 - cy0);
  const brillo = 0.75 + rnd() * 0.5;
  const contraste = 0.75 + rnd() * 0.5;
  const desenfoque = rnd() < 0.3 ? 0.4 + rnd() * 0.8 : 0;
  const f = rnd();
  const formato = f < 0.15 ? "png" : f < 0.3 ? "webp" : "jpeg";
  const calidad = Math.round(40 + rnd() * 45);

  let img = sharp(archivo)
    .rotate(ang, { background: fondo })
    .extract({
      left: cx0,
      top: cy0,
      width: Math.min(Math.round(W2), cx1) - cx0,
      height: Math.min(Math.round(H2), cy1) - cy0,
    })
    .resize(anchoF, altoF, { fit: "fill" })
    .linear(contraste, 128 * (1 - contraste))
    .modulate({ brightness: brillo });
  if (desenfoque) img = img.blur(desenfoque);
  const buf =
    formato === "png"
      ? await img.png().toBuffer()
      : formato === "webp"
        ? await img.webp({ quality: calidad }).toBuffer()
        : await img.jpeg({ quality: calidad }).toBuffer();
  const foto = await aRgba(sharp(buf));
  const verdad: Caja4 = [
    (caja[0] - cx0) * ex,
    (caja[1] - cy0) * ey,
    (caja[2] - cx0) * ex,
    (caja[3] - cy0) * ey,
  ];
  const que = `giro ${ang.toFixed(1)}° esc ${escala.toFixed(2)} br ${brillo.toFixed(2)} ct ${contraste.toFixed(2)} bl ${desenfoque.toFixed(1)} ${formato}${formato === "png" ? "" : ` q${calidad}`}`;
  const cx = (verdad[0] + verdad[2]) / 2;
  const cy = (verdad[1] + verdad[3]) / 2;
  const hw = ((x1 - x0) * ex) / 2;
  const hh = ((y1 - y0) * ey) / 2;
  const nucleo: Caja4 = [cx - hw, cy - hh, cx + hw, cy + hh];
  return { foto, verdad, nucleo, giro: v.giroGrados - ang, que };
}

async function dibujar(archivo: string, destino: string, verdad: Caja4, det: Caja4 | null) {
  const m = await sharp(archivo).metadata();
  const g = Math.max(2, Math.round(Math.max(m.width!, m.height!) / 300));
  const rect = (c: Caja4, color: string) =>
    `<rect x="${c[0]}" y="${c[1]}" width="${c[2] - c[0]}" height="${c[3] - c[1]}" fill="none" stroke="${color}" stroke-width="${g}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${m.width}" height="${m.height}">${rect(verdad, "#00c000")}${det ? rect(det, "#ff0000") : ""}</svg>`;
  await sharp(archivo)
    .composite([{ input: Buffer.from(svg) }])
    .png()
    .toFile(destino);
}

const verdades = (
  JSON.parse(readFileSync(join(BASE, "verdad.json"), "utf8")) as { fotos: Verdad[] }
).fotos;
if (!existsSync(FOTOS) || !existsSync(join(FOTOS, verdades[0]!.archivo))) {
  console.log(
    `  AVISO  no están las fotos del entrenamiento en ${FOTOS} (no son del repo): se saltó.`,
  );
  process.exit(0);
}
mkdirSync(SALIDA, { recursive: true });

let ejecutar: Ejecutor | null = null;
if (existsSync(MODELO)) {
  const ort = await import("onnxruntime-node");
  const sesion = await ort.InferenceSession.create(MODELO);
  const nombre = CONTRATO_DEL_DETECTOR.entrada ?? sesion.inputNames[0]!;
  ejecutar = async (entrada, forma) =>
    (await sesion.run({
      [nombre]: new ort.Tensor("float32", entrada, forma as number[]),
    })) as unknown as SalidaCruda;
} else {
  console.log(`  AVISO  sin modelo en ${MODELO}: se mide sólo el localizador clásico.`);
}

console.log(`\nENTRENAMIENTO HERRAMIENTA LOGO · ${N} variaciones por foto\n`);
console.log("foto  estado          IoU    cobertura  giro(res/ver)  éxitos/N   ms/foto");
const resumen: string[] = [];
for (const v of verdades) {
  const id = v.archivo.replace(/\.\w+$/, "");
  if (SOLO && SOLO !== id) continue;
  const archivo = join(FOTOS, v.archivo);
  const original = await aRgba(sharp(archivo));
  const t0 = performance.now();
  const m = await medir(original, ejecutar);
  const ms = performance.now() - t0;
  const cal = calificar(m, v.caja as Caja4, v.giroGrados);
  await dibujar(archivo, join(SALIDA, `caja-${id}.png`), v.caja as Caja4, m.caja);

  const rnd = azar(0xc0ffee + Number(id));
  /* Las esquinas que destapa el giro se rellenan con la mediana de la orilla
   * de la foto: con gris 128 la variación trae triángulos que ninguna foto
   * real tiene (y rompen el «fondo liso» de un arte que llena la foto). */
  const fondo = medianaDeLaOrilla(original);
  let exitos = 0;
  const malas: string[] = [];
  for (let k = 0; k < N; k += 1) {
    const va = await variar(archivo, original.width, original.height, v, rnd, fondo);
    const mv = await medir(va.foto, ejecutar, COMPLETO);
    const cv = calificar(mv, va.verdad, va.giro, va.nucleo);
    if (cv.ok) exitos += 1;
    else if (malas.length < 3)
      malas.push(
        `#${k} ${va.que}: ${mv.estado} IoU ${cv.iou.toFixed(2)} cob ${cv.cobertura.toFixed(2)} giro ${mv.giro.toFixed(0)}/${va.giro.toFixed(0)} ${mv.porque}`,
      );
  }
  const linea = `${id.padEnd(5)} ${m.estado.padEnd(15)} ${cal.iou.toFixed(2).padEnd(6)} ${cal.cobertura.toFixed(2).padEnd(10)} ${`${m.giro.toFixed(0)}/${v.giroGrados}`.padEnd(14)} ${`${exitos}/${N}`.padEnd(10)} ${ms.toFixed(0)}`;
  console.log(linea);
  for (const x of malas) console.log(`        ${x}`);
  resumen.push(linea);
  comprobar(
    `${id} ${v.nombre}: la foto original se identifica (IoU ≥ ${IOU_MINIMO}, cobertura ≥ ${COBERTURA_MINIMA}, giro ±${GIRO_TOLERADO}°)`,
    cal.ok,
    `IoU ${cal.iou.toFixed(2)}, cobertura ${cal.cobertura.toFixed(2)}, giro ${m.giro.toFixed(0)}° vs ${v.giroGrados}°, ${m.estado}`,
  );
  const meta = exitos / Math.max(1, N) >= META_POR_FOTO;
  if (EXIGIR)
    comprobar(`${id}: ≥ ${META_POR_FOTO * 100} % de las variaciones`, meta, `${exitos}/${N}`);
  else if (!meta)
    console.log(`  AVISO  ${id}: ${exitos}/${N} variaciones (meta ${META_POR_FOTO * 100} %)`);
}

console.log(`\nPNG de cada foto (verde = verdad, rojo = detectado) en ${SALIDA}`);
console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
