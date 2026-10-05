/* La compuerta de fidelidad · lo que no pasa, no se ofrece.
 *
 * QUÉ DECIDE. Si el vector que salió del compilador se puede enseñar. La regla
 * que manda sobre todas en `arte-vectorial.ts` es que nunca se altera una letra
 * ni una forma del cliente; ésta es la función que la hace verificable en vez
 * de dejarla como buena intención. Se rasteriza la salida, se compara contra el
 * `01-recorte` —el logotipo ya encuadrado, sin nada más hecho encima— y sólo si
 * las mediciones cumplen se escribe "fiel".
 *
 * LO QUE NO HACE, Y ESTÁ DICHO. La lectura de texto (OCR) NO está implementada
 * en esta entrega. Por eso sale siempre `{ estado: "no-concluyente" }` con su
 * motivo, nunca `"medida"` con números inventados ni `"no-aplica"` fingiendo
 * que el logotipo no traía texto. El contrato previó exactamente este caso: con
 * el texto no concluyente, la fidelidad la deciden las otras dos pruebas.
 *
 * **NUNCA SE ESCRIBE "fiel" POR UNA PRUEBA QUE NO CORRIÓ.** Si el IoU o el
 * parecido perceptual salen `null` —tamaños incompatibles, imagen vacía, paleta
 * vacía— el veredicto es "revisar" y el motivo dice cuál no se pudo medir.
 *
 * MÓDULO PURO. Recibe los dos lados YA RASTERIZADOS, con la forma de
 * `ImageData`. Rasterizar un SVG necesita navegador y vive aparte
 * (`vector/rasterizar.ts`); así esta política se prueba en Node, que es donde
 * corren los evals.
 */

import {
  UMBRAL_IOU_POR_COLOR,
  UMBRAL_PERCEPTUAL,
  UMBRAL_DE_ALFA,
  type Fidelidad,
  type LecturaDeTexto,
  type Veredicto,
} from "@/lib/arte-vectorial";
import { distanciaRgb, type Rgb } from "@/lib/logo-compilador";
import type { Mascara } from "@/lib/mascara";

export type ImagenComparable = {
  data: Uint8ClampedArray | readonly number[];
  width: number;
  height: number;
};

/* ── 1. La política ──────────────────────────────────────────────────────── */

/** Por debajo de `umbral − margen` ya no es "revisar": es una conversión que
 *  perdió el logotipo, y se descarta sin enseñarla. Entre los dos números está
 *  la franja que mira una persona. */
export const MARGEN_DE_DESCARTE = 0.15;

/** Una capa que ocupa menos de esta parte del área comparada no manda sobre el
 *  veredicto: a esa escala, un píxel de diferencia mueve el IoU decenas de
 *  puntos y castigaría salidas correctas. Se mide igual y se reporta, pero no
 *  decide. */
export const AREA_MINIMA_PARA_EXIGIR = 0.005;

export const MOTIVO_OCR_PENDIENTE =
  "El sistema todavía no lee las letras del logotipo: compáralas a ojo con el original antes de confirmar.";

/** La única lectura de texto que esta entrega puede escribir con honestidad. */
export const TEXTO_SIN_MEDIR: LecturaDeTexto = {
  estado: "no-concluyente",
  motivo: MOTIVO_OCR_PENDIENTE,
};

/* ── 2. Emparejar los dos lados ──────────────────────────────────────────── */

/** Remuestreo del vecino más cercano. Sin interpolar a propósito: interpolar
 *  inventaría colores intermedios que no están en la paleta y el IoU por color
 *  dejaría de significar lo que dice. */
export function reescalarVecino(
  img: ImagenComparable,
  ancho: number,
  alto: number,
): Uint8ClampedArray {
  const salida = new Uint8ClampedArray(ancho * alto * 4);
  if (img.width === 0 || img.height === 0) return salida;
  for (let y = 0; y < alto; y += 1) {
    const sy = Math.min(img.height - 1, Math.floor((y * img.height) / alto));
    for (let x = 0; x < ancho; x += 1) {
      const sx = Math.min(img.width - 1, Math.floor((x * img.width) / ancho));
      const o = (sy * img.width + sx) * 4;
      const d = (y * ancho + x) * 4;
      salida[d] = img.data[o] ?? 0;
      salida[d + 1] = img.data[o + 1] ?? 0;
      salida[d + 2] = img.data[o + 2] ?? 0;
      salida[d + 3] = img.data[o + 3] ?? 0;
    }
  }
  return salida;
}

/** true donde el píxel cuenta: dentro de la máscara del logotipo y opaco.
 *
 * SI SE QUITÓ EL FONDO, LA COMPARACIÓN LO EXCLUYE EN LOS DOS LADOS. Es la misma
 * máscara para el original y para la salida: comparar un recorte con fondo
 * contra un vector sin fondo daría un IoU pésimo por una diferencia que se
 * decidió a propósito. */
function siluetaDe(
  data: Uint8ClampedArray | readonly number[],
  total: number,
  mascara: Mascara | undefined,
): Uint8Array {
  const s = new Uint8Array(total);
  for (let p = 0; p < total; p += 1) {
    if (mascara && mascara[p] !== true) continue;
    s[p] = (data[p * 4 + 3] ?? 0) >= UMBRAL_DE_ALFA ? 1 : 0;
  }
  return s;
}

/** LA ORILLA DE LA MÁSCARA NO SE JUZGA. Sobre la línea donde `mascara.ts`
 *  separó logotipo de fondo, el píxel es mitad tinta, mitad fondo: el recorte lo
 *  trae como un gris a medio camino y el vector —con razón— no lo pinta. Juzgar
 *  esa franja de un píxel castigaba a los logotipos de trazo fino (en «unitam»
 *  la franja es 14 % de la silueta) por una diferencia que no es de forma. Se
 *  quita la franja de los DOS lados; la forma se sigue juzgando entera. */
export function sinLaOrilla(mascara: Mascara, ancho: number, alto: number): Mascara {
  const fuera = new Array<boolean>(mascara.length);
  for (let y = 0; y < alto; y += 1)
    for (let x = 0; x < ancho; x += 1) {
      const p = y * ancho + x;
      if (mascara[p] !== true) {
        fuera[p] = false;
        continue;
      }
      let orilla = false;
      for (let dy = -1; dy <= 1 && !orilla; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= ancho || yy >= alto) continue;
          if (mascara[yy * ancho + xx] !== true) {
            orilla = true;
            break;
          }
        }
      fuera[p] = !orilla;
    }
  return fuera;
}

/* ── 3. IoU por color ────────────────────────────────────────────────────── */

export type IouDeCapa = {
  hex: string;
  /** `null` cuando ese color no aparece en ninguno de los dos lados. */
  iou: number | null;
  /** Qué parte del área comparada ocupa, para saber si manda o no. */
  parte: number;
  decide: boolean;
};

const aHex = (c: Rgb): string =>
  `#${[c.r, c.g, c.b]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

const colorMasCercano = (
  data: Uint8ClampedArray | readonly number[],
  p: number,
  paleta: readonly Rgb[],
): number => {
  const i = p * 4;
  const pixel: Rgb = { r: data[i] ?? 0, g: data[i + 1] ?? 0, b: data[i + 2] ?? 0 };
  let mejor = -1;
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
  return mejor;
};

/** El traslape de la máscara de cada color, capa por capa.
 *
 * `peor` es lo que viaja a `Fidelidad.iouPorColor`: **manda la capa peor**, no
 * el promedio. Un promedio alto puede esconder un color entero perdido, y
 * perder un color es perder una parte del logotipo. */
export function medirIouPorColor(
  original: ImagenComparable,
  salida: ImagenComparable,
  paleta: readonly Rgb[],
  mascara?: Mascara,
): { porCapa: IouDeCapa[]; peor: number | null } {
  const ancho = original.width;
  const alto = original.height;
  const total = ancho * alto;
  if (total === 0 || paleta.length === 0) return { porCapa: [], peor: null };

  const a = original.data;
  const b =
    salida.width === ancho && salida.height === alto
      ? salida.data
      : reescalarVecino(salida, ancho, alto);

  const juicio = mascara ? sinLaOrilla(mascara, ancho, alto) : undefined;
  const silA = siluetaDe(a, total, juicio);
  const silB = siluetaDe(b, total, juicio);

  const interseccion = paleta.map(() => 0);
  const union = paleta.map(() => 0);
  let comparados = 0;

  for (let p = 0; p < total; p += 1) {
    const enA = silA[p] === 1;
    const enB = silB[p] === 1;
    if (!enA && !enB) continue;
    comparados += 1;
    const ca = enA ? colorMasCercano(a, p, paleta) : -1;
    const cb = enB ? colorMasCercano(b, p, paleta) : -1;
    if (ca >= 0 && ca === cb) interseccion[ca] = (interseccion[ca] ?? 0) + 1;
    if (ca >= 0) union[ca] = (union[ca] ?? 0) + 1;
    if (cb >= 0 && cb !== ca) union[cb] = (union[cb] ?? 0) + 1;
  }

  const porCapa: IouDeCapa[] = paleta.map((color, i) => {
    const u = union[i] ?? 0;
    const parte = comparados === 0 ? 0 : u / comparados;
    return {
      hex: aHex(color),
      iou: u === 0 ? null : (interseccion[i] ?? 0) / u,
      parte,
      decide: u > 0 && parte >= AREA_MINIMA_PARA_EXIGIR,
    };
  });

  const deciden = porCapa.filter((c) => c.decide && c.iou !== null);
  const peor = deciden.length === 0 ? null : Math.min(...deciden.map((c) => c.iou ?? 1));
  return { porCapa, peor };
}

/* ── 4. Parecido perceptual ──────────────────────────────────────────────── */

/** Lado del bloque del SSIM, en píxeles. Ocho es el tamaño clásico y a la
 *  resolución de trabajo cae cerca del milímetro. */
export const LADO_DEL_BLOQUE = 8;

/** SSIM sobre la máscara binaria (silueta contra silueta).
 *
 * POR QUÉ SOBRE LA SILUETA Y NO SOBRE EL COLOR. El color ya lo juzga el IoU por
 * capa. Lo que falta medir es si la FORMA se movió, y para eso el color estorba:
 * un cambio de tono empujaría el número sin que ninguna letra se hubiera
 * tocado. Por bloques, no global, porque un desplazamiento local —una letra que
 * se corrió— desaparece en un promedio de toda la imagen. */
export function medirPerceptual(
  original: ImagenComparable,
  salida: ImagenComparable,
  mascara?: Mascara,
): number | null {
  const ancho = original.width;
  const alto = original.height;
  const total = ancho * alto;
  if (total === 0) return null;

  const b =
    salida.width === ancho && salida.height === alto
      ? salida.data
      : reescalarVecino(salida, ancho, alto);

  const juicio = mascara ? sinLaOrilla(mascara, ancho, alto) : undefined;
  const x = siluetaDe(original.data, total, juicio);
  const y = siluetaDe(b, total, juicio);

  const C1 = 0.01 ** 2;
  const C2 = 0.03 ** 2;
  let suma = 0;
  let bloques = 0;

  for (let by = 0; by < alto; by += LADO_DEL_BLOQUE) {
    for (let bx = 0; bx < ancho; bx += LADO_DEL_BLOQUE) {
      let n = 0;
      let sx = 0;
      let sy = 0;
      let sxx = 0;
      let syy = 0;
      let sxy = 0;
      for (let j = by; j < Math.min(alto, by + LADO_DEL_BLOQUE); j += 1) {
        for (let i = bx; i < Math.min(ancho, bx + LADO_DEL_BLOQUE); i += 1) {
          const p = j * ancho + i;
          const vx = x[p] ?? 0;
          const vy = y[p] ?? 0;
          n += 1;
          sx += vx;
          sy += vy;
          sxx += vx * vx;
          syy += vy * vy;
          sxy += vx * vy;
        }
      }
      if (n === 0) continue;
      const mx = sx / n;
      const my = sy / n;
      const vxx = sxx / n - mx * mx;
      const vyy = syy / n - my * my;
      const vxy = sxy / n - mx * my;
      const ssim =
        ((2 * mx * my + C1) * (2 * vxy + C2)) / ((mx * mx + my * my + C1) * (vxx + vyy + C2));
      suma += ssim;
      bloques += 1;
    }
  }

  return bloques === 0 ? null : Math.max(0, Math.min(1, suma / bloques));
}

/* ── 4b. Geometría: orillas y huecos ─────────────────────────────────────────
 *
 * POR QUÉ HICIERON FALTA. El IoU por color y el parecido en bloques de 8 px son
 * PROMEDIOS de área: una orilla en escalera mueve pocos píxeles y una
 * contraforma rellenada (el hueco de la B, de la O) es un área chica frente a
 * la letra. Burger King con orillas aserradas y letras rotas sacó 0.994 de
 * parecido. Estas medidas miran la FORMA: dónde caen las orillas y cuántos
 * huecos conserva cada color. */

/** Etiqueta por píxel: índice del color de la paleta, o −1 si es fondo / no se
 *  juzga. */
function etiquetas(
  data: Uint8ClampedArray | readonly number[],
  total: number,
  paleta: readonly Rgb[],
  juicio: Mascara | undefined,
): Int16Array {
  const e = new Int16Array(total).fill(-1);
  for (let p = 0; p < total; p += 1) {
    if (juicio && juicio[p] !== true) continue;
    if ((data[p * 4 + 3] ?? 0) < UMBRAL_DE_ALFA) continue;
    e[p] = paleta.length ? colorMasCercano(data, p, paleta) : 0;
  }
  return e;
}

/** Moda 3×3 del lado del RASTER: quita el grano de la foto (un píxel que cayó
 *  en otro color) para que sus orillas y sus «huecos» de un píxel no cuenten
 *  como forma. Al vector no se le aplica: su escalera es justo lo que se mide. */
function sinGrano(e: Int16Array, ancho: number, alto: number): Int16Array {
  const s = new Int16Array(e.length);
  const cuenta = new Map<number, number>();
  for (let y = 0; y < alto; y += 1)
    for (let x = 0; x < ancho; x += 1) {
      const propio = e[y * ancho + x]!;
      /* El −1 (fondo, o la franja que `sinLaOrilla` no juzga) no se toca ni
       * vota: es silueta, no grano. Dejarlo votar borraba tiras finas reales y
       * corría la silueta hasta 27 px en fotos buenas (poca-luz, reflejo,
       * jpeg-malo), y cerraba contraformas (natural-pared). El grano que se
       * quita es solo un color que cayó en otro color. */
      if (propio < 0) {
        s[y * ancho + x] = propio;
        continue;
      }
      cuenta.clear();
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = Math.min(ancho - 1, Math.max(0, x + dx));
          const yy = Math.min(alto - 1, Math.max(0, y + dy));
          const v = e[yy * ancho + xx]!;
          if (v < 0) continue;
          cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
        }
      let mejor = propio;
      let n = 0;
      for (const [v, k] of cuenta)
        if (k > n || (k === n && v === propio)) {
          mejor = v;
          n = k;
        }
      s[y * ancho + x] = n >= 5 ? mejor : propio;
    }
  return s;
}

function orillasDe(e: Int16Array, ancho: number, alto: number): Uint8Array {
  const o = new Uint8Array(e.length);
  for (let y = 0; y < alto; y += 1)
    for (let x = 0; x < ancho; x += 1) {
      const p = y * ancho + x;
      const v = e[p]!;
      if ((x + 1 < ancho && e[p + 1] !== v) || (y + 1 < alto && e[p + ancho] !== v)) o[p] = 1;
    }
  return o;
}

/** Transformada de distancia chaflán 3-4 (÷3 ≈ euclídea, error < 8 %). */
function distanciaA(semillas: Uint8Array, ancho: number, alto: number): Float32Array {
  const d = new Float32Array(semillas.length);
  for (let p = 0; p < d.length; p += 1) d[p] = semillas[p] ? 0 : 1e9;
  for (let y = 0; y < alto; y += 1)
    for (let x = 0; x < ancho; x += 1) {
      const p = y * ancho + x;
      let v = d[p]!;
      if (x > 0) v = Math.min(v, d[p - 1]! + 3);
      if (y > 0) {
        v = Math.min(v, d[p - ancho]! + 3);
        if (x > 0) v = Math.min(v, d[p - ancho - 1]! + 4);
        if (x + 1 < ancho) v = Math.min(v, d[p - ancho + 1]! + 4);
      }
      d[p] = v;
    }
  for (let y = alto - 1; y >= 0; y -= 1)
    for (let x = ancho - 1; x >= 0; x -= 1) {
      const p = y * ancho + x;
      let v = d[p]!;
      if (x + 1 < ancho) v = Math.min(v, d[p + 1]! + 3);
      if (y + 1 < alto) {
        v = Math.min(v, d[p + ancho]! + 3);
        if (x + 1 < ancho) v = Math.min(v, d[p + ancho + 1]! + 4);
        if (x > 0) v = Math.min(v, d[p + ancho - 1]! + 4);
      }
      d[p] = v;
    }
  for (let p = 0; p < d.length; p += 1) d[p] = d[p]! / 3;
  return d;
}

/** Huecos de cada color: componentes (4-vecindad) de lo que NO es ese color,
 *  que no tocan el borde del encuadre y miden al menos `areaMinima`. Es la
 *  parte de «agujeros» del número de Euler de la capa: la B tiene 2, la O 1. */
export function huecosPorColor(
  e: Int16Array,
  ancho: number,
  alto: number,
  nColores: number,
  areaMinima: number,
): number[] {
  const huecos = new Array<number>(nColores).fill(0);
  const visto = new Uint8Array(e.length);
  const cola = new Int32Array(e.length);
  for (let c = 0; c < nColores; c += 1) {
    if (!e.includes(c)) continue;
    visto.fill(0);
    for (let s = 0; s < e.length; s += 1) {
      if (visto[s] || e[s] === c) continue;
      let ini = 0;
      let fin = 0;
      cola[fin++] = s;
      visto[s] = 1;
      let area = 0;
      let tocaBorde = false;
      while (ini < fin) {
        const p = cola[ini++]!;
        area += 1;
        const x = p % ancho;
        const y = (p - x) / ancho;
        if (x === 0 || y === 0 || x === ancho - 1 || y === alto - 1) tocaBorde = true;
        const vecinos = [
          x > 0 ? p - 1 : -1,
          x + 1 < ancho ? p + 1 : -1,
          y > 0 ? p - ancho : -1,
          y + 1 < alto ? p + ancho : -1,
        ];
        for (const q of vecinos) {
          if (q < 0 || visto[q] || e[q] === c) continue;
          visto[q] = 1;
          cola[fin++] = q;
        }
      }
      if (!tocaBorde && area >= areaMinima) huecos[c] = (huecos[c] ?? 0) + 1;
    }
  }
  return huecos;
}

/** Tolerancias de orilla, en px del encuadre comparado (la caja de la tinta a
 *  la resolución de trabajo, ~960 px de lado). Fracción del lado mayor, con
 *  piso en px porque el antialias solo ya mueve la orilla 1 px. A 960 px: media
 *  ≤ 2.9 px, p95 ≤ 5.8 px (≈ 0.25 mm y 0.5 mm en un logo de 8 cm). Una escalera
 *  de supermuestreo ×4 sobre tinta de ~100 px deja escalones de 4–8 px que
 *  empujan el p95 por encima. */
export const ORILLA_MEDIA_MAXIMA = { fraccion: 0.003, pisoPx: 1.5 };
export const ORILLA_P95_MAXIMA = { fraccion: 0.006, pisoPx: 3 };
/** Conservación de huecos para «fiel»: 1 = ni uno perdido ni uno inventado. Una
 *  contraforma perdida es una letra cambiada (la B se vuelve un bloque). */
export const UMBRAL_HUECOS = 1;
/** Por debajo, la mitad de las contraformas se perdió o se inventó: descartado. */
export const HUECOS_PARA_DESCARTAR = 0.5;
/** Un hueco cuenta si mide al menos esta parte del encuadre (y 12 px): menos es
 *  grano, no una contraforma (el hueco de una «e» de 2 mm en un logo de 8 cm
 *  es ~0.06 % del área). */
export const AREA_MINIMA_DEL_HUECO = 0.0004;

export type GeometriaDelVector = {
  /** Distancia media y percentil 95 (px) entre orillas, simétrica: de cada
   *  orilla del vector a la orilla limpia más cercana y al revés. */
  orillaMedia: number | null;
  orillaP95: number | null;
  orillaMediaMax: number;
  orillaP95Max: number;
  huecosOriginal: number;
  huecosVector: number;
  /** Σ min(huecos) / Σ max(huecos) por color; 1 si ninguno de los dos lados tiene. */
  huecos: number;
  /** IoU de la silueta completa (alfa), sin color. */
  iouSilueta: number | null;
};

export function medirGeometria(
  original: ImagenComparable,
  salida: ImagenComparable,
  paleta: readonly Rgb[],
  mascara?: Mascara,
): GeometriaDelVector {
  const ancho = original.width;
  const alto = original.height;
  const total = ancho * alto;
  const lado = Math.max(ancho, alto);
  const orillaMediaMax = Math.max(ORILLA_MEDIA_MAXIMA.pisoPx, ORILLA_MEDIA_MAXIMA.fraccion * lado);
  const orillaP95Max = Math.max(ORILLA_P95_MAXIMA.pisoPx, ORILLA_P95_MAXIMA.fraccion * lado);
  if (total === 0)
    return {
      orillaMedia: null,
      orillaP95: null,
      orillaMediaMax,
      orillaP95Max,
      huecosOriginal: 0,
      huecosVector: 0,
      huecos: 1,
      iouSilueta: null,
    };
  const b =
    salida.width === ancho && salida.height === alto
      ? salida.data
      : reescalarVecino(salida, ancho, alto);
  const juicio = mascara ? sinLaOrilla(mascara, ancho, alto) : undefined;
  const n = Math.max(1, paleta.length);
  const eA = sinGrano(etiquetas(original.data, total, paleta, juicio), ancho, alto);
  const eB = etiquetas(b, total, paleta, juicio);

  let i = 0;
  let u = 0;
  for (let p = 0; p < total; p += 1) {
    const a = eA[p]! >= 0;
    const v = eB[p]! >= 0;
    if (a && v) i += 1;
    if (a || v) u += 1;
  }

  const oA = orillasDe(eA, ancho, alto);
  const oB = orillasDe(eB, ancho, alto);
  const dA = distanciaA(oA, ancho, alto);
  const dB = distanciaA(oB, ancho, alto);
  const ds: number[] = [];
  for (let p = 0; p < total; p += 1) {
    if (oB[p]) ds.push(Math.min(dA[p]!, lado));
    if (oA[p]) ds.push(Math.min(dB[p]!, lado));
  }
  ds.sort((x, y) => x - y);

  const areaMinima = Math.max(12, AREA_MINIMA_DEL_HUECO * total);
  const hA = huecosPorColor(eA, ancho, alto, n, areaMinima);
  const hB = huecosPorColor(eB, ancho, alto, n, areaMinima);
  let sMin = 0;
  let sMax = 0;
  for (let c = 0; c < n; c += 1) {
    sMin += Math.min(hA[c] ?? 0, hB[c] ?? 0);
    sMax += Math.max(hA[c] ?? 0, hB[c] ?? 0);
  }
  return {
    orillaMedia: ds.length ? ds.reduce((s, x) => s + x, 0) / ds.length : null,
    orillaP95: ds.length ? ds[Math.min(ds.length - 1, Math.floor(ds.length * 0.95))]! : null,
    orillaMediaMax,
    orillaP95Max,
    huecosOriginal: hA.reduce((s, x) => s + x, 0),
    huecosVector: hB.reduce((s, x) => s + x, 0),
    huecos: sMax === 0 ? 1 : sMin / sMax,
    iouSilueta: u === 0 ? null : i / u,
  };
}

/* ── 5. La compuerta ─────────────────────────────────────────────────────── */

export type EntradaDeLaCompuerta = {
  /** El `01-recorte`, rasterizado. Es la REFERENCIA. */
  original: ImagenComparable;
  /** El SVG de salida, rasterizado al mismo encuadre. */
  salida: ImagenComparable;
  paleta: readonly Rgb[];
  /** La máscara del logotipo cuando se quitó el fondo. Se aplica a los dos
   *  lados o a ninguno. */
  mascara?: Mascara;
};

export type MedicionDeFidelidad = {
  fidelidad: Fidelidad;
  porCapa: readonly IouDeCapa[];
  /** Orillas, huecos y silueta: lo que el promedio de área no ve. */
  geometria: GeometriaDelVector;
};

export function medirFidelidad(entrada: EntradaDeLaCompuerta): MedicionDeFidelidad {
  const { porCapa, peor } = medirIouPorColor(
    entrada.original,
    entrada.salida,
    entrada.paleta,
    entrada.mascara,
  );
  const perceptual = medirPerceptual(entrada.original, entrada.salida, entrada.mascara);

  const faltantes: string[] = [];
  if (peor === null) {
    faltantes.push(
      entrada.paleta.length === 0
        ? "no se pudo medir el traslape por color: la paleta llegó vacía"
        : "no se pudo medir el traslape por color: ninguna capa alcanzó área suficiente para decidir",
    );
  }
  if (perceptual === null) faltantes.push("no se pudo medir el parecido de la forma");

  let veredicto: Veredicto;
  let motivo: string;

  if (peor === null || perceptual === null) {
    /* AQUÍ ESTÁ LA REGLA. Una prueba que no corrió no se aprueba: se manda a
     * revisar y se dice cuál faltó. */
    veredicto = "revisar";
    motivo = `No se puede afirmar que el vector sea fiel porque ${faltantes.join(" y ")}. Hay que verlo antes de ofrecerlo.`;
  } else if (peor >= UMBRAL_IOU_POR_COLOR && perceptual >= UMBRAL_PERCEPTUAL) {
    veredicto = "fiel";
    motivo = `El color que peor coincide traslapa ${(peor * 100).toFixed(1)} % con el recorte original y la forma se parece ${(perceptual * 100).toFixed(1)} %: por encima de los dos umbrales. ${MOTIVO_OCR_PENDIENTE}`;
  } else if (
    peor < UMBRAL_IOU_POR_COLOR - MARGEN_DE_DESCARTE ||
    perceptual < UMBRAL_PERCEPTUAL - MARGEN_DE_DESCARTE
  ) {
    veredicto = "descartado";
    motivo = `El vector perdió parte del logotipo: el color que peor coincide traslapa ${(peor * 100).toFixed(1)} % (se exige ${(UMBRAL_IOU_POR_COLOR * 100).toFixed(0)} %) y la forma se parece ${(perceptual * 100).toFixed(1)} %. No se ofrece; se usa la versión anterior.`;
  } else {
    veredicto = "revisar";
    motivo = `El vector quedó cerca pero no alcanza: el color que peor coincide traslapa ${(peor * 100).toFixed(1)} % (se exige ${(UMBRAL_IOU_POR_COLOR * 100).toFixed(0)} %) y la forma se parece ${(perceptual * 100).toFixed(1)} % (se exige ${(UMBRAL_PERCEPTUAL * 100).toFixed(0)} %). Lo tiene que ver una persona.`;
  }

  /* LA FORMA MANDA SOBRE EL PROMEDIO. Orillas en escalera o contraformas
   * perdidas/inventadas no pueden salir «fiel» aunque el área coincida. */
  const geometria = medirGeometria(
    entrada.original,
    entrada.salida,
    entrada.paleta,
    entrada.mascara,
  );
  const g = geometria;
  const fallas: string[] = [];
  let grave = false;
  if (g.orillaP95 !== null && g.orillaP95 > g.orillaP95Max) {
    fallas.push(
      `las orillas se apartan hasta ${g.orillaP95.toFixed(1)} px del original (se tolera ${g.orillaP95Max.toFixed(1)}): hay escalones o bordes movidos`,
    );
    if (g.orillaP95 > ORILLA_P95_PARA_DESCARTAR * g.orillaP95Max) grave = true;
  }
  if (g.orillaMedia !== null && g.orillaMedia > g.orillaMediaMax)
    fallas.push(
      `la orilla promedio se aparta ${g.orillaMedia.toFixed(1)} px (se tolera ${g.orillaMediaMax.toFixed(1)})`,
    );
  if (g.huecos < UMBRAL_HUECOS) {
    fallas.push(
      `el original tiene ${g.huecosOriginal} hueco(s) de letra y el vector ${g.huecosVector} (conserva ${(g.huecos * 100).toFixed(0)} %): alguna contraforma se rellenó o se inventó`,
    );
    if (g.huecos < HUECOS_PARA_DESCARTAR) grave = true;
  }
  if (fallas.length && veredicto !== "descartado") {
    if (grave) {
      veredicto = "descartado";
      motivo = `El vector cambió la forma del logotipo: ${fallas.join("; ")}. No se ofrece; se usa la versión anterior.`;
    } else if (veredicto === "fiel") {
      veredicto = "revisar";
      motivo = `El área coincide pero la forma no: ${fallas.join("; ")}. Lo tiene que ver una persona.`;
    } else motivo = `${motivo} Además, ${fallas.join("; ")}.`;
  }

  /* UN VECTOR TRIVIAL NO ES FIEL (v11). Un rectángulo liso de un color que
   * llena el encuadre, o un vector sin tinta, «coincide» con un recorte que
   * tampoco tenía logotipo; eso no es fidelidad, es ausencia de forma. */
  const trivial = vectorTrivial(entrada.salida, entrada.mascara);
  if (trivial) {
    veredicto = "descartado";
    motivo = `${trivial} No se ofrece.`;
  }

  return {
    fidelidad: { texto: TEXTO_SIN_MEDIR, iouPorColor: peor, perceptual, veredicto, motivo },
    porCapa,
    geometria,
  };
}

/** Parte del encuadre que tiene que cubrir un solo color liso para que el
 *  vector sea «un rectángulo» y no un logotipo. */
export const LLENADO_DEL_RECTANGULO_TRIVIAL = 0.97;
/** Por debajo de esta parte del encuadre con tinta, el vector no tiene forma. */
export const TINTA_MINIMA_DEL_VECTOR = 0.001;
/** Distancia RGB (máx. por canal) para contar un píxel como «el mismo color». */
const MISMO_COLOR = 12;

/** Motivo si el vector rasterizado es trivial (vacío, o un rectángulo de un
 *  solo color que llena el encuadre); `null` si tiene forma. */
export function vectorTrivial(salida: ImagenComparable, mascara?: Mascara): string | null {
  const { data, width: W, height: H } = salida;
  const n = W * H;
  if (!n) return "El vector llegó vacío: no hay tinta que comparar.";
  /* Con máscara del logotipo, el rectángulo trivial sólo existe si la máscara
   * misma llena el encuadre: si no, la salida va aplanada sobre su fondo y el
   * color dominante es ese fondo, no un rectángulo trazado. */
  if (mascara && mascara.length === n) {
    let dentro = 0;
    for (let k = 0; k < n; k += 1) if (mascara[k]) dentro += 1;
    if (dentro / n < LLENADO_DEL_RECTANGULO_TRIVIAL) return null;
  }
  let opacos = 0;
  let r0 = -1,
    g0 = 0,
    b0 = 0,
    iguales = 0;
  for (let k = 0; k < n; k += 1) {
    if ((data[k * 4 + 3] ?? 0) < 128) continue;
    opacos += 1;
    const r = data[k * 4]!,
      g = data[k * 4 + 1]!,
      b = data[k * 4 + 2]!;
    if (r0 < 0) {
      r0 = r;
      g0 = g;
      b0 = b;
    }
    if (
      Math.abs(r - r0) <= MISMO_COLOR &&
      Math.abs(g - g0) <= MISMO_COLOR &&
      Math.abs(b - b0) <= MISMO_COLOR
    )
      iguales += 1;
  }
  if (opacos / n < TINTA_MINIMA_DEL_VECTOR)
    return "El vector no tiene tinta: no encontramos un logotipo en la foto.";
  if (iguales / n >= LLENADO_DEL_RECTANGULO_TRIVIAL)
    return "El vector es un rectángulo liso de un color que llena todo el recorte: no encontramos un logotipo en la foto.";
  return null;
}

/** p95 de orilla por encima de este múltiplo de la tolerancia ya no es
 *  escalón: es una forma movida, y se descarta. */
export const ORILLA_P95_PARA_DESCARTAR = 3;

/** La compuerta, para quien sólo necesita el veredicto. */
export const compuertaDeFidelidad = (entrada: EntradaDeLaCompuerta): Fidelidad =>
  medirFidelidad(entrada).fidelidad;
