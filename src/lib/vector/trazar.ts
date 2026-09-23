/* De píxeles a contornos · el trazo.
 *
 * QUÉ HACE Y QUÉ NO. Entra un PNG ya recortado (el `01-recorte` del pipeline)
 * como bytes RGBA, y sale geometría: una lista de contornos por color, todavía
 * en píxeles. **Aquí no hay milímetros.** El escalado al lienzo, la limpieza,
 * la simplificación y el SVG final son de `post-proceso.ts`; separar las dos
 * cosas es lo que permite probar el trazo sin arrastrar la política de bordado.
 *
 * LOS COLORES NO SE DECIDEN AQUÍ. `colorthief.ts` es un puerto exacto del motor
 * de color del propio ERP (`ImageColorDetector.cs` + `Mmcq`). La paleta sale de
 * ahí y se le IMPONE a imagetracer (`options.pal`), para que los colores del
 * vector sean los mismos que el ERP habría elegido sobre la misma imagen. Si el
 * vectorizador eligiera su propia paleta, el mapa de hilos del vector y el del
 * ERP dirían cosas distintas sobre el mismo logotipo.
 *
 * DOS TRAMPAS DEL PAQUETE, YA DESACTIVADAS:
 *
 *  · `colorquantcycles` vale 3 por omisión y a partir de la segunda vuelta
 *    PROMEDIA la paleta que se le impuso. Con 3 la paleta deja de ser la del
 *    ERP sin avisar. Aquí va en 1.
 *  · `pathomit` vale 8 por omisión y tira, en silencio, toda ruta con menos de
 *    ocho puntos. Eso es borrar formas del cliente sin decirlo. Aquí va en 0 y
 *    la limpieza de ruido se hace después, con área real en mm² y reportando
 *    pieza por pieza qué se quitó.
 */

import ImageTracer, { type ColorRgba, type SegmentoTrazado } from "imagetracerjs";
import { paletaColorThief, COLOR_COUNT_DEL_ERP, QUALITY_DEL_ERP } from "@/lib/colorthief";
import { distanciaRgb, type Rgb } from "@/lib/logo-compilador";
import { mascaraDe } from "@/lib/logo-trazo";
import type { Mascara } from "@/lib/mascara";

/* ── 1. Los tipos ────────────────────────────────────────────────────────── */

export type Punto = { x: number; y: number };

/** Un contorno cerrado, en píxeles de la imagen de entrada. `hueco` distingue
 *  el agujero de la letra O de su borde exterior: los dos viajan en la misma
 *  capa y se resuelven con `fill-rule="evenodd"`. */
export type Contorno = {
  puntos: readonly Punto[];
  hueco: boolean;
};

export type CapaTrazada = {
  rgb: Rgb;
  hex: string;
  contornos: readonly Contorno[];
  /** Píxeles de la imagen que cayeron en este color. Es lo que decide si una
   *  pieza es un fragmento de uno o dos píxeles. */
  pixeles: number;
};

export type Trazo = {
  anchoPx: number;
  altoPx: number;
  /** La paleta tal como la devolvió el motor del ERP, ya sin repetidos. */
  paleta: readonly Rgb[];
  capas: readonly CapaTrazada[];
  k: number;
  /** Qué parte de los píxeles muestreados aporta cada color, en el orden de la
   *  paleta. Es la curva sobre la que se buscó el codo; se guarda para poder
   *  explicar por qué salió ese `k`. */
  aporte: readonly number[];
};

/* ── 2. El codo ──────────────────────────────────────────────────────────── */

/** Un logotipo de bordado es arte plano: rara vez pasa de ocho hilos, y por
 *  debajo de dos no hay logotipo que trazar.
 *
 *  Ocho no es casualidad: es el mismo número que `colores-para-advertir` de
 *  `datos-reales/negocio/bordabilidad.json`, el umbral a partir del cual el
 *  cambio de hilo domina el costo. Con el tope aquí, el compilador nunca
 *  produce un arte que cruce ese umbral por su cuenta. */
export const K_MINIMO = 2;
export const K_MAXIMO = 8;

/** EL UMBRAL CON NOMBRE. Un color que aporta menos de esta parte de los píxeles
 *  muestreados ya no es un color del logotipo: es el borde suavizado entre dos
 *  colores que sí lo son. Tres por ciento sobre la imagen recortada es, a 8 cm
 *  de ancho, una región de unos 19 mm²: por encima de eso una mancha se ve a
 *  simple vista, por debajo es orilla. */
export const GANANCIA_MINIMA_DEL_CODO = 0.03;

const aHex = (c: Rgb): string =>
  `#${[c.r, c.g, c.b]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/** Dos cajas de MMCQ pueden promediar el mismo color, y el ERP las deja
 *  repetidas a propósito (`paletaColorThief` no limpia nada). Para trazar sí
 *  estorban: dos capas idénticas serían dos `<g>` con el mismo `data-hex` y el
 *  mismo hilo. Se conserva la PRIMERA aparición, así que el orden del ERP se
 *  respeta. */
function sinRepetidos(
  colores: readonly { color: Rgb; poblacion: number }[],
): { color: Rgb; poblacion: number }[] {
  const vistos = new Map<string, { color: Rgb; poblacion: number }>();
  for (const c of colores) {
    const llave = aHex(c.color);
    const ya = vistos.get(llave);
    if (ya) ya.poblacion += c.poblacion;
    else vistos.set(llave, { color: c.color, poblacion: c.poblacion });
  }
  return [...vistos.values()];
}

export type EleccionDeK = {
  k: number;
  paleta: readonly Rgb[];
  /** Aporte de cada color de la paleta completa (hasta `K_MAXIMO`), no sólo de
   *  los `k` elegidos. */
  aporte: readonly number[];
  motivo: string;
};

/** Cuántos colores tiene de verdad este logotipo.
 *
 * La paleta y su ORDEN salen enteros del motor del ERP: lo único que se decide
 * aquí es dónde cortar. Se corta en el primer color, a partir del segundo, que
 * aporta menos de `GANANCIA_MINIMA_DEL_CODO`. */
export function elegirK(
  datos: Uint8ClampedArray | readonly number[],
  ancho: number,
  alto: number,
  opciones: { mascara?: Mascara } = {},
): EleccionDeK {
  /* LA ÚNICA DESVIACIÓN DEL ERP, Y ES A SABIENDAS. El ERP le pasa a ColorThief
   * el bitmap COMPLETO (`AccionesLogotipos.cs:3481-3484`): no tiene máscara, así
   * que el fondo compite como hilo. Aquí, cuando la persona ya decidió quitar el
   * fondo, ese fondo no es arte y gastar en él una de las ocho ranuras de la
   * paleta sería regalar un hilo. `colorthief.ts` dejó `soloLogotipo` escrito
   * justo para este caso y con esta advertencia: con la máscara puesta, la
   * paleta YA NO coincide píxel por píxel con la del ERP. Sin máscara —que es lo
   * que pasa cuando el fondo se conserva— coincide exacto. */
  const cuantizados = paletaColorThief(datos, ancho, alto, {
    colorCount: COLOR_COUNT_DEL_ERP,
    quality: QUALITY_DEL_ERP,
    ignoreWhite: false,
    ...(opciones.mascara ? { soloLogotipo: mascaraDe(ancho, alto, opciones.mascara) } : {}),
  });

  const unicos = sinRepetidos(cuantizados).slice(0, K_MAXIMO);
  if (unicos.length === 0) {
    return { k: 0, paleta: [], aporte: [], motivo: "La imagen no tiene ningún píxel que mirar." };
  }

  const total = unicos.reduce((s, c) => s + c.poblacion, 0) || 1;
  const aporte = unicos.map((c) => c.poblacion / total);

  let k = Math.min(K_MINIMO, unicos.length);
  while (k < unicos.length && (aporte[k] ?? 0) >= GANANCIA_MINIMA_DEL_CODO) k += 1;

  const siguiente = aporte[k];
  const motivo =
    siguiente === undefined
      ? `El motor de color del ERP encontró ${unicos.length} color(es) distintos y se tomaron todos.`
      : `El color ${k + 1} aporta ${(siguiente * 100).toFixed(1)} % de la imagen, por debajo del ${(GANANCIA_MINIMA_DEL_CODO * 100).toFixed(0)} % del codo: se queda en ${k} colores.`;

  return { k, paleta: unicos.slice(0, k).map((c) => c.color), aporte, motivo };
}

/* ── 3. Colores planos ───────────────────────────────────────────────────── */

/** Reasigna cada píxel a su color de la paleta. **Sin difuminado y sin
 *  antialiasing**: un píxel sale exactamente igual a uno de los colores de la
 *  paleta o sale transparente, nunca a medio camino. Eso es lo que convierte la
 *  foto en arte plano y lo que hace que el trazo no produzca halos.
 *
 * La distancia es `distanciaRgb`, la misma euclidiana que usa el ERP para
 * emparejar hilos: un solo criterio de "se parece" en todo el producto.
 *
 * Lo que la máscara marca como fondo sale con alfa 0. Si no hay máscara, todo
 * es logotipo. */
export function aplanarAPaleta(
  datos: Uint8ClampedArray | readonly number[],
  ancho: number,
  alto: number,
  paleta: readonly Rgb[],
  opciones: { mascara?: Mascara } = {},
): { data: Uint8ClampedArray; pixelesPorColor: number[]; transparentes: number } {
  const total = ancho * alto;
  const salida = new Uint8ClampedArray(total * 4);
  const pixelesPorColor = paleta.map(() => 0);
  let transparentes = 0;

  for (let p = 0; p < total; p += 1) {
    const i = p * 4;
    const esFondo = opciones.mascara ? opciones.mascara[p] === false : false;
    const alfa = datos[i + 3] ?? 255;

    if (esFondo || alfa < 128 || paleta.length === 0) {
      salida[i] = 0;
      salida[i + 1] = 0;
      salida[i + 2] = 0;
      salida[i + 3] = 0;
      transparentes += 1;
      continue;
    }

    const pixel: Rgb = { r: datos[i] ?? 0, g: datos[i + 1] ?? 0, b: datos[i + 2] ?? 0 };
    let mejor = 0;
    let mejorD = Number.POSITIVE_INFINITY;
    for (let c = 0; c < paleta.length; c += 1) {
      const color = paleta[c];
      if (!color) continue;
      const d = distanciaRgb(pixel, color);
      if (d < mejorD) {
        mejorD = d;
        mejor = c;
      }
    }
    const elegido = paleta[mejor];
    if (!elegido) continue;
    salida[i] = elegido.r;
    salida[i + 1] = elegido.g;
    salida[i + 2] = elegido.b;
    salida[i + 3] = 255;
    pixelesPorColor[mejor] = (pixelesPorColor[mejor] ?? 0) + 1;
  }

  return { data: salida, pixelesPorColor, transparentes };
}

/* ── 4. El trazo ─────────────────────────────────────────────────────────── */

/** Cuántos puntos se sacan de cada curva cuadrática al aplanarla a polilínea.
 *
 * POR QUÉ SE APLANAN. La simplificación de `post-proceso.ts` es
 * Ramer-Douglas-Peucker con tolerancia EN MILÍMETROS, y RDP trabaja sobre
 * polilíneas. Mantener las cuadráticas obligaría a una tolerancia en píxeles,
 * que es justo lo que no queremos: el número que importa es "0.15 mm sobre la
 * tela", no "medio píxel de una foto de celular". Cuatro muestras por curva
 * dejan margen de sobra para que RDP decida; lo que sobre, RDP lo quita. */
export const MUESTRAS_POR_CURVA = 4;

function puntosDeSegmentos(segmentos: readonly SegmentoTrazado[]): Punto[] {
  const puntos: Punto[] = [];
  for (const s of segmentos) {
    puntos.push({ x: s.x1, y: s.y1 });
    if (s.type === "Q") {
      for (let i = 1; i < MUESTRAS_POR_CURVA; i += 1) {
        const t = i / MUESTRAS_POR_CURVA;
        const u = 1 - t;
        puntos.push({
          x: u * u * s.x1 + 2 * u * t * s.x2 + t * t * s.x3,
          y: u * u * s.y1 + 2 * u * t * s.y2 + t * t * s.y3,
        });
      }
    }
  }
  return puntos;
}

export type OpcionesDeTrazado = {
  mascara?: Mascara;
  /** Fuerza el número de colores en vez de buscar el codo. */
  k?: number;
};

/** El trazo completo: elegir k, aplanar a esos colores, y sacar los contornos.
 *
 * `datos` viene en RGBA por renglones, igual que `ImageData.data`. El módulo es
 * puro: no toca canvas ni DOM, así que corre igual en el navegador y en las
 * pruebas. */
export function trazar(
  datos: Uint8ClampedArray | readonly number[],
  ancho: number,
  alto: number,
  opciones: OpcionesDeTrazado = {},
): Trazo {
  const eleccion = elegirK(datos, ancho, alto, opciones);
  const k =
    opciones.k === undefined
      ? eleccion.k
      : Math.max(0, Math.min(opciones.k, eleccion.paleta.length || eleccion.k));
  const paleta = eleccion.paleta.slice(0, k);

  if (paleta.length === 0 || ancho === 0 || alto === 0) {
    return { anchoPx: ancho, altoPx: alto, paleta: [], capas: [], k: 0, aporte: eleccion.aporte };
  }

  const plano = aplanarAPaleta(datos, ancho, alto, paleta, opciones);

  /* La paleta que ve imagetracer lleva, al final, el hueco: el color
   * transparente. Como cada píxel ya vale EXACTAMENTE uno de estos colores, la
   * asignación del paquete es exacta y no reinterpreta nada. */
  const pal: ColorRgba[] = paleta.map((c) => ({ r: c.r, g: c.g, b: c.b, a: 255 }));
  const indiceDelHueco = plano.transparentes > 0 ? pal.length : -1;
  if (indiceDelHueco >= 0) pal.push({ r: 0, g: 0, b: 0, a: 0 });

  const td = ImageTracer.imagedataToTracedata(
    { data: plano.data, width: ancho, height: alto },
    {
      pal,
      colorquantcycles: 1,
      pathomit: 0,
      mincolorratio: 0,
      blurradius: 0,
      ltres: 1,
      qtres: 1,
      rightangleenhance: true,
      linefilter: false,
      layering: 0,
    },
  );

  const capas: CapaTrazada[] = [];
  for (let c = 0; c < paleta.length; c += 1) {
    const color = paleta[c];
    const rutas = td.layers[c];
    if (!color || !rutas) continue;
    const contornos: Contorno[] = rutas.map((r) => ({
      puntos: puntosDeSegmentos(r.segments),
      hueco: r.isholepath === true,
    }));
    capas.push({
      rgb: color,
      hex: aHex(color),
      /* DOS PUNTOS, NO TRES. Un píxel suelto sale de imagetracer como un anillo
       * degenerado de dos puntos y área cero. La tentación es tirarlo aquí; se
       * resistió a propósito: eso sería una limpieza silenciosa, y la limpieza
       * de este compilador tiene que dejar acta. Viaja hasta
       * `post-proceso.limpiarRuido`, que lo quita como "mota" Y LO REPORTA. Lo
       * único que no pasa es un contorno de un solo punto, que no es una forma
       * ni con la definición más generosa. */
      contornos: contornos.filter((x) => x.puntos.length >= 2),
      pixeles: plano.pixelesPorColor[c] ?? 0,
    });
  }

  return { anchoPx: ancho, altoPx: alto, paleta, capas, k: paleta.length, aporte: eleccion.aporte };
}

/* ── 5. El SVG en píxeles ────────────────────────────────────────────────── */

/** Una capa `<g>` por color, todavía en píxeles. **No es el entregable**: sirve
 *  para ver el trazo crudo antes de la limpieza y del escalado. El SVG que se
 *  entrega lo arma `post-proceso.ts`, en milímetros. */
export function svgEnPixeles(trazo: Trazo): string {
  const cuerpo = trazo.capas
    .map((capa, i) => {
      const d = capa.contornos
        .map((c) => `M ${c.puntos.map((p) => `${p.x} ${p.y}`).join(" L ")} Z`)
        .join(" ");
      return `<g id="color-${i + 1}" data-hex="${capa.hex}"><path fill="${capa.hex}" fill-rule="evenodd" d="${d}"/></g>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${trazo.anchoPx}" height="${trazo.altoPx}" viewBox="0 0 ${trazo.anchoPx} ${trazo.altoPx}">${cuerpo}</svg>`;
}
