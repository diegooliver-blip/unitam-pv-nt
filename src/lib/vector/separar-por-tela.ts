/**
 * I4b Â· SEPARAR LA TINTA DE LA TELA POR SU COLOR (experimento con conmutador).
 *
 * En tela oscura tejida la inundaciÃ³n desde las orillas deja un anillo de tela
 * pegado a cada letra (halo) y no abre los huecos chicos de las letras. AquÃ­ la
 * tela se modela como una gaussiana en OKLab (media y covarianza de lo que ya
 * quedÃ³ fuera de la mÃ¡scara, en un anillo alrededor de la tinta) y cada pÃ­xel
 * de la mÃ¡scara se mide con la distancia de Mahalanobis a ese modelo; el
 * umbral sale de Otsu sobre esa distancia. SÃ³lo QUITA de la mÃ¡scara pÃ­xeles
 * que se parecen a la tela y estÃ¡n pegados a lo que ya era fondo (halo) o
 * forman un claro encerrado de tela (hueco); nunca agrega.
 *
 * SÃ³lo corre si la tela es oscura (L de OKLab de la tela < `L_TELA_OSCURA`).
 * Apagado por omisiÃ³n. Medido (14 casos bordado-tela-oscura, calibraciÃ³n):
 * IoU de mÃ¡scara mediana 0.815 â†’ 0.849, media 0.733 â†’ 0.742, mejora 5, empeora
 * 0, huecos iguales; controles (5 por familia) sin cambio. Con dMax 7 empeora
 * uno y daÃ±a huecos; sin tope (Otsu solo) se come el hilo gris fino (08:
 * 0.81 â†’ 0.47). Lo que queda abajo de 0.9 es caja (02, 03, 06, 10), no tela.
 */
type Imagen = { data: Uint8ClampedArray; width: number; height: number };

export const SEPARACION_POR_TELA = { activo: true };

/** Tela oscura: L de OKLab de la mediana de la tela. Tela 58â€“84 RGB â‰ˆ 0.33â€“0.43. */
export const L_TELA_OSCURA = 0.5;
/** Anillo, en px, alrededor de la tinta donde se aprende la tela. */
const ANILLO_DE_TELA = 8;
/** Tope de la distancia de Mahalanobis para el histograma de Otsu. */
const TOPE_DE_DISTANCIA = 24;
/** Ajustes medibles (el script de mediciÃ³n los mueve). */
export const AJUSTE_POR_TELA = {
  profundidad: 2,
  huecoMinimo: 6,
  huecoMaximo: 0.02,
  pureza: 0.5,
  dMax: 5,
};

function lineal(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}
const LIN = Float32Array.from({ length: 256 }, (_, i) => lineal(i));
export function aOklab(r: number, g: number, b: number): [number, number, number] {
  const R = LIN[r]!;
  const G = LIN[g]!;
  const B = LIN[b]!;
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function invertir3(a: number[]): number[] | null {
  const [a0, a1, a2, a3, a4, a5, a6, a7, a8] = a as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const c0 = a4 * a8 - a5 * a7;
  const c1 = a5 * a6 - a3 * a8;
  const c2 = a3 * a7 - a4 * a6;
  const det = a0 * c0 + a1 * c1 + a2 * c2;
  if (!(Math.abs(det) > 1e-18)) return null;
  const k = 1 / det;
  return [
    c0 * k,
    (a2 * a7 - a1 * a8) * k,
    (a1 * a5 - a2 * a4) * k,
    c1 * k,
    (a0 * a8 - a2 * a6) * k,
    (a2 * a3 - a0 * a5) * k,
    c2 * k,
    (a1 * a6 - a0 * a7) * k,
    (a0 * a4 - a1 * a3) * k,
  ];
}

/** Otsu sobre valores en [0, tope]: 256 cubetas. */
export function otsu(valores: ArrayLike<number>, tope: number): number {
  const H = new Float64Array(256);
  for (let i = 0; i < valores.length; i += 1) {
    const k = Math.min(255, Math.max(0, Math.floor((valores[i]! / tope) * 255)));
    H[k] = H[k]! + 1;
  }
  let total = 0;
  let suma = 0;
  for (let i = 0; i < 256; i += 1) {
    total += H[i]!;
    suma += i * H[i]!;
  }
  let w0 = 0;
  let s0 = 0;
  let mejor = -1;
  let corte = 0;
  for (let i = 0; i < 256; i += 1) {
    w0 += H[i]!;
    s0 += i * H[i]!;
    const w1 = total - w0;
    if (w0 === 0 || w1 === 0) continue;
    const m0 = s0 / w0;
    const m1 = (suma - s0) / w1;
    const v = w0 * w1 * (m0 - m1) ** 2;
    if (v > mejor) {
      mejor = v;
      corte = i;
    }
  }
  return ((corte + 0.5) / 255) * tope;
}

export type SeparacionPorTela = {
  mascara: boolean[];
  aplicada: boolean;
  lTela: number | null;
  umbral: number | null;
  quitados: number;
};

/** Quita de la mÃ¡scara la tela pegada a la tinta (halo) y los claros de tela
 *  encerrados (huecos). Sin tela oscura, devuelve la mÃ¡scara tal cual. */
export function separarPorTela(imagen: Imagen, mascara: boolean[]): SeparacionPorTela {
  const { data, width: W, height: H } = imagen;
  const N = W * H;
  const igual = (lTela: number | null = null): SeparacionPorTela => ({
    mascara,
    aplicada: false,
    lTela,
    umbral: null,
    quitados: 0,
  });
  // Distancia (chebyshev, tope ANILLO) a la tinta, para el anillo de tela.
  const cerca = new Uint8Array(N);
  let frente: number[] = [];
  for (let p = 0; p < N; p += 1) if (mascara[p]) frente.push(p);
  if (!frente.length) return igual();
  const marca = new Uint8Array(N);
  for (const p of frente) marca[p] = 1;
  for (let paso = 1; paso <= ANILLO_DE_TELA && frente.length; paso += 1) {
    const sig: number[] = [];
    for (const p of frente) {
      const x = p % W;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
        if (q < 0 || q >= N || marca[q]) continue;
        marca[q] = 1;
        cerca[q] = paso;
        sig.push(q);
      }
    }
    frente = sig;
  }
  // La tela: el anillo de 3..ANILLO px fuera de la tinta (sin el antialias).
  const lab = new Float32Array(N * 3);
  for (let p = 0; p < N; p += 1) {
    const [L, a, b] = aOklab(data[p * 4]!, data[p * 4 + 1]!, data[p * 4 + 2]!);
    lab[p * 3] = L;
    lab[p * 3 + 1] = a;
    lab[p * 3 + 2] = b;
  }
  const tela: number[] = [];
  for (let p = 0; p < N; p += 1) if (!mascara[p] && cerca[p]! >= 3) tela.push(p);
  if (tela.length < 200) return igual();
  const Ls = tela.map((p) => lab[p * 3]!).sort((x, y) => x - y);
  const lTela = Ls[Ls.length >> 1]!;
  if (lTela >= L_TELA_OSCURA) return igual(lTela);
  const mu = [0, 0, 0];
  for (const p of tela) for (let k = 0; k < 3; k += 1) mu[k]! += lab[p * 3 + k]!;
  for (let k = 0; k < 3; k += 1) mu[k] = mu[k]! / tela.length;
  const C = new Array<number>(9).fill(0);
  for (const p of tela)
    for (let i = 0; i < 3; i += 1)
      for (let j = 0; j < 3; j += 1)
        C[i * 3 + j]! += (lab[p * 3 + i]! - mu[i]!) * (lab[p * 3 + j]! - mu[j]!);
  for (let i = 0; i < 9; i += 1) C[i] = C[i]! / tela.length + (i % 4 === 0 ? 1e-6 : 0);
  const I = invertir3(C);
  if (!I) return igual(lTela);
  const dist = new Float32Array(N);
  for (let p = 0; p < N; p += 1) {
    const d0 = lab[p * 3]! - mu[0]!;
    const d1 = lab[p * 3 + 1]! - mu[1]!;
    const d2 = lab[p * 3 + 2]! - mu[2]!;
    const q =
      d0 * (I[0]! * d0 + I[1]! * d1 + I[2]! * d2) +
      d1 * (I[3]! * d0 + I[4]! * d1 + I[5]! * d2) +
      d2 * (I[6]! * d0 + I[7]! * d1 + I[8]! * d2);
    dist[p] = Math.min(TOPE_DE_DISTANCIA, Math.sqrt(Math.max(0, q)));
  }
  // Otsu sobre la tinta y su anillo.
  const muestra: number[] = [];
  for (let p = 0; p < N; p += 1) if (mascara[p] || cerca[p]) muestra.push(dist[p]!);
  const umbral = Math.min(AJUSTE_POR_TELA.dMax, otsu(muestra, TOPE_DE_DISTANCIA));
  const esTela = (p: number) => mascara[p] === true && dist[p]! < umbral;
  const salida = [...mascara];
  let quitados = 0;
  // HALO: hasta PROFUNDIDAD_DEL_HALO capas de tela pegadas a lo que ya era fondo.
  let capa: number[] = [];
  for (let p = 0; p < N; p += 1) if (!mascara[p]) capa.push(p);
  for (let paso = 0; paso < AJUSTE_POR_TELA.profundidad && capa.length; paso += 1) {
    const sig: number[] = [];
    for (const p of capa) {
      const x = p % W;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
        if (q < 0 || q >= N || salida[q] !== true || !esTela(q)) continue;
        salida[q] = false;
        quitados += 1;
        sig.push(q);
      }
    }
    capa = sig;
  }
  // HUECOS: claros de tela encerrados por la tinta, chicos y de tela clara
  // (distancia media < PUREZA Ã— umbral).
  const visto = new Uint8Array(N);
  const pila: number[] = [];
  let tinta = 0;
  for (let p = 0; p < N; p += 1) if (salida[p]) tinta += 1;
  for (let s = 0; s < N; s += 1) {
    if (visto[s] || salida[s] !== true || !esTela(s)) continue;
    const comp: number[] = [];
    let suma = 0;
    pila.push(s);
    visto[s] = 1;
    while (pila.length) {
      const p = pila.pop()!;
      comp.push(p);
      suma += dist[p]!;
      const x = p % W;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
        if (q < 0 || q >= N || visto[q] || salida[q] !== true || !esTela(q)) continue;
        visto[q] = 1;
        pila.push(q);
      }
    }
    if (comp.length < AJUSTE_POR_TELA.huecoMinimo) continue;
    if (comp.length > AJUSTE_POR_TELA.huecoMaximo * tinta) continue;
    if (suma / comp.length > AJUSTE_POR_TELA.pureza * umbral) continue;
    for (const p of comp) salida[p] = false;
    quitados += comp.length;
  }
  return { mascara: salida, aplicada: true, lTela, umbral, quitados };
}
