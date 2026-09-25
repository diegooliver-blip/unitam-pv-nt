/* Cuando NO hay vector · el ráster elegido, agrandado con cuidado y declarado.
 *
 * CUÁNDO PASA. En la parada 3 del portal una persona rechazó el vector y eligió
 * el recorte del paso 1 o el logotipo del paso 2, o el trazo no salió
 * (`eleccion-del-arte.ts`). Entonces el arte que viaja es un PNG, y Diseño lo va
 * a abrir al mismo zoom que un vector.
 *
 * LO QUE SE HACE. Se recorta a la tinta (si el PNG trae transparencia), se
 * agranda con Lanczos-3 POR PASOS de a lo más ×2 —un salto de 350 a 8000 px de
 * una vez amplifica el rizo del filtro; por pasos se reparte— y se centra con
 * el mismo margen parejo que el vector. Nunca vecino más cercano: a 3000 %
 * eso son bloques.
 *
 * LO QUE NO SE HACE, Y SE DICE. Agrandar un ráster no le agrega información:
 * las orillas quedan suaves, no nítidas, y la forma es la del ráster. El
 * archivo se llama `logo-escalado-NO-VECTORIAL.png` y su manifiesto dice
 * «no vectorial, escalado». No se finge un vector ni se entrega un SVG que sea
 * un `<image>` envuelto. */

import { ARCHIVO_PNG_NO_VECTORIAL } from "@/lib/paquete-de-arte";
import { decodificarPng, codificarPngPorFranjas } from "@/lib/paquete-arte/png";
import type { ImagenRgba } from "@/lib/paquete-arte/lienzo";
import {
  MARGEN_MM,
  REGLA_DE_RESOLUCION,
  TOPE_MEGAPIXELES_RASTER,
  LADO_LARGO_MINIMO_PX,
  planearResolucion,
  type PngEntregado,
} from "@/lib/paquete-arte/entregable";

/** El nombre vive en el contrato; aquí sólo se le da el nombre local. */
export const ARCHIVO_PNG_RASTER = ARCHIVO_PNG_NO_VECTORIAL;
export const ESCALADO_USADO = "Lanczos-3 por pasos de ×2 como máximo, alfa recto ponderado";

export const DECLARACION_NO_VECTORIAL =
  "NO VECTORIAL, ESCALADO: el PNG sale del ráster elegido en el portal, agrandado con Lanczos por pasos. " +
  "Las orillas son las del ráster, suavizadas; no hay curvas que seguir. Diseño tiene que trazarlo.";

/* ── Lanczos-3, separable, con alfa recto ──────────────────────────────────── */

const LOBULOS = 3;
const sinc = (x: number) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
const lanczos = (x: number) => (Math.abs(x) >= LOBULOS ? 0 : sinc(x) * sinc(x / LOBULOS));

type Pesos = { inicio: Int32Array; cuantos: Int32Array; w: Float32Array; ancho: number };

/** Los pesos de cada píxel de salida sobre la fila (o columna) de entrada. */
function pesos(entrada: number, salida: number): Pesos {
  const escala = salida / entrada;
  const soporte = escala < 1 ? LOBULOS / escala : LOBULOS;
  const filtro = escala < 1 ? escala : 1;
  const ancho = Math.ceil(soporte * 2) + 1;
  const inicio = new Int32Array(salida);
  const cuantos = new Int32Array(salida);
  const w = new Float32Array(salida * ancho);
  for (let o = 0; o < salida; o += 1) {
    const centro = (o + 0.5) / escala - 0.5;
    const a = Math.max(0, Math.ceil(centro - soporte));
    const b = Math.min(entrada - 1, Math.floor(centro + soporte));
    let suma = 0;
    const n = Math.min(ancho, b - a + 1);
    for (let k = 0; k < n; k += 1) {
      const v = lanczos((a + k - centro) * filtro);
      w[o * ancho + k] = v;
      suma += v;
    }
    for (let k = 0; k < n; k += 1) w[o * ancho + k] = (w[o * ancho + k] ?? 0) / (suma || 1);
    inicio[o] = a;
    cuantos[o] = n;
  }
  return { inicio, cuantos, w, ancho };
}

/** Un paso en un eje. El color se pondera por su alfa —si no, un píxel
 *  transparente (negro con alfa 0) mancha de negro la orilla— y se devuelve
 *  en alfa recto. */
function pasoEnEje(img: ImagenRgba, nuevo: number, eje: "x" | "y"): ImagenRgba {
  const w = img.width;
  const h = img.height;
  const ow = eje === "x" ? nuevo : w;
  const oh = eje === "y" ? nuevo : h;
  const p = pesos(eje === "x" ? w : h, nuevo);
  const out = new Uint8ClampedArray(ow * oh * 4);
  const src = img.data;
  const lineas = eje === "x" ? h : w;
  const pasoSrc = eje === "x" ? 4 : w * 4;
  const pasoOut = eje === "x" ? 4 : ow * 4;
  for (let l = 0; l < lineas; l += 1) {
    const baseSrc = eje === "x" ? l * w * 4 : l * 4;
    const baseOut = eje === "x" ? l * ow * 4 : l * 4;
    for (let o = 0; o < nuevo; o += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      const i0 = p.inicio[o] ?? 0;
      const n = p.cuantos[o] ?? 0;
      for (let k = 0; k < n; k += 1) {
        const peso = p.w[o * p.ancho + k] ?? 0;
        const i = baseSrc + (i0 + k) * pasoSrc;
        const pa = peso * (src[i + 3] ?? 0);
        r += pa * (src[i] ?? 0);
        g += pa * (src[i + 1] ?? 0);
        b += pa * (src[i + 2] ?? 0);
        a += pa;
      }
      const j = baseOut + o * pasoOut;
      if (a > 1e-3) {
        out[j] = r / a;
        out[j + 1] = g / a;
        out[j + 2] = b / a;
      }
      out[j + 3] = a;
    }
  }
  return { data: out, width: ow, height: oh };
}

/** De `img` a `ancho × alto`, por pasos de ×2 como máximo. */
export function escalarLanczosPorPasos(img: ImagenRgba, ancho: number, alto: number): ImagenRgba {
  let actual = img;
  for (;;) {
    /* Hacia arriba, de a ×2; hacia abajo el filtro ya ensancha su soporte y
     * basta un paso. */
    const siguienteW = ancho > actual.width ? Math.min(ancho, actual.width * 2) : ancho;
    const siguienteH = alto > actual.height ? Math.min(alto, actual.height * 2) : alto;
    if (siguienteW !== actual.width) actual = pasoEnEje(actual, siguienteW, "x");
    if (siguienteH !== actual.height) actual = pasoEnEje(actual, siguienteH, "y");
    if (actual.width === ancho && actual.height === alto) return actual;
  }
}

/* ── El PNG del ráster elegido ─────────────────────────────────────────────── */

/** La caja de lo que tiene alfa. `null` si la imagen es opaca entera: ahí no
 *  hay orilla que encontrar y se entrega el recorte tal como lo confirmó la
 *  persona. */
function cajaDeAlfa(img: ImagenRgba): { x: number; y: number; w: number; h: number } | null {
  let x0 = img.width;
  let y0 = img.height;
  let x1 = -1;
  let y1 = -1;
  let hayTransparente = false;
  for (let y = 0; y < img.height; y += 1) {
    for (let x = 0; x < img.width; x += 1) {
      const a = img.data[(y * img.width + x) * 4 + 3] ?? 0;
      if (a < 250) hayTransparente = true;
      if (a <= 8) continue;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  if (!hayTransparente || x1 < 0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function recortar(img: ImagenRgba, c: { x: number; y: number; w: number; h: number }): ImagenRgba {
  const data = new Uint8ClampedArray(c.w * c.h * 4);
  for (let y = 0; y < c.h; y += 1) {
    const i = ((c.y + y) * img.width + c.x) * 4;
    data.set(img.data.subarray(i, i + c.w * 4), y * c.w * 4);
  }
  return { data, width: c.w, height: c.h };
}

export type EntradaDelRaster = {
  /** El PNG elegido, en bytes. */
  png: Uint8Array;
  /** La medida del arte que decidió el ajuste (la de la ficha), en mm. `null`
   *  si la ficha no la trae: entonces no hay ppp que declarar. */
  medidaMm: { anchoMm: number; altoMm: number } | null;
  topeMegapixeles?: number;
};

/** El PNG que viaja cuando no hay vector. Lanza si el PNG no se puede leer:
 *  quien llama lo declara, no se entrega un archivo vacío. */
export async function pngDesdeRaster(
  e: EntradaDelRaster,
): Promise<{ bytes: Uint8Array; info: PngEntregado; recortado: boolean }> {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const fuente = await decodificarPng(e.png);
  const caja = cajaDeAlfa(fuente);
  const tinta = caja ? recortar(fuente, caja) : fuente;
  const tope = e.topeMegapixeles ?? TOPE_MEGAPIXELES_RASTER;
  const proporcion = tinta.width / tinta.height;

  let arteW: number;
  let arteH: number;
  let margenPx: number;
  let lienzoW: number;
  let lienzoH: number;
  let pxPorMm: number | null = null;
  let anchoMm: number | null = null;
  let altoMm: number | null = null;
  let topeAplicado = false;

  if (e.medidaMm && e.medidaMm.anchoMm > 0 && e.medidaMm.altoMm > 0) {
    /* CABER, NO ESTIRAR: si la medida de la ficha no tiene la proporción del
     * ráster, el arte se mete sin deformar en esa caja. */
    const k = Math.min(e.medidaMm.anchoMm / tinta.width, e.medidaMm.altoMm / tinta.height);
    const artMmW = tinta.width * k;
    const artMmH = tinta.height * k;
    const plan = planearResolucion(artMmW + 2 * MARGEN_MM, artMmH + 2 * MARGEN_MM, tope);
    pxPorMm = plan.pxPorMm;
    topeAplicado = plan.topeAplicado;
    margenPx = Math.round(MARGEN_MM * pxPorMm);
    arteW = plan.anchoPx - 2 * margenPx;
    arteH = Math.max(1, Math.round(arteW / proporcion));
    lienzoW = plan.anchoPx;
    lienzoH = arteH + 2 * margenPx;
    anchoMm = lienzoW / pxPorMm;
    altoMm = lienzoH / pxPorMm;
  } else {
    /* Sin medida no hay milímetros: el lado largo se lleva a la regla (o al
     * tope) y el margen es una fracción fija del lado largo. */
    const FRACCION = 0.025;
    /* El tope se cuenta con el margen ADENTRO. El margen sale del lado largo,
     * así que el lado corto crece más en proporción: se baja el lado largo
     * hasta que el lienzo entero quepa. */
    const medidas = (largo: number) => {
      const m = Math.round(largo * FRACCION);
      const w = Math.round(proporcion >= 1 ? largo : largo * proporcion);
      const h = Math.round(proporcion >= 1 ? largo / proporcion : largo);
      return { m, w, h, area: (w + 2 * m) * (h + 2 * m) };
    };
    let largo = LADO_LARGO_MINIMO_PX;
    while (largo > 16 && medidas(largo).area > tope * 1e6) largo = Math.floor(largo * 0.995);
    topeAplicado = largo < LADO_LARGO_MINIMO_PX;
    const elegidas = medidas(largo);
    margenPx = elegidas.m;
    arteW = elegidas.w;
    arteH = elegidas.h;
    lienzoW = arteW + 2 * margenPx;
    lienzoH = arteH + 2 * margenPx;
  }

  const escalado = escalarLanczosPorPasos(tinta, arteW, arteH);
  const bytes = await codificarPngPorFranjas(
    lienzoW,
    lienzoH,
    (y0, filas, destino) => {
      for (let f = 0; f < filas; f += 1) {
        const y = y0 + f - margenPx;
        if (y < 0 || y >= arteH) continue;
        const i = y * arteW * 4;
        destino.set(escalado.data.subarray(i, i + arteW * 4), (f * lienzoW + margenPx) * 4);
      }
    },
    {
      ...(pxPorMm ? { pxPorMm } : {}),
      textos: {
        Description:
          "NO VECTORIAL, ESCALADO desde el raster elegido en el portal (Lanczos por pasos).",
        Software: "UNITAM PV-NT paquete de arte",
      },
    },
  );

  return {
    bytes,
    recortado: caja !== null,
    info: {
      archivo: ARCHIVO_PNG_RASTER,
      origen: "raster-escalado",
      anchoPx: lienzoW,
      altoPx: lienzoH,
      ppp: pxPorMm ? Number((pxPorMm * 25.4).toFixed(1)) : null,
      pxPorMm: pxPorMm ? Number(pxPorMm.toFixed(4)) : null,
      anchoMm: anchoMm === null ? null : Number(anchoMm.toFixed(3)),
      altoMm: altoMm === null ? null : Number(altoMm.toFixed(3)),
      margenMm: pxPorMm ? MARGEN_MM : null,
      transparente: true,
      escalado: `${ESCALADO_USADO}, de ${tinta.width} × ${tinta.height} px a ${arteW} × ${arteH} px`,
      topeAplicado,
      regla: REGLA_DE_RESOLUCION,
      bytes: bytes.length,
      ms: Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0),
    },
  };
}
