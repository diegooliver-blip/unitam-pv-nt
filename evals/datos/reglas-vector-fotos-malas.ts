/* El pre-análisis contra fotos malas · ¿encuentra el logotipo, lo endereza y
 * lo recupera sin alterarlo, o dice honestamente que la foto no alcanza?
 *
 *   npx tsx evals/datos/reglas-vector-fotos-malas.ts            # banco + reglas
 *   npx tsx evals/datos/reglas-vector-fotos-malas.ts --guardar  # y escribe PNGs en
 *                                     evals/logos-de-prueba/fotos-malas/salida/
 *
 * Por caso se mide:
 *   · IoU de la caja del logotipo contra la verdad de la escena.
 *   · Fidelidad del recorte recuperado contra el logotipo original, con la
 *     MISMA métrica de la compuerta (`medirFidelidad`: IoU por color, manda la
 *     capa peor, y parecido de silueta por bloques).
 *   · La línea base: lo que hace HOY el pipeline sin pre-análisis (la foto
 *     entera al lienzo de 350 y `separarDelFondo`), con las mismas métricas.
 *
 * Además corre las fotos reales que haya en `evals/logos-de-prueba/fotos-reales/`
 * (ver su README): sólo diagnostican, y si traen `.json` con la caja, se miden. */

import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, extname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  preAnalizar,
  homografia,
  aplicarH,
  proporcionReal,
  anchoDelBorde,
  type ImagenRgba,
  type Caja,
  type Esquinas,
} from "@/lib/vector/pre-analisis";
import { separarDelFondo } from "@/lib/mascara";
import { medirFidelidad } from "@/lib/compuerta-fidelidad";
import { LADO_DEL_ERP } from "@/lib/logo-imagen";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararDesdeLaLocalizacion } from "@/lib/vector/pipeline-logotipo";
import { margenesDe } from "@/lib/vector/ajuste-al-contorno";
import {
  CONTRATO_DEL_DETECTOR,
  detectarLogotipos,
  type Ejecutor,
  type SalidaCruda,
} from "@/lib/vector/detector-logotipo";
import {
  CASOS,
  cargarLogos,
  sintetizar,
  guardarPng,
  leerImagen,
  type LogoFuente,
} from "../logos-de-prueba/fotos-malas/sintetizar";

const AQUI = dirname(fileURLToPath(import.meta.url));
const BANCO = join(AQUI, "..", "logos-de-prueba", "fotos-malas");
const REALES = join(AQUI, "..", "logos-de-prueba", "fotos-reales");
const GUARDAR = process.argv.includes("--guardar");

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── Lo que se exige para decir "recuperado" ────────────────────────────── */
/** La comparación se hace a 700 px de lado, no a los 350 del lienzo: a 350 una
 *  letra mide ocho píxeles y un solo píxel de halo del antialias —que no es
 *  culpa de nadie— se lleva el 20 % del IoU. Se mide a esta escala para que la
 *  cifra hable de la recuperación y no del redondeo. */
const LADO_DE_COMPARACION = 700;
/** Caja del logotipo contra la verdad. */
const IOU_CAJA_MINIMO = 0.85;
/** LA FIDELIDAD SE EXIGE CONTRA EL PISO, NO CONTRA 1. Aun el PNG perfecto sobre
 *  blanco no da silueta 1 al pasar por `separarDelFondo`: el hueco de la «a»
 *  de «unitam» está encerrado y la inundación no lo alcanza —a propósito, es
 *  lo que evita perforar los blancos de adentro—. Ese piso se mide por
 *  logotipo con su versión digital, y a la foto recuperada se le exige una
 *  fracción de él. */
const FRACCION_DEL_PISO_SILUETA = 0.88;
/** El color se juzga por la capa PEOR, y en el escudo la peor es una raya de
 *  dos píxeles (a propósito imbordable): un píxel de corrimiento le quita 15
 *  puntos. Por eso el color se exige al 80 % del piso y la silueta al 88 %. */
const FRACCION_DEL_PISO_COLOR = 0.8;
const SILUETA_MINIMA = 0.8;
/** Una foto natural de ladito (sin tarjeta) no se puede enderezar: no hay
 *  rectángulo que diga cuánto giró. La silueta contra el logotipo de frente
 *  sale deformada por la perspectiva y el veredicto lo avisa
 *  (`sin-referencia`); se exige que el logotipo esté entero, no de frente.
 *  Medido 2026-09-25: natural-pared 0.47, natural-lona 0.48. */
const SILUETA_SIN_REFERENCIA = 0.4;

/* ── 1. Reglas de las piezas ────────────────────────────────────────────── */

console.log("\nPiezas del pre-análisis\n");
{
  const de = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 50 },
    { x: 0, y: 50 },
  ];
  const a = [
    { x: 10, y: 20 },
    { x: 130, y: 5 },
    { x: 140, y: 90 },
    { x: 5, y: 70 },
  ];
  const H = homografia(de, a);
  const err = H
    ? Math.max(
        ...de.map((p, i) =>
          Math.hypot(aplicarH(H, p.x, p.y).x - a[i]!.x, aplicarH(H, p.x, p.y).y - a[i]!.y),
        ),
      )
    : 1e9;
  comprobar(
    "la homografía lleva las cuatro esquinas a su lugar",
    err < 1e-6,
    `error ${err.toExponential(1)} px`,
  );
}

{
  /* Un rectángulo de 3:2 frente a una cámara con focal 1500 e inclinado 40°: el
   * promedio de lados miente, Zhang no. */
  const f = 1500;
  const cx = 800;
  const cy = 600;
  const pitch = (40 * Math.PI) / 180;
  const yaw = (-25 * Math.PI) / 180;
  const proyectar = (X: number, Y: number) => {
    const x1 = X * Math.cos(yaw);
    const z1 = -X * Math.sin(yaw);
    const y2 = Y * Math.cos(pitch) - z1 * Math.sin(pitch);
    const z2 = Y * Math.sin(pitch) + z1 * Math.cos(pitch) + 1200;
    return { x: (f * x1) / z2 + cx, y: (f * y2) / z2 + cy };
  };
  const q: Esquinas = [
    proyectar(-300, -200),
    proyectar(300, -200),
    proyectar(300, 200),
    proyectar(-300, 200),
  ];
  const z = proporcionReal(q, { x: cx, y: cy });
  const lados =
    (Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y) + Math.hypot(q[2].x - q[3].x, q[2].y - q[3].y)) /
    (Math.hypot(q[3].x - q[0].x, q[3].y - q[0].y) + Math.hypot(q[2].x - q[1].x, q[2].y - q[1].y));
  comprobar(
    "la proporción real de un rectángulo inclinado 40° sale de la cámara, no del promedio de lados",
    z !== null && Math.abs(z.proporcion - 1.5) < 0.015 && Math.abs(z.focal - f) / f < 0.02,
    `Zhang ${z?.proporcion.toFixed(3)} (focal ${z?.focal.toFixed(0)}), promedio de lados ${lados.toFixed(3)}, verdad 1.500`,
  );
}

{
  const w = 60;
  const h = 40;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < w * h; p += 1) {
    data[p * 4] = 200;
    data[p * 4 + 3] = p % 3 === 0 ? 0 : 255;
  }
  const r = preAnalizar({ data, width: w, height: h });
  comprobar(
    "el arte con transparencia no se toca",
    !r.aplicado && r.imagen.data === data && r.veredicto === "apta",
  );
}

{
  const r = preAnalizar({ data: new Uint8ClampedArray(4 * 4 * 4), width: 4, height: 4 });
  comprobar(
    "una imagen diminuta no revienta: dice que no alcanza",
    r.veredicto === "volver-a-tomar" && !r.aplicado,
  );
}

{
  // Un escalón perfecto mide un borde angosto; el mismo, promediado, uno ancho.
  const w = 200;
  const h = 200;
  const mk = (suave: number) => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        const t = suave === 0 ? (x < 100 ? 0 : 1) : 1 / (1 + Math.exp(-(x - 100) / suave));
        const o = (y * w + x) * 4;
        data[o] = data[o + 1] = data[o + 2] = 30 + 200 * t;
        data[o + 3] = 255;
      }
    return { data, width: w, height: h };
  };
  const nitido = anchoDelBorde(mk(0));
  const suave = anchoDelBorde(mk(4));
  comprobar(
    "el ancho del borde distingue nítido de desenfocado",
    nitido !== null && suave !== null && nitido < 1.3 && suave > 2 * nitido,
    `nítido ${nitido?.toFixed(2)} px, suave ${suave?.toFixed(2)} px (lienzo de ${LADO_DEL_ERP})`,
  );
}

/* ── 2. El banco ────────────────────────────────────────────────────────── */

const iou = (a: Caja, b: Caja): number => {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.ancho, b.x + b.ancho);
  const y1 = Math.min(a.y + a.alto, b.y + b.alto);
  const i = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  const u = a.ancho * a.alto + b.ancho * b.alto - i;
  return u > 0 ? i / u : 0;
};

async function aLienzo(img: ImagenRgba, lado: number): Promise<ImagenRgba> {
  const factor = Math.min(1, lado / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * factor));
  const h = Math.max(1, Math.round(img.height * factor));
  if (w === img.width && h === img.height) return img;
  const { data, info } = await sharp(
    Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length),
    {
      raw: { width: img.width, height: img.height, channels: 4 },
    },
  )
    .resize(w, h, { fit: "fill", kernel: "lanczos3" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
    width: info.width,
    height: info.height,
  };
}

/** Lo que hace el pipeline de hoy con una imagen: al lienzo de 350, separar el
 *  fondo, recortar a la máscara. Devuelve el recorte con alfa y su caja en la
 *  imagen de entrada. */
/** Motas: piezas de la máscara de menos de este número de píxeles (a la escala
 *  de comparación). El pipeline del vector las retira con acta
 *  (`limpiarRuido`, < 0.2 mm²); aquí se cuentan aparte y no mueven la caja, para
 *  que la silueta mida el logotipo y no el polvo. */
const PIXELES_DE_MOTA = 24;
/** Un píxel de orilla a menos de esto (RGB) del fondo quitado es halo. */
const DISTANCIA_DE_HALO = 40;
/** Medido 2026-09-25: 0.00 en 17 de 18 fotos; 0.08 en la mezclilla, donde el
 *  azul del escudo queda a ~43 del azul de la tela y la mezcla del antialias
 *  cae bajo los 40. */
const HALO_MAXIMO = 0.1;

/** Lo que hace el pipeline de hoy con una imagen: llevarla a escala, separar el
 *  fondo, recortar a la máscara. Devuelve el recorte con alfa, su caja en la
 *  imagen de entrada y cuántas motas quedaron sueltas. */
async function comoHoy(
  img: ImagenRgba,
): Promise<{ recorte: ImagenRgba; caja: Caja; motas: number } | null> {
  const t = await aLienzo(img, LADO_DE_COMPARACION);
  const sep = separarDelFondo(t);
  const W = t.width;
  const H = t.height;
  const tinta = new Uint8Array(W * H);
  sep.mascara.forEach((m, p) => {
    if (m) tinta[p] = 1;
  });
  // Piezas conexas (8-vecinos); las diminutas son motas.
  const pieza = new Int32Array(W * H).fill(-1);
  const tamanos: number[] = [];
  const pila: number[] = [];
  for (let s0 = 0; s0 < W * H; s0 += 1) {
    if (!tinta[s0] || pieza[s0] !== -1) continue;
    const id = tamanos.length;
    let n = 0;
    pila.push(s0);
    pieza[s0] = id;
    while (pila.length) {
      const p = pila.pop()!;
      n += 1;
      const x = p % W;
      const y = (p - x) / W;
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const q = yy * W + xx;
          if (tinta[q] && pieza[q] === -1) {
            pieza[q] = id;
            pila.push(q);
          }
        }
    }
    tamanos.push(n);
  }
  const motas = tamanos.filter((n) => n < PIXELES_DE_MOTA).length;
  const cuenta = (p: number) => tinta[p] === 1 && tamanos[pieza[p]!]! >= PIXELES_DE_MOTA;
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let p = 0; p < W * H; p += 1) {
    if (!cuenta(p)) continue;
    const x = p % W;
    const y = (p - x) / W;
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const s = ((y + y0) * W + x + x0) * 4;
      const d = (y * w + x) * 4;
      data[d] = t.data[s]!;
      data[d + 1] = t.data[s + 1]!;
      data[d + 2] = t.data[s + 2]!;
      data[d + 3] = cuenta((y + y0) * W + x + x0) ? 255 : 0;
    }
  const k = img.width / W;
  return {
    recorte: { data, width: w, height: h },
    caja: { x: x0 * k, y: y0 * k, ancho: w * k, alto: h * k },
    motas,
  };
}

async function fidelidad(recorte: ImagenRgba, logo: LogoFuente) {
  /* Se compara a la resolución del recorte: el original se lleva al tamaño del
   * recorte (no al revés), así no se inventan escalones al ampliar. Si la
   * proporción del recorte no es la del original, la silueta lo cobra. */
  const { data, info } = await sharp(
    Buffer.from(logo.imagen.data.buffer, logo.imagen.data.byteOffset, logo.imagen.data.length),
    { raw: { width: logo.imagen.width, height: logo.imagen.height, channels: 4 } },
  )
    .resize(recorte.width, recorte.height, { fit: "fill", kernel: "lanczos3" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const original = {
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
    width: info.width,
    height: info.height,
  };
  const m = medirFidelidad({
    original,
    salida: recorte,
    paleta: logo.paleta.map(([r, g, b]) => ({ r, g, b })),
  });
  return {
    color: m.fidelidad.iouPorColor,
    silueta: m.fidelidad.perceptual,
    proporcion: recorte.width / recorte.height / (logo.imagen.width / logo.imagen.height),
  };
}

const f2 = (v: number | null | undefined) =>
  v === null || v === undefined ? "  —  " : v.toFixed(2);

console.log("\nBanco de fotos malas (sintético, verdad conocida)\n");
console.log(
  "caso                 esperado  veredicto        conf  IoU-caja  color  silueta  σborde  prop motas  ms   | hoy: IoU-caja  color  silueta",
);

const logos = await cargarLogos();
const piso: Record<string, { color: number; silueta: number }> = {};
for (const nombre of ["unitam", "escudo"] as const) {
  const { foto, logo } = await sintetizar(
    { id: `piso-${nombre}`, logo: nombre, esperado: "intacta", que: "piso", soporte: "digital" },
    logos,
  );
  const r = await comoHoy(foto);
  const f = r ? await fidelidad(r.recorte, logo) : null;
  piso[nombre] = { color: f?.color ?? 0, silueta: f?.silueta ?? 0 };
}
console.log(
  `Piso de la métrica (PNG digital perfecto por el mismo camino): ${Object.entries(piso)
    .map(([k, v]) => `${k} color ${v.color.toFixed(2)} silueta ${v.silueta.toFixed(2)}`)
    .join(" · ")}
`,
);
if (GUARDAR) mkdirSync(join(BANCO, "salida"), { recursive: true });

type Fila = {
  id: string;
  esperado: string;
  ok: boolean;
  iouPre: number;
  iouHoy: number;
  silPre: number | null;
  silHoy: number | null;
  ms: number;
};
const filas: Fila[] = [];

for (const caso of CASOS) {
  const { foto, verdad, logo } = await sintetizar(caso, logos);
  const t0 = performance.now();
  const pre = preAnalizar(foto);
  const ms = performance.now() - t0;

  const iouPre = pre.diagnostico.logo.caja
    ? iou(pre.diagnostico.logo.caja, verdad)
    : caso.esperado === "intacta"
      ? 1
      : 0;
  let colorPre: number | null = null;
  let silPre: number | null = null;
  let proporcionPre: number | null = null;
  const hoyPre = await comoHoy(pre.imagen);
  if (hoyPre)
    ({
      color: colorPre,
      silueta: silPre,
      proporcion: proporcionPre,
    } = await fidelidad(hoyPre.recorte, logo));

  const hoy = await comoHoy(foto);
  const iouHoy = hoy ? iou(hoy.caja, verdad) : 0;
  const fidHoy = hoy ? await fidelidad(hoy.recorte, logo) : { color: null, silueta: null };

  let ok: boolean;
  /* Lo que sólo la red ubica (ladrillo): aquí, sin red, lo honesto es
   * rechazar. Con la red se mide en `reglas-detector-logotipo.ts` y abajo. */
  if (caso.esperado === "rechaza" || caso.requiereRed)
    ok = pre.veredicto === "volver-a-tomar" && !pre.aplicado;
  else if (caso.esperado === "intacta")
    ok = !pre.aplicado && pre.veredicto === "apta" && (silPre ?? 0) >= SILUETA_MINIMA;
  else if (caso.esperado === "con-reservas")
    /* La foto perdió algo que nadie puede devolver: se exige que lo ubique y
     * que el veredicto lo AVISE, no que la silueta salga como si nada. */
    ok =
      pre.aplicado &&
      pre.veredicto === "con-reservas" &&
      iouPre >= IOU_CAJA_MINIMO &&
      (silPre ?? 0) >= (caso.soporte === "natural" ? SILUETA_SIN_REFERENCIA : 0.6);
  else
    ok =
      pre.aplicado &&
      iouPre >= IOU_CAJA_MINIMO &&
      (silPre ?? 0) >= FRACCION_DEL_PISO_SILUETA * piso[caso.logo]!.silueta &&
      (colorPre ?? 0) >= FRACCION_DEL_PISO_COLOR * piso[caso.logo]!.color;

  filas.push({
    id: caso.id,
    esperado: caso.esperado,
    ok,
    iouPre,
    iouHoy,
    silPre,
    silHoy: fidHoy.silueta,
    ms,
  });
  console.log(
    `${ok ? "  ok " : "FALLA"} ${caso.id.padEnd(20)} ${caso.esperado.padEnd(9)} ${pre.veredicto.padEnd(15)} ${f2(pre.confianza)}  ${f2(iouPre).padStart(6)}   ${f2(colorPre)}   ${f2(silPre)}   ${f2(pre.diagnostico.sigmaDelBorde).padStart(5)} ${f2(proporcionPre)} ${String(hoyPre?.motas ?? 0).padStart(4)} ${String(Math.round(ms)).padStart(5)} |     ${f2(iouHoy)}      ${f2(fidHoy.color)}   ${f2(fidHoy.silueta)}`,
  );
  if (!ok || process.argv.includes("--detalle")) {
    for (const p of pre.problemas)
      console.log(`         · ${p.severidad} ${p.id}: ${p.volverATomar ?? p.que}`);
    for (const h of pre.hecho) console.log(`         + ${h.que}`);
  }
  if (!ok) fallas += 1;

  if (GUARDAR) {
    await guardarPng(foto, join(BANCO, "salida", `${caso.id}-0-foto.png`));
    await guardarPng(pre.imagen, join(BANCO, "salida", `${caso.id}-1-preanalisis.png`));
    if (hoyPre) await guardarPng(hoyPre.recorte, join(BANCO, "salida", `${caso.id}-2-recorte.png`));
  }
}

const recuperables = filas.filter(
  (f) => f.esperado === "recupera" || f.esperado === "con-reservas",
);
const media = (xs: number[]) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : 0);
console.log(`
Resumen: ${filas.filter((f) => f.ok).length}/${filas.length} casos como se esperaba.
  Recuperables (${recuperables.length}): IoU de caja medio ${media(recuperables.map((f) => f.iouPre)).toFixed(3)} con pre-análisis vs ${media(recuperables.map((f) => f.iouHoy)).toFixed(3)} hoy;
  silueta media ${media(recuperables.map((f) => f.silPre ?? 0)).toFixed(3)} vs ${media(recuperables.map((f) => f.silHoy ?? 0)).toFixed(3)} hoy.
  Tiempo del pre-análisis: medio ${media(filas.map((f) => f.ms)).toFixed(0)} ms, máximo ${Math.max(...filas.map((f) => f.ms)).toFixed(0)} ms por foto (Node, un hilo). Costo externo: 0 (no llama a ningún servicio).`);

/* ── 2b. El pipeline entero, de la foto al PNG y al SVG ─────────────────── *
 *
 * Lo mismo que corre la pantalla (`preparar-logotipo.ts`), sin canvas:
 * localizar (con la red de verdad si el modelo está) → pre-análisis → quitar
 * fondo → recortar al contorno con margen parejo → vectorizar. Se exige:
 *   · margen parejo: los cuatro márgenes del PNG, iguales (±1 px);
 *   · alfa binario y sin halo: la orilla opaca no se parece al fondo quitado;
 *   · vector SIEMPRE, o el motivo declarado;
 *   · lo que no alcanza, «volver a tomar» con qué volver a tomar y sin arte. */

console.log("\nEl pipeline entero (foto → recorte al contorno → SVG)\n");
console.log(
  "caso                 estado          detector margen(i/d/a/b)  halo   alfa   vector            ms",
);
{
  const MODELO = join(AQUI, "..", "..", "public", "modelos", "detector-logotipo.onnx");
  let ejecutar: Ejecutor | null = null;
  if (existsSync(MODELO)) {
    const ort = await import("onnxruntime-node");
    const sesion = await ort.InferenceSession.create(MODELO);
    const nombre = CONTRATO_DEL_DETECTOR.entrada ?? sesion.inputNames[0]!;
    ejecutar = async (entrada, forma) =>
      (await sesion.run({
        [nombre]: new ort.Tensor("float32", entrada, forma as number[]),
      })) as unknown as SalidaCruda;
  }
  let conVector = 0;
  let aptos = 0;
  for (const caso of CASOS) {
    const { foto } = await sintetizar(caso, logos);
    const t0 = performance.now();
    const dets = ejecutar ? await detectarLogotipos(foto, ejecutar) : null;
    const loc = localizarYPreAnalizar(foto, dets, dets ? null : "sin-modelo");
    const r = prepararDesdeLaLocalizacion(loc);
    const ms = performance.now() - t0;

    const debeSalir = caso.esperado !== "rechaza";
    let linea = `${caso.id.padEnd(20)} ${r.estado.padEnd(15)} ${loc.deteccion.detector.padEnd(8)}`;
    if (!debeSalir) {
      comprobar(
        `${caso.id}: no alcanza → «volver a tomar», con qué volver a tomar y sin arte`,
        r.estado === "volver-a-tomar" &&
          r.volverATomar.length > 0 &&
          r.alContorno === null &&
          r.svg === null,
        r.volverATomar[0] ?? "",
      );
      console.log(linea);
      continue;
    }
    aptos += 1;
    const a = r.alContorno;
    const m = a ? margenesDe(a.imagen) : null;
    const parejo = m
      ? Math.max(m.izq, m.der, m.arriba, m.abajo) - Math.min(m.izq, m.der, m.arriba, m.abajo) <= 1
      : false;
    let binario = true;
    let halo = 1;
    if (a) {
      const { data, width: W, height: H } = a.imagen;
      for (let p = 0; p < W * H; p += 1) {
        const al = data[p * 4 + 3]!;
        if (al !== 0 && al !== 255) binario = false;
      }
      /* Halo: la orilla opaca que se parece más al fondo quitado que a la
       * tinta. El fondo quitado se lee del recorte del pre-análisis. */
      const rec = r.recorte;
      const ca = a.cajaEnEntrada;
      const enRec = (x: number, y: number) =>
        ((y - a.margenPx + ca.y) * rec.width + (x - a.margenPx + ca.x)) * 4;
      let fr = 0,
        fg = 0,
        fb = 0,
        fn = 0,
        tr = 0,
        tg = 0,
        tb = 0,
        tn = 0;
      for (let y = 0; y < H; y += 1)
        for (let x = 0; x < W; x += 1) {
          const dentro =
            x >= a.margenPx && y >= a.margenPx && x < W - a.margenPx && y < H - a.margenPx;
          if (!dentro) continue;
          const o = enRec(x, y);
          if (data[(y * W + x) * 4 + 3]) {
            tr += rec.data[o]!;
            tg += rec.data[o + 1]!;
            tb += rec.data[o + 2]!;
            tn += 1;
          } else if (rec.data[o + 3] !== 0) {
            fr += rec.data[o]!;
            fg += rec.data[o + 1]!;
            fb += rec.data[o + 2]!;
            fn += 1;
          }
        }
      let orilla = 0;
      let pareceFondo = 0;
      if (fn && tn) {
        /* HALO = orilla opaca DEL COLOR DEL FONDO (a menos de
         * \`DISTANCIA_DE_HALO\` del fondo quitado). Un píxel de mezcla del
         * antialias no es halo: es la orilla de cualquier letra binarizada. */
        const F = [fr / fn, fg / fn, fb / fn];
        for (let y = 1; y < H - 1; y += 1)
          for (let x = 1; x < W - 1; x += 1) {
            const p = y * W + x;
            if (!data[p * 4 + 3]) continue;
            if (
              data[(p - 1) * 4 + 3] &&
              data[(p + 1) * 4 + 3] &&
              data[(p - W) * 4 + 3] &&
              data[(p + W) * 4 + 3]
            )
              continue;
            orilla += 1;
            const dF = Math.hypot(
              data[p * 4]! - F[0]!,
              data[p * 4 + 1]! - F[1]!,
              data[p * 4 + 2]! - F[2]!,
            );
            if (dF < DISTANCIA_DE_HALO) pareceFondo += 1;
          }
        halo = orilla ? pareceFondo / orilla : 0;
      } else halo = 0;
    }
    if (r.svg) conVector += 1;
    linea += ` ${m ? `${m.izq}/${m.der}/${m.arriba}/${m.abajo}`.padEnd(17) : "—".padEnd(17)} ${halo.toFixed(2)}   ${binario ? "sí" : "NO"}    ${r.svg ? `${r.anchoMm!.toFixed(0)}×${r.altoMm!.toFixed(0)} mm`.padEnd(17) : "SIN (declarado)  "} ${Math.round(ms).toString().padStart(5)}`;
    console.log(linea);
    comprobar(
      `${caso.id}: sale recortado al contorno, margen parejo y centrado`,
      r.estado !== "volver-a-tomar" && a !== null && parejo,
      m ? `márgenes ${m.izq}/${m.der}/${m.arriba}/${m.abajo} px` : r.volverATomar.join(" "),
    );
    comprobar(
      `${caso.id}: fondo transparente de alfa binario, sin halo (≤ ${HALO_MAXIMO * 100} % de la orilla del color del fondo)`,
      binario && halo <= HALO_MAXIMO,
      `halo ${halo.toFixed(2)}`,
    );
    comprobar(
      `${caso.id}: vector SIEMPRE, o el motivo declarado`,
      r.svg !== null || (r.estado === "sin-vector" && Boolean(r.motivoSinVector)),
      r.svg ? "" : (r.motivoSinVector ?? ""),
    );
    if (r.svg) {
      const mm = /width="([\d.]+)mm"\s+height="([\d.]+)mm"/.exec(r.svg);
      comprobar(`${caso.id}: el SVG declara su medida en mm`, mm !== null);
    }
  }
  console.log(
    `\n  Pipeline:${conVector}/${aptos} fotos que alcanzan salieron con vector; ${ejecutar ? "con la red de verdad" : "sin modelo: sólo el clásico"}. Costo externo: 0.`,
  );
}

/* ── 3. Fotos reales ────────────────────────────────────────────────────── */

const EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const reales = existsSync(REALES)
  ? readdirSync(REALES).filter((f) => EXT.has(extname(f).toLowerCase()))
  : [];
console.log(`\nFotos reales en ${REALES}: ${reales.length}\n`);
for (const archivo of reales) {
  const ruta = join(REALES, archivo);
  const foto = await leerImagen(ruta);
  const pre = preAnalizar(foto);
  const lado = join(REALES, `${basename(archivo, extname(archivo))}.json`);
  let linea = `  ${archivo.padEnd(28)} ${pre.veredicto.padEnd(15)} conf ${f2(pre.confianza)}  σborde ${f2(pre.diagnostico.sigmaDelBorde)}  logo ${Math.round(pre.diagnostico.logo.ladoMayorPx)} px`;
  if (existsSync(lado)) {
    const verdad = JSON.parse(readFileSync(lado, "utf8")) as { esperado?: string; caja?: Caja };
    if (verdad.caja && pre.diagnostico.logo.caja)
      linea += `  IoU-caja ${iou(pre.diagnostico.logo.caja, verdad.caja).toFixed(2)}`;
    if (verdad.esperado) {
      const ok =
        verdad.esperado === "rechaza"
          ? pre.veredicto === "volver-a-tomar"
          : pre.veredicto !== "volver-a-tomar";
      linea += ok ? "  (como se esperaba)" : "  FALLA: se esperaba " + verdad.esperado;
      if (!ok) fallas += 1;
    }
  }
  console.log(linea);
  for (const p of pre.problemas) console.log(`      · ${p.id}: ${p.volverATomar ?? p.que}`);
  if (GUARDAR)
    await guardarPng(
      pre.imagen,
      join(REALES, `${basename(archivo, extname(archivo))}.preanalisis.png`),
    );
}

console.log(fallas === 0 ? "\nTodo en verde.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
