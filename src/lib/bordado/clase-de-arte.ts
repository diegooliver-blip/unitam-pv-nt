/* QUÉ CLASE DE ARTE ES LA IMAGEN DE UN LOGOTIPO DEL NT (2026-11-13).
 *
 * Diseño entrega, para los logotipos ya recodificados, el render de Wilcom
 * (TrueView): el bordado sobre tela clara, con la puntada visible, el satín
 * con dirección, el tatami en hileras y una sombra suave que da el relieve.
 * El resto del NT es arte plano (vector/ráster de colores lisos), fotos, o
 * imágenes vacías. Este módulo lo distingue con estadística de la imagen,
 * sin red ni DOM: corre igual en el navegador y en node.
 *
 * Señales (medidas en el censo de conocimiento/logotipo/12-efecto-wilcom.md):
 *  · tela: la orilla es clara, neutra, casi uniforme pero NO lisa
 *    (grano de tela de 1–6 niveles de desviación; el arte plano trae 0).
 *  · puntada: dentro del bordado hay energía de alta frecuencia (|L − blur|)
 *    mucho mayor que en un color liso de JPEG.
 *  · dirección: esa textura es coherente (tensor de estructura) por bloques:
 *    los hilos corren paralelos.
 *  · tonos: un mismo hilo se ve en muchos niveles de luz (brillo/sombra).
 * Una foto se reconoce por la orilla oscura, coloreada o con degradado de luz.
 */

export type ClaseDeArte = "wilcom" | "plano" | "foto" | "vacia";

export interface ImagenRGBA {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
}

export interface RasgosDeArte {
  /** Luz media de la orilla (0–255). */
  luzOrilla: number;
  /** Desviación de la luz en la orilla, sin el degradado (grano de tela). */
  granoOrilla: number;
  /** Degradado de luz de un lado a otro de la orilla (iluminación de foto). */
  degradadoOrilla: number;
  /** Saturación media de la orilla (0–1). */
  saturacionOrilla: number;
  /** Fracción de la imagen que es figura (no fondo). */
  fraccionFigura: number;
  /** Energía de alta frecuencia media dentro de la figura (niveles). */
  energiaInterior: number;
  /** Fracción de bloques interiores con textura coherente (hilos paralelos). */
  coherencia: number;
  /** Desviación de la luz dentro de la figura, una vez quitado el color. */
  rangoDeLuz: number;
  /** Fracción de la figura que es transparente en el original. */
  fraccionTransparente: number;
}

export interface VeredictoDeArte {
  clase: ClaseDeArte;
  rasgos: RasgosDeArte;
  /** Por qué: una frase corta para bitácora. */
  motivo: string;
}

const LADO_MAX = 640;

/** Luz (0–255) de un píxel, ponderada como el ojo. */
const luz = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Reduce (promedio por caja) para que el costo no dependa del tamaño. */
function reducir(img: ImagenRGBA): {
  L: Float32Array;
  S: Float32Array;
  A: Uint8Array;
  w: number;
  h: number;
  rgb: Float32Array;
} {
  const f = Math.max(1, Math.ceil(Math.max(img.width, img.height) / LADO_MAX));
  const w = Math.max(1, Math.floor(img.width / f));
  const h = Math.max(1, Math.floor(img.height / f));
  const L = new Float32Array(w * h);
  const S = new Float32Array(w * h);
  const A = new Uint8Array(w * h);
  const rgb = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0,
        n = 0;
      for (let dy = 0; dy < f; dy++)
        for (let dx = 0; dx < f; dx++) {
          const i = ((y * f + dy) * img.width + (x * f + dx)) * 4;
          const al = img.data[i + 3]! / 255;
          /* Lo transparente se ve sobre blanco, como lo ve la pantalla. */
          r += img.data[i]! * al + 255 * (1 - al);
          g += img.data[i + 1]! * al + 255 * (1 - al);
          b += img.data[i + 2]! * al + 255 * (1 - al);
          a += img.data[i + 3]!;
          n++;
        }
      r /= n;
      g /= n;
      b /= n;
      const j = y * w + x;
      rgb[j * 3] = r;
      rgb[j * 3 + 1] = g;
      rgb[j * 3 + 2] = b;
      L[j] = luz(r, g, b);
      const mx = Math.max(r, g, b),
        mn = Math.min(r, g, b);
      S[j] = mx > 0 ? (mx - mn) / mx : 0;
      A[j] = a / n < 128 ? 0 : 1;
    }
  return { L, S, A, w, h, rgb };
}

/** Caja 3×3 (borde replicado). */
function desenfocar(L: Float32Array, w: number, h: number): Float32Array {
  const o = new Float32Array(L.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const yy = Math.min(h - 1, Math.max(0, y + dy));
          const xx = Math.min(w - 1, Math.max(0, x + dx));
          s += L[yy * w + xx]!;
        }
      o[y * w + x] = s / 9;
    }
  return o;
}

export function rasgosDeArte(img: ImagenRGBA): RasgosDeArte {
  const { L, S, A, w, h, rgb } = reducir(img);
  const n = w * h;
  let transparentes = 0;
  for (let i = 0; i < n; i++) if (!A[i]) transparentes++;

  /* ORILLA: anillo del 4 % del lado menor (mínimo 2 px). */
  const anillo = Math.max(2, Math.round(Math.min(w, h) * 0.04));
  const orilla: number[] = [];
  let sumL = 0,
    sumS = 0,
    sumR = 0,
    sumG = 0,
    sumB = 0;
  /* Degradado: media por lado. */
  const lados = [0, 0, 0, 0],
    cuentaLados = [0, 0, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const enOrilla = x < anillo || y < anillo || x >= w - anillo || y >= h - anillo;
      if (!enOrilla) continue;
      const j = y * w + x;
      orilla.push(j);
      sumL += L[j]!;
      sumS += S[j]!;
      sumR += rgb[j * 3]!;
      sumG += rgb[j * 3 + 1]!;
      sumB += rgb[j * 3 + 2]!;
      const k = x < anillo ? 0 : x >= w - anillo ? 1 : y < anillo ? 2 : 3;
      lados[k]! += L[j]!;
      cuentaLados[k]!++;
    }
  const no = Math.max(1, orilla.length);
  const luzOrilla = sumL / no;
  const saturacionOrilla = sumS / no;
  const medLados = lados.map((s, k) => s / Math.max(1, cuentaLados[k]!));
  const degradadoOrilla = Math.max(...medLados) - Math.min(...medLados);
  /* Grano: desviación robusta de la orilla respecto a su propio desenfoque. */
  const B = desenfocar(L, w, h);
  const residuos = orilla.map((j) => Math.abs(L[j]! - B[j]!)).sort((a, b) => a - b);
  const granoOrilla = residuos.length ? residuos[Math.floor(residuos.length * 0.5)]! * 1.4826 : 0;

  /* FIGURA: lo que se aparta del color de la orilla más allá del grano. */
  const fr = sumR / no,
    fg = sumG / no,
    fb = sumB / no;
  const umbral = Math.max(28, granoOrilla * 6);
  const fig = new Uint8Array(n);
  let nf = 0;
  for (let j = 0; j < n; j++) {
    if (!A[j]) continue;
    const d = Math.hypot(rgb[j * 3]! - fr, rgb[j * 3 + 1]! - fg, rgb[j * 3 + 2]! - fb);
    if (d > umbral) {
      fig[j] = 1;
      nf++;
    }
  }
  const fraccionFigura = nf / n;

  /* INTERIOR: figura con vecindad 5×5 toda figura (lejos del canto). */
  const interior: number[] = [];
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const j = y * w + x;
      if (!fig[j]) continue;
      let todo = true;
      for (let dy = -2; dy <= 2 && todo; dy++)
        for (let dx = -2; dx <= 2; dx++)
          if (!fig[j + dy * w + dx]) {
            todo = false;
            break;
          }
      if (todo) interior.push(j);
    }
  /* Energía: mediana de |L − blur| para que unos pocos cantos de color no la inflen. */
  const e = interior.map((j) => Math.abs(L[j]! - B[j]!)).sort((a, b) => a - b);
  const energiaInterior = e.length ? e[Math.floor(e.length * 0.5)]! : 0;

  /* RANGO DE LUZ: dentro de la figura, luz relativa a la media de su color
   * (agrupado por tono grueso). Un hilo iluminado abarca muchos niveles. */
  const grupos = new Map<number, number[]>();
  for (const j of interior) {
    const r = rgb[j * 3]!,
      g = rgb[j * 3 + 1]!,
      b = rgb[j * 3 + 2]!;
    const s = r + g + b + 1;
    const clave =
      (Math.round((r / s) * 8) << 8) | (Math.round((g / s) * 8) << 4) | Math.round(S[j]! * 4);
    let arr = grupos.get(clave);
    if (!arr) grupos.set(clave, (arr = []));
    arr.push(L[j]!);
  }
  let acum = 0,
    peso = 0;
  for (const arr of grupos.values()) {
    if (arr.length < 30) continue;
    const m = arr.reduce((a, b) => a + b, 0) / arr.length;
    const v = arr.reduce((a, b) => a + (b - m) * (b - m), 0) / arr.length;
    acum += Math.sqrt(v) * arr.length;
    peso += arr.length;
  }
  const rangoDeLuz = peso ? acum / peso : 0;

  /* COHERENCIA: bloques de 12×12 dentro de la figura; tensor de estructura
   * del residuo de alta frecuencia. Hilos paralelos → coherencia alta. */
  const T = 12;
  let bloques = 0,
    coherentes = 0;
  for (let by = 1; by + T < h - 1; by += T)
    for (let bx = 1; bx + T < w - 1; bx += T) {
      let jxx = 0,
        jyy = 0,
        jxy = 0,
        cuenta = 0,
        energia = 0;
      for (let y = by; y < by + T; y++)
        for (let x = bx; x < bx + T; x++) {
          const j = y * w + x;
          if (!fig[j]) continue;
          cuenta++;
          const r0 = L[j]! - B[j]!;
          const gx = L[j + 1]! - B[j + 1]! - (L[j - 1]! - B[j - 1]!);
          const gy = L[j + w]! - B[j + w]! - (L[j - w]! - B[j - w]!);
          jxx += gx * gx;
          jyy += gy * gy;
          jxy += gx * gy;
          energia += Math.abs(r0);
        }
      if (cuenta < T * T * 0.9) continue;
      bloques++;
      const tr = jxx + jyy;
      if (tr <= 0 || energia / cuenta < 2) continue;
      const c = Math.sqrt((jxx - jyy) ** 2 + 4 * jxy * jxy) / tr;
      if (c > 0.35) coherentes++;
    }
  const coherencia = bloques ? coherentes / bloques : 0;

  return {
    luzOrilla,
    granoOrilla,
    degradadoOrilla,
    saturacionOrilla,
    fraccionFigura,
    energiaInterior,
    coherencia,
    rangoDeLuz,
    fraccionTransparente: transparentes / n,
  };
}

/** Umbrales calibrados contra evals/datos/verdad-clase-de-arte.json. */
export const UMBRALES_CLASE = {
  figuraMinima: 0.004,
  orillaClara: 200,
  orillaSaturada: 0.12,
  degradadoFoto: 14,
  /** Mediana de |L − blur| dentro de la figura desde la que hay puntada. */
  energiaWilcom: 1,
  coherenciaWilcom: 0.15,
  rangoWilcom: 9,
} as const;

/** ¿La tela de fondo es clara (se puede quitar con quitarTela)? */
export const telaClara = (r: RasgosDeArte) =>
  r.luzOrilla >= UMBRALES_CLASE.orillaClara && r.saturacionOrilla < UMBRALES_CLASE.orillaSaturada;

export function claseDeArte(img: ImagenRGBA): VeredictoDeArte {
  const U = UMBRALES_CLASE;
  if (img.width < 8 || img.height < 8)
    return {
      clase: "vacia",
      rasgos: rasgosDeArte({ data: new Uint8Array(256), width: 8, height: 8 }),
      motivo: "imagen diminuta",
    };
  const r = rasgosDeArte(img);
  /* Bordado tono sobre tono: casi no se aparta de la tela, pero la tela
   * misma tiene grano de hilo. Sin figura y sin grano: vacía. */
  if (r.fraccionFigura < U.figuraMinima)
    return r.granoOrilla >= 3
      ? {
          clase: "wilcom",
          rasgos: r,
          motivo: "bordado tono sobre tono (sin contraste, con grano de tela)",
        }
      : { clase: "vacia", rasgos: r, motivo: "sin figura" };
  /* Puntada: el interior del bordado nunca es liso. El arte plano de JPEG
   * queda debajo de 0,7 niveles de mediana; el bordado más suave medido
   * (render pequeño, desenfocado) pasa de 0,39 sólo con coherencia. */
  if (
    r.energiaInterior >= U.energiaWilcom ||
    (r.energiaInterior >= 0.35 && r.coherencia >= 0.15 && r.rangoDeLuz >= U.rangoWilcom)
  )
    return {
      clase: "wilcom",
      rasgos: r,
      motivo: telaClara(r)
        ? "puntada visible sobre tela clara"
        : "puntada visible sobre tela de color",
    };
  if (r.degradadoOrilla >= U.degradadoFoto && r.granoOrilla >= 2.5)
    return { clase: "foto", rasgos: r, motivo: "orilla con degradado de luz y grano, sin puntada" };
  return { clase: "plano", rasgos: r, motivo: "colores lisos" };
}
