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
  /** Ruido de color de la tela (p95 de la distancia de la orilla a su mediana). */
  ruido: number;
  /** ¿Se separó con confianza? Si no, la integración usa el plan B
   * (mostrar el escaneo en su recuadro tal cual). */
  separable: boolean;
  /** Por qué sí o por qué no, para bitácora. */
  motivo: string;
  /** Medidas de las salvaguardas (para bitácora y evals). */
  diagnostico: Record<string, number>;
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

  /* RUIDO DE COLOR de la tela: en tela de color con tejido (piqué, rayas,
   * mezclilla) la orilla varía en tono, no sólo en luz. El umbral sube con
   * él para que el tejido no cuente como hilo. */
  const dOrilla = R.map((r, k) => Math.hypot(r - tela[0], G[k]! - tela[1], B[k]! - tela[2])).sort(
    (x, y) => x - y,
  );
  const ruido = dOrilla[Math.floor(dOrilla.length * 0.95)] ?? 0;
  const alto = op.umbralAlto ?? Math.max(30, grano * 7, ruido * 1.6);
  const bajo = op.umbralBajo ?? Math.max(12, grano * 3.5, ruido * 0.8);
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

  /* TEXTURA LOCAL (desviación de la luz en 5×5): el hilo, aun gris claro o
   * plateado, tiene puntada; la sombra de Wilcom es un degradado liso. */
  const Lm = new Float32Array(n);
  for (let j = 0; j < n; j++) {
    const i = j * 4;
    Lm[j] = 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
  }
  const textura = desviacionLocal(Lm, w, h, 2);
  const texturaHilo = Math.max(5, grano * 2.2);
  /* Textura 3×3: para la puntada de un píxel que parece sombra se usa la
   * ventana chica, que a 2 px del canto de otro hilo ya no lo alcanza (con
   * 5×5 la franja de sombra pegada a un hilo de contraste se colaba como
   * hilo plateado y salía gris con alfa 0,35). */
  const textura1 = desviacionLocal(Lm, w, h, 1);

  /* NÚCLEO: bordado pleno. Luego se le quitan las manchas sueltas de grano
   * (componentes < 0,02 % de la imagen). */
  const nucleo = new Uint8Array(n);
  /* Lo neutro y apenas más oscuro que la tela (< 28 % de su luz) es la
   * sombra de Wilcom, no hilo: un hilo gris o negro oscurece mucho más…
   * salvo que tenga puntada (hilo gris claro / plateado sobre tela blanca). */
  const sombraTope = 0.28 * Lt;
  for (let j = 0; j < n; j++) {
    if (dist[j]! < alto) continue;
    const pareceSombra = croma[j]! < 12 && oscuro[j]! > 0 && oscuro[j]! < sombraTope;
    /* La puntada da textura moderada; una textura mayor que lo que el píxel
     * oscurece es el borde de otro hilo junto a su sombra, no hilo plateado. */
    /* …y un escalón contra la tela (el borde exterior de una sombra de
     * canto duro) tampoco es puntada: el 3×3 no debe tocar tela. */
    let tocaTela = false;
    const xj = j % w,
      yj = (j - xj) / w;
    for (let dy = -1; dy <= 1 && !tocaTela; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const xx = xj + dx,
          yy = yj + dy;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h && dist[yy * w + xx]! < bajo) {
          tocaTela = true;
          break;
        }
      }
    const puntada = !tocaTela && textura1[j]! >= texturaHilo && textura1[j]! <= oscuro[j]! * 0.8;
    if (!pareceSombra || puntada) nucleo[j] = 1;
  }
  quitarMotas(nucleo, w, h, Math.max(6, Math.round(n * 0.0002)));
  /* OBJETOS SUELTOS (grapa, pelusa, marca del escáner): se agrupa el
   * bordado con un radio de ~2,5 % del lado menor y se descarta todo grupo
   * que no llegue al 3 % del bordado total… SÓLO si es liso (metal,
   * marca): un grupo chico con textura de puntada (®, punto, leyenda) es
   * bordado legítimo y se queda. Puntada = mediana de la desviación 3×3
   * en su interior ≥ 0,6 × textura de hilo. */
  const descartados = quitarSueltos(
    nucleo,
    w,
    h,
    Math.max(4, Math.round(Math.min(w, h) * 0.025)),
    0.03,
    textura1,
    texturaHilo * 0.6,
  );

  /* DISTANCIA AL NÚCLEO (chaflán 3-4), para el canto y para la sombra;
   * y DISTANCIA DENTRO del núcleo, para hallar el hilo «puro» del canto. */
  const dn = distanciaChaflan(nucleo, w, h);
  const fuera = new Uint8Array(n);
  for (let j = 0; j < n; j++) fuera[j] = nucleo[j] ? 0 : 1;
  const dentro = distanciaChaflan(fuera, w, h);

  /* Color del hilo puro junto a un píxel de canto: promedio del núcleo
   * hondo (≥ 3 px dentro) en una ventana 7×7; si el trazo es muy angosto,
   * el píxel del núcleo más lejano a la tela. */
  const hiloCerca = (j: number): [number, number, number] | null => {
    const x0 = j % w,
      y0 = (j - x0) / w;
    let sr = 0,
      sg = 0,
      sb = 0,
      k = 0,
      mejor = -1,
      dm = -1;
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const x = x0 + dx,
          y = y0 + dy;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const q = y * w + x;
        if (!nucleo[q]) continue;
        if (dentro[q]! >= 9) {
          sr += data[q * 4]!;
          sg += data[q * 4 + 1]!;
          sb += data[q * 4 + 2]!;
          k++;
        } else if (dist[q]! > dm) {
          dm = dist[q]!;
          mejor = q;
        }
      }
    if (k) return [sr / k, sg / k, sb / k];
    if (mejor >= 0) return [data[mejor * 4]!, data[mejor * 4 + 1]!, data[mejor * 4 + 2]!];
    return null;
  };
  /* Alfa por proyección sobre la recta tela→hilo. */
  const alfaHacia = (hilo: [number, number, number], i: number) => {
    let num = 0,
      den = 0;
    for (let c = 0; c < 3; c++) {
      const e = hilo[c]! - tela[c]!;
      num += (data[i + c]! - tela[c]!) * e;
      den += e * e;
    }
    return den < 1 ? 1 : Math.max(0, Math.min(1, num / den));
  };

  const out = new Uint8ClampedArray(n * 4);
  let plenos = 0,
    sombras = 0;
  for (let j = 0; j < n; j++) {
    const i = j * 4;
    const d = dn[j]! / 3;
    if (nucleo[j]) {
      /* CANTO INTERIOR (≤ 2 px de la orilla): el píxel mezcla hilo y tela;
       * sin esto un hilo negro deja un halo claro sobre prenda oscura. */
      let a = 1;
      if (dentro[j]! <= 6) {
        const hilo = hiloCerca(j);
        if (hilo) a = Math.max(0.35, alfaHacia(hilo, i));
      }
      for (let c = 0; c < 3; c++) out[i + c] = (data[i + c]! - (1 - a) * tela[c]!) / a;
      out[i + 3] = Math.round(a * 255);
      plenos++;
      continue;
    }
    /* CANTO EXTERIOR: hasta 2 px del núcleo, para todo color de hilo. */
    if (d <= 2 && dist[j]! > bajo && !descartados[j]) {
      const hilo = hiloCerca(j);
      const a = hilo ? alfaHacia(hilo, i) : 0;
      if (a >= 0.45) {
        for (let c = 0; c < 3; c++) out[i + c] = (data[i + c]! - (1 - a) * tela[c]!) / a;
        out[i + 3] = Math.round(a * 255);
        continue;
      }
    }
    /* SOMBRA: neutra y más oscura que la tela, cerca del bordado. Se guarda
     * como negro con alfa = cuánto oscurece (multiplicativo sobre la tela). */
    if (d <= alcance && !descartados[j] && oscuro[j]! > Math.max(4, grano * 2)) {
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
  /* ¿SE PUEDE CONFIAR? (1) la orilla quedó limpia: el tejido no se coló
   * como bordado; (2) hay figura, pero no es casi toda la imagen; (3) el
   * bordado se aparta de la tela con holgura (mediana ≥ 1,4 × umbral). */
  let orillaBordada = 0,
    orillaN = 0;
  const dNuc: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const j = y * w + x;
      if (x < anillo || y < anillo || x >= w - anillo || y >= h - anillo) {
        orillaN++;
        if (out[j * 4 + 3]! > 128) orillaBordada++;
      } else if (nucleo[j] && (x + y) % 3 === 0) dNuc.push(dist[j]!);
    }
  const fb = plenos / n;
  const contraste = mediana(dNuc) / alto;
  /* (4) HILO DUDOSO: dentro del recuadro del bordado, lo que no es núcleo
   * pero se aparta de la tela más que su ruido (hilo oscuro sobre tela
   * oscura, café sobre vino). Si es mucho, el corte se comería figura. */
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let j = 0; j < n; j++)
    if (nucleo[j]) {
      const x = j % w,
        y = (j - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  let dudoso = 0,
    resto = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const j = y * w + x;
      if (nucleo[j] || dn[j]! <= 6) continue;
      resto++;
      if (dist[j]! > Math.max(bajo, ruido)) dudoso++;
    }
  const exceso = Math.max(0, dudoso - 0.05 * resto) / Math.max(1, plenos);

  /* (5) HILO MÁS CLARO QUE LA TELA: en el recuadro, lo que no es núcleo y
   * es más claro y más neutro que la tela (hilo blanco sobre amarillo). */
  let claro = 0;
  /* (6) FIGURA ESTIMADA: el núcleo cerrado (radio ~1 % del lado menor) con
   * sus huecos rellenos; dentro de ella, lo que no quedó opaco y no es
   * tela (se aparta más que el umbral bajo o tiene puntada) es bordado que
   * el corte perdió. */
  const rc = Math.max(2, Math.round(Math.min(w, h) * 0.01));
  const dil = new Uint8Array(n);
  for (let j = 0; j < n; j++) dil[j] = dn[j]! <= rc * 3 ? 1 : 0;
  const noDil = new Uint8Array(n);
  for (let j = 0; j < n; j++) noDil[j] = dil[j] ? 0 : 1;
  const dCierre = distanciaChaflan(noDil, w, h);
  const figura = new Uint8Array(n);
  for (let j = 0; j < n; j++) figura[j] = dil[j] && dCierre[j]! > rc * 3 ? 1 : 0;
  for (let j = 0; j < n; j++) if (nucleo[j]) figura[j] = 1;
  rellenarHuecos(figura, w, h);
  /* Textura típica de la tela (p90 en la orilla), para reconocer puntada. */
  const texOrilla: number[] = [];
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2)
      if (x < anillo || y < anillo || x >= w - anillo || y >= h - anillo)
        texOrilla.push(textura[y * w + x]!);
  texOrilla.sort((a, b) => a - b);
  const texTela = texOrilla[Math.floor(texOrilla.length * 0.9)] ?? 0;
  const cTela = croma0(tela);
  let figuraN = 0,
    perdido = 0,
    delgado = 0,
    limite = 0,
    alfaFig = 0;
  for (let j = 0; j < n; j++) {
    if (!figura[j]) continue;
    figuraN++;
    alfaFig += out[j * 4 + 3]! / 255;
    if (nucleo[j]) {
      if (dentro[j]! < 6) delgado++;
      else if (dist[j]! < 1.5 * alto) limite++;
      continue;
    }
    if (dn[j]! <= 3) continue;
    const i = j * 4;
    if (
      Lm[j]! > Lt + 4 &&
      (cTela > 15 ? croma[j]! < cTela * 0.6 : Lm[j]! > Lt + Math.max(8, grano * 3))
    )
      claro++;
    if (dist[j]! > bajo || textura[j]! > Math.max(texturaHilo, texTela * 1.5)) perdido++;
    void i;
  }
  const fClaro = claro / Math.max(1, plenos);
  const fPerdido = perdido / Math.max(1, figuraN);
  const fDelgado = delgado / Math.max(1, plenos);
  const fLimite = limite / Math.max(1, plenos);
  const lNuc: number[] = [];
  for (let j = 0; j < n; j += 3) if (nucleo[j]) lNuc.push(Lm[j]!);
  /* Cuánto más oscuro que la tela es el hilo típico (mediana del núcleo). */
  const caidaLuz = Lt - mediana(lNuc);
  const alfaMedia = alfaFig / Math.max(1, figuraN);
  const llenado = plenos / Math.max(1, figuraN);

  /* (7) LÍNEAS RECTAS que cruzan la imagen (raya del escáner): una fila o
   * columna con alfa en los dos márgenes laterales (8 %) a la vez. */
  const lineas = contarLineas(out, w, h);
  let separable = true,
    motivo = "tela pareja y bordado con contraste";
  if (orillaBordada / Math.max(1, orillaN) > 0.01) {
    separable = false;
    motivo = `la orilla no es tela pareja (${((100 * orillaBordada) / orillaN).toFixed(1)} % quedó como bordado)`;
  } else if (fb < 0.005 || fb > 0.7) {
    separable = false;
    motivo = `figura fuera de rango (${(fb * 100).toFixed(1)} % de la imagen)`;
  } else if (exceso > 0.25) {
    separable = false;
    motivo = `hilo con poco contraste que se perdería (${(exceso * 100).toFixed(0)} % del bordado en duda)`;
  } else if (contraste < 1.4) {
    separable = false;
    motivo = `bordado con poco contraste contra la tela (${contraste.toFixed(2)} × umbral)`;
  } else if (lineas > 0) {
    separable = false;
    motivo = `raya recta que cruza la imagen (${lineas} fila(s)/columna(s))`;
  } else if (fPerdido > 0.15) {
    separable = false;
    motivo = `el corte pierde ${(fPerdido * 100).toFixed(0)} % de la figura estimada`;
  } else if (Lt > 170 && fClaro > 0.05) {
    separable = false;
    motivo = `hilo más claro que una tela ya clara (${(fClaro * 100).toFixed(0)} % del bordado)`;
  } else if (Lt < 80 && fLimite > 0.02) {
    separable = false;
    motivo = `hilo oscuro sobre tela oscura al filo del umbral (${(fLimite * 100).toFixed(1)} % del bordado)`;
  } else if (Lt > 200 && caidaLuz < 110 && fDelgado > 0.2) {
    separable = false;
    motivo = `hilo casi del color de la tela: sólo queda el sombreado (caída de luz ${caidaLuz.toFixed(0)}, ${(fDelgado * 100).toFixed(0)} % trazo delgado)`;
  }
  return {
    data: out,
    width: w,
    height: h,
    tela,
    grano,
    fraccionBordado: fb,
    fraccionSombra: sombras / n,
    ruido,
    separable,
    motivo,
    diagnostico: {
      caidaLuz,
      fLimite,
      alfaMedia,
      llenado,
      exceso,
      contraste,
      fClaro,
      fPerdido,
      fDelgado,
      lineas,
      Lt,
      alto,
      bajo,
      fb,
    },
  };
}

const croma0 = (t: [number, number, number]) => {
  const l = 0.299 * t[0] + 0.587 * t[1] + 0.114 * t[2];
  return Math.hypot(t[0] - l, t[1] - l, t[2] - l);
};

/** Rellena los huecos de la máscara (lo que no se alcanza desde el borde). */
function rellenarHuecos(m: Uint8Array, w: number, h: number) {
  const afuera = new Uint8Array(m.length);
  const pila: number[] = [];
  const sembrar = (j: number) => {
    if (!m[j] && !afuera[j]) {
      afuera[j] = 1;
      pila.push(j);
    }
  };
  for (let x = 0; x < w; x++) {
    sembrar(x);
    sembrar((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    sembrar(y * w);
    sembrar(y * w + w - 1);
  }
  while (pila.length) {
    const j = pila.pop()!;
    const x = j % w,
      y = (j - x) / w;
    if (x > 0) sembrar(j - 1);
    if (x < w - 1) sembrar(j + 1);
    if (y > 0) sembrar(j - w);
    if (y < h - 1) sembrar(j + w);
  }
  for (let j = 0; j < m.length; j++) if (!afuera[j]) m[j] = 1;
}

/** Filas y columnas con alfa (> 20) en ≥ 50 % de los dos márgenes (8 %)
 * opuestos a la vez: una raya que cruza la imagen, no un bordado. */
function contarLineas(out: Uint8ClampedArray, w: number, h: number) {
  let lineas = 0;
  const mx = Math.max(2, Math.round(w * 0.08)),
    my = Math.max(2, Math.round(h * 0.08));
  for (let y = 0; y < h; y++) {
    let a = 0,
      b = 0;
    for (let x = 0; x < mx; x++) {
      if (out[(y * w + x) * 4 + 3]! > 20) a++;
      if (out[(y * w + w - 1 - x) * 4 + 3]! > 20) b++;
    }
    if (a >= mx * 0.5 && b >= mx * 0.5) lineas++;
  }
  for (let x = 0; x < w; x++) {
    let a = 0,
      b = 0;
    for (let y = 0; y < my; y++) {
      if (out[(y * w + x) * 4 + 3]! > 20) a++;
      if (out[((h - 1 - y) * w + x) * 4 + 3]! > 20) b++;
    }
    if (a >= my * 0.5 && b >= my * 0.5) lineas++;
  }
  return lineas;
}

/** Desviación estándar de `L` en una ventana (2r+1)² (imagen integral). */
export function desviacionLocal(L: Float32Array, w: number, h: number, r: number): Float32Array {
  const W = w + 1;
  const s1 = new Float64Array(W * (h + 1));
  const s2 = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let a = 0,
      b = 0;
    for (let x = 0; x < w; x++) {
      const v = L[y * w + x]!;
      a += v;
      b += v * v;
      s1[(y + 1) * W + x + 1] = s1[y * W + x + 1]! + a;
      s2[(y + 1) * W + x + 1] = s2[y * W + x + 1]! + b;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r),
        y0 = Math.max(0, y - r),
        x1 = Math.min(w, x + r + 1),
        y1 = Math.min(h, y + r + 1);
      const k = (x1 - x0) * (y1 - y0);
      const a = s1[y1 * W + x1]! - s1[y0 * W + x1]! - s1[y1 * W + x0]! + s1[y0 * W + x0]!;
      const b = s2[y1 * W + x1]! - s2[y0 * W + x1]! - s2[y1 * W + x0]! + s2[y0 * W + x0]!;
      const m = a / k;
      out[y * w + x] = Math.sqrt(Math.max(0, b / k - m * m));
    }
  return out;
}

/** Quita del núcleo los grupos (núcleo dilatado `radio` px) cuyo bordado no
 * llega a `fraccion` del total. Devuelve la zona descartada (dilatada) para
 * que tampoco deje canto ni sombra. */
function quitarSueltos(
  m: Uint8Array,
  w: number,
  h: number,
  radio: number,
  fraccion: number,
  tex1: Float32Array,
  texPuntada: number,
) {
  const dn = distanciaChaflan(m, w, h);
  const zona = new Uint8Array(m.length);
  for (let j = 0; j < m.length; j++) zona[j] = dn[j]! <= radio * 3 ? 1 : 0;
  const etiqueta = new Int32Array(m.length).fill(-1);
  const cuenta: number[] = [];
  const pila: number[] = [];
  let total = 0;
  for (let s = 0; s < m.length; s++) {
    if (!zona[s] || etiqueta[s]! >= 0) continue;
    const e = cuenta.length;
    cuenta.push(0);
    etiqueta[s] = e;
    pila.push(s);
    while (pila.length) {
      const j = pila.pop()!;
      if (m[j]) cuenta[e]!++;
      const x = j % w,
        y = (j - x) / w;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx,
            yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const k = yy * w + xx;
          if (zona[k] && etiqueta[k]! < 0) {
            etiqueta[k] = e;
            pila.push(k);
          }
        }
    }
    total += cuenta[e]!;
  }
  /* Textura interior de cada grupo chico (píxeles del núcleo cuyos 4
   * vecinos también lo son: el canto de un objeto liso no cuenta). */
  const texGrupo = new Map<number, number[]>();
  for (let j = 0; j < m.length; j++) {
    const e = etiqueta[j]!;
    if (e < 0 || !m[j] || cuenta[e]! >= fraccion * total) continue;
    const x = j % w,
      y = (j - x) / w;
    if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
    if (!m[j - 1] || !m[j + 1] || !m[j - w] || !m[j + w]) continue;
    let a = texGrupo.get(e);
    if (!a) texGrupo.set(e, (a = []));
    a.push(tex1[j]!);
  }
  const conPuntada = new Set<number>();
  for (const [e, a] of texGrupo) {
    a.sort((p, q) => p - q);
    if (a.length >= 4 && a[Math.floor(a.length / 2)]! >= texPuntada) conPuntada.add(e);
  }
  const descartado = new Uint8Array(m.length);
  for (let j = 0; j < m.length; j++) {
    const e = etiqueta[j]!;
    if (e >= 0 && cuenta[e]! < fraccion * total && !conPuntada.has(e)) {
      descartado[j] = 1;
      m[j] = 0;
    }
  }
  return descartado;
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
