/* QUITAR LA TELA DE UN RENDER DE WILCOM (2026-11-13).
 *
 * Diseño entrega el bordado ya digitalizado como render de Wilcom sobre una
 * tela clara (blanca o gris perla, con grano). Para ponerlo sobre la prenda
 * de la plataforma hay que quitar esa tela y dejar:
 *   · el bordado intacto (cada hilo con su brillo y su sombra internos),
 *   · el canto con antialias (alfa parcial, color des-mezclado de la tela),
 *   · la sombra que Wilcom proyecta fuera del bordado, como negro
 *     semitransparente, para que el relieve se conserve sobre cualquier tela.
 * Puro, sin DOM: RGBA de entrada → RGBA de salida.
 */

import type { ImagenRGBA } from "./clase-de-arte";

export interface OpcionesQuitarTela {
  /** Distancia de color a la tela desde la cual el píxel es bordado pleno. */
  umbralAlto?: number;
  /** Debajo de esto es tela (o grano de tela). */
  umbralBajo?: number;
  /** Alcance de la sombra fuera del bordado, en fracción del lado menor. */
  alcanceSombra?: number;
  /** Alfa máximo de la sombra (0–1). */
  sombraMaxima?: number;
}

export interface TelaQuitada {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  /** Color de la tela estimado (RGB). */
  tela: [number, number, number];
  /** Grano de la tela (desviación robusta de la luz en la orilla). */
  grano: number;
  /** Fracción de píxeles con alfa pleno (bordado). */
  fraccionBordado: number;
  /** Fracción de píxeles que quedaron como sombra. */
  fraccionSombra: number;
}

const mediana = (a: number[]) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)]!;
};

export function quitarTela(img: ImagenRGBA, op: OpcionesQuitarTela = {}): TelaQuitada {
  const { width: w, height: h, data } = img;
  const n = w * h;
  /* TELA: mediana de la orilla (anillo del 3 %). */
  const anillo = Math.max(2, Math.round(Math.min(w, h) * 0.03));
  const R: number[] = [],
    G: number[] = [],
    B: number[] = [],
    Lo: number[] = [];
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      if (!(x < anillo || y < anillo || x >= w - anillo || y >= h - anillo)) continue;
      if ((x + y) % 2) continue;
      const i = (y * w + x) * 4;
      R.push(data[i]!);
      G.push(data[i + 1]!);
      B.push(data[i + 2]!);
      Lo.push(0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!);
    }
  const tela: [number, number, number] = [mediana(R), mediana(G), mediana(B)];
  const Lt = 0.299 * tela[0] + 0.587 * tela[1] + 0.114 * tela[2];
  const grano = mediana(Lo.map((l) => Math.abs(l - Lt))) * 1.4826;

  const alto = op.umbralAlto ?? Math.max(30, grano * 7);
  const bajo = op.umbralBajo ?? Math.max(12, grano * 3.5);
  const alcance = Math.max(2, Math.round(Math.min(w, h) * (op.alcanceSombra ?? 0.025)));
  const sombraMax = op.sombraMaxima ?? 0.55;

  /* DISTANCIA de cada píxel a la tela; separa lo cromático (hilo de color)
   * de lo puramente más oscuro y neutro (sombra o hilo gris). */
  const dist = new Float32Array(n);
  const croma = new Float32Array(n);
  const oscuro = new Float32Array(n);
  for (let j = 0; j < n; j++) {
    const i = j * 4;
    const dr = data[i]! - tela[0],
      dg = data[i + 1]! - tela[1],
      db = data[i + 2]! - tela[2];
    const dl = 0.299 * dr + 0.587 * dg + 0.114 * db;
    dist[j] = Math.hypot(dr, dg, db);
    croma[j] = Math.hypot(dr - dl, dg - dl, db - dl);
    oscuro[j] = -dl;
  }

  /* NÚCLEO: bordado pleno. Luego se le quitan las manchas sueltas de grano
   * (componentes < 0,02 % de la imagen). */
  const nucleo = new Uint8Array(n);
  /* Lo neutro y apenas más oscuro que la tela (< 28 % de su luz) es la
   * sombra de Wilcom, no hilo: un hilo gris o negro oscurece mucho más. */
  const sombraTope = 0.28 * Lt;
  for (let j = 0; j < n; j++)
    if (dist[j]! >= alto && !(croma[j]! < 12 && oscuro[j]! > 0 && oscuro[j]! < sombraTope))
      nucleo[j] = 1;
  quitarMotas(nucleo, w, h, Math.max(6, Math.round(n * 0.0002)));

  /* DISTANCIA AL NÚCLEO (chaflán 3-4), para el canto y para la sombra. */
  const dn = distanciaChaflan(nucleo, w, h);

  const out = new Uint8ClampedArray(n * 4);
  let plenos = 0,
    sombras = 0;
  for (let j = 0; j < n; j++) {
    const i = j * 4;
    const d = dn[j]! / 3;
    if (nucleo[j]) {
      out[i] = data[i]!;
      out[i + 1] = data[i + 1]!;
      out[i + 2] = data[i + 2]!;
      out[i + 3] = 255;
      plenos++;
      continue;
    }
    /* CANTO: hasta 2 px del núcleo; alfa por distancia de color, color
     * des-mezclado de la tela: X = (C − (1−α)·F) / α. */
    if (d <= 2 && dist[j]! > bajo && croma[j]! > Math.max(6, grano * 2)) {
      const a = Math.min(1, (dist[j]! - bajo) / (alto - bajo));
      for (let c = 0; c < 3; c++) out[i + c] = (data[i + c]! - (1 - a) * tela[c]!) / a;
      out[i + 3] = Math.round(a * 255);
      continue;
    }
    /* SOMBRA: neutra y más oscura que la tela, cerca del bordado. Se guarda
     * como negro con alfa = cuánto oscurece (multiplicativo sobre la tela). */
    if (d <= alcance && oscuro[j]! > Math.max(4, grano * 2)) {
      const a = Math.min(sombraMax, oscuro[j]! / Math.max(1, Lt));
      const caida = 1 - Math.max(0, d - 2) / alcance;
      const aa = a * Math.max(0.3, caida);
      if (aa > 0.02) {
        out[i] = 0;
        out[i + 1] = 0;
        out[i + 2] = 0;
        out[i + 3] = Math.round(aa * 255);
        sombras++;
        continue;
      }
    }
    out[i + 3] = 0;
  }
  return {
    data: out,
    width: w,
    height: h,
    tela,
    grano,
    fraccionBordado: plenos / n,
    fraccionSombra: sombras / n,
  };
}

/** Borra componentes 8-conexos más chicos que `minimo` píxeles. */
function quitarMotas(m: Uint8Array, w: number, h: number, minimo: number) {
  const visto = new Uint8Array(m.length);
  const pila: number[] = [];
  const comp: number[] = [];
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || visto[s]) continue;
    comp.length = 0;
    pila.push(s);
    visto[s] = 1;
    while (pila.length) {
      const j = pila.pop()!;
      comp.push(j);
      const x = j % w,
        y = (j - x) / w;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx,
            yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const k = yy * w + xx;
          if (m[k] && !visto[k]) {
            visto[k] = 1;
            pila.push(k);
          }
        }
    }
    if (comp.length < minimo) for (const j of comp) m[j] = 0;
  }
}

/** Distancia de chaflán 3-4 a la máscara (unidades ×3 por píxel). */
function distanciaChaflan(m: Uint8Array, w: number, h: number): Uint16Array {
  const INF = 60000;
  const d = new Uint16Array(m.length);
  for (let j = 0; j < m.length; j++) d[j] = m[j] ? 0 : INF;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const j = y * w + x;
      let v = d[j]!;
      if (x > 0) v = Math.min(v, d[j - 1]! + 3);
      if (y > 0) {
        v = Math.min(v, d[j - w]! + 3);
        if (x > 0) v = Math.min(v, d[j - w - 1]! + 4);
        if (x < w - 1) v = Math.min(v, d[j - w + 1]! + 4);
      }
      d[j] = v;
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const j = y * w + x;
      let v = d[j]!;
      if (x < w - 1) v = Math.min(v, d[j + 1]! + 3);
      if (y < h - 1) {
        v = Math.min(v, d[j + w]! + 3);
        if (x < w - 1) v = Math.min(v, d[j + w + 1]! + 4);
        if (x > 0) v = Math.min(v, d[j + w - 1]! + 4);
      }
      d[j] = v;
    }
  return d;
}
