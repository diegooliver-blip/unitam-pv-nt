/* Las dos salidas del arte trabajado, y de dónde se rasteriza cada una.
 *
 * ── HAY DOS DESTINOS Y NINGUNO RECIBE EL RECORTE RUIDOSO SI HAY VECTOR ──────
 *
 *   · EL ERP (mostrador): JPG opaco, fondo blanco, 350 px de lado mayor
 *     (`formato-para-el-erp.ts`, `UscManualMedidas.cs:202`). Si hay vector que
 *     pasó la compuerta, los 350 px se pintan DESDE LAS CURVAS: cobertura
 *     exacta por píxel sobre blanco, sin el halo de fondo que arrastra un
 *     recorte de foto reducido. Margen parejo de 1 px por orilla: el arte real
 *     viene recortado al píxel (171 de 210 con 0 px,
 *     `conocimiento/logotipo/07-formato-del-arte.md` §2) y 1 px es la
 *     tolerancia normativa de ese documento; el píxel de más es para que la
 *     orilla antialiasada no quede cortada contra el borde del archivo.
 *
 *   · DISEÑO (paquete de arte): SVG encuadrado + PNG transparente de alta
 *     resolución (`entregable.ts`). Aquí sólo se decide SI el vector puede ser
 *     la fuente: si la compuerta de fidelidad no lo declaró fiel, la fuente
 *     para Diseño es el ORIGINAL y se dice por qué. «La parte de vectores es
 *     técnica»: no se le manda a Diseño un logotipo peor que el que llegó.
 *
 * ── LA PRUEBA DE ZOOM ───────────────────────────────────────────────────────
 *
 * `pruebaDeZoom` compara, en una ventana de pantalla del borde del arte, el PNG
 * ampliado como lo amplía un visor a zoom extremo (vecino más cercano: se ven
 * los píxeles como cuadros) contra el SVG pintado directo a esa escala. Wilcom
 * a 100 % es tamaño real a ≈ 96 ppp; a 2500 % un milímetro son ≈ 94.5 px de
 * pantalla. Si el PNG trae menos px/mm que eso, cada píxel de imagen es un
 * cuadro de más de un píxel de pantalla y la orilla se ve escalonada; el SVG
 * nunca, porque se vuelve a pintar a la escala de la pantalla. */

import type { Fidelidad } from "@/lib/arte-vectorial";
import { encuadrarSvg, planearResolucion } from "@/lib/paquete-arte/entregable";
import { crearLienzo, BLANCO, type ImagenRgba } from "@/lib/paquete-arte/lienzo";
import {
  leerSvg,
  planoDeRaster,
  pintarFranja,
  trabajoDeFranja,
  type LecturaDeSvg,
} from "@/lib/paquete-arte/raster";
import { LADO_DEL_ARCHIVO_DEL_ERP } from "@/lib/formato-para-el-erp";

/* ── ¿El vector puede ser la fuente? ─────────────────────────────────────── */

export type FuenteDelArte = {
  fuente: "vector" | "original";
  motivo: string;
};

/** «fiel» (la compuerta lo midió) o «no-aplica» (el cliente trajo vectores):
 *  el vector manda. Cualquier otra cosa —«revisar», «descartado», o que nadie
 *  corrió la compuerta— y la fuente es lo que llegó. */
export function fuenteDelArte(fidelidad: Fidelidad | null | undefined): FuenteDelArte {
  if (!fidelidad) {
    return {
      fuente: "original",
      motivo: "No hay veredicto de fidelidad: nadie comparó el vector contra lo que llegó.",
    };
  }
  if (fidelidad.veredicto === "fiel" || fidelidad.veredicto === "no-aplica") {
    return { fuente: "vector", motivo: fidelidad.motivo };
  }
  return {
    fuente: "original",
    motivo: `El vector NO pasó la compuerta de fidelidad (${fidelidad.veredicto}): ${fidelidad.motivo}`,
  };
}

/** El pendiente que abre la lista cuando el vector no es la fuente. */
export const pendienteDeFuente = (f: FuenteDelArte, original: string | null): string =>
  `FUENTE PARA DISEÑO: EL ORIGINAL${original ? ` (${original})` : ""}, NO EL VECTOR. ${f.motivo} ` +
  "logo.svg y logo-planos.png van como referencia técnica, sin verificar: no calcar de ellos.";

/* ── El JPG del ERP, desde el vector ─────────────────────────────────────── */

/** 1 px parejo por orilla. Ver cabecera. */
export const MARGEN_DEL_ERP_PX = 1;

export type RgbaDelErp = {
  imagen: ImagenRgba;
  /** px por mm reales con los que se pintó. */
  pxPorMm: number;
  margenPx: number;
  /** Tinta en mm (sin margen). */
  tintaMm: { ancho: number; alto: number };
};

/** El arte del ERP pintado desde las curvas: opaco, fondo blanco, lado mayor
 *  exacto de 350 px, tinta centrada con `margenPx` en las cuatro orillas.
 *  Puro: corre sin navegador. `null` si el SVG no trae tinta. */
export function rgbaDelErpDesdeVector(
  svg: string,
  lado: number = LADO_DEL_ARCHIVO_DEL_ERP,
  margenPx: number = MARGEN_DEL_ERP_PX,
): RgbaDelErp | null {
  const cenido = encuadrarSvg(svg, { anchoMm: 0, altoMm: 0 }, 0);
  if (!cenido) return null;
  const lectura = leerSvg(cenido.svg);
  const mayorMm = Math.max(lectura.anchoMm, lectura.altoMm);
  if (!(mayorMm > 0) || lectura.figuras.length === 0) return null;
  const pxPorMm = (lado - 2 * margenPx) / mayorMm;
  const ancho =
    lectura.anchoMm >= lectura.altoMm
      ? lado
      : Math.max(1, Math.round(lectura.anchoMm * pxPorMm) + 2 * margenPx);
  const alto =
    lectura.altoMm > lectura.anchoMm
      ? lado
      : Math.max(1, Math.round(lectura.altoMm * pxPorMm) + 2 * margenPx);
  const imagen = pintarSobre(lectura, pxPorMm, ancho, alto, true);
  return {
    imagen,
    pxPorMm,
    margenPx,
    tintaMm: { ancho: lectura.anchoMm, alto: lectura.altoMm },
  };
}

/** Pinta la lectura centrada en un lienzo de `ancho × alto`. */
function pintarSobre(
  lectura: LecturaDeSvg,
  pxPorMm: number,
  ancho: number,
  alto: number,
  opaco: boolean,
): ImagenRgba {
  /* Centrado exacto: el sobrante (redondeo incluido) se reparte igual. */
  const offX = (ancho - lectura.anchoMm * pxPorMm) / 2;
  const offY = (alto - lectura.altoMm * pxPorMm) / 2;
  const plano = planoDeRaster(lectura, { pxPorMm, ancho, alto });
  const figuras = plano.figuras.map((f) => ({
    ...f,
    aristas: f.aristas.map((e) => ({
      x0: e.x0 + offX,
      y0: e.y0 + offY,
      x1: e.x1 + offX,
      y1: e.y1 + offY,
      arriba: e.arriba + offY,
      abajo: e.abajo + offY,
    })),
  }));
  const img = crearLienzo(ancho, alto, opaco ? BLANCO : [0, 0, 0, 0]);
  pintarFranja({ ancho, alto, figuras }, 0, alto, img.data, trabajoDeFranja(ancho, alto));
  return img;
}

/* ── La prueba de zoom ───────────────────────────────────────────────────── */

/** Wilcom a 100 %: tamaño real a ≈ 96 ppp. */
export const PX_DE_PANTALLA_POR_MM_AL_100 = 96 / 25.4;

export type ResultadoDeZoom = {
  zoomPct: number;
  pxPantallaPorMm: number;
  pxPngPorMm: number;
  /** Píxeles de pantalla que ocupa cada píxel del PNG. > 1 = se ven cuadros. */
  pantallaPorPixelPng: number;
  /** Error medio de cobertura (0–1) del PNG ampliado contra el SVG, sólo en
   *  los píxeles de orilla de la ventana. 0 = idéntico al vector. */
  errorEnOrilla: number;
  /** El peor píxel de la ventana. */
  errorMaximo: number;
  pixelesDeOrilla: number;
  /** El PNG no se pixela más que el vector a este zoom. */
  aguanta: boolean;
  ventana: { x: number; y: number; lado: number };
};

/** Cobertura 0–1 de la tinta (alfa del lienzo transparente). */
const alfaEn = (img: ImagenRgba, x: number, y: number) =>
  (img.data[(y * img.width + x) * 4 + 3] ?? 0) / 255;

/** Una franja horizontal del arte, pintada a `pxPorMm`, transparente. */
function franja(
  lectura: LecturaDeSvg,
  pxPorMm: number,
  ancho: number,
  alto: number,
  y0: number,
  filas: number,
): ImagenRgba {
  const plano = planoDeRaster(lectura, { pxPorMm, ancho, alto });
  const img = crearLienzo(ancho, filas, [0, 0, 0, 0]);
  pintarFranja(plano, y0, filas, img.data, trabajoDeFranja(ancho, filas));
  return img;
}

/** Compara el PNG de Diseño (con su plan real de resolución) contra el SVG en
 *  una ventana `lado × lado` de pantalla a `zoomPct`, centrada en la primera
 *  orilla que cruza el renglón medio del arte.
 *
 *  `umbral` es el error medio de cobertura en la orilla. En una orilla recta,
 *  un error de cobertura de 0.25 equivale a correr la orilla un cuarto de
 *  píxel de PANTALLA (a 2500 %, ≈ 0.003 mm): invisible. Lo que sí se ve es el
 *  escalón, y eso lo mide `pantallaPorPixelPng`: > 1 y cada píxel del PNG es
 *  un cuadro más grande que el píxel de pantalla. Las dos cosas deben cumplir. */
export function pruebaDeZoom(
  svgEncuadrado: string,
  zoomPct = 2500,
  lado = 256,
  umbral = 0.25,
): ResultadoDeZoom {
  const lectura = leerSvg(svgEncuadrado);
  const plan = planearResolucion(lectura.anchoMm, lectura.altoMm);
  const pxPantallaPorMm = PX_DE_PANTALLA_POR_MM_AL_100 * (zoomPct / 100);
  const anchoPantalla = Math.round(lectura.anchoMm * pxPantallaPorMm);
  const altoPantalla = Math.round(lectura.altoMm * pxPantallaPorMm);

  /* La orilla: el primer cambio de cobertura en el renglón medio, en pantalla. */
  const yMedio = Math.floor(altoPantalla / 2);
  const renglon = franja(lectura, pxPantallaPorMm, anchoPantalla, altoPantalla, yMedio, 1);
  let xOrilla = Math.floor(anchoPantalla / 2);
  for (let x = 0; x < anchoPantalla; x += 1) {
    if (alfaEn(renglon, x, 0) > 0.5) {
      xOrilla = x;
      break;
    }
  }
  const vx = Math.max(0, Math.min(anchoPantalla - lado, xOrilla - lado / 2));
  const vy = Math.max(0, Math.min(altoPantalla - lado, yMedio - lado / 2));

  /* El SVG, directo a la escala de pantalla. */
  const verdad = franja(lectura, pxPantallaPorMm, anchoPantalla, altoPantalla, vy, lado);

  /* El PNG a su resolución real, sólo los renglones que caen en la ventana. */
  const k = plan.pxPorMm / pxPantallaPorMm;
  const pyIni = Math.max(0, Math.floor(vy * k));
  const pyFin = Math.min(plan.altoPx, Math.ceil((vy + lado) * k) + 1);
  const png = franja(lectura, plan.pxPorMm, plan.anchoPx, plan.altoPx, pyIni, pyFin - pyIni);

  let suma = 0;
  let n = 0;
  let peor = 0;
  for (let y = 0; y < lado; y += 1) {
    for (let x = 0; x < lado; x += 1) {
      const v = alfaEn(verdad, vx + x, y);
      /* Vecino más cercano: el centro del píxel de pantalla cae en un píxel del PNG. */
      const px = Math.min(plan.anchoPx - 1, Math.floor((vx + x + 0.5) * k));
      const py = Math.min(pyFin - 1, Math.floor((vy + y + 0.5) * k)) - pyIni;
      const p = alfaEn(png, px, Math.max(0, py));
      const d = Math.abs(v - p);
      if (d > peor) peor = d;
      /* Orilla: donde el vector no es ni vacío ni lleno, o el PNG difiere. */
      if ((v > 0.02 && v < 0.98) || d > 0.02) {
        suma += d;
        n += 1;
      }
    }
  }
  const errorEnOrilla = n > 0 ? suma / n : 0;
  const pantallaPorPixelPng = pxPantallaPorMm / plan.pxPorMm;
  return {
    zoomPct,
    pxPantallaPorMm: Number(pxPantallaPorMm.toFixed(3)),
    pxPngPorMm: Number(plan.pxPorMm.toFixed(3)),
    pantallaPorPixelPng: Number(pantallaPorPixelPng.toFixed(3)),
    errorEnOrilla: Number(errorEnOrilla.toFixed(4)),
    errorMaximo: Number(peor.toFixed(4)),
    pixelesDeOrilla: n,
    aguanta: pantallaPorPixelPng <= 1 && errorEnOrilla <= umbral,
    ventana: { x: vx, y: vy, lado },
  };
}
