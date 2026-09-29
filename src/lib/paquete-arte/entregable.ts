/* El arte que abre Diseño a 3000–4000 % de zoom · el SVG encuadrado y el PNG
 * que sale de él.
 *
 * PARA QUIÉN. El digitalizador abre el archivo en Wilcom, se va a 3000 % o
 * 4000 % y marca los límites del logotipo. Lo que le estorba a ese zoom es muy
 * concreto: un lienzo más grande que el logotipo (tiene que buscarlo), un
 * margen chueco (no sabe dónde está el centro), un PNG escalado desde 350 px
 * (ve escalones, no orillas) y un halo gris alrededor de cada forma (no sabe
 * dónde termina el color). Este archivo existe para quitar esas cuatro cosas.
 *
 * NADA SE RECALCULA. El encuadre NO toca un solo nodo ni la escala: cambia el
 * `viewBox` y el tamaño físico de la raíz para que el marco sea la caja de la
 * tinta más el mismo margen en las cuatro orillas. La medida del logotipo es la
 * que decidió el ajuste y viaja en el SVG; si la tinta no mide lo que el ajuste
 * declaró, se DICE (`diferenciaConLoDeclarado`), no se corrige a escondidas.
 *
 * LA REGLA DE RESOLUCIÓN, MEDIBLE. En Wilcom, 100 % es tamaño real en pantalla
 * (≈ 96 ppp, 3.8 px por mm). A 4000 %, un milímetro ocupa ≈ 151 px de pantalla.
 * Para que la orilla siga viéndose como orilla hacen falta ≥ 1 px de imagen por
 * cada 2 px de pantalla, así que:
 *
 *   · el lado largo del PNG mide AL MENOS 8000 px, y
 *   · la resolución al tamaño real es AL MENOS 1200 ppp,
 *   · lo que dé más; con un TOPE de 64 megapíxeles, que es lo que un iPad
 *     aguanta pintando por franjas sin tumbar la pestaña. Si el tope manda, la
 *     resolución que de verdad quedó se declara (`topeAplicado`).
 *
 * Un logotipo de pecho de 8 × 7.6 cm queda en ≈ 8000 × 7200 px, ≈ 2400 ppp:
 * a 4000 % cada píxel de imagen ocupa 1.6 px de pantalla.
 *
 * El PNG lleva `pHYs`, así que se importa a su tamaño físico y no a 72 ppp. */

import {
  leerSvg,
  planoDeRaster,
  pintarFranja,
  trabajoDeFranja,
  viewBoxDe,
  type LecturaDeSvg,
  type Punto,
} from "@/lib/paquete-arte/raster";
import { codificarPngPorFranjas } from "@/lib/paquete-arte/png";

/** El margen transparente, igual en las cuatro orillas, en milímetros reales. */
export const MARGEN_MM = 2;

export const PPP_MINIMO = 1200;
export const LADO_LARGO_MINIMO_PX = 8000;
/** Tope del PNG que sale del vector. Por franjas, la memoria no depende de él:
 *  depende del ancho. El tope cuida el tiempo de render y el archivo que Wilcom
 *  tiene que abrir. */
export const TOPE_MEGAPIXELES_VECTOR = 64;
/** Tope del PNG que sale de un ráster escalado. Más bajo porque el escalado sí
 *  necesita la imagen entera en memoria, y porque agrandar un ráster no le
 *  agrega información: pasar de aquí sólo agranda el archivo. */
export const TOPE_MEGAPIXELES_RASTER = 16;

const MM_POR_PULGADA = 25.4;
const redondear = (n: number, d: number) => Number(n.toFixed(d));

export const REGLA_DE_RESOLUCION =
  `Lado largo ≥ ${LADO_LARGO_MINIMO_PX} px y ≥ ${PPP_MINIMO} ppp al tamaño real, lo que dé más; ` +
  `tope ${TOPE_MEGAPIXELES_VECTOR} MP desde el vector y ${TOPE_MEGAPIXELES_RASTER} MP desde un ráster.`;

export type PlanDeResolucion = {
  anchoPx: number;
  altoPx: number;
  pxPorMm: number;
  ppp: number;
  /** `true` cuando el tope de megapíxeles bajó la resolución por debajo de lo
   *  que pide la regla. Se imprime. */
  topeAplicado: boolean;
};

/** La resolución de un lienzo de `anchoMm × altoMm` según la regla. */
export function planearResolucion(
  anchoMm: number,
  altoMm: number,
  topeMegapixeles = TOPE_MEGAPIXELES_VECTOR,
): PlanDeResolucion {
  const largo = Math.max(anchoMm, altoMm, 0.001);
  const pedido = Math.max(PPP_MINIMO / MM_POR_PULGADA, LADO_LARGO_MINIMO_PX / largo);
  const tope = Math.sqrt((topeMegapixeles * 1e6) / Math.max(0.001, anchoMm * altoMm));
  const pxPorMmCrudo = Math.min(pedido, tope);
  /* Se fija el ancho en píxeles enteros y de ahí sale la resolución real: así
   * lo que se declara es exactamente lo que trae el archivo. */
  const anchoPx = Math.max(1, Math.round(anchoMm * pxPorMmCrudo));
  const pxPorMm = anchoPx / Math.max(0.001, anchoMm);
  const altoPx = Math.max(1, Math.round(altoMm * pxPorMm));
  return {
    anchoPx,
    altoPx,
    pxPorMm,
    ppp: pxPorMm * MM_POR_PULGADA,
    topeAplicado: tope < pedido,
  };
}

/* ── La caja de la tinta, exacta ─────────────────────────────────────────── */

export type Caja = { x0: number; y0: number; x1: number; y1: number };

/** Los extremos de una cúbica en un eje: raíces de la derivada en (0, 1). */
function extremosDeCubica(p0: number, c1: number, c2: number, a: number): number[] {
  const d0 = c1 - p0;
  const d1 = c2 - c1;
  const d2 = a - c2;
  const A = d0 - 2 * d1 + d2;
  const B = 2 * (d1 - d0);
  const C = d0;
  const ts: number[] = [];
  if (Math.abs(A) < 1e-12) {
    if (Math.abs(B) > 1e-12) ts.push(-C / B);
  } else {
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const r = Math.sqrt(disc);
      ts.push((-B + r) / (2 * A), (-B - r) / (2 * A));
    }
  }
  return ts
    .filter((t) => t > 0 && t < 1)
    .map((t) => {
      const u = 1 - t;
      return u * u * u * p0 + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t * t * t * a;
    });
}

/** La caja de lo que de verdad se pinta, con las curvas exactas: no la de los
 *  puntos de control, que se salen de la curva, ni la de un muestreo, que se
 *  queda corta. En las unidades de la lectura (mm físicos). */
export function cajaDeTinta(lectura: LecturaDeSvg): Caja | null {
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  const tocar = (x: number, y: number) => {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  };
  for (const f of lectura.figuras) {
    for (const anillo of f.trazos) {
      let punta: Punto = anillo.inicio;
      tocar(punta.x, punta.y);
      for (const t of anillo.tramos) {
        tocar(t.a.x, t.a.y);
        if (t.tipo === "C") {
          const xs = extremosDeCubica(punta.x, t.c1.x, t.c2.x, t.a.x);
          const ys = extremosDeCubica(punta.y, t.c1.y, t.c2.y, t.a.y);
          for (const x of xs) tocar(x, punta.y);
          for (const y of ys) tocar(punta.x, y);
          /* `tocar` con la otra coordenada de la punta sólo amplía el eje que
           * se está midiendo: el otro ya está dentro de la caja por sus
           * propios extremos. */
          for (const x of xs) tocar(x, t.a.y);
          for (const y of ys) tocar(t.a.x, y);
        }
        punta = t.a;
      }
    }
  }
  if (!Number.isFinite(x0)) return null;
  return { x0, y0, x1, y1 };
}

/* ── El SVG encuadrado ───────────────────────────────────────────────────── */

export type SvgEncuadrado = {
  svg: string;
  viewBox: readonly [number, number, number, number];
  /** El archivo entero, margen incluido, en mm reales. */
  anchoMm: number;
  altoMm: number;
  /** Sólo la tinta, en mm reales. */
  arteAnchoMm: number;
  arteAltoMm: number;
  margenMm: number;
  cubicas: number;
  rectas: number;
  /** Tinta menos lo que el ajuste declaró, en mm. Cero es lo esperado; lo que
   *  pase de una décima se declara. */
  diferenciaConLoDeclarado: { anchoMm: number; altoMm: number };
};

const contar = (svg: string, letra: string) =>
  (svg.match(/\sd="[^"]*"/g) ?? []).reduce(
    (s, d) => s + (d.match(new RegExp(`${letra}\\s`, "g")) ?? []).length,
    0,
  );

/** El SVG canónico con el marco ceñido a la tinta y el mismo margen en las
 *  cuatro orillas. `declarado` es la medida del ajuste (`vector.anchoMm/altoMm`),
 *  sólo para compararla: no se usa para escalar. `null` si no hay tinta. */
export function encuadrarSvg(
  svg: string,
  declarado: { anchoMm: number; altoMm: number },
  margenMm = MARGEN_MM,
): SvgEncuadrado | null {
  const lectura = leerSvg(svg);
  const caja = cajaDeTinta(lectura);
  const vb = viewBoxDe(svg);
  if (!caja || !vb || lectura.escala <= 0) return null;

  /* De mm físicos de la lectura a unidades del viewBox original, que es donde
   * viven los nodos y donde se quedan. */
  const s = lectura.escala;
  const dx = (lectura.anchoMm - vb[2] * s) / 2;
  const dy = (lectura.altoMm - vb[3] * s) / 2;
  const u = (mm: number, d: number, origen: number) => (mm - d) / s + origen;
  const m = margenMm / s;
  const vx = u(caja.x0, dx, vb[0]) - m;
  const vy = u(caja.y0, dy, vb[1]) - m;
  const vw = (caja.x1 - caja.x0) / s + 2 * m;
  const vh = (caja.y1 - caja.y0) / s + 2 * m;
  const viewBox = [redondear(vx, 4), redondear(vy, 4), redondear(vw, 4), redondear(vh, 4)] as const;

  const arteAnchoMm = caja.x1 - caja.x0;
  const arteAltoMm = caja.y1 - caja.y0;
  const anchoMm = redondear(viewBox[2] * s, 3);
  const altoMm = redondear(viewBox[3] * s, 3);

  const raiz =
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1"` +
    ` width="${anchoMm}mm" height="${altoMm}mm" viewBox="${viewBox.join(" ")}"` +
    ` data-arte-ancho-mm="${redondear(arteAnchoMm, 3)}" data-arte-alto-mm="${redondear(arteAltoMm, 3)}"` +
    ` data-margen-mm="${margenMm}">` +
    `<desc>Arte a tamaño real: ${redondear(arteAnchoMm, 2)} × ${redondear(arteAltoMm, 2)} mm de tinta, ` +
    `margen transparente de ${margenMm} mm en las cuatro orillas, centrado. Una capa por color.</desc>`;
  const cuerpo = svg.replace(/^[\s\S]*?<svg\b[^>]*>/, "");

  return {
    svg: raiz + cuerpo,
    viewBox,
    anchoMm,
    altoMm,
    arteAnchoMm: redondear(arteAnchoMm, 3),
    arteAltoMm: redondear(arteAltoMm, 3),
    margenMm,
    cubicas: contar(svg, "C"),
    rectas: contar(svg, "L"),
    diferenciaConLoDeclarado: {
      anchoMm: redondear(arteAnchoMm - declarado.anchoMm, 3),
      altoMm: redondear(arteAltoMm - declarado.altoMm, 3),
    },
  };
}

/* ── El PNG, desde el vector ─────────────────────────────────────────────── */

export type PngEntregado = {
  archivo: string;
  origen: "vector" | "raster-escalado";
  anchoPx: number;
  altoPx: number;
  ppp: number | null;
  pxPorMm: number | null;
  /** Lo que mide en mm reales el PNG entero (con margen). */
  anchoMm: number | null;
  altoMm: number | null;
  margenMm: number | null;
  transparente: true;
  escalado: string | null;
  topeAplicado: boolean;
  regla: string;
  bytes: number;
  /** Cuánto tardó el render, en ms. Dato de diagnóstico: no va al JSON. */
  ms: number;
};

export const ARCHIVO_PNG_VECTOR = "logo-planos.png";

/** Lo que el digitalizador necesita saber del archivo ANTES de abrirlo a
 *  3000 %: cuánto mide, con qué margen, a cuántos ppp y de dónde salió. Va en
 *  `ficha-logotipo.json` y en la hoja de arte.
 *
 *  El contrato (`@/lib/paquete-de-arte`) lo declara en `PaqueteArte.entregables`;
 *  la forma se define aquí, junto a quien la produce. */
export type EntregablesDelPaquete = {
  /** `null` cuando no hay vector: no se entrega un SVG que no lo sea. */
  svg: (Omit<SvgEncuadrado, "svg"> & { archivo: "logo.svg" }) | null;
  /** `null` cuando no se pudo generar; el motivo va en `pendientes`. */
  png: Omit<PngEntregado, "ms"> | null;
  /** Qué archivo manda para Diseño. «original» cuando el vector no pasó la
   *  compuerta de fidelidad (`salidas.ts`, `fuenteDelArte`): el vector viaja
   *  como referencia técnica y se dice por qué. */
  fuente?: { fuente: "vector" | "original"; motivo: string };
};

const ahora = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** El PNG del SVG encuadrado: mismo marco, mismo margen, fondo transparente,
 *  renderizado desde las curvas (no desde un ráster) y por franjas. */
export async function pngDesdeVector(
  svgEncuadrado: string,
  topeMegapixeles = TOPE_MEGAPIXELES_VECTOR,
): Promise<{ bytes: Uint8Array; info: PngEntregado }> {
  const t0 = ahora();
  const lectura = leerSvg(svgEncuadrado);
  const plan = planearResolucion(lectura.anchoMm, lectura.altoMm, topeMegapixeles);
  const plano = planoDeRaster(lectura, {
    pxPorMm: plan.pxPorMm,
    ancho: plan.anchoPx,
    alto: plan.altoPx,
  });
  const margen = Number(/data-margen-mm="([\d.]+)"/.exec(svgEncuadrado)?.[1] ?? NaN);
  const trabajo = trabajoDeFranja(plan.anchoPx, 64);
  const bytes = await codificarPngPorFranjas(
    plan.anchoPx,
    plan.altoPx,
    (y0, filas, destino) => pintarFranja(plano, y0, filas, destino, trabajo),
    {
      pxPorMm: plan.pxPorMm,
      textos: {
        Description: `Logotipo a tamano real: ${lectura.anchoMm} x ${lectura.altoMm} mm con margen de ${Number.isFinite(margen) ? margen : "?"} mm. Renderizado desde el vector.`,
        Software: "UNITAM PV-NT paquete de arte",
      },
    },
    64,
  );
  return {
    bytes,
    info: {
      archivo: ARCHIVO_PNG_VECTOR,
      origen: "vector",
      anchoPx: plan.anchoPx,
      altoPx: plan.altoPx,
      ppp: redondear(plan.ppp, 1),
      pxPorMm: redondear(plan.pxPorMm, 4),
      anchoMm: lectura.anchoMm,
      altoMm: lectura.altoMm,
      margenMm: Number.isFinite(margen) ? margen : null,
      transparente: true,
      escalado: null,
      topeAplicado: plan.topeAplicado,
      regla: REGLA_DE_RESOLUCION,
      bytes: bytes.length,
      ms: Math.round(ahora() - t0),
    },
  };
}
