/* ENTRENAMIENTO HERRAMIENTA LOGO · la etapa de RECORTE FINO, FONDO, CONTORNO Y COLOR.
 *
 * POR QUÉ CAMBIÓ (2026-10-05). Esta eval medía TODO sobre el vector
 * (`compilarVector`): caja, tinta fuera, huecos, hilos y estabilidad eran del
 * SVG rasterizado. Desde la DECISIÓN DE DIEGO del 2026-10-04 («el vectorizado
 * no nos sirve», `src/lib/paquete-arte/diseno.ts`) el vector ya no es el
 * producto: lo que recibe Diseño es `logo-recorte.png` (el arte),
 * `logo-limpio.png` (el fondo quitado, del RÁSTER) y `logo-colores-planos.png`
 * (el limpio llevado a la paleta de hilos). El vector sólo viaja como
 * «borrador opcional» si la compuerta lo declara «fiel». Medir el vector era
 * medir un producto que ya no se entrega; ahora se mide el entregable real,
 * con las MISMAS funciones que usa la app (nada se reimplementa aquí):
 *
 *   recorte → `etapasDelPipeline` (la etapa «quitar-fondo»:
 *   `separarDelFondoRobusto` → `sinHalo` → `sinRayaDeLaOrilla` → `sinReflejo`)
 *   → `ajustarAlContorno` = `imagenes.final` = el LIMPIO
 *   (`preparar-logotipo.ts`; `armar.ts` lo manda como `logo-limpio.png`);
 *   limpio → `leerColoresDeDatos` (la lógica de `leerColoresDelArte`, que en
 *   la app lee del final: `leerHilosDelLogotipo`) → `ficha.mapaHilos` →
 *   `rgbDeHilo` → `aColoresPlanos` = `logo-colores-planos.png`.
 *
 * Parte de la caja VERDADERA (`verdad.json`), no de la que detecta el
 * pipeline: así se mide esta etapa sin depender de IDENTIFICAR/ENDEREZAR. La
 * foto se gira `giroGrados` y se recorta al logotipo con 8 % de margen. El
 * pre-análisis del recorte se marca «ya recortado, no se tocó», igual que
 * `ajustarParaElErpDesde` siembra el final: no se recorta el recorte.
 *
 * Por foto se verifica, SOBRE EL LIMPIO:
 *  (a) completo: la caja de la tinta del limpio coincide con la verdadera
 *      (±4 % del lado mayor por orilla) y no toca la orilla del recorte;
 *  (b) fondo fuera: tinta del limpio FUERA de la caja verdadera ≤ 2 %;
 *  (c) huecos de letra LLENOS (Diego, 2026-10-26: «dentro del logo no debe
 *      tomar en cuenta nada»): el limpio no tiene ningún hueco encerrado; lo
 *      de adentro se queda con su color original. Sustituye la regla vieja
 *      de huecos abiertos (`HUECOS_MINIMOS`, que se conserva como registro de
 *      cuántos se abrían). Y blancos de diseño conservados:
 *      si la verdad lleva blanco, los colores planos traen un hilo claro que
 *      cubre ≥ 0.5 % de la tinta (la queja de Burger King: el contorno blanco
 *      de las letras y el blanco entre letras y pan);
 *  (d) hilos: la paleta leída del limpio tiene entre n-1 y n+2 hilos con
 *      n = colores de la verdad; ningún hilo que cubra > 3 % de los colores
 *      planos lejos de todo color nombrado;
 *  (e) INFORMATIVO, no cuenta como falla: % de cúbicas y nodos del vector.
 *      El vector es borrador opcional (decisión 2026-10-04); su calidad la
 *      juzga la compuerta de fidelidad, no esta eval;
 *  (f) contorno al ERP: el alta del NT toma el contorno de la MÁSCARA del
 *      final (`ajustarParaElErpDesde` → `ajustarLogotipo` → `separarDelFondo`
 *      por alfa → `contornoDe` → `segmentosDe`; `alta-nt/armar.ts` lo escribe
 *      con `xmlDeContorno`). Aquí: máscara del limpio → `contornoDe` →
 *      `segmentosDe` → `xmlDeContorno`, a resolución del recorte (la app lo
 *      hace sobre el lienzo de 350 px del ERP: misma figura, otra escala).
 *      Su caja coincide con la del limpio (IoU ≥ 0.95) y encierra ≥ 98 %.
 * Y la ESTABILIDAD: 20 variaciones por foto (JPEG q40–85, brillo ±25 %,
 * desenfoque leve, reescala 50–150 %): mismo número de hilos leídos e IoU de
 * la máscara del limpio ≥ 0.9 contra la base. Meta: 99 de 100.
 *
 * Diferencia declarada con la app: el escalado previo a leer colores lo hace
 * aquí sharp (lanczos) y en la app el lienzo del navegador («high»).
 *
 * Salida visual en `.../entrenamiento-herramienta-logo/salida/NN.png`
 * (recorte | limpio sobre magenta | colores planos + contorno) — no se sube.
 * `ENTRENAMIENTO_VARIACIONES=0` salta la estabilidad. */

import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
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
    soporte?: string;
  }[];
};
const VARIACIONES = Number(process.env.ENTRENAMIENTO_VARIACIONES ?? 20);
const SOLO = process.env.ENTRENAMIENTO_SOLO?.split(",");

/* REGLA VIEJA (sustituida por Diego, 2026-10-26): huecos de letra que se
 * pedían abiertos, contados sobre la foto. Hoy (c) exige 0 huecos; la tabla
 * queda sólo para el reporte. */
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
    const base = limpioDe(img, true);
    const ms = performance.now() - t0;
    const marca: Record<string, boolean> = {};
    if (base.veredictoPrevio === "volver-a-tomar")
      console.log(
        "  (el pre-análisis del recorte decía «volver a tomar»; se siguió como ya recortado)",
      );
    if (!base.limpio || !base.mascara) {
      comprobar(
        "el limpio sale",
        false,
        base.px?.motivoSinVector ?? "sin tinta tras quitar el fondo",
      );
      tabla.push(`${f.archivo}  sin limpio`);
      continue;
    }
    const tinta = base.mascara;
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
      d.every((v) => (holgada ? v >= -tol : Math.abs(v) <= tol)) &&
        (!tocaOrilla || verdadTocaOrilla),
      `orillas vs verdad (izq, arr, der, abj) = ${d.map((v) => v.toFixed(0)).join(", ")} px, tol ±${tol.toFixed(0)}`,
    );
    let total = 0;
    let fuera = 0;
    for (let y = 0; y < H; y += 1)
      for (let x = 0; x < W; x += 1)
        if (tinta[y * W + x]) {
          total += 1;
          if (
            x < verdad.x0 - tol / 2 ||
            x > verdad.x1 + tol / 2 ||
            y < verdad.y0 - tol / 2 ||
            y > verdad.y1 + tol / 2
          )
            fuera += 1;
        }
    marca.b = comprobar(
      "(b) fondo fuera de la caja",
      fuera / total <= 0.02,
      `${((100 * fuera) / total).toFixed(1)} % de la tinta fuera`,
    );
    const { paleta, planos, fraccion } = await hilosYPlanos(base.limpio);
    const nh = huecos(tinta, W, H);
    const claro = paleta
      .map((c, k) => ({ c, f: fraccion[k]! }))
      .filter((x) => lum(x.c) > 190)
      .reduce((a, x) => a + x.f, 0);
    marca.c = comprobar(
      "(c) huecos llenos (Diego, 2026-10-26) y blancos de diseño",
      nh === 0 && (!LLEVA_BLANCO(f.colores) || claro >= 0.005),
      `${nh} huecos encerrados (deben ser 0; antes se pedían ≥ ${HUECOS_MINIMOS[f.archivo]} abiertos), hilo claro en colores planos: ${(100 * claro).toFixed(1)} %${LLEVA_BLANCO(f.colores) ? " (la verdad lleva blanco)" : ""}`,
    );
    const n = f.colores.length;
    /* El soporte que queda DENTRO del logotipo (Diego, 2026-10-26: los huecos
     * se llenan con su color original) también es un color nombrado. */
    const nombrados = [...f.colores, "gris", ...(f.soporte ? [f.soporte] : [])]
      .map((nm) => NOMBRADOS[nm])
      .filter(Boolean) as number[][];
    const inventados = paleta.filter((c, k) => {
      const dmin = Math.min(
        ...nombrados.map((p) => Math.hypot(c[0] - p[0]!, c[1] - p[1]!, c[2] - p[2]!)),
      );
      return dmin > 120 && fraccion[k]! > 0.03;
    });
    marca.d = comprobar(
      "(d) hilos razonables, sin inventados",
      paleta.length >= n - 1 && paleta.length <= n + 2 && inventados.length === 0,
      `${paleta.length} hilos (verdad ${n}): ${paleta.map((c, k) => `${hexDe(c)}·${(100 * fraccion[k]!).toFixed(0)}%`).join(" ")}${inventados.length ? ` · lejos de lo nombrado: ${inventados.map(hexDe).join(" ")}` : ""}`,
    );
    /* (e) INFORMATIVO desde el 2026-10-04: el vector es borrador opcional. */
    const svg = base.px?.svg ?? null;
    if (svg) {
      const tramosC = [...svg.matchAll(/C([^A-Za-z]*)/g)].reduce(
        (a, m) => a + Math.max(1, Math.round(m[1]!.trim().split(/[\s,]+/).length / 6)),
        0,
      );
      const tramosL = [...svg.matchAll(/L([^A-Za-z]*)/g)].reduce(
        (a, m) => a + Math.max(1, Math.round(m[1]!.trim().split(/[\s,]+/).length / 2)),
        0,
      );
      const fracC = tramosC / Math.max(1, tramosC + tramosL);
      console.log(
        `  inf (e) vector (borrador opcional, no cuenta): ${(100 * fracC).toFixed(0)} % cúbicas, ${base.px?.compilado?.resultado?.nodos ?? "?"} nodos`,
      );
    } else console.log(`  inf (e) sin vector: ${base.px?.motivoSinVector ?? "no se trazó"}`);
    const contorno = contornoDe(
      mascaraDe(
        W,
        H,
        Array.from(tinta, (v) => v === 1),
      ),
    );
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
    let muestras = 0;
    for (let y = 0; y < H; y += 2)
      for (let x = 0; x < W; x += 2)
        if (tinta[y * W + x]) {
          muestras += 1;
          dentro += dentroDelPoligono(x + 0.5, y + 0.5, pts) ? 1 : 0;
        }
    const cubre = dentro / Math.max(1, muestras);
    const iouC = iouCajas(cc, cv);
    marca.f = comprobar(
      "(f) contorno al ERP rodea al logotipo",
      pts.length >= 3 && iouC >= 0.95 && cubre >= 0.98,
      `${pts.length} vértices, IoU caja ${iouC.toFixed(3)}, encierra ${(100 * cubre).toFixed(1)} % de la tinta`,
    );

    /* La lámina: recorte | limpio sobre magenta | colores planos + contorno. */
    const AL = 480;
    const aPng = (r: Rgba) =>
      sharp(Buffer.from(r.data), { raw: { width: r.width, height: r.height, channels: 4 } })
        .png()
        .toBuffer();
    const sobre = async (r: Rgba) =>
      sharp({ create: { width: r.width, height: r.height, channels: 4, background: "#ff00ff" } })
        .composite([{ input: await aPng(r) }])
        .png()
        .toBuffer();
    const alto = async (b: Buffer) => sharp(b).resize({ height: AL }).png().toBuffer();
    const fondoPlanos = planos ?? base.limpio;
    const planosB64 = (await sobre(fondoPlanos)).toString("base64");
    const lw = fondoPlanos.width;
    const lh = fondoPlanos.height;
    /* El contorno está en coordenadas del recorte; el limpio, centrado en las suyas. */
    const ox = cv.x0 - Math.round((lw - (cv.x1 - cv.x0)) / 2);
    const oy = cv.y0 - Math.round((lh - (cv.y1 - cv.y0)) / 2);
    const poli = pts.map((p) => `${p.x - ox},${p.y - oy}`).join(" ");
    const cont =
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${lw}" height="${lh}">` +
      `<image width="${lw}" height="${lh}" xlink:href="data:image/png;base64,${planosB64}"/>` +
      `<polygon points="${poli}" fill="none" stroke="#00c000" stroke-width="${Math.max(2, lw / 200)}"/></svg>`;
    const paneles = [
      await alto(await aPng(img)),
      await alto(await sobre(base.limpio)),
      await alto(Buffer.from(cont)),
    ];
    const anchos = await Promise.all(paneles.map(async (p) => (await sharp(p).metadata()).width!));
    await sharp({
      create: {
        width: anchos.reduce((a, b) => a + b + 8, 0),
        height: AL,
        channels: 3,
        background: "#202020",
      },
    })
      .composite(
        paneles.map((p, i) => ({
          input: p,
          left: anchos.slice(0, i).reduce((a, b) => a + b + 8, 0),
          top: 0,
        })),
      )
      .png()
      .toFile(join(SALIDA, `${f.archivo.slice(0, 2)}.png`));

    /* Estabilidad: máscara del limpio y número de hilos leídos. */
    let ok = 0;
    const ious: number[] = [];
    const hilosV: number[] = [];
    for (let i = 0; i < VARIACIONES; i += 1) {
      const v = await variar(img, i);
      const lv = limpioDe(v, false);
      if (!lv.limpio || !lv.mascara) {
        ious.push(0);
        hilosV.push(0);
        continue;
      }
      const alfa = new Uint8ClampedArray(v.width * v.height * 4);
      for (let p = 0; p < lv.mascara.length; p += 1) alfa[p * 4 + 3] = lv.mascara[p] ? 255 : 0;
      const r = await sharp(Buffer.from(alfa), {
        raw: { width: v.width, height: v.height, channels: 4 },
      })
        .resize(W, H, { fit: "fill" })
        .raw()
        .toBuffer();
      const mv = new Uint8Array(W * H);
      for (let p = 0; p < mv.length; p += 1) mv[p] = r[p * 4 + 3]! >= 128 ? 1 : 0;
      const iou = iouMascaras(tinta, mv);
      const nHilos = (await hilosYPlanos(lv.limpio)).paleta.length;
      ious.push(iou);
      hilosV.push(nHilos);
      if (iou >= 0.9 && nHilos === paleta.length) ok += 1;
    }
    estables += ok;
    variadas += VARIACIONES;
    if (VARIACIONES)
      console.log(
        `  estabilidad ${ok}/${VARIACIONES} — IoU mín ${Math.min(...ious).toFixed(2)}, hilos ${[...new Set(hilosV)].join("/")} (base ${paleta.length})`,
      );
    tabla.push(
      `${f.archivo}  ${"abcdf"
        .split("")
        .map((k) => `${k}:${marca[k] ? "ok" : "MAL"}`)
        .join(" ")}  estab ${ok}/${VARIACIONES}  ${ms.toFixed(0)} ms  $0`,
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
