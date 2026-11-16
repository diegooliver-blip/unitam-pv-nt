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
 * …PERO LA QUE SE ENSEÑA LLEVA ORILLA SUAVE (2026-11-16, caso FIRESA). Sobre
 * tela oscura el alfa binario se ve dentado y la orilla que sobrevivió a
 * `sinHalo` (mezcla de tinta y papel) brilla como un hilo blanco. Con
 * `{ orillaSuave: true }` sale además `imagenConOrilla`: la misma silueta con
 * antialias en la franja de 1–2 px de la orilla (ver `conOrillaSuave`). Lo que
 * se mide, se traza y se borda sigue siendo `imagen`, binaria.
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
  /** `imagen` con la orilla suavizada (sólo con `orillaSuave`): es la que se
   *  enseña y se exporta como PNG. Umbralada a 128 da EXACTAMENTE la máscara
   *  de `imagen`: tinta ≥ 129, fondo ≤ 127. */
  imagenConOrilla?: ImagenRgba;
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
  opciones: { orillaSuave?: boolean } = {},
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
    ...(opciones.orillaSuave
      ? { imagenConOrilla: conOrillaSuave(imagen, limpia.mascara, caja, m, out, w) }
      : {}),
  };
}

/** Franja de la orilla, en px de cada lado de la frontera. */
const RADIO_DE_ORILLA = 2;
/** Si la tinta y el fondo de junto se parecen menos que esto, no hay recta
 *  tinta↔fondo sobre la que medir cobertura: la orilla se queda binaria. */
const CONTRASTE_MINIMO = 40;
/** Por debajo de esta cobertura un píxel de afuera es ruido del JPG: 0. */
const COBERTURA_MINIMA = 0.1;

/** ANTIALIAS DE LA ORILLA. Cada píxel de la franja se modela como mezcla de la
 *  tinta de junto T (núcleo de la máscara a ≤ 2 px) y el fondo de junto F
 *  (fondo a más de 2 px de la tinta): C = α·T + (1−α)·F. α es la proyección
 *  de C sobre la recta F→T; el color se des-mezcla del fondo,
 *  (C − (1−α)·F)/α, para que el papel blanco no quede como halo claro.
 *  LA SILUETA NO SE MUEVE: lo de adentro se queda en α ≥ 129 y lo de afuera
 *  en α ≤ 127, así que el umbral a 128 devuelve la máscara binaria exacta.
 *  Un píxel que no cabe en el modelo (tercer color, junta de dos tintas) se
 *  queda como estaba. Sólo píxeles OPACOS de la entrada: un alfa que ya traía
 *  el archivo no se re-interpreta. */
function conOrillaSuave(
  imagen: ImagenRgba,
  mascara: Mascara,
  caja: CajaPx,
  m: number,
  binaria: Uint8ClampedArray,
  w: number,
): ImagenRgba {
  const { width: W, height: H, data } = imagen;
  const out = new Uint8ClampedArray(binaria);
  const h = out.length / 4 / w;
  // Ventana de la salida dentro de la entrada (más 3 px para T y F).
  const R = RADIO_DE_ORILLA;
  const x0 = Math.max(0, caja.x - m - R - 3);
  const y0 = Math.max(0, caja.y - m - R - 3);
  const x1 = Math.min(W, caja.x - m + w + R + 3);
  const y1 = Math.min(H, caja.y - m + h + R + 3);
  const rw = x1 - x0;
  const rh = y1 - y0;
  const en = (x: number, y: number) => mascara[y * W + x] === true;
  // Tabla de sumas de la máscara en la ventana: tinta en un cuadro en O(1).
  const sat = new Int32Array((rw + 1) * (rh + 1));
  for (let y = 0; y < rh; y += 1) {
    let fila = 0;
    for (let x = 0; x < rw; x += 1) {
      fila += en(x + x0, y + y0) ? 1 : 0;
      sat[(y + 1) * (rw + 1) + x + 1] = sat[y * (rw + 1) + x + 1]! + fila;
    }
  }
  const tintaEn = (x: number, y: number, r: number) => {
    const ax = Math.max(0, x - x0 - r);
    const ay = Math.max(0, y - y0 - r);
    const bx = Math.min(rw, x - x0 + r + 1);
    const by = Math.min(rh, y - y0 + r + 1);
    return (
      sat[by * (rw + 1) + bx]! -
      sat[ay * (rw + 1) + bx]! -
      sat[by * (rw + 1) + ax]! +
      sat[ay * (rw + 1) + ax]!
    );
  };
  const opaco = (x: number, y: number) => data[(y * W + x) * 4 + 3]! === 255;
  const nucleo = (x: number, y: number) => en(x, y) && tintaEn(x, y, 1) === 9;
  const lejos = (x: number, y: number) => !en(x, y) && opaco(x, y) && tintaEn(x, y, R) === 0;
  const promedio = (x: number, y: number, r: number, cumple: (x: number, y: number) => boolean) => {
    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    let n = 0;
    for (let yy = Math.max(y0, y - r); yy < Math.min(y1, y + r + 1); yy += 1)
      for (let xx = Math.max(x0, x - r); xx < Math.min(x1, x + r + 1); xx += 1) {
        if (!cumple(xx, yy)) continue;
        const k = (yy * W + xx) * 4;
        s0 += data[k]!;
        s1 += data[k + 1]!;
        s2 += data[k + 2]!;
        n += 1;
      }
    return n ? [s0 / n, s1 / n, s2 / n] : null;
  };

  for (let oy = 0; oy < h; oy += 1)
    for (let ox = 0; ox < w; ox += 1) {
      const x = ox + caja.x - m;
      const y = oy + caja.y - m;
      if (x < 0 || y < 0 || x >= W || y >= H || !opaco(x, y)) continue;
      const adentro = en(x, y);
      const t = tintaEn(x, y, adentro ? 1 : R);
      // Adentro: sólo la que toca fondo. Afuera: sólo a ≤ R px de la tinta.
      if (adentro ? t === 9 : t === 0) continue;
      const T = promedio(x, y, 2, nucleo) ?? promedio(x, y, 1, en);
      const F = promedio(x, y, 3, lejos) ?? promedio(x, y, 5, lejos);
      if (!T || !F) continue;
      const d = [T[0]! - F[0]!, T[1]! - F[1]!, T[2]! - F[2]!];
      const L2 = d[0]! * d[0]! + d[1]! * d[1]! + d[2]! * d[2]!;
      if (L2 < CONTRASTE_MINIMO * CONTRASTE_MINIMO) continue;
      const k = (y * W + x) * 4;
      const C = [data[k]!, data[k + 1]!, data[k + 2]!];
      const v = [C[0]! - F[0]!, C[1]! - F[1]!, C[2]! - F[2]!];
      const a = (v[0]! * d[0]! + v[1]! * d[1]! + v[2]! * d[2]!) / L2;
      const r = [v[0]! - a * d[0]!, v[1]! - a * d[1]!, v[2]! - a * d[2]!];
      if (Math.hypot(r[0]!, r[1]!, r[2]!) > Math.max(CONTRASTE_MINIMO, 0.35 * Math.sqrt(L2)))
        continue;
      let alfa: number;
      if (adentro) alfa = Math.min(1, Math.max(129 / 255, a));
      else if (a < COBERTURA_MINIMA) alfa = 0;
      else alfa = Math.min(127 / 255, a);
      const o = (oy * w + ox) * 4;
      out[o + 3] = Math.round(alfa * 255);
      if (!alfa) continue;
      /* Con cobertura de menos de la mitad, des-mezclar divide el ruido del
       * JPG entre α: se toma la tinta de junto más lo que no explica la recta. */
      for (let i = 0; i < 3; i += 1)
        out[o + i] = a >= 0.5 ? (C[i]! - (1 - alfa) * F[i]!) / alfa : T[i]! + r[i]!;
    }
  return { data: out, width: w, height: h };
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
