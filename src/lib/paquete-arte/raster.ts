/* Leer el SVG canónico y volverlo píxeles o figuras, sin navegador.
 *
 * SE PUEDE PORQUE EL SVG ES APLANADO. `post-proceso.ts` lo garantiza y
 * `esAplanado` lo comprueba: cada `<path>` es relleno puro, en coordenadas
 * absolutas de milímetro, con `M x y L x y … Z` y nada más. No hay curvas, ni
 * transformaciones, ni degradados, ni bitmaps. Eso convierte «interpretar SVG»
 * —que es un trabajo enorme— en «leer polígonos», que cabe en este archivo.
 *
 * LAS CÚBICAS (`C`) SÍ SE LEEN: el compilador las emite con `curvas: true`, y
 * aquí cada una se muestrea con `aplanarAnillo` (`vector/bezier.ts`) en
 * `MUESTRAS_POR_CUBICA` puntos. Lo demás que no entiende lo devuelve en
 * `noEntendido` y quien llame lo declara. Nunca dibuja de menos en silencio. */

import {
  crearLienzo,
  mezclar,
  colorDeHex,
  type ImagenRgba,
  type Rgba,
} from "@/lib/paquete-arte/lienzo";
import { aplanarAnillo } from "@/lib/vector/bezier";

export type Punto = { x: number; y: number };

export type Figura = {
  /** El color de relleno tal como viene del SVG. */
  hex: string;
  /** Cada anillo cerrado, en milímetros. El relleno es par-impar, así que un
   *  anillo dentro de otro es un hueco. */
  anillos: readonly (readonly Punto[])[];
};

export type LecturaDeSvg = {
  anchoMm: number;
  altoMm: number;
  figuras: readonly Figura[];
  /** Comandos de trazado que este lector no cubre. Vacío con el SVG que produce
   *  este proyecto; si deja de estarlo, hay que enterarse. */
  noEntendido: readonly string[];
};

const NUMERO = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;

/** Puntos por cúbica al leerla como polígono. A 8 px/mm y con curvas de pocos
 *  milímetros, 16 tramos ya no se distinguen de la curva. */
export const MUESTRAS_POR_CUBICA = 16;

function anillosDeD(d: string, noEntendido: string[]): Punto[][] {
  const anillos: Punto[][] = [];
  let actual: Punto[] = [];
  let punta: Punto = { x: 0, y: 0 };
  const cerrar = () => {
    if (actual.length >= 3) anillos.push(actual);
    actual = [];
  };
  const partes = d.match(/[A-Za-z][^A-Za-z]*/g) ?? [];
  for (const parte of partes) {
    const comando = parte[0] ?? "";
    const numeros = (parte.slice(1).match(NUMERO) ?? []).map(Number);
    if (comando === "M" || comando === "L") {
      /* Un `M` a media figura abre un anillo nuevo: no se une al anterior. */
      if (comando === "M") cerrar();
      for (let i = 0; i + 1 < numeros.length; i += 2) {
        punta = { x: numeros[i] ?? 0, y: numeros[i + 1] ?? 0 };
        actual.push(punta);
      }
    } else if (comando === "C") {
      for (let i = 0; i + 5 < numeros.length; i += 6) {
        const c1 = { x: numeros[i] ?? 0, y: numeros[i + 1] ?? 0 };
        const c2 = { x: numeros[i + 2] ?? 0, y: numeros[i + 3] ?? 0 };
        const a = { x: numeros[i + 4] ?? 0, y: numeros[i + 5] ?? 0 };
        const tramo = aplanarAnillo(
          { inicio: punta, tramos: [{ tipo: "C", c1, c2, a }] },
          MUESTRAS_POR_CUBICA,
        );
        if (actual.length === 0) actual.push(punta);
        actual.push(...tramo.slice(1));
        punta = a;
      }
    } else if (comando === "Z" || comando === "z") {
      cerrar();
    } else {
      noEntendido.push(comando);
    }
  }
  cerrar();
  return anillos;
}

export function leerSvg(svg: string): LecturaDeSvg {
  const noEntendido: string[] = [];
  const vb = /viewBox="([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  const anchoMm = Number(vb?.[3] ?? 0);
  const altoMm = Number(vb?.[4] ?? 0);

  const figuras: Figura[] = [];
  const paths = svg.match(/<path[^>]*\/>/g) ?? [];
  for (const p of paths) {
    const hex = /fill="([^"]*)"/.exec(p)?.[1] ?? "#000000";
    const d = /\sd="([^"]*)"/.exec(p)?.[1] ?? "";
    const anillos = anillosDeD(d, noEntendido);
    if (anillos.length > 0) figuras.push({ hex, anillos });
  }

  return { anchoMm, altoMm, figuras, noEntendido: [...new Set(noEntendido)] };
}

/* ── El rasterizador ─────────────────────────────────────────────────────── */

const SUBMUESTRAS = 4;

export type OpcionesDeRaster = {
  /** Cuántos píxeles por milímetro. 8 px/mm ≈ 200 dpi: suficiente para que
   *  Diseño vea el arte y liviano para adjuntarlo. */
  pxPorMm?: number;
  /** `null` deja el fondo transparente, que es lo correcto para un logotipo. */
  fondo?: Rgba | null;
  margenMm?: number;
};

/** El SVG aplanado, en píxeles. Relleno par-impar y antialias por submuestreo:
 *  sin él, un contorno diagonal se ve como escalera y Diseño cree que el vector
 *  salió mal cuando el que salió mal es el PNG. */
export function rasterizarFiguras(
  lectura: LecturaDeSvg,
  opciones: OpcionesDeRaster = {},
): ImagenRgba {
  const pxPorMm = opciones.pxPorMm ?? 8;
  const margen = (opciones.margenMm ?? 0) * pxPorMm;
  const ancho = Math.max(1, Math.round(lectura.anchoMm * pxPorMm + margen * 2));
  const alto = Math.max(1, Math.round(lectura.altoMm * pxPorMm + margen * 2));
  const img = crearLienzo(ancho, alto, opciones.fondo ?? [0, 0, 0, 0]);

  const cobertura = new Float32Array(ancho * alto);

  for (const figura of lectura.figuras) {
    cobertura.fill(0);
    const color = colorDeHex(figura.hex);

    type Arista = { x0: number; y0: number; x1: number; y1: number };
    const aristas: Arista[] = [];
    let yMin = Number.POSITIVE_INFINITY;
    let yMax = Number.NEGATIVE_INFINITY;
    for (const anillo of figura.anillos) {
      for (let i = 0; i < anillo.length; i += 1) {
        const a = anillo[i];
        const b = anillo[(i + 1) % anillo.length];
        if (!a || !b) continue;
        const x0 = a.x * pxPorMm + margen;
        const y0 = a.y * pxPorMm + margen;
        const x1 = b.x * pxPorMm + margen;
        const y1 = b.y * pxPorMm + margen;
        if (y0 === y1) continue;
        aristas.push({ x0, y0, x1, y1 });
        yMin = Math.min(yMin, y0, y1);
        yMax = Math.max(yMax, y0, y1);
      }
    }
    if (aristas.length === 0) continue;

    const desde = Math.max(0, Math.floor(yMin));
    const hasta = Math.min(alto - 1, Math.ceil(yMax));
    const cruces: number[] = [];

    for (let py = desde; py <= hasta; py += 1) {
      for (let s = 0; s < SUBMUESTRAS; s += 1) {
        const y = py + (s + 0.5) / SUBMUESTRAS;
        cruces.length = 0;
        for (const e of aristas) {
          const arriba = Math.min(e.y0, e.y1);
          const abajo = Math.max(e.y0, e.y1);
          if (y < arriba || y >= abajo) continue;
          cruces.push(e.x0 + ((y - e.y0) / (e.y1 - e.y0)) * (e.x1 - e.x0));
        }
        if (cruces.length < 2) continue;
        cruces.sort((a, b) => a - b);
        for (let i = 0; i + 1 < cruces.length; i += 2) {
          const xa = Math.max(0, cruces[i] ?? 0);
          const xb = Math.min(ancho, cruces[i + 1] ?? 0);
          if (xb <= xa) continue;
          const primero = Math.floor(xa);
          const ultimo = Math.min(ancho - 1, Math.ceil(xb) - 1);
          for (let px = primero; px <= ultimo; px += 1) {
            const izq = Math.max(xa, px);
            const der = Math.min(xb, px + 1);
            if (der <= izq) continue;
            cobertura[py * ancho + px] =
              (cobertura[py * ancho + px] ?? 0) + (der - izq) / SUBMUESTRAS;
          }
        }
      }
    }

    for (let py = desde; py <= hasta; py += 1) {
      for (let px = 0; px < ancho; px += 1) {
        const c = cobertura[py * ancho + px] ?? 0;
        if (c <= 0.002) continue;
        mezclar(img, px, py, [color[0], color[1], color[2], Math.round(Math.min(1, c) * 255)]);
      }
    }
  }

  return img;
}

export const rasterizarSvgPlano = (svg: string, opciones: OpcionesDeRaster = {}): ImagenRgba =>
  rasterizarFiguras(leerSvg(svg), opciones);
