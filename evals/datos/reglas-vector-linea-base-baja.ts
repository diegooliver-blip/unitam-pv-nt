/* Línea base del VECTOR ENTREGADO en fotos de baja resolución y mala calidad.
 *
 *   npx tsx evals/datos/reglas-vector-linea-base-baja.ts [--sin-red]
 *
 * Casos sintéticos en memoria (nada se escribe al repo): logotipos PROPIOS de
 * `evals/logos-de-prueba/trazo-fiel` (texto con contraformas, ninguna marca de
 * nadie) a 48/64/96/128/160 px de lado mayor sobre una foto de 640×480 con tela
 * o papel, moiré en la mitad, desenfoque σ 0.6–1.2 y JPEG q20–35 recomprimido.
 * Más un control a 400 px. El pipeline es el del banco (detector ONNX si está
 * → `localizarYPreAnalizar` → `prepararDesdeLaLocalizacion`), y el vector se
 * mide con `medirVectorEntregado` (la misma vara que la compuerta).
 *
 * Es un MEDIDOR, no una compuerta: imprime la línea base por tamaño y sólo
 * falla si un caso no se pudo correr. Las metas viven en la compuerta
 * (`ORILLA_*`, `UMBRAL_HUECOS`) y en META_DE_NODOS. */

import { existsSync, readFileSync } from "node:fs";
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
import { medirVectorEntregado, type MetricasDelVector } from "@/lib/vector/medir-vector";
import { medirGeometria, type GeometriaDelVector } from "@/lib/compuerta-fidelidad";

const AQUI = dirname(fileURLToPath(import.meta.url));
const TRAZO = join(AQUI, "..", "logos-de-prueba", "trazo-fiel");
const MODELO = join(AQUI, "..", "..", "public", "modelos", "detector-logotipo.onnx");
const indice = JSON.parse(readFileSync(join(TRAZO, "indice.json"), "utf8")) as {
  id: string;
  colores: string[];
}[];

let semilla = 0x5eed_0b0;
const rnd = () => (semilla = (semilla * 1103515245 + 12345) >>> 0) / 2 ** 32;

let ejecutar: Ejecutor | null = null;
if (!process.argv.includes("--sin-red") && existsSync(MODELO)) {
  const ort = await import("onnxruntime-node");
  const sesion = await ort.InferenceSession.create(MODELO);
  const nombre = CONTRATO_DEL_DETECTOR.entrada ?? sesion.inputNames[0]!;
  ejecutar = async (entrada, forma) =>
    (await sesion.run({
      [nombre]: new ort.Tensor("float32", entrada, forma as number[]),
    })) as unknown as SalidaCruda;
}

const rasterizar = async (svg: string, ancho: number, alto: number) => {
  const { data, info } = await sharp(Buffer.from(svg), { density: 300 })
    .resize(Math.max(1, Math.round(ancho)), Math.max(1, Math.round(alto)), { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
};

const W = 640,
  H = 480;
const FONDOS = [
  [235, 235, 232],
  [20, 45, 95],
  [238, 234, 222],
  [190, 190, 195],
] as const;

async function foto(logoId: string, lado: number, k: number) {
  const svg = readFileSync(join(TRAZO, `${logoId}.svg`));
  const meta = await sharp(svg).metadata();
  const esc = lado / Math.max(meta.width ?? 1, meta.height ?? 1);
  const lw = Math.max(4, Math.round((meta.width ?? 1) * esc)),
    lh = Math.max(4, Math.round((meta.height ?? 1) * esc));
  const logo = await sharp(svg, { density: 300 })
    .resize(lw, lh, { fit: "fill" })
    .ensureAlpha()
    .png()
    .toBuffer();
  const ox = Math.round(W * 0.3 + rnd() * (W * 0.4 - lw)),
    oy = Math.round(H * 0.3 + rnd() * (H * 0.4 - lh));
  const f = FONDOS[k % FONDOS.length]!;
  const base = Buffer.alloc(W * H * 3);
  const moire = k % 2 === 1,
    f1 = 0.9 + rnd() * 0.3,
    f2 = f1 * 1.05;
  for (let p = 0; p < W * H; p += 1) {
    const x = p % W,
      y = (p - x) / W;
    const m = moire ? 10 * Math.sin(x * f1 + y * 0.2) * Math.sin(x * f2 - y * 0.15) : 0;
    for (let c = 0; c < 3; c += 1)
      base[p * 3 + c] = Math.max(0, Math.min(255, f[c]! + m + (rnd() - 0.5) * 10));
  }
  const sigma = 0.6 + rnd() * 0.6,
    q1 = 20 + Math.floor(rnd() * 16),
    q2 = 20 + Math.floor(rnd() * 16);
  let b = await sharp(base, { raw: { width: W, height: H, channels: 3 } })
    .composite([{ input: logo, left: ox, top: oy }])
    .blur(sigma)
    .jpeg({ quality: q1 })
    .toBuffer();
  b = await sharp(b).jpeg({ quality: q2 }).toBuffer();
  const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return {
    img: { data: new Uint8ClampedArray(data), width: info.width, height: info.height },
    caja: [ox, oy, ox + lw, oy + lh] as const,
    que: `${logoId} ${lw}×${lh} σ${sigma.toFixed(1)} q${q1}→q${q2}${moire ? " moiré" : ""}`,
  };
}

const iou = (a: readonly number[], b: readonly number[]) => {
  const ix = Math.max(0, Math.min(a[2]!, b[2]!) - Math.max(a[0]!, b[0]!)),
    iy = Math.max(0, Math.min(a[3]!, b[3]!) - Math.max(a[1]!, b[1]!));
  const i = ix * iy,
    u = (a[2]! - a[0]!) * (a[3]! - a[1]!) + (b[2]! - b[0]!) * (b[3]! - b[1]!) - i;
  return u > 0 ? i / u : 0;
};

/** CONTRA LA VERDAD, no contra el raster limpio. El raster limpio de una tinta
 *  de 96 px YA trae la escalera (es la foto ampliada), así que el vector que la
 *  calca sale «fiel» contra él. Aquí se dibuja el SVG ORIGINAL del logotipo en
 *  la caja de la tinta, ×AMPLIA, y se compara el vector contra esa forma. Sólo
 *  cuando el pre-análisis no deformó la foto (escala + desplazamiento). */
const AMPLIA = 8;
async function contraLaVerdad(
  r: ReturnType<typeof prepararDesdeLaLocalizacion>,
  loc: ReturnType<typeof localizarYPreAnalizar>,
  logoSvg: Buffer,
  cajaLogo: readonly number[],
) {
  const p = loc.preAnalisis,
    ac = r.alContorno;
  if (!ac || !r.svg || !r.compilado?.resultado) return null;
  if (p.hecho.some((h) => /enderez|perspect|homograf|rectific/i.test(h.que + h.id))) return null;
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
  const t = ac.cajaEnEntrada;
  const X0 = t.x * sx + dx,
    Y0 = t.y * sy + dy,
    TW = t.ancho * sx,
    TH = t.alto * sy;
  const Wv = Math.max(1, Math.round(TW * AMPLIA)),
    Hv = Math.max(1, Math.round(TH * AMPLIA));
  if (Wv * Hv > 6e6) return null;
  const lw = Math.round((cajaLogo[2]! - cajaLogo[0]!) * AMPLIA),
    lh = Math.round((cajaLogo[3]! - cajaLogo[1]!) * AMPLIA);
  const logo = await sharp(logoSvg, { density: 600 })
    .resize(lw, lh, { fit: "fill" })
    .ensureAlpha()
    .png()
    .toBuffer();
  const left = Math.round((cajaLogo[0]! - X0) * AMPLIA),
    top = Math.round((cajaLogo[1]! - Y0) * AMPLIA);
  /* el lienzo cubre la tinta y el logo; luego se recorta a la tinta */
  const L = Math.min(0, left),
    T = Math.min(0, top);
  const CW = Math.max(Wv, left + lw) - L,
    CH = Math.max(Hv, top + lh) - T;
  const lienzo = await sharp({
    create: { width: CW, height: CH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: logo, left: left - L, top: top - T }])
    .png()
    .toBuffer();
  const { data, info } = await sharp(lienzo)
    .extract({ left: -L, top: -T, width: Wv, height: Hv })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const verdad = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  const vec = await rasterizar(r.svg, Wv, Hv);
  return medirGeometria(verdad, vec, r.compilado.trazo.paleta);
}

type Fila = {
  lado: number;
  que: string;
  hay: boolean;
  iouCaja: number;
  nCol: number | null;
  nColRef: number;
  ms: number;
  v: MetricasDelVector | null;
  g: GeometriaDelVector | null;
  fallo: string | null;
};
const filas: Fila[] = [];
const LADOS = [48, 64, 96, 128, 160, 400];
for (const lado of LADOS)
  for (let k = 0; k < (lado === 400 ? 3 : 4); k += 1) {
    const e = indice[(LADOS.indexOf(lado) * 3 + k) % indice.length]!;
    const f = await foto(e.id, lado, k);
    const t0 = performance.now();
    try {
      const dets = ejecutar ? await detectarLogotipos(f.img, ejecutar) : null;
      const loc = localizarYPreAnalizar(f.img, dets, dets ? null : "sin-modelo");
      const r = prepararDesdeLaLocalizacion(loc);
      const c = loc.preAnalisis.diagnostico.logo.caja;
      const hay =
        c !== null && !loc.preAnalisis.problemas.some((x) => x.id === "logo-no-encontrado");
      /* Sin logo detectado, el vector que haya salió de otra cosa: no se mide. */
      const v = hay ? await medirVectorEntregado(r, rasterizar) : null;
      const g = hay
        ? await contraLaVerdad(r, loc, readFileSync(join(TRAZO, `${e.id}.svg`)), f.caja)
        : null;
      filas.push({
        lado,
        que: f.que,
        hay,
        iouCaja: hay && c ? iou([c.x, c.y, c.x + c.ancho, c.y + c.alto], f.caja) : 0,
        nCol: r.compilado?.resultado?.capas.length ?? null,
        nColRef: e.colores.length,
        ms: performance.now() - t0,
        v,
        g,
        fallo: null,
      });
    } catch (err) {
      filas.push({
        lado,
        que: f.que,
        hay: false,
        iouCaja: 0,
        nCol: null,
        nColRef: e.colores.length,
        ms: 0,
        v: null,
        g: null,
        fallo: String(err).slice(0, 120),
      });
    }
  }

const n2 = (x: number | null | undefined, d = 2) =>
  x === null || x === undefined ? "-" : x.toFixed(d);
console.log(`detector: ${ejecutar ? "red ONNX + clásico" : "sólo clásico"}\n`);
console.log(
  "| caso | hay | IoU caja | col | vs raster limpio: silueta / peor color / orilla p95 / huecos | vs VERDAD: silueta / orilla media·p95 (máx) / huecos | nodos | veredicto |",
);
console.log("|---|---|---|---|---|---|---|---|");
for (const f of filas) {
  const v = f.v,
    g = f.g;
  console.log(
    `| ${f.que} | ${f.hay ? "sí" : "no"} | ${n2(f.iouCaja)} | ${f.nCol ?? "-"}/${f.nColRef} | ${v ? `${n2(v.iouSilueta)} / ${n2(v.iouPeorColor)} / ${n2(v.orillaP95, 1)} / ${v.huecosOriginal}→${v.huecosVector}` : "-"} | ${g ? `${n2(g.iouSilueta)} / ${n2(g.orillaMedia, 1)}·${n2(g.orillaP95, 1)} (${n2(g.orillaP95Max, 1)}) / ${g.huecosOriginal}→${g.huecosVector}` : "-"} | ${v?.nodos ?? "-"} | ${v?.veredicto ?? (f.fallo ? `FALLO ${f.fallo}` : "sin vector")} |`,
  );
}
console.log(
  "\n| lado px | n | hayLogo | caja ≥0.85 | nColores = | con vector | compuerta «fiel» | VERDAD: silueta ≥0.9 | orilla p95 en meta | huecos = 1 | nodos ≤300 |",
);
console.log("|---|---|---|---|---|---|---|---|---|---|---|");
const pc = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : "-");
for (const lado of LADOS) {
  const g = filas.filter((f) => f.lado === lado),
    n = g.length,
    cv = g.filter((f) => f.v),
    cg = g.filter((f) => f.g);
  console.log(
    `| ${lado} | ${n} | ${pc(g.filter((f) => f.hay).length, n)} | ${pc(g.filter((f) => f.iouCaja >= 0.85).length, n)} | ${pc(g.filter((f) => f.nCol === f.nColRef).length, n)} | ${pc(cv.length, n)} | ${pc(cv.filter((f) => f.v!.veredicto === "fiel").length, n)} | ${pc(cg.filter((f) => (f.g!.iouSilueta ?? 0) >= 0.9).length, n)} | ${pc(cg.filter((f) => f.g!.orillaP95 !== null && f.g!.orillaP95 <= f.g!.orillaP95Max).length, n)} | ${pc(cg.filter((f) => f.g!.huecos >= 1).length, n)} | ${pc(cv.filter((f) => f.v!.nodosEnMeta).length, n)} |`,
  );
}
const fallos = filas.filter((f) => f.fallo).length;
console.log(
  fallos
    ? `\n${fallos} caso(s) no corrieron`
    : "\nTodos los casos corrieron (línea base, no compuerta).",
);
process.exit(fallos ? 1 : 0);
