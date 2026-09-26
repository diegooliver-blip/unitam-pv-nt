/* Recortar al contorno, con margen parejo y centrado · la última etapa en píxeles.
 *
 * Entra el recorte del pre-análisis (ya enderezado) y la máscara del logotipo
 * (`separarDelFondo` + `sinHalo`); sale el logotipo solo, con fondo
 * TRANSPARENTE, ceñido a su contorno y con el MISMO margen por los cuatro
 * lados. Es lo que el pipeline exporta como PNG y lo que se vectoriza.
 *
 * POR QUÉ UN MARGEN PAREJO Y NO CERO. El arte de producción del ERP llega con
 * margen cero (`07-formato-del-arte.md`), y la medida se declara con la caja
 * del VECTOR, no con este PNG (regla 3). El margen de aquí es para que el
 * trazo no toque el borde del lienzo —un contorno pegado al marco se abre— y
 * para que en pantalla se vea centrado. Parejo, porque un margen que depende
 * de cuánto fondo dejó la foto descentra el logotipo en el bastidor.
 *
 * SIN HALOS. El alfa es BINARIO: tinta 255, fondo 0. Un alfa suave deja un
 * anillo del color del fondo alrededor de cada letra, que al trazar sale como
 * una capa más (`arte-vectorial.ts`, «se binariza antes de vectorizar»). El
 * anillo de antialias que se parece al fondo ya lo quitó `sinHalo`.
 *
 * QUÉ SE QUITA SOLO. Fragmentos de uno o dos píxeles (regla 2): no cuentan
 * para la caja ni se pintan. Todo lo demás se conserva, aunque parezca
 * polvo: las motas en mm² las decide `post-proceso.ts` con la medida real.
 *
 * MÓDULO PURO: sin canvas; corre igual en Node (evals) y en el navegador. */

import type { Mascara } from "@/lib/mascara";

export type ImagenRgba = { data: Uint8ClampedArray; width: number; height: number };
export type CajaPx = { x: number; y: number; ancho: number; alto: number };

/** Margen por lado, en fracción del lado MAYOR del logotipo. El mismo en los
 *  cuatro lados. */
export const MARGEN_PAREJO = 0.04;
/** Un margen de menos de esto se come el antialias del trazo en el borde. */
export const MARGEN_MINIMO_PX = 4;
/** Fragmentos de hasta este tamaño son ruido de la foto (regla 2). */
export const PIXELES_DE_RUIDO = 2;

export type ArteAlContorno = {
  /** El logotipo con fondo transparente, ceñido y centrado. */
  imagen: ImagenRgba;
  /** La caja de la tinta dentro de la imagen de ENTRADA. */
  cajaEnEntrada: CajaPx;
  /** La caja de la tinta dentro de `imagen`: siempre `margenPx` desde cada lado. */
  cajaEnSalida: CajaPx;
  margenPx: number;
  /** Cuántos fragmentos de 1–2 px se quitaron, para el reporte. */
  fragmentosQuitados: number;
};

/** Componentes 8-conexas de la máscara; devuelve la máscara sin los
 *  fragmentos de `PIXELES_DE_RUIDO` o menos y cuántos quitó. */
export function sinFragmentos(
  mascara: Mascara,
  ancho: number,
  alto: number,
): { mascara: Mascara; quitados: number } {
  const N = ancho * alto;
  const salida = mascara.slice(0, N);
  const visto = new Uint8Array(N);
  let quitados = 0;
  const pila: number[] = [];
  const pieza: number[] = [];
  for (let p0 = 0; p0 < N; p0 += 1) {
    if (!salida[p0] || visto[p0]) continue;
    pila.length = 0;
    pieza.length = 0;
    pila.push(p0);
    visto[p0] = 1;
    while (pila.length) {
      const p = pila.pop()!;
      pieza.push(p);
      const x = p % ancho;
      const y = (p - x) / ancho;
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          if (!dx && !dy) continue;
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= ancho || yy >= alto) continue;
          const q = yy * ancho + xx;
          if (salida[q] && !visto[q]) {
            visto[q] = 1;
            pila.push(q);
          }
        }
    }
    if (pieza.length <= PIXELES_DE_RUIDO) {
      for (const p of pieza) salida[p] = false;
      quitados += 1;
    }
  }
  return { mascara: salida, quitados };
}

export function cajaDeLaTinta(mascara: Mascara, ancho: number, alto: number): CajaPx | null {
  let x0 = ancho;
  let y0 = alto;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < alto; y += 1)
    for (let x = 0; x < ancho; x += 1)
      if (mascara[y * ancho + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : { x: x0, y: y0, ancho: x1 - x0 + 1, alto: y1 - y0 + 1 };
}

/** LA ETAPA. `null` si la máscara no tiene tinta: no hay nada que recortar y
 *  quien llama lo tiene que decir, no inventar un recorte. */
export function ajustarAlContorno(
  imagen: ImagenRgba,
  mascara: Mascara,
  margen = MARGEN_PAREJO,
): ArteAlContorno | null {
  const { width: W, height: H, data } = imagen;
  const limpia = sinFragmentos(mascara, W, H);
  const caja = cajaDeLaTinta(limpia.mascara, W, H);
  if (!caja) return null;
  const m = Math.max(MARGEN_MINIMO_PX, Math.round(margen * Math.max(caja.ancho, caja.alto)));
  const w = caja.ancho + 2 * m;
  const h = caja.alto + 2 * m;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < caja.alto; y += 1)
    for (let x = 0; x < caja.ancho; x += 1) {
      const p = (y + caja.y) * W + (x + caja.x);
      if (!limpia.mascara[p]) continue;
      const o = ((y + m) * w + (x + m)) * 4;
      out[o] = data[p * 4]!;
      out[o + 1] = data[p * 4 + 1]!;
      out[o + 2] = data[p * 4 + 2]!;
      out[o + 3] = 255;
    }
  return {
    imagen: { data: out, width: w, height: h },
    cajaEnEntrada: caja,
    cajaEnSalida: { x: m, y: m, ancho: caja.ancho, alto: caja.alto },
    margenPx: m,
    fragmentosQuitados: limpia.quitados,
  };
}

/** Para los evals y la pantalla: los cuatro márgenes reales medidos sobre el
 *  alfa de la salida. Parejo = los cuatro iguales. */
export function margenesDe(imagen: ImagenRgba): {
  izq: number;
  der: number;
  arriba: number;
  abajo: number;
} | null {
  const { width: W, height: H, data } = imagen;
  const m: boolean[] = new Array<boolean>(W * H);
  for (let p = 0; p < W * H; p += 1) m[p] = data[p * 4 + 3]! >= 128;
  const c = cajaDeLaTinta(m, W, H);
  if (!c) return null;
  return { izq: c.x, der: W - c.x - c.ancho, arriba: c.y, abajo: H - c.y - c.alto };
}
