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
  "OCR no implementado todavía: esta entrega no lee el texto del logotipo, así que la prueba de texto no corrió.";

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
    motivo = `El color que peor coincide traslapa ${(peor * 100).toFixed(1)} % con el recorte original y la forma se parece ${(perceptual * 100).toFixed(1)} %: por encima de los dos umbrales. El texto no se verificó (${MOTIVO_OCR_PENDIENTE}).`;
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

  return {
    fidelidad: { texto: TEXTO_SIN_MEDIR, iouPorColor: peor, perceptual, veredicto, motivo },
    porCapa,
  };
}

/** La compuerta, para quien sólo necesita el veredicto. */
export const compuertaDeFidelidad = (entrada: EntradaDeLaCompuerta): Fidelidad =>
  medirFidelidad(entrada).fidelidad;
