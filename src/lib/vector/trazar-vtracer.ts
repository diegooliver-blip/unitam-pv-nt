/* vtracer detrás del contrato de `trazar.ts` · de la imagen aplanada a capas.
 *
 * ENTRA LA IMAGEN YA APLANADA A LA PALETA DE HILOS (`aplanarAPaleta`), no la
 * foto: cada píxel vale exactamente uno de los colores de la paleta o es
 * transparente. Así vtracer no inventa colores —su clustering sólo vuelve a
 * encontrar las regiones que ya existen— y el número de capas no se dispara.
 * Además se le impone la paleta (`palette`) para que el hex de cada región sea
 * el nuestro, no uno redondeado por el clustering.
 *
 * SALE `CapaTrazada[]`, en el orden de la paleta y en píxeles de la imagen,
 * igual que con imagetracer: `post-proceso.ts`, `medida.ts` y la compuerta de
 * fidelidad no se enteran de qué motor trazó.
 *
 * LA LIMPIEZA NO ES DE VTRACER. `filterSpeckle` va en 0: vtracer no tira
 * ninguna mancha por su cuenta. Las motas se quitan después en
 * `post-proceso.limpiarRuido`, con área real en mm², y cada una deja acta. Por
 * la misma razón un contorno degenerado (una mancha de un píxel que vtracer
 * devuelve como `M9,2Z`) NO se descarta aquí: viaja con su único punto, cae
 * como «mota» de área cero y queda reportado.
 *
 * `cutout` Y NO `stacked` — MEDIDO (evals/datos/reglas-vector-vtracer.ts):
 * en `stacked` cada forma de abajo se rellena entera por debajo de las de
 * arriba. El contrato del vector es «una capa = un hilo = su área visible»
 * (`CapaDeColor.areaMm2`, `data-area-mm2`), y `post-proceso` funde capas por
 * color y las ordena por área; con `stacked` el área declarada de cada hilo
 * incluiría la tela escondida debajo de otro color —puntada doble que Wilcom
 * cobraría— y un color que vive en dos alturas (el blanco del fondo y el
 * blanco del hueco de la «a») se fundiría en una sola y enterraría el hueco.
 * `cutout` da un mosaico sin encimados y sin costuras: cada región es
 * exactamente la de sus píxeles, que es lo que ya suponía todo lo de abajo.
 * Los números de la comparación están en el reporte del eval. */

import type { Rgb } from "@/lib/logo-compilador";
import type { CapaTrazada, Contorno, Punto } from "@/lib/vector/trazar";
import { motorVtracer, VERSION_DE_VTRACER } from "@/lib/vector/vtracer-motor";

/* ── 1. Los parámetros, con nombre ──────────────────────────────────────── */

export type ParametrosVtracer = {
  hierarchical: "stacked" | "cutout";
  mode: "pixel" | "polygon" | "spline";
  /** Área mínima de mancha en px que vtracer tira. 0: no tira nada. */
  filterSpeckle: number;
  /** Bits por canal para agrupar color. 8: ningún redondeo (la imagen ya
   *  viene en colores exactos de la paleta). */
  colorPrecision: number;
  /** Diferencia de color entre capas del clustering. 0: cada color distinto
   *  de la paleta es su propia capa. */
  layerDifference: number;
  /** Ángulo (grados) a partir del cual un vértice es esquina. */
  cornerThreshold: number;
  /** Largo mínimo de segmento, en px, antes de subdividir. */
  lengthThreshold: number;
  /** Ángulo (grados) para empalmar splines. */
  spliceThreshold: number;
  /** Decimales de las coordenadas del SVG de vtracer. */
  pathPrecision: number;
  /** Cuántas veces se agranda (vecino más cercano) la imagen aplanada antes
   *  de trazar; las coordenadas se regresan a la escala original. */
  sobremuestreo: number;
};

/** LA ELECCIÓN MEDIDA (`evals/datos/reglas-vector-vtracer.ts`, 19 casos, la
 *  compuerta real, 2026-09-25). Confianza mínima / media / nodos medios:
 *
 *    imagetracerjs (antes) ........ 82 % / 97.2 % / 299
 *    cutout spline ×2 (ELEGIDA) ... 82 % / 97.4 % / 434
 *    cutout polygon ×1 ............ 64 % / 96.3 % / 286   ← la foto borrosa cae
 *    cutout spline ×1 ............. 64 % / 96.4 % / 245   ← igual
 *    cutout polygon ×3 ............ 84 % / 96.8 % / 533
 *    cutout pixel ×1 .............. 63 % / 92.3 % / 669   ← la escalera, tal cual
 *    stacked spline ×2 ............ 19 % / 94.2 % / 263, una pieza perdida y
 *                                   hasta 60 % de tela declarada encimada
 *
 *  A escala 1 el trazo de vtracer recorta del orden de medio píxel de cada
 *  orilla; en los huecos chicos (el ojo de la «e» de una foto borrosa o de un
 *  logotipo chico) eso es un tercio de su área. Trazar sobre la imagen
 *  agrandada ×2 (vecino más cercano: no crea colores) lo baja a un cuarto de
 *  píxel. EL COSTO, DECLARADO: +45 % de nodos medios frente a imagetracerjs
 *  (sigue en el orden de la meta de 300 en la mayoría; `muchos-nodos` avisa
 *  cuando no). */
export const PARAMETROS_VTRACER: ParametrosVtracer = {
  hierarchical: "cutout",
  mode: "spline",
  filterSpeckle: 0,
  colorPrecision: 8,
  layerDifference: 0,
  cornerThreshold: 60,
  lengthThreshold: 4,
  spliceThreshold: 45,
  pathPrecision: 3,
  sobremuestreo: 2,
};

export const MUESTRAS_POR_CUBICA = 6;

/* ── 2. Leer el SVG de vtracer ──────────────────────────────────────────── */

const aHex = (c: Rgb): string =>
  `#${[c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/** Los subtrayectos de un `d`, en coordenadas absolutas. Lee lo que vtracer
 *  escribe con `optimize: 0`: M/L/H/V/C/Q/Z, absolutos y relativos. Una curva
 *  se muestrea a polilínea, como hacía `trazar.ts` con las cuadráticas de
 *  imagetracer: la simplificación y el ajuste de curvas son de `post-proceso`. */
export function subtrayectos(d: string, dx = 0, dy = 0): Punto[][] {
  const fichas = d.match(/[MmLlHhVvCcQqZz]|-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  const salida: Punto[][] = [];
  let actual: Punto[] = [];
  let x = 0;
  let y = 0;
  let x0 = 0;
  let y0 = 0;
  let cmd = "";
  let i = 0;
  const num = () => Number(fichas[i++]);
  const hayNumero = () => i < fichas.length && !/^[A-Za-z]$/.test(fichas[i]!);
  const cerrar = () => {
    if (actual.length) salida.push(actual);
    actual = [];
  };
  while (i < fichas.length) {
    if (/^[A-Za-z]$/.test(fichas[i]!)) cmd = fichas[i++]!;
    else if (!cmd) {
      i += 1;
      continue;
    }
    const rel = cmd === cmd.toLowerCase();
    switch (cmd.toUpperCase()) {
      case "M": {
        cerrar();
        const nx = num();
        const ny = num();
        x = rel ? x + nx : nx;
        y = rel ? y + ny : ny;
        x0 = x;
        y0 = y;
        actual.push({ x, y });
        cmd = rel ? "l" : "L"; // pares extra tras M son L
        break;
      }
      case "L": {
        const nx = num();
        const ny = num();
        x = rel ? x + nx : nx;
        y = rel ? y + ny : ny;
        actual.push({ x, y });
        break;
      }
      case "H": {
        const nx = num();
        x = rel ? x + nx : nx;
        actual.push({ x, y });
        break;
      }
      case "V": {
        const ny = num();
        y = rel ? y + ny : ny;
        actual.push({ x, y });
        break;
      }
      case "C": {
        const v = [num(), num(), num(), num(), num(), num()];
        const [c1x, c1y, c2x, c2y, ex, ey] = rel
          ? [x + v[0]!, y + v[1]!, x + v[2]!, y + v[3]!, x + v[4]!, y + v[5]!]
          : (v as [number, number, number, number, number, number]);
        for (let k = 1; k <= MUESTRAS_POR_CUBICA; k += 1) {
          const t = k / MUESTRAS_POR_CUBICA;
          const u = 1 - t;
          actual.push({
            x: u * u * u * x + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * ex,
            y: u * u * u * y + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * ey,
          });
        }
        x = ex;
        y = ey;
        break;
      }
      case "Q": {
        const v = [num(), num(), num(), num()];
        const [cx, cy, ex, ey] = rel
          ? [x + v[0]!, y + v[1]!, x + v[2]!, y + v[3]!]
          : (v as [number, number, number, number]);
        for (let k = 1; k <= MUESTRAS_POR_CUBICA; k += 1) {
          const t = k / MUESTRAS_POR_CUBICA;
          const u = 1 - t;
          actual.push({
            x: u * u * x + 2 * u * t * cx + t * t * ex,
            y: u * u * y + 2 * u * t * cy + t * t * ey,
          });
        }
        x = ex;
        y = ey;
        break;
      }
      case "Z": {
        x = x0;
        y = y0;
        cerrar();
        break;
      }
      default:
        i += 1;
    }
    if (cmd.toUpperCase() === "Z" || !hayNumero()) continue;
  }
  cerrar();
  /* El anillo se cierra solo (`Z`): si el último punto repite el primero, se
   * quita, igual que en los anillos de imagetracer. */
  return salida.map((s) => {
    const q = s.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    if (q.length > 1) {
      const a = q[0]!;
      const b = q[q.length - 1]!;
      if (Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9) q.pop();
    }
    return q;
  });
}

/** ¿Está el punto dentro del anillo? (par-impar). */
function dentro(p: Punto, anillo: readonly Punto[]): boolean {
  let adentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i, i += 1) {
    const a = anillo[i]!;
    const b = anillo[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      adentro = !adentro;
  }
  return adentro;
}

/** Un punto que con seguridad cae DENTRO del anillo (y no sobre su orilla):
 *  el centro de un píxel pegado al primer vértice. Sirve para decidir si un
 *  anillo es hueco de otro sin depender del sentido de giro que use vtracer. */
function puntoInterior(anillo: readonly Punto[]): Punto | null {
  const a = anillo[0];
  if (!a || anillo.length < 3) return null;
  for (const [ox, oy] of [
    [0.5, 0.5],
    [-0.5, 0.5],
    [0.5, -0.5],
    [-0.5, -0.5],
  ] as const) {
    const p = { x: a.x + ox, y: a.y + oy };
    if (dentro(p, anillo)) return p;
  }
  return null;
}

/** Los anillos de UN `<path>` de vtracer, con `hueco` resuelto por
 *  contención: un anillo es hueco si queda dentro de un número impar de los
 *  otros anillos del mismo trayecto. Es exactamente la regla `evenodd` con la
 *  que `post-proceso` pinta la capa, así que el hueco sale donde se ve. */
function contornosDe(anillos: Punto[][]): Contorno[] {
  return anillos.map((anillo, i) => {
    const p = puntoInterior(anillo);
    let n = 0;
    if (p) anillos.forEach((otro, j) => j !== i && otro.length >= 3 && dentro(p, otro) && (n += 1));
    return { puntos: anillo, hueco: n % 2 === 1 };
  });
}

/** Vecino más cercano: cada píxel se vuelve un bloque f×f del mismo color.
 *  No crea colores (la imagen sigue siendo la paleta exacta). */
function agrandar(plano: Uint8ClampedArray, ancho: number, alto: number, f: number): Uint8Array {
  const A = ancho * f;
  const salida = new Uint8Array(A * alto * f * 4);
  const u32 = new Uint32Array(salida.buffer);
  const src = new Uint32Array(plano.buffer, plano.byteOffset, ancho * alto);
  for (let y = 0; y < alto * f; y += 1) {
    const fila = ((y / f) | 0) * ancho;
    for (let x = 0; x < A; x += 1) u32[y * A + x] = src[fila + ((x / f) | 0)]!;
  }
  return salida;
}

/* ── 3. El trazo ────────────────────────────────────────────────────────── */

export type TrazoDeVtracer = {
  capas: CapaTrazada[];
  /** Nombre del motor y parámetros, para declararlo en el trazo. */
  motor: string;
  ms: number;
};

/** Traza la imagen aplanada con vtracer. `null` si el motor no está cargado:
 *  quien llama decide el respaldo y lo marca. Lanza si vtracer falla a media
 *  llamada (también cae al respaldo, marcado). */
export function trazarConVtracer(
  plano: Uint8ClampedArray,
  ancho: number,
  alto: number,
  paleta: readonly Rgb[],
  pixelesPorColor: readonly number[],
  parametros: Partial<ParametrosVtracer> = {},
): TrazoDeVtracer | null {
  const motor = motorVtracer();
  if (!motor) return null;
  const p = { ...PARAMETROS_VTRACER, ...parametros };
  const t0 = performance.now();
  const f = Math.max(1, Math.round(p.sobremuestreo));
  const svg = motor.vectorizarRgba(
    f === 1
      ? new Uint8Array(plano.buffer, plano.byteOffset, plano.byteLength)
      : agrandar(plano, ancho, alto, f),
    ancho * f,
    alto * f,
    {
      clustering: "color-cluster",
      hierarchical: p.hierarchical,
      mode: p.mode,
      filterSpeckle: p.filterSpeckle,
      colorPrecision: p.colorPrecision,
      layerDifference: p.layerDifference,
      cornerThreshold: p.cornerThreshold,
      lengthThreshold: p.lengthThreshold,
      spliceThreshold: p.spliceThreshold,
      pathPrecision: p.pathPrecision,
      palette: paleta.map(aHex),
      optimize: 0,
    },
  );
  const ms = performance.now() - t0;

  /* Cada `<path>` es una región de un color. Se agrupan por color en el orden
   * de la paleta; un hex que no está en la paleta (no debería pasar: la
   * imagen ya viene aplanada) se asigna al más cercano y se dice en `motor`. */
  const indice = new Map(paleta.map((c, i) => [aHex(c), i] as const));
  const porColor: Contorno[][] = paleta.map(() => []);
  let ajenos = 0;
  for (const m of svg.matchAll(/<path\b([^>]*)\/?>/g)) {
    const attrs = m[1] ?? "";
    const d = /\sd="([^"]*)"/.exec(attrs)?.[1];
    const fill = /\sfill="([^"]*)"/.exec(attrs)?.[1]?.toLowerCase();
    if (!d || !fill) continue;
    const t = /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/.exec(attrs);
    const dx = t ? Number(t[1]) : 0;
    const dy = t ? Number(t[2]) : 0;
    let c = indice.get(fill);
    if (c === undefined) {
      ajenos += 1;
      const rgb = {
        r: parseInt(fill.slice(1, 3), 16),
        g: parseInt(fill.slice(3, 5), 16),
        b: parseInt(fill.slice(5, 7), 16),
      };
      let mejor = 0;
      let mejorD = Infinity;
      paleta.forEach((q, i) => {
        const dd = (q.r - rgb.r) ** 2 + (q.g - rgb.g) ** 2 + (q.b - rgb.b) ** 2;
        if (dd < mejorD) {
          mejorD = dd;
          mejor = i;
        }
      });
      c = mejor;
    }
    const anillos = subtrayectos(d, dx, dy).map((a) =>
      f === 1 ? a : a.map((q) => ({ x: q.x / f, y: q.y / f })),
    );
    porColor[c]!.push(...contornosDe(anillos));
  }

  const capas: CapaTrazada[] = [];
  paleta.forEach((color, c) => {
    const contornos = porColor[c]!.filter((x) => x.puntos.length >= 1);
    if (contornos.length === 0) return;
    capas.push({ rgb: color, hex: aHex(color), contornos, pixeles: pixelesPorColor[c] ?? 0 });
  });

  return {
    capas,
    motor:
      `vtracer ${VERSION_DE_VTRACER} (${p.hierarchical}, ${p.mode}, ×${f})` +
      (ajenos
        ? `; ${ajenos} región(es) con un color fuera de la paleta, asignadas al más cercano`
        : ""),
    ms,
  };
}
