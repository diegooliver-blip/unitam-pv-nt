import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { separarDelFondoRobusto, ruidoDelMarco } from "@/lib/vector/contraformas";
import { sinHalo } from "@/lib/vector/compilar";
import { sinRayaDeLaOrilla } from "@/lib/vector/sin-reflejo";
import { prepararTrazador } from "@/lib/vector/compilar";
import { etapasDelPipeline, type LogotipoEnPixeles } from "@/lib/vector/pipeline-logotipo";
import { ajustarAlContorno } from "@/lib/vector/ajuste-al-contorno";
import { preAnalizar } from "@/lib/vector/pre-analisis";
import type { Localizacion } from "@/lib/vector/localizar-logotipo";
import { leerColoresDeDatos } from "@/lib/leer-colores";
import { tamanoParaDetectar } from "@/lib/colorthief";
import { aColoresPlanos, rgbDeHilo } from "@/lib/paquete-arte/diseno";
import { contornoDe, mascaraDe } from "@/lib/logo-trazo";
import { segmentosDe, xmlDeContorno } from "@/lib/logo-compilador";

const AQUI = dirname(fileURLToPath(import.meta.url));
const BASE = join(AQUI, "..", "logos-de-prueba", "entrenamiento-herramienta-logo");
const SALIDA = join(BASE, "salida");
mkdirSync(SALIDA, { recursive: true });
const VERDAD = JSON.parse(readFileSync(join(BASE, "verdad.json"), "utf8")) as {
  fotos: {
    archivo: string;
    caja: [number, number, number, number];
    giroGrados: number;
    colores: string[];
  }[];
};
const VARIACIONES = Number(process.env.ENTRENAMIENTO_VARIACIONES ?? 20);
const SOLO = process.env.ENTRENAMIENTO_SOLO?.split(",");

/* Huecos de letra que TIENEN que salir abiertos, contados sobre la foto.
 * Son mínimos: el vector puede abrir más (TECHNOLOGY, lema). */
const HUECOS_MINIMOS: Record<string, number> = {
  "01.jpeg": 3, // o, g, (y la O de TECHNOLOGY)
  "02.jpeg": 1, // la a de Svetia / el círculo del lema
  "03.jpeg": 2, // R, G de KINENERGY
  "04.jpeg": 1, // lentes
  "05.jpeg": 0, // el venado no tiene huecos de letra; se juzga el blanco
  "06.jpeg": 3, // R, G, B (el pan también encierra el texto)
  /* 07: 0. Las contraformas de O, O, P, R NO son fondo: por dentro se ve la
   * explosión roja y el contorno negro (diseño, se borda). El 3 de antes se
   * contó sobre un limpio que se había comido el negro y la estrella (v12). */
  "07.jpeg": 0,
};
/* Blancos de diseño: la foto lleva blanco que ES logotipo. */
const LLEVA_BLANCO = (colores: string[]) => colores.includes("blanco");

const NOMBRADOS: Record<string, [number, number, number]> = {
  rojo: [200, 30, 40],
  negro: [25, 25, 25],
  blanco: [245, 245, 245],
  verde: [30, 140, 60],
  "verde claro": [140, 200, 80],
  amarillo: [240, 200, 40],
  "azul claro": [80, 170, 220],
  naranja: [240, 130, 30],
  morado: [110, 50, 140],
  magenta: [200, 40, 130],
  "azul petróleo": [20, 100, 110],
  "azul marino": [20, 30, 70],
  azul: [30, 80, 170],
  gris: [150, 150, 150],
};

type Rgba = { data: Uint8ClampedArray; width: number; height: number };
type Caja = { x0: number; y0: number; x1: number; y1: number };

let fallos = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  if (!ok) fallos += 1;
  console.log(`  ${ok ? "ok " : "MAL"} ${que}${detalle ? ` — ${detalle}` : ""}`);
  return ok;
}

/** El recorte: gira la FOTO COMPLETA `giroGrados` y recorta después la
 *  caja girada con 8 % de margen (girar un recorte ya hecho le corta las
 *  esquinas: en 03 faltaba la punta del triángulo). Con giro, la caja
 *  verdadera en el recorte es la envolvente de la caja anotada girada: más
 *  holgada que el logotipo, así que (a) y (b) se juzgan sólo hacia afuera. */
async function recortar(
  foto: Buffer,
  caja: [number, number, number, number],
  giro: number,
): Promise<{ img: Rgba; verdad: Caja; holgada: boolean }> {
  const meta = await sharp(foto).metadata();
  const [x0, y0, x1, y1] = caja;
  let plano: Buffer = foto;
  let esquinas = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  if (giro !== 0) {
    plano = await sharp(foto).rotate(giro, { background: "#808080" }).png().toBuffer();
    const m2 = await sharp(plano).metadata();
    const a = (giro * Math.PI) / 180;
    esquinas = esquinas.map(([x, y]) => {
      const rx = x! - meta.width! / 2;
      const ry = y! - meta.height! / 2;
      return [
        m2.width! / 2 + rx * Math.cos(a) - ry * Math.sin(a),
        m2.height! / 2 + rx * Math.sin(a) + ry * Math.cos(a),
      ];
    });
  }
  const bx0 = Math.min(...esquinas.map((e) => e[0]!));
  const by0 = Math.min(...esquinas.map((e) => e[1]!));
  const bx1 = Math.max(...esquinas.map((e) => e[0]!));
  const by1 = Math.max(...esquinas.map((e) => e[1]!));
  const pm = await sharp(plano).metadata();
  const mx = 0.08 * (bx1 - bx0);
  const my = 0.08 * (by1 - by0);
  const L = Math.max(0, Math.round(bx0 - mx));
  const T = Math.max(0, Math.round(by0 - my));
  const R = Math.min(pm.width!, Math.round(bx1 + mx));
  const B = Math.min(pm.height!, Math.round(by1 + my));
  const { data, info } = await sharp(plano)
    .removeAlpha()
    .extract({ left: L, top: T, width: R - L, height: B - T })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    img: { data: new Uint8ClampedArray(data), width: info.width, height: info.height },
    verdad: { x0: bx0 - L, y0: by0 - T, x1: bx1 - L, y1: by1 - T },
    holgada: giro !== 0,
  };
}

function cajaDeTinta(t: Uint8Array, W: number, H: number): Caja | null {
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1)
      if (t[y * W + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

/** Huecos: regiones sin tinta que no tocan la orilla, de ≥ 4 px. */
function huecos(t: Uint8Array, W: number, H: number): number {
  const visto = new Uint8Array(W * H);
  let n = 0;
  for (let i = 0; i < W * H; i += 1) {
    if (t[i] || visto[i]) continue;
    const pila = [i];
    visto[i] = 1;
    let area = 0;
    let orilla = false;
    while (pila.length) {
      const p = pila.pop()!;
      area += 1;
      const x = p % W;
      const y = (p / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) orilla = true;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W])
        if (q >= 0 && q < W * H && !t[q] && !visto[q]) {
          visto[q] = 1;
          pila.push(q);
        }
    }
    if (!orilla && area >= 4) n += 1;
  }
  return n;
}

function dentroDelPoligono(x: number, y: number, v: { x: number; y: number }[]): boolean {
  let d = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const a = v[i]!;
    const b = v[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) d = !d;
  }
  return d;
}

const iouCajas = (a: Caja, b: Caja) => {
  const ix = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
  const iy = Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  const i = ix * iy;
  const u = (a.x1 - a.x0) * (a.y1 - a.y0) + (b.x1 - b.x0) * (b.y1 - b.y0) - i;
  return u > 0 ? i / u : 0;
};

async function variar(img: Rgba, i: number): Promise<Rgba> {
  /* Pseudoazar fijo por índice: la corrida se repite igual. */
  const r = (n: number) => {
    const x = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const escala = 0.5 + r(1);
  const W = Math.max(16, Math.round(img.width * escala));
  const H = Math.max(16, Math.round(img.height * escala));
  let s = sharp(Buffer.from(img.data), {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .removeAlpha()
    .resize(W, H)
    .modulate({ brightness: 0.75 + r(2) * 0.5 });
  if (r(3) < 0.5) s = s.blur(0.3 + r(4) * 0.5);
  const jpg = await s.jpeg({ quality: Math.round(40 + r(5) * 45) }).toBuffer();
  const { data, info } = await sharp(jpg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}

const iouMascaras = (a: Uint8Array, b: Uint8Array) => {
  let i = 0;
  let u = 0;
  for (let p = 0; p < a.length; p += 1) {
    if (a[p] && b[p]) i += 1;
    if (a[p] || b[p]) u += 1;
  }
  return u ? i / u : 1;
};

/** EL LIMPIO, por la ruta real. Corre el pipeline sobre el recorte marcado «ya
 *  recortado» hasta «centrar» (o entero, si `entero`, para el informativo del
 *  vector). Devuelve el limpio (`imagenes.final`) y su máscara EN COORDENADAS
 *  DEL RECORTE. */
function limpioDe(img: Rgba, entero: boolean) {
  const pa = preAnalizar(img);
  const loc: Localizacion = {
    preAnalisis: {
      ...pa,
      hecho: [],
      aplicado: false,
      imagen: img,
      cajaEnSalida: null,
      veredicto: pa.veredicto === "volver-a-tomar" ? "apta" : pa.veredicto,
      resumen: "Eval: recorte a la caja verdadera; no se vuelve a analizar.",
    },
    deteccion: {
      detector: "clasico",
      score: null,
      caja: null,
      cajas: [],
      motivo: "sin-modelo",
      resumen: "eval: caja verdadera",
      contrato: "",
    },
  };
  const it = etapasDelPipeline(loc, { quitarFondo: true });
  let sinFondo: Rgba | null = null;
  let final: Rgba | null = null;
  let px: LogotipoEnPixeles | null = null;
  for (;;) {
    const paso = it.next();
    if (paso.done) {
      px = paso.value;
      break;
    }
    const a = paso.value;
    if (a.tipo !== "termina") continue;
    if (a.etapa.id === "quitar-fondo" && a.imagen) sinFondo = a.imagen;
    if (a.etapa.id === "centrar") {
      final = a.imagen ?? null;
      if (!entero) break;
    }
  }
  if (!sinFondo || !final)
    return { limpio: null, mascara: null, px, veredictoPrevio: pa.veredicto };
  /* La caja del final en el recorte: la misma llamada que hace el pipeline,
   * sobre la misma imagen y máscara. */
  const W = img.width;
  const H = img.height;
  const sf = sinFondo;
  const m0 = Array.from({ length: W * H }, (_, p) => sf.data[p * 4 + 3]! >= 128);
  const al = ajustarAlContorno(sf, m0)!;
  if (al.imagen.width !== final.width || al.imagen.height !== final.height)
    throw new Error("el final no coincide con ajustarAlContorno: la eval ya no sigue a la app");
  const mascara = new Uint8Array(W * H);
  const { x: cx, y: cy } = al.cajaEnEntrada;
  const mg = al.margenPx;
  for (let y = 0; y < final.height; y += 1)
    for (let x = 0; x < final.width; x += 1)
      if (final.data[(y * final.width + x) * 4 + 3]! >= 128) {
        const X = x - mg + cx;
        const Y = y - mg + cy;
        if (X >= 0 && Y >= 0 && X < W && Y < H) mascara[Y * W + X] = 1;
      }
  return { limpio: final, mascara, px, veredictoPrevio: pa.veredicto };
}

/** La paleta de hilos que la app leería del limpio, y sus colores planos. */
async function hilosYPlanos(limpio: Rgba) {
  const t = tamanoParaDetectar(limpio.width, limpio.height);
  const datos = t.seEscala
    ? await sharp(Buffer.from(limpio.data), {
        raw: { width: limpio.width, height: limpio.height, channels: 4 },
      })
        .resize(t.ancho, t.alto, { fit: "fill" })
        .ensureAlpha()
        .raw()
        .toBuffer()
    : Buffer.from(limpio.data);
  const mapa = leerColoresDeDatos({
    data: new Uint8ClampedArray(datos),
    width: t.ancho,
    height: t.alto,
    colorSpace: "srgb",
  } as ImageData);
  const paleta = (mapa?.areas ?? [])
    .map((a) => rgbDeHilo(a.hiloRgb))
    .filter((c): c is [number, number, number] => c !== null);
  const planos = paleta.length ? aColoresPlanos(limpio, paleta) : null;
  /* Cuánto cubre cada hilo de la paleta en los colores planos. */
  const cubre = paleta.map(() => 0);
  let tinta = 0;
  if (planos)
    for (let i = 0; i < planos.data.length; i += 4) {
      if (planos.data[i + 3]! < 128) continue;
      tinta += 1;
      const k = paleta.findIndex(
        (c) =>
          c[0] === planos.data[i] && c[1] === planos.data[i + 1] && c[2] === planos.data[i + 2],
      );
      if (k >= 0) cubre[k]! += 1;
    }
  return { paleta, planos, fraccion: cubre.map((c) => c / Math.max(1, tinta)) };
}

const lum = ([r, g, b]: readonly number[]) => 0.299 * r! + 0.587 * g! + 0.114 * b!;
const hexDe = (c: readonly number[]) =>
  "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
void lum;
void hexDe;
void comprobar;
void huecos;
void dentroDelPoligono;
void iouCajas;
void cajaDeTinta;
void fallos;

/* DIAGNÓSTICO: qué región de la máscara del limpio cambia en las variaciones.
 *   DIAG_FOTO=06 npx tsx evals/logos-de-prueba/diag-06-mascara.ts
 * Escribe salida/diag-<foto>-<i>.png: foto | diferencia (verde = ambas, rojo =
 * sólo base = se perdió, azul = sólo variación = se ganó). */
async function diag() {
  await prepararTrazador();
  const foto = process.env.DIAG_FOTO ?? "06";
  const f = VERDAD.fotos.find((x) => x.archivo.startsWith(foto))!;
  const { img } = await recortar(
    readFileSync(join(BASE, "fotos", f.archivo)),
    f.caja,
    f.giroGrados,
  );
  const W = img.width,
    H = img.height;
  const base = limpioDe(img, false);
  const tinta = base.mascara!;
  const lu = (d: Uint8ClampedArray, p: number) => (d[p * 4]! + d[p * 4 + 1]! + d[p * 4 + 2]!) / 3;
  const sat = (d: Uint8ClampedArray, p: number) =>
    Math.max(d[p * 4]!, d[p * 4 + 1]!, d[p * 4 + 2]!) -
    Math.min(d[p * 4]!, d[p * 4 + 1]!, d[p * 4 + 2]!);
  let nb = 0;
  for (const v of tinta) nb += v;
  console.log(`${f.archivo} ${W}x${H} base tinta ${nb}`);
  const N = Number(process.env.DIAG_N ?? 20);
  const ious: number[] = [];
  for (let i = 0; i < N; i += 1) {
    const r = (n: number) => {
      const x = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    const par = `esc ${(0.5 + r(1)).toFixed(2)} bri ${(0.75 + r(2) * 0.5).toFixed(2)} blur ${r(3) < 0.5 ? (0.3 + r(4) * 0.5).toFixed(2) : "-"} q ${Math.round(40 + r(5) * 45)}`;
    const v = await variar(img, i);
    const lv = limpioDe(v, false);
    const alfa = new Uint8ClampedArray(v.width * v.height * 4);
    if (lv.mascara)
      for (let p = 0; p < lv.mascara.length; p += 1) alfa[p * 4 + 3] = lv.mascara[p] ? 255 : 0;
    const rr = await sharp(Buffer.from(alfa), {
      raw: { width: v.width, height: v.height, channels: 4 },
    })
      .resize(W, H, { fit: "fill" })
      .raw()
      .toBuffer();
    const mv = new Uint8Array(W * H);
    for (let p = 0; p < mv.length; p += 1) mv[p] = rr[p * 4 + 3]! >= 128 ? 1 : 0;
    const iou = iouMascaras(tinta, mv);
    ious.push(iou);
    const cls: Record<string, number> = {
      perdBlanco: 0,
      perdColor: 0,
      perdOscuro: 0,
      ganBlanco: 0,
      ganColor: 0,
      ganOscuro: 0,
    };
    const out = new Uint8ClampedArray(W * H * 4);
    for (let p = 0; p < W * H; p += 1) {
      const L = lu(img.data, p),
        S = sat(img.data, p);
      const k = L > 200 && S < 40 ? "Blanco" : L < 70 ? "Oscuro" : "Color";
      if (tinta[p] && !mv[p]) {
        cls["perd" + k]! += 1;
        out.set([230, 30, 30, 255], p * 4);
      } else if (!tinta[p] && mv[p]) {
        cls["gan" + k]! += 1;
        out.set([30, 80, 230, 255], p * 4);
      } else if (tinta[p]) out.set([60, 170, 60, 255], p * 4);
      else out.set([250, 250, 250, 255], p * 4);
    }
    console.log(`#${i} ${par}  IoU ${iou.toFixed(3)}  ${JSON.stringify(cls)}`);
    if (iou < 0.9 && process.env.DIAG_PNG !== "0") {
      const fot = await sharp(Buffer.from(img.data), { raw: { width: W, height: H, channels: 4 } })
        .png()
        .toBuffer();
      const dif = await sharp(Buffer.from(out), { raw: { width: W, height: H, channels: 4 } })
        .png()
        .toBuffer();
      await sharp({ create: { width: W * 2 + 8, height: H, channels: 3, background: "#202020" } })
        .composite([
          { input: fot, left: 0, top: 0 },
          { input: dif, left: W + 8, top: 0 },
        ])
        .png()
        .toFile(join(SALIDA, `diag-${foto}-${i}.png`));
    }
  }
  console.log(
    `IoU mín ${Math.min(...ious).toFixed(3)}  ≥0.9: ${ious.filter((x) => x >= 0.9).length}/${N}`,
  );
}
/* DIAG_ETAPAS=7,12: blanco conservado tras cada etapa de «quitar-fondo», y la
 * máscara de cada etapa como imagen (salida/etapas-<foto>-<i>.png; i=-1 base). */
async function etapas() {
  const foto = process.env.DIAG_FOTO ?? "06";
  const f = VERDAD.fotos.find((x) => x.archivo.startsWith(foto))!;
  const { img } = await recortar(
    readFileSync(join(BASE, "fotos", f.archivo)),
    f.caja,
    f.giroGrados,
  );
  const ids = [-1, ...process.env.DIAG_ETAPAS!.split(",").map(Number)];
  for (const i of ids) {
    const v = i < 0 ? img : await variar(img, i);
    const N = v.width * v.height;
    const blanco = (p: number) => {
      const d = v.data;
      const mx = Math.max(d[p * 4]!, d[p * 4 + 1]!, d[p * 4 + 2]!);
      const mn = Math.min(d[p * 4]!, d[p * 4 + 1]!, d[p * 4 + 2]!);
      return mx > 190 && mx - mn < 40;
    };
    const sep = separarDelFondoRobusto(v);
    const h = sinHalo(v, sep.mascara);
    const s = sinRayaDeLaOrilla(v.width, v.height, h).mascara;
    const m: [string, boolean[]][] = [
      ["separar", sep.mascara],
      ["sinHalo", h],
      ["sinRaya", s],
    ];
    const cuenta = m.map(([n, k]) => {
      let b = 0,
        t = 0;
      for (let p = 0; p < N; p += 1)
        if (k[p]) {
          t += 1;
          if (blanco(p)) b += 1;
        }
      return `${n} tinta ${t} blanco ${b}`;
    });
    console.log(
      `#${i} ${v.width}x${v.height} ruido ${ruidoDelMarco(v).toFixed(1)} mediana ${sep.pasadasDeMediana} | ${cuenta.join(" | ")}`,
    );
    const paneles = await Promise.all(
      m.map(([, k]) => {
        const o = new Uint8ClampedArray(N * 3);
        for (let p = 0; p < N; p += 1) {
          const c = k[p] ? (blanco(p) ? [230, 30, 30] : [60, 170, 60]) : [250, 250, 250];
          o.set(c, p * 3);
        }
        return sharp(Buffer.from(o), { raw: { width: v.width, height: v.height, channels: 3 } })
          .png()
          .toBuffer();
      }),
    );
    await sharp({
      create: { width: v.width * 3 + 16, height: v.height, channels: 3, background: "#202020" },
    })
      .composite(paneles.map((p, k) => ({ input: p, left: k * (v.width + 8), top: 0 })))
      .png()
      .toFile(join(SALIDA, `etapas-${foto}-${i}.png`));
  }
}
/* DIAG_ENCIERRO=1: histograma del encierro del blanco en las 7 fotos (base). */
async function encierro() {
  const { encierroDelFondo } = await import("@/lib/vector/contraformas");
  for (const f of VERDAD.fotos) {
    const { img } = await recortar(
      readFileSync(join(BASE, "fotos", f.archivo)),
      f.caja,
      f.giroGrados,
    );
    const t0 = performance.now();
    const sep = separarDelFondoRobusto(img);
    const e = encierroDelFondo(img, sep.mascara);
    const ms = performance.now() - t0;
    const hist = new Array(11).fill(0);
    const histF = new Array(11).fill(0);
    for (let p = 0; p < e.length; p += 1) {
      if (e[p]! < 0) continue;
      const b = Math.floor(e[p]! * 10);
      if (sep.mascara[p]) hist[b] += 1;
      else histF[b] += 1;
    }
    console.log(
      `${f.archivo} ${ms.toFixed(0)} ms  inundado por decil ${histF.join(",")} | conservado ${hist.join(",")}`,
    );
    const { blancoEncerrado } = await import("@/lib/vector/contraformas");
    const be = blancoEncerrado(img, sep.mascara);
    let t0n = 0,
      t1n = 0;
    for (let p = 0; p < e.length; p += 1) {
      if (sep.mascara[p]) t0n += 1;
      if (be.mascara[p]) t1n += 1;
    }
    console.log(
      `   blancoEncerrado: contacto ${be.contacto}, cambiados ${be.cambiados}, tinta ${t0n} → ${t1n}`,
    );
  }
}
/* DIAG_CUELLO=i: dónde se detuvo la inundación contra el blanco conservado
 * (salida/cuello-<foto>-<i>.png a 3x: amarillo = blanco conservado que toca
 * fondo inundado; rojo = blanco conservado; gris = tinta). */
async function cuello() {
  const foto = process.env.DIAG_FOTO ?? "06";
  const f = VERDAD.fotos.find((x) => x.archivo.startsWith(foto))!;
  const { img } = await recortar(
    readFileSync(join(BASE, "fotos", f.archivo)),
    f.caja,
    f.giroGrados,
  );
  for (const i of process.env.DIAG_CUELLO!.split(",").map(Number)) {
    const v = i < 0 ? img : await variar(img, i);
    const { width: W, height: H, data: d } = v;
    const m = separarDelFondoRobusto(v).mascara;
    const blanco = (p: number) => Math.min(d[p * 4]!, d[p * 4 + 1]!, d[p * 4 + 2]!) > 190;
    const o = new Uint8ClampedArray(W * H * 3);
    let toque = 0;
    for (let p = 0; p < W * H; p += 1) {
      const x = p % W;
      let c = [255, 255, 255];
      if (m[p] && blanco(p)) {
        const nb = [p - 1, p + 1, p - W, p + W].some(
          (q) => q >= 0 && q < W * H && Math.abs((q % W) - x) <= 1 && !m[q],
        );
        c = nb ? [255, 200, 0] : [230, 40, 40];
        if (nb) toque += 1;
      } else if (m[p]) c = [150, 150, 150];
      else c = [d[p * 4]!, d[p * 4 + 1]!, d[p * 4 + 2]!];
      o.set(c, p * 3);
    }
    /* ¿El corte cae en la rejilla 8x8 del JPEG de origen? (sólo base: el
     * recorte arranca en x=184, y=74 de la foto → filos de bloque en x≡0,
     * y≡6 (mód 8) del recorte). Pares fondo|conservado y su salto de color. */
    if (i < 0) {
      let pares = 0,
        enRejilla = 0,
        saltoMax = 0;
      const saltos: number[] = [];
      const L0 = 184 % 8,
        T0 = 74 % 8;
      for (let p = 0; p < W * H; p += 1) {
        if (!(m[p] && blanco(p))) continue;
        const x = p % W,
          y = (p - x) / W;
        for (const [q, borde] of [
          [p - 1, (x + L0) % 8 === 0],
          [p + 1, (x + 1 + L0) % 8 === 0],
          [p - W, (y + T0) % 8 === 0],
          [p + W, (y + 1 + T0) % 8 === 0],
        ] as [number, boolean][]) {
          if (q < 0 || q >= W * H || m[q]) continue;
          if (Math.abs((q % W) - x) > 1) continue;
          pares += 1;
          if (borde) enRejilla += 1;
          const s = Math.hypot(
            d[p * 4]! - d[q * 4]!,
            d[p * 4 + 1]! - d[q * 4 + 1]!,
            d[p * 4 + 2]! - d[q * 4 + 2]!,
          );
          saltos.push(s);
          saltoMax = Math.max(saltoMax, s);
        }
      }
      saltos.sort((a, b) => a - b);
      console.log(
        `  pares de contacto ${pares}; en filo de bloque 8x8: ${((100 * enRejilla) / pares).toFixed(1)} % (al azar 12.5 %); salto mediana ${saltos[saltos.length >> 1]!.toFixed(1)} p90 ${saltos[Math.floor(saltos.length * 0.9)]!.toFixed(1)}`,
      );
    }
    console.log(`#${i} contacto blanco-conservado/fondo: ${toque} px`);
    await sharp(Buffer.from(o), { raw: { width: W, height: H, channels: 3 } })
      .resize(W * 3, H * 3, { kernel: "nearest" })
      .png()
      .toFile(join(SALIDA, `cuello-${foto}-${i}.png`));
  }
}
if (process.env.DIAG_CUELLO) void cuello();
else if (process.env.DIAG_ENCIERRO) void encierro();
else if (process.env.DIAG_ETAPAS) void etapas();
else void diag();
