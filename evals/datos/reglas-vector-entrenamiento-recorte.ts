/* ENTRENAMIENTO HERRAMIENTA LOGO · la etapa de RECORTE FINO, FONDO, CONTORNO Y TRAZO.
 *
 * Parte de la caja VERDADERA (`verdad.json`), no de la que detecta el
 * pipeline: así se mide esta etapa sin depender de IDENTIFICAR/ENDEREZAR. La
 * foto se gira `giroGrados` alrededor del centro de la caja y se recorta al
 * logotipo con un margen del 8 % por lado. Luego, la ruta real:
 * `compilarVector(recorte, { quitarFondo: true })`.
 *
 * Por foto se verifica:
 *  (a) completo: la caja del vector coincide con la caja verdadera (±4 % del
 *      lado mayor por orilla) y no toca la orilla del recorte;
 *  (b) fondo fuera: tinta del vector FUERA de la caja verdadera ≤ 2 %;
 *  (c) huecos de letra abiertos (mínimo declarado abajo, contado a ojo sobre
 *      la foto) y blancos de diseño conservados (capa clara presente);
 *  (d) hilos: entre n-1 y n+2 con n = colores de la verdad; ninguna capa
 *      grande lejos de todo color nombrado;
 *  (e) curvas: ≥ 50 % de los segmentos del SVG son cúbicas; nodos < 4000;
 *  (f) contorno al ERP: vector → máscara → `contornoDe` → `segmentosDe` →
 *      `xmlDeContorno`; su caja coincide con la del vector (IoU ≥ 0.95) y
 *      encierra ≥ 98 % de la tinta.
 * Y la ESTABILIDAD: 20 variaciones por foto (JPEG q40–85, brillo ±25 %,
 * desenfoque leve, reescala 50–150 %): mismo número de hilos e IoU del vector
 * ≥ 0.9 contra la base. Meta: 99 de 100.
 *
 * Salida visual en `.../entrenamiento-herramienta-logo/salida/NN.png`
 * (recorte | vector 4× sobre magenta | contorno) — no se sube.
 * `ENTRENAMIENTO_VARIACIONES=0` salta la estabilidad. */

import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { compilarVector, prepararTrazador } from "@/lib/vector/compilar";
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
  "07.jpeg": 3, // O, O, P, R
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

/** El vector compilado, dibujado en las coordenadas del recorte ×`k`. */
function svgEnElRecorte(
  c: ReturnType<typeof compilarVector>,
  W: number,
  H: number,
  k: number,
  fondo?: string,
): string {
  const r = c.resultado!;
  const e = c.encaje!;
  const interior = r.svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const s = 1 / e.escalaMmPorPx;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W * k}" height="${H * k}" viewBox="0 0 ${W} ${H}">` +
    (fondo ? `<rect width="${W}" height="${H}" fill="${fondo}"/>` : "") +
    `<g transform="translate(${e.cajaPx.x} ${e.cajaPx.y}) scale(${s})">${interior}</g></svg>`
  );
}

async function rasterizar(svg: string): Promise<Rgba> {
  const { data, info } = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}

const tintaDe = (r: Rgba) => {
  const t = new Uint8Array(r.width * r.height);
  for (let p = 0; p < t.length; p += 1) t[p] = r.data[p * 4 + 3]! >= 128 ? 1 : 0;
  return t;
};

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

async function mascaraEnBase(c: ReturnType<typeof compilarVector>, W: number, H: number, W0: number, H0: number) {
  /* El vector de la variación, dibujado al tamaño del recorte base. */
  const svg = svgEnElRecorte(c, W, H, 1).replace(
    /width="[^"]+" height="[^"]+"/,
    `width="${W0}" height="${H0}"`,
  );
  const r = await sharp(Buffer.from(svg)).resize(W0, H0, { fit: "fill" }).ensureAlpha().raw().toBuffer();
  const t = new Uint8Array(W0 * H0);
  for (let p = 0; p < t.length; p += 1) t[p] = r[p * 4 + 3]! >= 128 ? 1 : 0;
  return t;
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

async function main() {
  await prepararTrazador();
  const tabla: string[] = [];
  let estables = 0;
  let variadas = 0;
  for (const f of VERDAD.fotos) {
    if (SOLO && !SOLO.includes(f.archivo.slice(0, 2))) continue;
    const ruta = join(BASE, "fotos", f.archivo);
    if (!existsSync(ruta)) {
      console.log(`\n${f.archivo}: la foto no está (no se sube al repo) — se salta`);
      continue;
    }
    console.log(`\n${f.archivo}`);
    const { img, verdad, holgada } = await recortar(readFileSync(ruta), f.caja, f.giroGrados);
    const W = img.width;
    const H = img.height;
    const t0 = performance.now();
    const c = compilarVector(img, { quitarFondo: true, ...(process.env.ENTRENAMIENTO_SUAVIZAR === "0" ? { suavizar: false } : {}) });
    const ms = performance.now() - t0;
    const marca: Record<string, boolean> = {};
    if (!c.resultado || !c.encaje) {
      comprobar("el vector sale", false, c.motivo);
      tabla.push(`${f.archivo}  sin vector`);
      continue;
    }
    const r = c.resultado;
    if (process.env.ENTRENAMIENTO_DEPURAR)
      console.log(`  color: ${c.trazo.motivoDeColor}
  descartes: ${JSON.stringify(c.trazo.descartes)}`);
    const tinta = tintaDe(await rasterizar(svgEnElRecorte(c, W, H, 1)));
    const cv = cajaDeTinta(tinta, W, H)!;
    const lado = Math.max(verdad.x1 - verdad.x0, verdad.y1 - verdad.y0);
    const tol = 0.04 * lado;
    const d = [cv.x0 - verdad.x0, cv.y0 - verdad.y0, verdad.x1 - cv.x1, verdad.y1 - cv.y1];
    const tocaOrilla = cv.x0 <= 0 || cv.y0 <= 0 || cv.x1 >= W || cv.y1 >= H;
    /* 07 llena la foto: su margen lo corta la propia foto, no el recorte. */
    const verdadTocaOrilla =
      verdad.x0 <= 1 || verdad.y0 <= 1 || verdad.x1 >= W - 1 || verdad.y1 >= H - 1;
    marca.a = comprobar(
      "(a) logotipo completo, margen parejo",
      d.every((v) => (holgada ? v >= -tol : Math.abs(v) <= tol)) && (!tocaOrilla || verdadTocaOrilla),
      `orillas vs verdad (izq, arr, der, abj) = ${d.map((v) => v.toFixed(0)).join(", ")} px, tol ±${tol.toFixed(0)}`,
    );
    let total = 0;
    let fuera = 0;
    for (let y = 0; y < H; y += 1)
      for (let x = 0; x < W; x += 1)
        if (tinta[y * W + x]) {
          total += 1;
          if (x < verdad.x0 - tol / 2 || x > verdad.x1 + tol / 2 || y < verdad.y0 - tol / 2 || y > verdad.y1 + tol / 2)
            fuera += 1;
        }
    marca.b = comprobar(
      "(b) fondo fuera de la caja",
      fuera / total <= 0.02,
      `${((100 * fuera) / total).toFixed(1)} % de la tinta fuera`,
    );
    const nh = huecos(tinta, W, H);
    const hex = r.capas.map((k) => k.hex);
    const lum = (h: string) => {
      const n = parseInt(h.slice(1), 16);
      return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
    };
    const claro = hex.some((h) => lum(h) > 190);
    marca.c = comprobar(
      "(c) huecos abiertos y blancos de diseño",
      nh >= HUECOS_MINIMOS[f.archivo]! && (!LLEVA_BLANCO(f.colores) || claro),
      `${nh} huecos (mín. ${HUECOS_MINIMOS[f.archivo]}), capa clara: ${claro ? "sí" : "no"}`,
    );
    const n = f.colores.length;
    const rgb = (h: string) => {
      const v = parseInt(h.slice(1), 16);
      return [v >> 16, (v >> 8) & 255, v & 255];
    };
    const paleta = [...f.colores, "gris"].map((nm) => NOMBRADOS[nm]).filter(Boolean) as number[][];
    const areaTotal = r.capas.reduce((a, k) => a + k.areaMm2, 0);
    const inventadas = r.capas.filter((k) => {
      const [R, G, B] = rgb(k.hex);
      const dmin = Math.min(...paleta.map((p) => Math.hypot(R! - p[0]!, G! - p[1]!, B! - p[2]!)));
      return dmin > 120 && k.areaMm2 / areaTotal > 0.03;
    });
    marca.d = comprobar(
      "(d) hilos razonables, sin inventados",
      r.capas.length >= n - 1 && r.capas.length <= n + 2 && inventadas.length === 0,
      `${r.capas.length} hilos (verdad ${n}): ${hex.join(" ")}${inventadas.length ? ` · lejos de lo nombrado: ${inventadas.map((k) => k.hex).join(" ")}` : ""}`,
    );
    const cub = (r.svg.match(/C/g) ?? []).length;
    const lin = (r.svg.match(/L/g) ?? []).length;
    /* Una C trae un tramo; una L puede traer varios pares: se cuentan pares. */
    const tramosC = [...r.svg.matchAll(/C([^A-Za-z]*)/g)].reduce(
      (a, m) => a + Math.max(1, Math.round(m[1]!.trim().split(/[\s,]+/).length / 6)),
      0,
    );
    const tramosL = [...r.svg.matchAll(/L([^A-Za-z]*)/g)].reduce(
      (a, m) => a + Math.max(1, Math.round(m[1]!.trim().split(/[\s,]+/).length / 2)),
      0,
    );
    const fracC = tramosC / Math.max(1, tramosC + tramosL);
    marca.e = comprobar(
      "(e) curvas cúbicas, nodos razonables",
      fracC >= 0.5 && r.nodos < 4000,
      `${(100 * fracC).toFixed(0)} % cúbicas (${cub} C / ${lin} L), ${r.nodos} nodos`,
    );
    const contorno = contornoDe(mascaraDe(W, H, Array.from(tinta, (v) => v === 1)));
    const xml = xmlDeContorno(segmentosDe(contorno.vertices), "PRUEBA", 0, "eval");
    const pts = [...xml.matchAll(/LinIniX="(-?\d+)" LinIniY="(-?\d+)"/g)].map((m) => ({
      x: Number(m[1]),
      y: Number(m[2]),
    }));
    const cc: Caja = {
      x0: Math.min(...pts.map((p) => p.x)),
      y0: Math.min(...pts.map((p) => p.y)),
      x1: Math.max(...pts.map((p) => p.x)),
      y1: Math.max(...pts.map((p) => p.y)),
    };
    let dentro = 0;
    for (let y = 0; y < H; y += 2)
      for (let x = 0; x < W; x += 2)
        if (tinta[y * W + x]) dentro += dentroDelPoligono(x + 0.5, y + 0.5, pts) ? 1 : 0;
    let muestras = 0;
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) muestras += tinta[y * W + x]!;
    const cubre = dentro / Math.max(1, muestras);
    const iouC = iouCajas(cc, cv);
    marca.f = comprobar(
      "(f) contorno al ERP rodea al logotipo",
      pts.length >= 3 && iouC >= 0.95 && cubre >= 0.98,
      `${pts.length} vértices, IoU caja ${iouC.toFixed(3)}, encierra ${(100 * cubre).toFixed(1)} % de la tinta`,
    );

    /* La lámina: recorte | vector 4× sobre magenta | contorno. */
    const AL = 480;
    const png = (b: Buffer | string, raw?: Rgba) =>
      (raw
        ? sharp(Buffer.from(raw.data), { raw: { width: raw.width, height: raw.height, channels: 4 } })
        : sharp(typeof b === "string" ? Buffer.from(b) : b)
      )
        .resize({ height: AL })
        .png()
        .toBuffer();
    const vec4 = svgEnElRecorte(c, W, H, 4, "#ff00ff");
    await sharp(Buffer.from(vec4)).png().toFile(join(SALIDA, `${f.archivo.slice(0, 2)}-vector4x.png`));
    const recB64 = (
      await sharp(Buffer.from(img.data), { raw: { width: W, height: H, channels: 4 } }).png().toBuffer()
    ).toString("base64");
    const poli = pts.map((p) => `${p.x},${p.y}`).join(" ");
    const vcaja = `<rect x="${verdad.x0}" y="${verdad.y0}" width="${verdad.x1 - verdad.x0}" height="${verdad.y1 - verdad.y0}" fill="none" stroke="#00c000" stroke-width="${Math.max(1, W / 300)}" stroke-dasharray="6 4"/>`;
    const cont =
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}">` +
      `<image width="${W}" height="${H}" xlink:href="data:image/png;base64,${recB64}"/>` +
      vcaja +
      `<polygon points="${poli}" fill="none" stroke="#ff00ff" stroke-width="${Math.max(2, W / 200)}"/></svg>`;
    const paneles = [await png("", img), await png(vec4), await png(cont)];
    const anchos = await Promise.all(paneles.map(async (p) => (await sharp(p).metadata()).width!));
    await sharp({
      create: { width: anchos.reduce((a, b) => a + b + 8, 0), height: AL, channels: 3, background: "#202020" },
    })
      .composite(paneles.map((p, i) => ({ input: p, left: anchos.slice(0, i).reduce((a, b) => a + b + 8, 0), top: 0 })))
      .png()
      .toFile(join(SALIDA, `${f.archivo.slice(0, 2)}.png`));

    /* Estabilidad. */
    let ok = 0;
    const ious: number[] = [];
    const hilosV: number[] = [];
    for (let i = 0; i < VARIACIONES; i += 1) {
      const v = await variar(img, i);
      const cvv = compilarVector(v, { quitarFondo: true });
      if (!cvv.resultado || !cvv.encaje) {
        ious.push(0);
        hilosV.push(0);
        continue;
      }
      const iou = iouMascaras(tinta, await mascaraEnBase(cvv, v.width, v.height, W, H));
      ious.push(iou);
      hilosV.push(cvv.resultado.capas.length);
      if (iou >= 0.9 && cvv.resultado.capas.length === r.capas.length) ok += 1;
    }
    estables += ok;
    variadas += VARIACIONES;
    if (VARIACIONES)
      console.log(
        `  estabilidad ${ok}/${VARIACIONES} — IoU mín ${Math.min(...ious).toFixed(2)}, hilos ${[...new Set(hilosV)].join("/")} (base ${r.capas.length})`,
      );
    tabla.push(
      `${f.archivo}  ${"abcdef".split("").map((k) => `${k}:${marca[k] ? "ok" : "MAL"}`).join(" ")}  estab ${ok}/${VARIACIONES}  ${ms.toFixed(0)} ms  $0`,
    );
  }
  console.log("\n" + tabla.join("\n"));
  if (variadas) {
    const pct = (100 * estables) / variadas;
    console.log(`\nEstabilidad: ${estables}/${variadas} = ${pct.toFixed(1)} % (meta 99 %)`);
    comprobar("estabilidad ≥ 99 %", pct >= 99);
  }
  console.log(`\n${fallos === 0 ? "TODO EN VERDE" : `${fallos} comprobación(es) en rojo`}`);
  process.exit(fallos === 0 ? 0 : 1);
}

void main();
