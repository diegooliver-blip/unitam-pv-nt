/* DIAGNÓSTICO de las variaciones tipo WhatsApp de ENTRENAMIENTO HERRAMIENTA LOGO:
 * ¿en qué etapa se pierde el logotipo? red (score / caja), clásico (caja del
 * pre-análisis sin pista), localización final.
 *   DIAG_FOTOS=01,03 DIAG_N=20 npx tsx evals/laboratorio/diagnostico-variaciones.ts
 * Sólo diagnóstico: no calibra nada (las fotos reales son validación). */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { preAnalizar, type ImagenRgba } from "@/lib/vector/pre-analisis";
import {
  CONTRATO_DEL_DETECTOR,
  detectarLogotipos,
  type Ejecutor,
  type SalidaCruda,
} from "@/lib/vector/detector-logotipo";

const AQUI = dirname(fileURLToPath(import.meta.url));
const BASE = join(AQUI, "..", "logos-de-prueba", "entrenamiento-herramienta-logo");
const MODELO = join(AQUI, "..", "..", "public", "modelos", "detector-logotipo.onnx");
type Verdad = { archivo: string; nombre: string; caja: number[]; giroGrados: number };
type Caja4 = [number, number, number, number];
const area = (c: Caja4) => Math.max(0, c[2] - c[0]) * Math.max(0, c[3] - c[1]);
const inter = (a: Caja4, b: Caja4) =>
  area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
const iouDe = (a: Caja4, b: Caja4) => {
  const i = inter(a, b);
  return i / Math.max(1, area(a) + area(b) - i);
};
const c4 = (c: { x: number; y: number; ancho: number; alto: number } | null): Caja4 | null =>
  c ? [c.x, c.y, c.x + c.ancho, c.y + c.alto] : null;
const txt = (c: Caja4 | null) =>
  c
    ? `${Math.round(c[2] - c[0])}x${Math.round(c[3] - c[1])}@${Math.round(c[0])},${Math.round(c[1])}`
    : "null";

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

const verdades = (
  JSON.parse(readFileSync(join(BASE, "verdad.json"), "utf8")) as { fotos: Verdad[] }
).fotos;
const ort = await import("onnxruntime-node");
const sesion = await ort.InferenceSession.create(MODELO);
const nombre = CONTRATO_DEL_DETECTOR.entrada ?? sesion.inputNames[0]!;
const ejecutar: Ejecutor = async (entrada, forma) =>
  (await sesion.run({
    [nombre]: new ort.Tensor("float32", entrada, forma as number[]),
  })) as unknown as SalidaCruda;
const FOTOS = (process.env.DIAG_FOTOS ?? "01,03").split(",");
const N = Number(process.env.DIAG_N ?? 20);
for (const v of verdades) {
  const id = v.archivo.replace(/\.\w+$/, "");
  if (!FOTOS.includes(id)) continue;
  const archivo = join(BASE, "fotos", v.archivo);
  if (!existsSync(archivo)) continue;
  const original = await aRgba(sharp(archivo));
  const rnd = azar(0xc0ffee + Number(id));
  const fondo = medianaDeLaOrilla(original);
  console.log(`
== ${id} ${v.nombre}`);
  for (let k = 0; k < N; k += 1) {
    const va = await variar(archivo, original.width, original.height, v, rnd, fondo);
    const dets = await detectarLogotipos(va.foto, ejecutar);
    const top = dets
      .slice(0, 3)
      .map(
        (d) =>
          `${d.score.toFixed(2)}:${txt(c4(d.caja))}/iou${iouDe(c4(d.caja)!, va.nucleo).toFixed(2)}`,
      );
    const base = preAnalizar(va.foto);
    const cb = c4(base.diagnostico.logo.caja);
    const loc = localizarYPreAnalizar(va.foto, dets, null);
    const cf = c4(loc.preAnalisis.diagnostico.logo.caja);
    const iouF = cf ? Math.max(iouDe(cf, va.verdad), iouDe(cf, va.nucleo)) : 0;
    const cob = cf ? inter(cf, va.nucleo) / area(va.nucleo) : 0;
    console.log(
      `#${k} ${va.foto.width}x${va.foto.height} verdad ${txt(va.nucleo)} | ${va.que}
` +
        `   red: ${top.join("  ") || "-"}
` +
        `   clasico: ${txt(cb)} iou ${cb ? iouDe(cb, va.nucleo).toFixed(2) : "-"} ${base.veredicto} [${base.problemas.map((p) => p.id).join(",")}] giro ${base.diagnostico.giroGrados?.toFixed(0)}
` +
        `   final: ${loc.deteccion.detector}/${loc.deteccion.score?.toFixed(2) ?? "-"} ${txt(cf)} iou ${iouF.toFixed(2)} cob ${cob.toFixed(2)} ${loc.preAnalisis.veredicto} [${loc.preAnalisis.problemas.map((p) => p.id).join(",")}] giro ${loc.preAnalisis.diagnostico.giroGrados?.toFixed(0)} | ${loc.deteccion.resumen}`,
    );
  }
}
