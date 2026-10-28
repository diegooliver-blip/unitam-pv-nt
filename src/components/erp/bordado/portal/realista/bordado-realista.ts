/* ── Bordado realista · la vista de «Generar mi bordado personalizado» ────
 *
 * Punto 10, fase 1 (`docs/MEJORAS-2026-10-14.md`). Pinta, sobre el arte YA
 * elegido, cómo se ve el hilo: puntada con dirección por región de color
 * (satín en lo angosto, tatami en lo ancho), brillo que depende del ángulo
 * entre el hilo y la luz, relieve y un leve fruncido de la tela alrededor.
 *
 * ES SÓLO VISUAL. La imagen que viaja al NT sigue siendo la elegida
 * (`arteAlNtDe`); esto no la toca, ni al PDF ni al plan JSON.
 *
 * NO DEFORMA (Diego, 2026-10-07: «Así se va a bordar» deformaba). Dos
 * garantías, medidas por el eval `reglas-bordado-realista.ts`:
 *  - la capa del hilo conserva el alfa del arte píxel por píxel: la forma es
 *    la misma (IoU de la máscara = 1);
 *  - el color de cada píxel es el del arte, modulado por luz y puntada dentro
 *    de `MODULACION_MAXIMA`; no se sustituye por otro color.
 * Lo que cae FUERA del logotipo (sombra y fruncido) va en otra capa,
 * `entorno`, que se pinta debajo y nunca encima del arte.
 *
 * Módulo puro: trabaja sobre bytes (`ImageData` o equivalente). El puente con
 * el DOM vive en `BordadoRealista.tsx`. Está partido en dos para que arrastrar
 * la luz no recalcule la puntada: `prepararBordado` hace lo caro una vez por
 * logotipo + tamaño + técnica, e `iluminarBordado` sólo combina. */

export type Tecnica = "bordado" | "impreso" | "vinil" | "parche";

export type ImagenRgba = {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
};

export type ColorRgb = { r: number; g: number; b: number };

/** Cuánto puede subir o bajar la luz y la puntada el color del arte (0..1). */
export const MODULACION_MAXIMA = 0.42;

/** Elevación de la luz del relieve (35°): componente vertical y en el plano. */
const LUZ_ALTO = Math.sin((35 * Math.PI) / 180);
const LUZ_PLANO = Math.cos((35 * Math.PI) / 180);

/** Umbral de alfa para hablar de «dentro del logotipo». */
export const ALFA_DENTRO = 128;

/** Lo caro, independiente de la luz. */
export type BordadoPreparado = {
  ancho: number;
  alto: number;
  /** Margen del entorno (fruncido y sombra) alrededor del arte, en px. */
  margen: number;
  tecnica: Tecnica;
  /** Copia del arte original (RGBA). */
  base: Uint8ClampedArray;
  /** Patrón de puntada por píxel, ≈ −1..1 (surcos negativos, crestas positivas). */
  patron: Float32Array;
  /** Dirección del hilo por píxel (vector unitario). */
  hiloX: Float32Array;
  hiloY: Float32Array;
  /** Normal del relieve por píxel, de la distancia al borde. */
  normalX: Float32Array;
  normalY: Float32Array;
  /** Distancia al borde de su región (px, chamfer). */
  distRegion: Float32Array;
  /** Distancia desde fuera hasta el arte, en el lienzo con margen. */
  distFuera: Float32Array;
  /** Cuántas regiones de color y cuántas salieron en satín. */
  regiones: number;
  enSatin: number;
};

export type BordadoIluminado = {
  /** Capa del hilo: mismo tamaño y mismo alfa que el arte. */
  hilo: Uint8ClampedArray;
  /** Capa de sombra + fruncido: (ancho + 2·margen) × (alto + 2·margen). */
  entorno: Uint8ClampedArray;
  anchoEntorno: number;
  altoEntorno: number;
  margen: number;
};

/* ── Utilidades ─────────────────────────────────────────────────────────── */

/** Hash entero → 0..1, determinista (sin Math.random: dos corridas iguales). */
function ruido(n: number): number {
  let h = (n | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Distancia chamfer 3-4 (en px) hasta el píxel «semilla» más cercano. */
function distanciaChamfer(semilla: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e9;
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = semilla[i] ? 0 : INF;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let v = d[i]!;
      if (v === 0) continue;
      if (x > 0) v = Math.min(v, d[i - 1]! + 3);
      if (y > 0) {
        v = Math.min(v, d[i - w]! + 3);
        if (x > 0) v = Math.min(v, d[i - w - 1]! + 4);
        if (x < w - 1) v = Math.min(v, d[i - w + 1]! + 4);
      }
      d[i] = v;
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      let v = d[i]!;
      if (v === 0) continue;
      if (x < w - 1) v = Math.min(v, d[i + 1]! + 3);
      if (y < h - 1) {
        v = Math.min(v, d[i + w]! + 3);
        if (x < w - 1) v = Math.min(v, d[i + w + 1]! + 4);
        if (x > 0) v = Math.min(v, d[i + w - 1]! + 4);
      }
      d[i] = v;
    }
  for (let i = 0; i < d.length; i++) d[i] = d[i]! / 3;
  return d;
}

/** Desenfoque de caja separable, radio r (suaviza el campo de distancia). */
function suavizar(c: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(c.length);
  const out = new Float32Array(c.length);
  for (let y = 0; y < h; y++) {
    let s = 0;
    let n = 0;
    for (let x = -r; x < w; x++) {
      if (x + r < w) {
        s += c[y * w + x + r]!;
        n++;
      }
      if (x - r - 1 >= 0) {
        s -= c[y * w + x - r - 1]!;
        n--;
      }
      if (x >= 0) tmp[y * w + x] = s / n;
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    let n = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) {
        s += tmp[(y + r) * w + x]!;
        n++;
      }
      if (y - r - 1 >= 0) {
        s -= tmp[(y - r - 1) * w + x]!;
        n--;
      }
      if (y >= 0) out[y * w + x] = s / n;
    }
  }
  return out;
}

/** Paleta del arte. Si llega el mapa de hilos, sus colores de área mandan;
 *  si no, los colores más poblados (cubeta de 4 bits por canal), hasta 10. */
export function paletaDelArte(img: ImagenRgba, deLosHilos?: ColorRgb[]): ColorRgb[] {
  if (deLosHilos && deLosHilos.length > 0) return deLosHilos.slice(0, 16);
  const cubetas = new Map<number, { n: number; r: number; g: number; b: number }>();
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! < ALFA_DENTRO) continue;
    const k = ((d[i]! >> 4) << 8) | ((d[i + 1]! >> 4) << 4) | (d[i + 2]! >> 4);
    const c = cubetas.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    c.n++;
    c.r += d[i]!;
    c.g += d[i + 1]!;
    c.b += d[i + 2]!;
    cubetas.set(k, c);
  }
  const total = [...cubetas.values()].reduce((s, c) => s + c.n, 0) || 1;
  const orden = [...cubetas.values()].sort((a, b) => b.n - a.n);
  const paleta: ColorRgb[] = [];
  for (const c of orden) {
    if (paleta.length >= 10 || c.n / total < 0.004) break;
    const col = { r: c.r / c.n, g: c.g / c.n, b: c.b / c.n };
    /* Tonos casi iguales (antialias, compresión) son el mismo hilo. */
    if (paleta.some((p) => (p.r - col.r) ** 2 + (p.g - col.g) ** 2 + (p.b - col.b) ** 2 < 900))
      continue;
    paleta.push(col);
  }
  return paleta.length ? paleta : [{ r: 128, g: 128, b: 128 }];
}

/* ── Lo caro: regiones, distancias, dirección y patrón de puntada ───────── */

export function prepararBordado(
  img: ImagenRgba,
  opciones: { tecnica?: Tecnica; paleta?: ColorRgb[] | undefined } = {},
): BordadoPreparado {
  const tecnica = opciones.tecnica ?? "bordado";
  const w = img.width;
  const h = img.height;
  const n = w * h;
  const base = new Uint8ClampedArray(img.data);
  const lado = Math.max(w, h);
  /* Escala de la puntada contra el lado mayor, con un piso legible. */
  const paso = Math.max(2.2, lado / 150);
  const margen = Math.round(Math.max(4, lado * 0.05));

  /* 1. Región de color de cada píxel (la más cercana de la paleta). */
  const paleta = paletaDelArte(img, opciones.paleta);
  const region = new Int16Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (base[o + 3]! < ALFA_DENTRO) continue;
    let mejor = 0;
    let dm = Infinity;
    for (let k = 0; k < paleta.length; k++) {
      const p = paleta[k]!;
      const dd = (p.r - base[o]!) ** 2 + (p.g - base[o + 1]!) ** 2 + (p.b - base[o + 2]!) ** 2;
      if (dd < dm) {
        dm = dd;
        mejor = k;
      }
    }
    region[i] = mejor;
  }

  /* 2. Distancia al borde de su región (borde = vecino de otra región o fuera
   *    del arte) y al borde exterior del logotipo (para el merrow). */
  const borde = new Uint8Array(n);
  const fuera = new Uint8Array(n);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const r = region[i]!;
      if (r < 0) {
        borde[i] = 1;
        fuera[i] = 1;
        continue;
      }
      const orilla = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      if (orilla) fuera[i] = 1;
      if (
        orilla ||
        region[i - 1] !== r ||
        region[i + 1] !== r ||
        region[i - w] !== r ||
        region[i + w] !== r
      )
        borde[i] = 1;
    }
  const distRegion = distanciaChamfer(borde, w, h);
  const distExterior = tecnica === "parche" ? distanciaChamfer(fuera, w, h) : null;
  const suave = suavizar(distRegion, w, h, Math.max(1, Math.round(paso * 0.6)));

  /* 3. Grosor de cada región: el doble de su distancia media al borde. Lo
   *    angosto (letras, filetes) va en satín; lo ancho, en tatami. */
  const suma = new Float64Array(paleta.length);
  const cuenta = new Float64Array(paleta.length);
  for (let i = 0; i < n; i++) {
    const r = region[i]!;
    if (r < 0) continue;
    suma[r] = suma[r]! + distRegion[i]!;
    cuenta[r] = cuenta[r]! + 1;
  }
  const satin: boolean[] = paleta.map((_, k) => {
    const grosor = cuenta[k] ? (2 * suma[k]!) / cuenta[k]! : 0;
    return grosor > 0 && grosor < paso * 4.5;
  });
  /* Ángulo del tatami por región: distinto entre regiones, como lo hace el
   * digitalizador para que dos rellenos vecinos no se lean como una mancha. */
  const anguloTatami = paleta.map((_, k) => ((35 + k * 50) % 180) * (Math.PI / 180));

  const patron = new Float32Array(n);
  const hiloX = new Float32Array(n);
  const hiloY = new Float32Array(n);
  const normalX = new Float32Array(n);
  const normalY = new Float32Array(n);

  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const r = region[i]!;
      if (r < 0) continue;
      /* Gradiente del campo suavizado: apunta hacia el centro del trazo. */
      const gx = (suave[x < w - 1 ? i + 1 : i]! - suave[x > 0 ? i - 1 : i]!) / 2;
      const gy = (suave[y < h - 1 ? i + w : i]! - suave[y > 0 ? i - w : i]!) / 2;
      const gl = Math.hypot(gx, gy);
      const ux = gl > 1e-4 ? gx / gl : 0;
      const uy = gl > 1e-4 ? gy / gl : 0;
      /* Relieve: la normal sale hacia afuera en el borde y se aplana adentro. */
      const altura = Math.min(1, distRegion[i]! / (paso * 1.6));
      normalX[i] = -ux * (1 - altura);
      normalY[i] = -uy * (1 - altura);

      if (tecnica === "impreso" || tecnica === "vinil") {
        hiloX[i] = 1;
        if (tecnica === "impreso") {
          /* Trama de la tela (tafetán) que se transparenta bajo la tinta. */
          const tx = Math.cos((x * Math.PI) / 1.5);
          const ty = Math.cos((y * Math.PI) / 1.5);
          patron[i] = 0.35 * tx * ty + 0.15 * (ruido(i) - 0.5);
        }
        continue;
      }

      const enMerrow = distExterior !== null && distExterior[i]! < paso * 2.2;
      if (enMerrow || (satin[r] && gl > 1e-4)) {
        /* SATÍN (y el merrow del parche): el hilo cruza el trazo de lado a
         * lado, siguiendo el gradiente; las puntadas se apilan a lo largo. */
        hiloX[i] = gl > 1e-4 ? ux : 1;
        hiloY[i] = uy;
        const s = x * -uy + y * ux;
        const fase = (s / (enMerrow ? paso * 0.5 : paso * 0.7)) * Math.PI * 2;
        patron[i] = Math.cos(fase) * 0.8 + (ruido(i * 7) - 0.5) * 0.25 - (enMerrow ? 0.15 : 0);
      } else {
        /* TATAMI: filas paralelas en el ángulo de la región, cada fila con la
         * entrada de aguja corrida un tercio, como el relleno de máquina. */
        const a = anguloTatami[r]!;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        hiloX[i] = ca;
        hiloY[i] = sa;
        const u = x * ca + y * sa;
        const v = -x * sa + y * ca;
        const altoFila = paso * 0.75;
        const fila = Math.floor(v / altoFila);
        const largo = paso * 3.2;
        let t = (u / largo + (((fila % 3) + 3) % 3) / 3) % 1;
        if (t < 0) t += 1;
        let fv = (v / altoFila) % 1;
        if (fv < 0) fv += 1;
        /* Cresta del hilo (cilindro) entre surcos de fila. */
        const cresta = Math.sin(fv * Math.PI);
        /* Entrada de aguja: un hundimiento corto al inicio de cada puntada. */
        const aguja = t < 0.08 ? -0.9 : 0;
        patron[i] = cresta * 0.9 - 0.45 + aguja + (ruido(i * 13) - 0.5) * 0.2;
      }
    }

  /* 3b. RELIEVE 3D (Diego, 2026-10-28: «tipo 3D… elevación… pegado a la
   *     prenda»). Campo de altura por región: un domo redondeado que sube
   *     desde el borde de cada color (perfil de cuarto de círculo sobre la
   *     distancia al borde) más la cresta de cada puntada. Su gradiente es la
   *     normal que ilumina `iluminarBordado`: el borde del trazo cae en
   *     bisel hacia la tela y cada fila de hilo tiene su propio volumen. Sólo
   *     cambia la luz; el alfa sigue siendo el del arte. */
  if (tecnica === "bordado" || tecnica === "parche") {
    const altura = new Float32Array(n);
    const alto = paso * 1.5;
    const subida = paso * 2.4;
    for (let i = 0; i < n; i++) {
      if (region[i]! < 0) continue;
      const hd = Math.min(1, suave[i]! / subida);
      const domo = Math.sqrt(1 - (1 - hd) * (1 - hd));
      altura[i] = domo * alto + patron[i]! * paso * 0.2;
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (region[i]! < 0) continue;
        /* Fuera del arte la altura es 0: el bisel exterior cae a la tela. */
        const gx = ((x < w - 1 ? altura[i + 1]! : 0) - (x > 0 ? altura[i - 1]! : 0)) / 2;
        const gy = ((y < h - 1 ? altura[i + w]! : 0) - (y > 0 ? altura[i - w]! : 0)) / 2;
        const l = Math.hypot(gx, gy, 1);
        normalX[i] = -gx / l;
        normalY[i] = -gy / l;
      }
  }

  /* 4. Distancia desde fuera, para la sombra y el fruncido del entorno. */
  const we = w + 2 * margen;
  const he = h + 2 * margen;
  const dentro = new Uint8Array(we * he);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (base[(y * w + x) * 4 + 3]! >= ALFA_DENTRO) dentro[(y + margen) * we + x + margen] = 1;
  const distFuera = distanciaChamfer(dentro, we, he);

  return {
    ancho: w,
    alto: h,
    margen,
    tecnica,
    base,
    patron,
    hiloX,
    hiloY,
    normalX,
    normalY,
    distRegion,
    distFuera,
    regiones: paleta.length,
    enSatin: satin.filter(Boolean).length,
  };
}

/* ── Lo barato: luz, brillo y entorno ───────────────────────────────────── */

/** `luzGrados`: hacia dónde está la luz en el plano, convención de pantalla
 *  (0 = derecha, 90 = abajo, −90 = arriba). Por omisión, arriba a la izquierda. */
export function iluminarBordado(p: BordadoPreparado, luzGrados = -135): BordadoIluminado {
  const { ancho: w, alto: h, margen, tecnica } = p;
  const lx = Math.cos((luzGrados * Math.PI) / 180);
  const ly = Math.sin((luzGrados * Math.PI) / 180);
  const hilo = new Uint8ClampedArray(p.base.length);
  const M = MODULACION_MAXIMA;

  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const a = p.base[o + 3]!;
    hilo[o + 3] = a; // el alfa NO se toca: la forma es la del arte
    if (a === 0) continue;
    let m: number;
    let brillo = 0;
    /* La normal apunta hacia afuera; de cara a la luz, se aclara. */
    const relieve = p.normalX[i]! * lx + p.normalY[i]! * ly;
    if (tecnica === "impreso") {
      m = p.patron[i]! * 0.18;
    } else if (tecnica === "vinil") {
      /* Satinado: una banda de brillo amplia que sigue a la luz, y un filo
       * nítido en el borde. */
      const x = i % w;
      const y = (i - x) / w;
      const proy = (x / w - 0.5) * lx + (y / h - 0.5) * ly;
      brillo = Math.max(0, 1 - Math.abs(proy - 0.2) * 3.5) * 0.38;
      m = (p.distRegion[i]! < 1.5 ? relieve * 0.4 : 0) - 0.05;
    } else {
      /* Hilo: brillo máximo cuando la luz cruza el hilo de lado (fibra
       * cilíndrica, reflexión anisótropa) y sólo en las crestas. */
      const cruce = Math.abs(p.hiloX[i]! * ly - p.hiloY[i]! * lx); // |sen|
      const cresta = Math.max(0, p.patron[i]!);
      brillo = cruce ** 3 * cresta * 0.42;
      /* Luz direccional sobre la normal del campo de altura (luz a 35° de
       * elevación): lo que mira a la luz se aclara, el bisel contrario se
       * hunde en sombra. Relativo al plano: la tela plana queda en 0. */
      const nx = p.normalX[i]!;
      const ny = p.normalY[i]!;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const lambert = (nx * lx + ny * ly) * LUZ_PLANO + nz * LUZ_ALTO - LUZ_ALTO;
      /* Oclusión: donde un color topa con otro (o con la tela) el hilo se
       * mete bajo el vecino y llega menos luz. */
      const pegado = Math.max(0, 1 - p.distRegion[i]! / 2.5);
      m = p.patron[i]! * 0.12 + lambert * 1.15 - pegado * pegado * 0.16 - (1 - cruce) * 0.05;
    }
    m = Math.max(-M, Math.min(M, m + brillo));
    for (let c = 0; c < 3; c++) {
      const v = p.base[o + c]!;
      /* Subir es acercarse al blanco; bajar, multiplicar: un negro sigue
       * siendo negro con brillo y un blanco no se vuelve gris. */
      hilo[o + c] = m >= 0 ? v + (255 - v) * m * 0.75 : v * (1 + m);
    }
  }

  /* Entorno: sombra corrida al lado contrario de la luz + fruncido. */
  const we = w + 2 * margen;
  const he = h + 2 * margen;
  const entorno = new Uint8ClampedArray(we * he * 4);
  const grosor = tecnica === "parche" ? 1.8 : tecnica === "impreso" ? 0.3 : 1;
  const ox = Math.round(-lx * margen * 0.22 * grosor);
  const oy = Math.round(-ly * margen * 0.22 * grosor);
  const fruncido = tecnica === "bordado" || tecnica === "parche";
  for (let y = 0; y < he; y++)
    for (let x = 0; x < we; x++) {
      const i = y * we + x;
      const d = p.distFuera[i]!;
      if (d === 0) continue; // debajo del hilo: no se ve
      const sx = Math.min(we - 1, Math.max(0, x + ox));
      const sy = Math.min(he - 1, Math.max(0, y + oy));
      const ds = p.distFuera[sy * we + sx]!;
      let oscuro = Math.max(0, 1 - ds / (margen * 0.55)) * 0.4 * Math.min(1, grosor);
      if (fruncido) {
        /* Sombra de contacto: el hilo está ENCIMA de la tela, así que justo
         * en su orilla la tela recibe menos luz por todos lados. */
        oscuro += Math.exp(-d / Math.max(1.2, margen * 0.14)) * 0.42;
      }
      let claro = 0;
      if (fruncido && d < margen) {
        /* Ondas que salen del borde y se apagan: la tela tirada por la
         * puntada. Varían a lo largo del borde para no verse dibujadas. */
        const ang = Math.atan2(y - he / 2, x - we / 2);
        const onda = Math.sin(d * 1.3 + Math.sin(ang * 11) * 2.2) * Math.exp((-3 * d) / margen);
        const l = onda * (0.6 + 0.4 * (Math.cos(ang) * lx + Math.sin(ang) * ly));
        if (l > 0) claro = l * 0.2;
        else oscuro += -l * 0.2;
      }
      const o = i * 4;
      if (claro > oscuro) {
        entorno[o] = 255;
        entorno[o + 1] = 255;
        entorno[o + 2] = 255;
        entorno[o + 3] = Math.round((claro - oscuro) * 255);
      } else {
        entorno[o + 3] = Math.round(Math.min(0.6, oscuro - claro) * 255);
      }
    }

  return { hilo, entorno, anchoEntorno: we, altoEntorno: he, margen };
}

/** Atajo puro: prepara e ilumina de una vez (lo que mide el eval). */
export function bordadoRealista(
  img: ImagenRgba,
  opciones: { tecnica?: Tecnica; paleta?: ColorRgb[] | undefined; luzGrados?: number } = {},
): BordadoIluminado & { preparado: BordadoPreparado } {
  const preparado = prepararBordado(img, opciones);
  return { ...iluminarBordado(preparado, opciones.luzGrados), preparado };
}

/** El `tipo` de la elección (Id_TipoLogo del ERP o el nombre del catálogo) →
 *  el acabado. Lo que no se reconoce se pinta como bordado. */
export function tecnicaDelTipo(tipo: string | number | null | undefined): Tecnica {
  const t = String(tipo ?? "")
    .trim()
    .toLowerCase();
  if (t === "3" || t.includes("impres") || t.includes("dtf")) return "impreso";
  if (t === "8" || t.includes("vinil")) return "vinil";
  if (t === "2" || t.includes("parche") || t.includes("aplicaci")) return "parche";
  return "bordado";
}

/** IoU de las máscaras de alfa (≥ `ALFA_DENTRO`) de dos imágenes del mismo
 *  tamaño. 1 = misma forma exacta. */
export function iouDeMascaras(
  a: Uint8ClampedArray | Uint8Array,
  b: Uint8ClampedArray | Uint8Array,
): number {
  let inter = 0;
  let union = 0;
  for (let i = 3; i < a.length; i += 4) {
    const ea = a[i]! >= ALFA_DENTRO;
    const eb = b[i]! >= ALFA_DENTRO;
    if (ea && eb) inter++;
    if (ea || eb) union++;
  }
  return union === 0 ? 1 : inter / union;
}
