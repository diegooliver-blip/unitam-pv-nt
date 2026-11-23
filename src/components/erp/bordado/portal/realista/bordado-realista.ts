/* ── Bordado realista · la vista de «Generar mi bordado personalizado» ────
 *
 * VISTA BORDADA FIEL (Diego, 2026-10-28): «la vista bordada conserva el
 * logotipo exacto y sintetiza hilo, relieve y luz encima; nunca se
 * re-digitaliza para la vista». Un intento que vectorizaba el arte y lo
 * volvía a dibujar con puntadas deformó las letras y ensució los colores; aquí
 * la geometría y el color salen TAL CUAL del arte que la app ya enseña, y lo
 * único que se calcula es cómo le pega la luz a un hilo puesto encima:
 *
 *  1. Regiones por COLOR (los colores del arte o los hilos asignados), con
 *     limpieza de motas y filos de antialias sólo para la estructura (el
 *     campo de dirección y el relieve); el color de cada píxel sigue siendo el
 *     suyo y la máscara no se toca.
 *  2. Dirección del hilo por región, de la transformada de distancia: en lo
 *     angosto (≤ `SATIN_MAX_MM` a tamaño real) satín que cruza el trazo de lado
 *     a lado (perpendicular a su eje); en lo ancho, tatami a un ángulo fijo
 *     por color, con filas de `PASO_HILO_VISTA_MM` y puntadas de `LARGO_TATAMI_MM`.
 *  3. Relieve (mm): domo por región desde la distancia al borde (el satín más
 *     alto que el tatami), surcos donde se juntan dos colores, cada hilo como
 *     un cilindro y el hoyuelo donde entra la aguja.
 *  4. Luz: normales del relieve, difuso + especular ANISÓTROPO de Kajiya-Kay a
 *     lo largo del hilo (el brillo del satín), oclusión en los surcos y una
 *     leve variación de tono por hilo. El color base es el del arte; la luz
 *     sólo lo sube o lo baja dentro de `MODULACION_MAXIMA`.
 *  5. Tela: sombra de contacto proyectada por la altura, fruncido alrededor y,
 *     si llega, la luz baja-frecuencia de la foto de la prenda (`luzPrenda`)
 *     para que el bordado quede pegado y no como calcomanía.
 *
 * ES SÓLO VISUAL. La imagen que viaja al NT sigue siendo la elegida
 * (`arteAlNtDe`); esto no la toca, ni al PDF ni al plan JSON, ni al motor de
 * puntadas (`src/lib/puntadas/`, que es otra cosa).
 *
 * GARANTÍAS, medidas por `evals/datos/reglas-bordado-realista.ts`:
 *  - la capa del hilo conserva el alfa del arte píxel por píxel (IoU = 1);
 *  - cada canal se aleja del arte a lo más `ceil(255 · MODULACION_MAXIMA)`;
 *  - en un trazo angosto el hilo cruza el eje (perpendicular) y la altura
 *    máxima cae al centro del trazo;
 *  - la luz media de cada región queda cerca del color del arte (no ensucia).
 *
 * Módulo puro: trabaja sobre bytes (`ImageData` o equivalente), sin DOM, para
 * correr igual en Node (eval) y en un Web Worker (`bordado-realista-worker.ts`).
 * Partido en dos: `prepararBordado` hace lo caro una vez por logotipo + tamaño
 * + técnica, e `iluminarBordado` sólo combina con la luz. */

export type Tecnica = "bordado" | "impreso" | "vinil" | "parche";

export type ImagenRgba = {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
};

export type ColorRgb = { r: number; g: number; b: number };

/** Cuánto puede subir o bajar la luz y la puntada el color del arte (0..1). */
export const MODULACION_MAXIMA = 0.6;

/** Umbral de alfa para hablar de «dentro del logotipo». */
export const ALFA_DENTRO = 128;

/** Separación entre hilos (densidad de satín y de filas de tatami), en mm. */
export const PASO_HILO_MM = 0.4;
/** Grosor del hilo EN LA VISTA (Diego, 2026-10-28: «el hilo se tiene que ver
 *  más grueso, con más relieve»). A 0.4 mm el hilo mide menos de un píxel con
 *  el logotipo completo en pantalla y se borra: se veía como una imagen
 *  encima. Se exagera a propósito para que se lea bordado sin acercar; la
 *  densidad real (`PASO_HILO_MM`) sigue siendo la del motor de puntadas.
 *  Segunda vuelta (Diego, mismo día): «todavía hay que hacerle mucho zoom…
 *  hazlo de nuevo pero ahora como ×3» → de 0.8 a 2.4 mm, con el cilindro de
 *  cada hilo y la entrada de la aguja en proporción. Tercera (Diego,
 *  2026-10-29): «que ahora mida 3.5» → 3.5 mm. */
export const PASO_HILO_VISTA_MM = 3.5;
/** Largo de la puntada de tatami, en mm. */
export const LARGO_TATAMI_MM = 3.5;
/** Hasta este ancho de trazo, a tamaño real, el digitalizador pone satín. */
export const SATIN_MAX_MM = 10;
/** Si no llega la medida, se supone que el lado mayor del arte mide esto. */
export const LADO_SUPUESTO_MM = 90;

export type OpcionesBordado = {
  tecnica?: Tecnica;
  paleta?: ColorRgb[] | undefined;
  /** Escala real: cuántos mm mide un píxel del arte a esta resolución. */
  mmPorPx?: number | undefined;
  /** Grosor del hilo en la vista, en mm (por omisión `PASO_HILO_VISTA_MM`). */
  pasoHiloMm?: number | undefined;
};

/** Lo caro, independiente de la luz. */
export type BordadoPreparado = {
  ancho: number;
  alto: number;
  /** Margen del entorno (fruncido y sombra) alrededor del arte, en px. */
  margen: number;
  tecnica: Tecnica;
  mmPorPx: number;
  /** Copia del arte original (RGBA). */
  base: Uint8ClampedArray;
  /** Región de color (índice de paleta, ya sin motas), −1 fuera del arte. */
  region: Int16Array;
  /** 1 donde el hilo va en satín (o merrow), 0 en tatami. */
  satin: Uint8Array;
  /** Dirección del hilo por píxel (vector unitario en el plano). */
  hiloX: Float32Array;
  hiloY: Float32Array;
  /** Relieve en mm (domo + hilo + aguja). */
  altura: Float32Array;
  /** Cresta del hilo individual, 0 (surco) … 1 (lomo), ya con su nivel de detalle. */
  cresta: Float32Array;
  /** Oclusión ambiental: 1 libre, < 1 en surcos y uniones. */
  oclusion: Float32Array;
  /** Variación de tono por hilo o puntada (multiplicador ≈ 1). */
  tono: Float32Array;
  /** Distancia al borde de su región (px, euclidiana, al filo del píxel). */
  distRegion: Float32Array;
  /** Distancia desde fuera hasta el arte, en el lienzo con margen (px). */
  distFuera: Float32Array;
  /** Máscara suavizada del arte en el lienzo con margen (para la sombra). */
  sombraBase: Float32Array;
  /** Medio grosor típico del trazo, en mm (percentil 90 de la distancia al
   *  borde exterior): escala la sombra de contacto en letras finas. */
  semiTrazoMm: number;
  /** Cuántas regiones de color hay y cuántas llevan satín. */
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
const ruido2 = (a: number, b: number) =>
  ruido(Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663));

const suave = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Transformada de distancia euclidiana exacta (Felzenszwalb–Huttenlocher):
 *  distancia, en px, de cada píxel a la semilla más cercana. */
function distanciaEuclidiana(semilla: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e20;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  /* `g` va transpuesta (columna por columna): las dos pasadas leen seguido y
   * no a saltos de un renglón, que a 2000 px era lo que más tardaba. */
  const g = new Float64Array(w * h);
  const uno = (len: number) => {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      while (s <= z[k]!) {
        k--;
        s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1]! < q) k++;
      d[q] = (q - v[k]!) * (q - v[k]!) + f[v[k]!]!;
    }
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = semilla[y * w + x] ? 0 : INF;
    uno(w);
    for (let x = 0; x < w; x++) g[x * h + y] = d[x]!;
  }
  const out = new Float32Array(w * h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[x * h + y]!;
    uno(h);
    for (let y = 0; y < h; y++) out[y * w + x] = Math.sqrt(Math.min(d[y]!, 1e12));
  }
  return out;
}

/** Desenfoque de caja separable, radio r, dentro de una ventana [x0,x1)×[y0,y1). */
function cajaEn(
  c: Float32Array,
  w: number,
  r: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): void {
  const ww = x1 - x0;
  const hh = y1 - y0;
  const fila = new Float32Array(ww);
  for (let y = y0; y < y1; y++) {
    let s = 0;
    let n = 0;
    for (let x = x0 - r; x < x1; x++) {
      if (x + r < x1) {
        s += c[y * w + x + r]!;
        n++;
      }
      if (x - r - 1 >= x0) {
        s -= c[y * w + x - r - 1]!;
        n--;
      }
      if (x >= x0) fila[x - x0] = s / n;
    }
    for (let x = x0; x < x1; x++) c[y * w + x] = fila[x - x0]!;
  }
  /* La vertical, renglón por renglón con una suma por columna: recorrer por
   * columnas saltaba un renglón entero en memoria a cada paso. */
  const copia = new Float32Array(ww * hh);
  for (let y = y0; y < y1; y++) copia.set(c.subarray(y * w + x0, y * w + x1), (y - y0) * ww);
  const suma = new Float64Array(ww);
  for (let y = y0 - r; y < y1; y++) {
    const entra = y + r;
    if (entra < y1)
      for (let x = 0, o = (entra - y0) * ww; x < ww; x++) suma[x] = suma[x]! + copia[o + x]!;
    const sale = y - r - 1;
    if (sale >= y0)
      for (let x = 0, o = (sale - y0) * ww; x < ww; x++) suma[x] = suma[x]! - copia[o + x]!;
    if (y < y0) continue;
    const n = Math.min(y + r, y1 - 1) - Math.max(y - r, y0) + 1;
    for (let x = 0, o = y * w + x0; x < ww; x++) c[o + x] = suma[x]! / n;
  }
}
const caja = (c: Float32Array, w: number, h: number, r: number) => cajaEn(c, w, r, 0, 0, w, h);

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

/** Componentes conexas (4-vecinos) de igual región. Devuelve el id por píxel,
 *  el orden de recorrido y dónde empieza cada componente en ese orden. */
function componentes(region: Int16Array, w: number, h: number) {
  const n = w * h;
  const comp = new Int32Array(n).fill(-1);
  const orden = new Int32Array(n);
  const inicio: number[] = [];
  let lleno = 0;
  for (let s = 0; s < n; s++) {
    if (region[s]! < 0 || comp[s]! >= 0) continue;
    const id = inicio.length;
    inicio.push(lleno);
    const r = region[s]!;
    comp[s] = id;
    orden[lleno++] = s;
    for (let k = inicio[id]!; k < lleno; k++) {
      const i = orden[k]!;
      const x = i % w;
      let j = i - 1;
      if (x > 0 && comp[j]! < 0 && region[j] === r) {
        comp[j] = id;
        orden[lleno++] = j;
      }
      j = i + 1;
      if (x < w - 1 && comp[j]! < 0 && region[j] === r) {
        comp[j] = id;
        orden[lleno++] = j;
      }
      j = i - w;
      if (i >= w && comp[j]! < 0 && region[j] === r) {
        comp[j] = id;
        orden[lleno++] = j;
      }
      j = i + w;
      if (i < n - w && comp[j]! < 0 && region[j] === r) {
        comp[j] = id;
        orden[lleno++] = j;
      }
    }
  }
  inicio.push(lleno);
  return { comp, orden, inicio, total: inicio.length - 1 };
}

/** Semillas del borde de región: píxel del arte con un vecino de otra región
 *  o fuera. Y la del borde exterior: píxel del arte con un vecino fuera. */
function bordes(region: Int16Array, w: number, h: number) {
  const n = w * h;
  const deRegion = new Uint8Array(n);
  const deFuera = new Uint8Array(n);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const r = region[i]!;
      if (r < 0) {
        deRegion[i] = 1;
        deFuera[i] = 1;
        continue;
      }
      const l = x > 0 ? region[i - 1]! : -1;
      const rr = x < w - 1 ? region[i + 1]! : -1;
      const u = y > 0 ? region[i - w]! : -1;
      const dd = y < h - 1 ? region[i + w]! : -1;
      if (l < 0 || rr < 0 || u < 0 || dd < 0) deFuera[i] = 1;
      if (l !== r || rr !== r || u !== r || dd !== r) deRegion[i] = 1;
    }
  return { deRegion, deFuera };
}

/* ── Lo caro: regiones, distancias, dirección y relieve ─────────────────── */

export function prepararBordado(img: ImagenRgba, opciones: OpcionesBordado = {}): BordadoPreparado {
  const tecnica = opciones.tecnica ?? "bordado";
  const w = img.width;
  const h = img.height;
  const n = w * h;
  const base = new Uint8ClampedArray(img.data);
  const lado = Math.max(w, h);
  const mm =
    opciones.mmPorPx && opciones.mmPorPx > 0
      ? opciones.mmPorPx
      : LADO_SUPUESTO_MM / Math.max(1, lado);
  const px = (milimetros: number) => milimetros / mm;
  const margen = Math.max(4, Math.min(Math.round(lado * 0.25), Math.round(px(3.2))));

  /* 1. Región de color de cada píxel: el color de la paleta más cercano. */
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

  /* 1b. Limpieza SÓLO estructural: motas y filos de antialias (componentes
   *     chicas o más delgadas que un hilo) se suman a la región vecina que más
   *     las rodea. El color del píxel no cambia: sólo de qué trazo es parte. */
  {
    const b0 = bordes(region, w, h);
    const d0 = distanciaEuclidiana(b0.deRegion, w, h);
    const { comp, orden, inicio, total } = componentes(region, w, h);
    const areaMin = Math.max(4, px(0.75) ** 2);
    const gruesoMin = Math.max(1.2, px(0.5));
    const nueva = new Int16Array(region);
    for (let c = 0; c < total; c++) {
      const a = inicio[c]!;
      const z = inicio[c + 1]!;
      let maxD = 0;
      for (let k = a; k < z; k++) maxD = Math.max(maxD, d0[orden[k]!]! + 0.5);
      if (z - a >= areaMin && maxD >= gruesoMin) continue;
      const votos = new Map<number, number>();
      for (let k = a; k < z; k++) {
        const i = orden[k]!;
        const x = i % w;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
          if (j < 0 || j >= n || comp[j] === c) continue;
          const r = region[j]!;
          if (r >= 0) votos.set(r, (votos.get(r) ?? 0) + 1);
        }
      }
      let gana = -1;
      let max = 0;
      for (const [r, v] of votos)
        if (v > max) {
          max = v;
          gana = r;
        }
      if (gana >= 0) for (let k = a; k < z; k++) nueva[orden[k]!] = gana;
    }
    region.set(nueva);
  }

  /* 2. Distancias: al borde de su región (domo, satín) y al borde exterior. */
  const { deRegion, deFuera } = bordes(region, w, h);
  const distRegion = distanciaEuclidiana(deRegion, w, h);
  const distExt = distanciaEuclidiana(deFuera, w, h);
  for (let i = 0; i < n; i++) {
    if (region[i]! < 0) {
      distRegion[i] = 0;
      distExt[i] = 0;
    } else {
      distRegion[i] = distRegion[i]! + 0.5;
      distExt[i] = distExt[i]! + 0.5;
    }
  }
  const D = distRegion;

  /* Gradiente del campo de distancia: cruza el trazo de orilla a centro. */
  const gx = new Float32Array(n);
  const gy = new Float32Array(n);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (region[i]! < 0) continue;
      const r = region[i]!;
      const izq = x > 0 && region[i - 1] === r ? D[i - 1]! : 0;
      const der = x < w - 1 && region[i + 1] === r ? D[i + 1]! : 0;
      const arr = y > 0 && region[i - w] === r ? D[i - w]! : 0;
      const aba = y < h - 1 && region[i + w] === r ? D[i + w]! : 0;
      gx[i] = (der - izq) / 2;
      gy[i] = (aba - arr) / 2;
    }

  /* 3. Satín o tatami, por trazo (componente): ancho estimado del trazo entre
   *    su distancia máxima (2·máx) y la media (4·media, exacta en un trazo de
   *    ancho constante). Lo angosto es satín, como lo pone el digitalizador. */
  const { comp, orden, inicio, total } = componentes(region, w, h);
  const esSatin = new Uint8Array(total);
  for (let c = 0; c < total; c++) {
    const a = inicio[c]!;
    const z = inicio[c + 1]!;
    let maxD = 0;
    let suma = 0;
    for (let k = a; k < z; k++) {
      const d = D[orden[k]!]!;
      if (d > maxD) maxD = d;
      suma += d;
    }
    const anchoMm = ((2 * maxD + (4 * suma) / Math.max(1, z - a)) / 2) * mm;
    esSatin[c] = anchoMm <= SATIN_MAX_MM ? 1 : 0;
  }
  const satin = new Uint8Array(n);
  const conSatin = new Set<number>();
  if (tecnica === "bordado" || tecnica === "parche")
    for (let i = 0; i < n; i++) {
      const c = comp[i]!;
      if (c < 0) continue;
      const merrow = tecnica === "parche" && distExt[i]! * mm < 2.4;
      if (esSatin[c] || merrow) {
        satin[i] = 1;
        conSatin.add(region[i]!);
      }
    }

  /* 4. Dirección del hilo. Satín: el gradiente de la distancia (de orilla a
   *    centro, o sea de lado a lado del trazo), en ángulo doble para que las
   *    dos orillas digan lo mismo, suavizado DENTRO de su región. Tatami: un
   *    ángulo fijo por color, distinto entre colores vecinos. */
  const hiloX = new Float32Array(n);
  const hiloY = new Float32Array(n);
  const ANGULOS = [45, 135, 0, 90, 22, 112, 67, 157];
  const anguloTatami = paleta.map((_, k) => (ANGULOS[k % ANGULOS.length]! * Math.PI) / 180);
  {
    const c2 = new Float32Array(n);
    const s2 = new Float32Array(n);
    const rad = Math.max(1, Math.min(32, Math.round(px(0.9))));
    /* Por trazo, en su recuadro: recorrer la imagen entera una vez por color
     * era lo más caro de todo el cálculo. */
    const conHilo = tecnica === "bordado" || tecnica === "parche";
    for (let c = 0; c < total; c++) {
      /* En el parche, el merrow de la orilla es satín aunque el trazo no. */
      if (!conHilo || (!esSatin[c] && tecnica !== "parche")) continue;
      const a0 = inicio[c]!;
      const z0 = inicio[c + 1]!;
      const k = region[orden[a0]!]!;
      let x0 = w;
      let y0 = h;
      let x1 = -1;
      let y1 = -1;
      for (let q = a0; q < z0; q++) {
        const i = orden[q]!;
        const x = i % w;
        const y = (i - x) / w;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      x0 = Math.max(0, x0 - rad);
      y0 = Math.max(0, y0 - rad);
      x1 = Math.min(w, x1 + rad + 1);
      y1 = Math.min(h, y1 + rad + 1);
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const i = y * w + x;
          if (comp[i] === c && satin[i]) {
            const a = gx[i]!;
            const b = gy[i]!;
            c2[i] = a * a - b * b;
            s2[i] = 2 * a * b;
          } else {
            c2[i] = 0;
            s2[i] = 0;
          }
        }
      for (let pasada = 0; pasada < 2; pasada++) {
        cajaEn(c2, w, rad, x0, y0, x1, y1);
        cajaEn(s2, w, rad, x0, y0, x1, y1);
      }
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const i = y * w + x;
          if (comp[i] !== c || !satin[i]) continue;
          let cc = c2[i]!;
          let ss = s2[i]!;
          if (cc * cc + ss * ss < 1e-8) {
            cc = gx[i]! * gx[i]! - gy[i]! * gy[i]!;
            ss = 2 * gx[i]! * gy[i]!;
          }
          const t = cc * cc + ss * ss < 1e-10 ? anguloTatami[k]! : Math.atan2(ss, cc) / 2;
          hiloX[i] = Math.cos(t);
          hiloY[i] = Math.sin(t);
        }
    }
    for (let i = 0; i < n; i++) {
      const r = region[i]!;
      if (r < 0 || satin[i]) continue;
      if (tecnica === "impreso" || tecnica === "vinil") {
        hiloX[i] = 1;
        continue;
      }
      hiloX[i] = Math.cos(anguloTatami[r]!);
      hiloY[i] = Math.sin(anguloTatami[r]!);
    }
  }

  /* 5. Medio ancho local del satín: lo que vale la cresta (el eje medio)
   *    subiendo por el gradiente. Es lo que redondea la columna de lado a
   *    lado. Se resuelve de la cresta hacia la orilla (de mayor a menor
   *    distancia): cada píxel toma lo de su vecino cuesta arriba, ya resuelto.
   *    Caminar píxel por píxel hasta la cresta costaba segundos a 2000 px. */
  const medio = new Float32Array(n);
  {
    const ESCALON = 8;
    let dMax = 0;
    for (let i = 0; i < n; i++) if (satin[i] && D[i]! > dMax) dMax = D[i]!;
    const cubetas = Math.ceil(dMax * ESCALON) + 1;
    const cuenta = new Int32Array(cubetas + 1);
    for (let i = 0; i < n; i++) if (satin[i]) cuenta[cubetas - 1 - Math.floor(D[i]! * ESCALON)]!++;
    for (let k = 0, a = 0; k <= cubetas; k++) {
      const c = cuenta[k]!;
      cuenta[k] = a;
      a += c;
    }
    const ordenD = new Int32Array(cuenta[cubetas]!);
    for (let i = 0; i < n; i++)
      if (satin[i]) ordenD[cuenta[cubetas - 1 - Math.floor(D[i]! * ESCALON)]!++] = i;
    for (let k = 0; k < ordenD.length; k++) {
      const i = ordenD[k]!;
      const a = gx[i]!;
      const b = gy[i]!;
      const l = Math.hypot(a, b);
      let mejor = D[i]!;
      if (l >= 0.15) {
        const x = i % w;
        const y = (i - x) / w;
        const nx = Math.round(x + a / l);
        const ny = Math.round(y + b / l);
        if (nx >= 0 && ny >= 0 && nx < w && ny < h) {
          const j = ny * w + nx;
          if (j !== i && comp[j] === comp[i] && D[j]! >= D[i]! - 0.05)
            mejor = Math.max(mejor, medio[j]! || D[j]!);
        }
      }
      medio[i] = mejor;
    }
  }

  /* 6. Relieve base (mm): domo por región. Satín: media caña de lado a lado,
   *    más alto mientras más ancho. Tatami: plano con la orilla redondeada.
   *    Donde se juntan dos colores queda un surco, no un hueco hasta la tela. */
  const plana = tecnica === "impreso" || tecnica === "vinil";
  const ALTO_TATAMI = tecnica === "parche" ? 1.1 : 0.75;
  const ORILLA = tecnica === "vinil" ? 0.35 : 1.0;
  const altura = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (region[i]! < 0) continue;
    const d = D[i]! * mm;
    const fuera = Math.sin((Math.PI / 2) * Math.min(1, (distExt[i]! * mm) / ORILLA));
    let perfil: number;
    if (plana) {
      perfil = (tecnica === "vinil" ? 0.12 : 0.03) * fuera;
    } else if (satin[i]) {
      const R = Math.max(D[i]!, medio[i]!) * mm;
      const t = Math.min(1, d / Math.max(0.05, R));
      const alto = Math.max(0.75, Math.min(1.5, 0.6 + 0.3 * R)) + (tecnica === "parche" ? 0.35 : 0);
      perfil = alto * Math.sqrt(1 - (1 - t) * (1 - t));
    } else {
      perfil = ALTO_TATAMI * Math.sin((Math.PI / 2) * Math.min(1, d / ORILLA));
    }
    /* El piso del surco sólo en uniones entre colores, no en la orilla de
     * afuera (ahí haría un escalón que se lee como ribete). */
    const union = Math.max(0, Math.min(1, (distExt[i]! - D[i]!) / Math.max(1, px(0.3))));
    altura[i] = Math.max(perfil, 0.45 * ALTO_TATAMI * fuera * union);
  }
  if (!plana && px(0.12) >= 1) caja(altura, w, h, Math.min(3, Math.round(px(0.12))));

  /* Oclusión: lo que queda por debajo de su vecindad (surcos y uniones). */
  const oclusion = new Float32Array(n).fill(1);
  {
    const vecindad = new Float32Array(altura);
    const r = Math.max(1, Math.min(30, Math.round(px(0.7))));
    caja(vecindad, w, h, r);
    caja(vecindad, w, h, r);
    for (let i = 0; i < n; i++) {
      if (region[i]! < 0) continue;
      const hondo = Math.max(0, vecindad[i]! - altura[i]!);
      /* La orilla de afuera se hunde en la tela: ahí el hilo entra y se
       * oscurece, y de lejos el logotipo se lee abultado, no pegado. */
      /* PROPORCIONAL AL TRAZO (2026-11-23): en una letra de 7 mm el trazo
       * mide ~1 mm y una orilla fija de 0.9 mm se comía todo el hilo (el
       * rosa salía gris-malva). Con medio ancho ≥ 0.9 mm queda como antes. */
      const semi = satin[i] ? Math.max(D[i]!, medio[i]! || 0) * mm : Infinity;
      const kO = Math.min(1, semi / 0.9);
      const orilla = 1 - 0.45 * kO * (1 - suave(0, px(Math.max(0.12, 0.9 * kO)), distExt[i]!));
      oclusion[i] = (1 - 0.55 * Math.min(1, hondo / 0.3)) * orilla;
    }
  }

  /* 7. Hilo individual: cada hilo es un cilindro. Satín con ruido de fasor
   *    (Tricard et al., 2019): ondas de período `PASO_HILO_VISTA_MM` orientadas
   *    según el campo, sin la distorsión de una fase global en las curvas.
   *    Tatami con coordenadas fijas: filas, puntadas y entrada de aguja.
   *    Bajo el límite de Nyquist el detalle se apaga en vez de hacer moiré. */
  const cresta = new Float32Array(n).fill(1);
  const tono = new Float32Array(n).fill(1);
  const pasoMm = opciones.pasoHiloMm ?? PASO_HILO_VISTA_MM;
  const pasoPx = px(pasoMm);
  const nivelHilo = plana ? 0 : suave(1.5, 3.2, pasoPx);
  const nivelAguja = plana ? 0 : suave(1.0, 2.6, px(0.5));
  /* Cada hilo es un cilindro de su grosor: la altura de su lomo lo sigue. */
  const AMP_HILO = 0.28 * pasoMm;
  if (!plana) {
    /* Satín. Cada trazo se recorre a lo ancho desde un punto y se integra la
     * coordenada a lo largo de su eje (`u`, en px): la raya de cada hilo es
     * una curva de nivel de `u`, así que corre continua y paralela de orilla a
     * orilla. Con ruido de fase (Tricard et al., 2019) el hilo grueso de la
     * vista salía con cortes de huella digital; aquí queda a lo más una
     * costura donde se cierran los frentes, como en un digitalizado real. */
    if (nivelHilo > 0) {
      const u = new Float32Array(n);
      const ax = new Float32Array(n);
      const ay = new Float32Array(n);
      const visto = new Uint8Array(n);
      const cola = new Int32Array(n);
      const VEC = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
      for (let s0 = 0; s0 < n; s0++) {
        if (!satin[s0] || visto[s0]) continue;
        /* El eje va perpendicular al hilo. */
        ax[s0] = -hiloY[s0]!;
        ay[s0] = hiloX[s0]!;
        visto[s0] = 1;
        let ini = 0;
        let fin = 0;
        cola[fin++] = s0;
        while (ini < fin) {
          const i = cola[ini++]!;
          const x = i % w;
          for (let k = 0; k < 8; k++) {
            const j = i + VEC[k]!;
            if (j < 0 || j >= n) continue;
            const xj = j % w;
            if (Math.abs(xj - x) > 1 || visto[j] || !satin[j] || comp[j] !== comp[i]) continue;
            /* Sentido y valor del promedio de los vecinos ya puestos. */
            let bx = -hiloY[j]!;
            let by = hiloX[j]!;
            let su = 0;
            let peso = 0;
            let sx = 0;
            let sy = 0;
            const yj = (j - xj) / w;
            for (let q = 0; q < 8; q++) {
              const v = j + VEC[q]!;
              if (v < 0 || v >= n || Math.abs((v % w) - xj) > 1 || visto[v] !== 2) continue;
              sx += ax[v]!;
              sy += ay[v]!;
            }
            if (sx === 0 && sy === 0) {
              sx = ax[i]!;
              sy = ay[i]!;
            }
            if (bx * sx + by * sy < 0) {
              bx = -bx;
              by = -by;
            }
            for (let q = 0; q < 8; q++) {
              const v = j + VEC[q]!;
              if (v < 0 || v >= n || Math.abs((v % w) - xj) > 1) continue;
              if (visto[v] !== 2 && v !== i) continue;
              const vx = v % w;
              const vy = (v - vx) / w;
              const mx = 0.5 * (ax[v]! + bx);
              const my = 0.5 * (ay[v]! + by);
              su += u[v]! + mx * (xj - vx) + my * (yj - vy);
              peso++;
            }
            u[j] = su / Math.max(1, peso);
            ax[j] = bx;
            ay[j] = by;
            visto[j] = 1;
            cola[fin++] = j;
          }
          visto[i] = 2;
        }
      }
      const k2 = (2 * Math.PI) / pasoPx;
      for (let i = 0; i < n; i++) {
        if (!satin[i]) continue;
        const lomo = Math.sqrt(0.5 * (1 + Math.cos(k2 * u[i]!)));
        cresta[i] = 1 - nivelHilo * (1 - lomo);
        /* Un hilo no es idéntico al de al lado: tono apenas distinto por hilo. */
        const cual = Math.floor(u[i]! / pasoPx + 0.5);
        tono[i] = 1 + nivelHilo * 0.05 * (ruido2(cual, comp[i]!) - 0.5);
        altura[i] = altura[i]! + nivelHilo * AMP_HILO * (lomo - 0.6);
      }
    }
    /* Tatami. */
    /* La puntada de tatami crece con el hilo de la vista, si no se leen ladrillos. */
    const largoMm = Math.max(LARGO_TATAMI_MM, 2.5 * pasoMm);
    const largoPx = px(largoMm);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const r = region[i]!;
        if (r < 0 || satin[i]) continue;
        const ca = hiloX[i]!;
        const sa = hiloY[i]!;
        const u = x * ca + y * sa;
        const v = -x * sa + y * ca;
        /* Las filas del tatami, a la mitad del hilo de satín: con el grueso
         * completo el relleno se leía como ladrillo arrugado. */
        const filaF = v / (0.5 * pasoPx);
        const fila = Math.floor(filaF);
        const fv = filaF - fila;
        /* Entrada de aguja corrida de fila en fila: la diagonal del tatami. */
        const corrido = (fila * 0.37 + 0.18 * ruido(fila * 31 + r)) % 1;
        const su = u / largoPx + corrido;
        const pu = Math.floor(su);
        const fs = su - pu;
        const lomo = Math.sqrt(Math.sin(Math.PI * fv));
        const finMm = Math.min(fs, 1 - fs) * largoMm;
        const hoyo = Math.exp(-((finMm / (0.38 * pasoMm)) ** 2));
        cresta[i] = 1 - nivelHilo * (1 - lomo) * 0.85;
        altura[i] =
          altura[i]! +
          nivelHilo * AMP_HILO * 0.8 * (lomo - 0.6) -
          nivelAguja * 0.15 * pasoMm * hoyo;
        tono[i] = 1 + nivelAguja * 0.035 * (ruido2(fila, pu + r * 977) - 0.5);
        oclusion[i] = oclusion[i]! * (1 - nivelAguja * 0.12 * hoyo);
      }
  } else if (tecnica === "impreso") {
    /* Trama de la tela (tafetán) que se transparenta bajo la tinta. */
    const t = Math.max(1.5, px(0.35));
    for (let i = 0; i < n; i++) {
      if (region[i]! < 0) continue;
      const x = i % w;
      const y = (i - x) / w;
      const tx = Math.cos((x * Math.PI) / t);
      const ty = Math.cos((y * Math.PI) / t);
      tono[i] = 1 + 0.06 * tx * ty + 0.03 * (ruido(i) - 0.5);
    }
  }

  /* 8. Lienzo con margen: distancia desde fuera y máscara suavizada para la
   *    sombra de contacto. */
  const we = w + 2 * margen;
  const he = h + 2 * margen;
  const dentro = new Uint8Array(we * he);
  const sombraBase = new Float32Array(we * he);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (base[i * 4 + 3]! >= ALFA_DENTRO) {
        const j = (y + margen) * we + x + margen;
        dentro[j] = 1;
        sombraBase[j] = plana ? 0.3 : Math.min(1, 0.4 + altura[i]!);
      }
    }
  const distFuera = distanciaEuclidiana(dentro, we, he);
  let semiTrazoMm = 0;
  {
    const ds: number[] = [];
    const paso = Math.max(1, Math.floor(n / 20000));
    for (let i = 0; i < n; i += paso) if (region[i]! >= 0) ds.push(distExt[i]!);
    ds.sort((a, b) => a - b);
    semiTrazoMm = ds.length ? ds[Math.floor(ds.length * 0.9)]! * mm : 0;
  }
  {
    const r = Math.max(1, Math.min(40, Math.round(px(0.45))));
    caja(sombraBase, we, he, r);
    caja(sombraBase, we, he, r);
  }

  return {
    ancho: w,
    alto: h,
    margen,
    tecnica,
    mmPorPx: mm,
    base,
    region,
    satin,
    hiloX,
    hiloY,
    altura,
    cresta,
    oclusion,
    tono,
    distRegion,
    distFuera,
    sombraBase,
    semiTrazoMm,
    regiones: paleta.length,
    enSatin: conSatin.size,
  };
}

/* ── Lo barato: luz, brillo y entorno ───────────────────────────────────── */

export type OpcionesLuz = {
  /** Luz baja-frecuencia de la foto bajo el logotipo (ancho × alto, ≈ 1). */
  luzPrenda?: Float32Array | undefined;
};

/** `luzGrados`: hacia dónde está la luz en el plano, convención de pantalla
 *  (0 = derecha, 90 = abajo, −90 = arriba). Por omisión, arriba a la izquierda. */
export function iluminarBordado(
  p: BordadoPreparado,
  luzGrados = -135,
  opciones: OpcionesLuz = {},
): BordadoIluminado {
  const { ancho: w, alto: h, margen, tecnica, mmPorPx: mm } = p;
  const n = w * h;
  const az = (luzGrados * Math.PI) / 180;
  const ELEV = (48 * Math.PI) / 180;
  const lx = Math.cos(az);
  const ly = Math.sin(az);
  const Lx = lx * Math.cos(ELEV);
  const Ly = ly * Math.cos(ELEV);
  const Lz = Math.sin(ELEV);
  /* Medio vector entre la luz y la vista (0,0,1). */
  const hl = Math.hypot(Lx, Ly, Lz + 1);
  const Hx = Lx / hl;
  const Hy = Ly / hl;
  const Hz = (Lz + 1) / hl;
  const hilo = new Uint8ClampedArray(p.base.length);
  const DMAX = Math.floor(255 * MODULACION_MAXIMA);
  const plana = tecnica === "impreso" || tecnica === "vinil";
  const luzPrenda =
    opciones.luzPrenda && opciones.luzPrenda.length === n ? opciones.luzPrenda : null;

  const factor = new Float32Array(n);
  const brillo = new Float32Array(n);
  const A = p.altura;
  /* Referencia: lo que da una tela plana con el hilo en el plano. */
  const REF = 0.4 + 0.75 * Lz * (0.55 + 0.45 * 0.85);

  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (p.base[i * 4 + 3] === 0 || p.region[i]! < 0) {
        factor[i] = 1;
        continue;
      }
      /* Normal del relieve (la orilla del arte baja a la tela). */
      const izq = x > 0 && p.region[i - 1]! >= 0 ? A[i - 1]! : 0;
      const der = x < w - 1 && p.region[i + 1]! >= 0 ? A[i + 1]! : 0;
      const arr = y > 0 && p.region[i - w]! >= 0 ? A[i - w]! : 0;
      const aba = y < h - 1 && p.region[i + w]! >= 0 ? A[i + w]! : 0;
      const dx = (der - izq) / (2 * mm);
      const dy = (aba - arr) / (2 * mm);
      const nl = Math.hypot(dx, dy, 1);
      const Nx = -dx / nl;
      const Ny = -dy / nl;
      const Nz = 1 / nl;
      const NL = Math.max(0, Nx * Lx + Ny * Ly + Nz * Lz);
      const ao = p.oclusion[i]!;
      if (plana) {
        const NH = Math.max(0, Nx * Hx + Ny * Hy + Nz * Hz);
        factor[i] = ((0.4 + 0.75 * NL) / (0.4 + 0.75 * Lz)) * p.tono[i]!;
        if (tecnica === "vinil") {
          /* Satinado: un brillo ancho y suave que sigue a la normal. */
          const xn = x / w - 0.5;
          const yn = y / h - 0.5;
          const banda = Math.max(0, 1 - Math.abs(xn * lx + yn * ly - 0.2) * 3.2);
          brillo[i] = 0.22 * banda + 0.35 * NH ** 40;
        }
        continue;
      }
      /* Tangente del hilo en 3D: sube y baja con el relieve. */
      const tx = p.hiloX[i]!;
      const ty = p.hiloY[i]!;
      const tz = dx * tx + dy * ty;
      const tl = Math.hypot(tx, ty, tz);
      const Tx = tx / tl;
      const Ty = ty / tl;
      const Tz = tz / tl;
      /* Kajiya-Kay: difuso y especular de una fibra cilíndrica. */
      const TL = Tx * Lx + Ty * Ly + Tz * Lz;
      const difK = Math.sqrt(Math.max(0, 1 - TL * TL));
      const TH = Tx * Hx + Ty * Hy + Tz * Hz;
      const sTH = Math.sqrt(Math.max(0, 1 - TH * TH));
      /* Segundo lóbulo, corrido hacia la normal: el brillo teñido del hilo. */
      /* El hilo no tiene «punta»: el lóbulo se promedia con la tangente
       * volteada, si no aparece una costura donde el ángulo da la vuelta. */
      const NH = Nx * Hx + Ny * Hy + Nz * Hz;
      /* Con la tangente de un lado y del otro: |s·T − 0.25·N|² = 1 + 1/16 − s·0.5·(T·N). */
      const TN = Tx * Nx + Ty * Ny + Tz * Nz;
      const ca = (TH - 0.25 * NH) / Math.sqrt(1.0625 - 0.5 * TN);
      const cb = (-TH - 0.25 * NH) / Math.sqrt(1.0625 + 0.5 * TN);
      const sTH2 = 0.5 * (Math.max(0, 1 - ca * ca) ** 15 + Math.max(0, 1 - cb * cb) ** 15);
      const enSatin = p.satin[i] === 1;
      const cr = p.cresta[i]!;
      const dif = NL * (0.55 + 0.45 * difK);
      /* El surco entre hilo e hilo se marca fuerte: es lo que de lejos
       * dice «hilo» y no «imagen». */
      /* En hilo claro el surco se suaviza (la luz se cuela por el hilo); a
       * todo contraste un blanco se leía cromado. */
      const o4 = i * 4;
      const claro = Math.max(p.base[o4]!, p.base[o4 + 1]!, p.base[o4 + 2]!) / 255;
      const surco = 0.38 * (1 - 0.4 * claro * claro);
      factor[i] = (((0.4 + 0.75 * dif) * ao) / REF) * p.tono[i]! * (1 - surco + surco * cr);
      const ks = enSatin ? 0.5 : 0.28;
      const e1 = enSatin ? 60 : 40;
      const visible = NL > 0 ? 1 : 0.25;
      brillo[i] = ks * visible * ao * (0.25 + 0.75 * cr) * (sTH ** e1 + 0.22 * sTH2);
    }

  /* La luz media de cada región queda en el color del arte: la sombra del
   * relieve no ensucia ni oscurece el logotipo en conjunto. */
  {
    const k = Math.max(1, p.regiones);
    const suma = new Float64Array(k);
    const cuenta = new Float64Array(k);
    for (let i = 0; i < n; i++) {
      const r = p.region[i]!;
      if (r < 0 || r >= k) continue;
      suma[r] = suma[r]! + factor[i]!;
      cuenta[r] = cuenta[r]! + 1;
    }
    const ajuste = new Float32Array(k);
    /* 1.03 y no 1: con surcos hondos el tope de `MODULACION_MAXIMA` recorta
     * más luz que sombra, y el logotipo quedaba oscuro en conjunto. */
    for (let r = 0; r < k; r++) ajuste[r] = cuenta[r]! > 0 ? 1.03 / (suma[r]! / cuenta[r]!) : 1;
    /* Hilo claro (2026-11-23): la luz que pasa de 255 se recorta, así que la
     * media se mide YA recortada (techo = 255 / canal mayor) y el ajuste se
     * repite hasta que la región quede en su color. Sin esto un rosa claro
     * salía en conjunto más oscuro y sucio que su hilo. */
    const techo = (i: number) =>
      255 / Math.max(1, p.base[i * 4]!, p.base[i * 4 + 1]!, p.base[i * 4 + 2]!);
    for (let vuelta = 0; vuelta < 6; vuelta++) {
      suma.fill(0);
      for (let i = 0; i < n; i++) {
        const r = p.region[i]!;
        if (r < 0 || r >= k) continue;
        suma[r] = suma[r]! + Math.min(factor[i]! * ajuste[r]!, techo(i));
      }
      for (let r = 0; r < k; r++)
        if (cuenta[r]! > 0)
          ajuste[r] = Math.min(4, ajuste[r]! * (1.03 / Math.max(0.05, suma[r]! / cuenta[r]!)));
    }
    for (let i = 0; i < n; i++) {
      const r = p.region[i]!;
      if (r >= 0 && r < k) factor[i] = factor[i]! * ajuste[r]!;
    }
  }

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const a = p.base[o + 3]!;
    hilo[o + 3] = a; // el alfa NO se toca: la forma es la del arte
    if (a === 0) continue;
    const f = factor[i]! * (luzPrenda ? luzPrenda[i]! : 1);
    const s = Math.min(0.9, brillo[i]!);
    /* En un hilo oscuro el brillo es un lustre, no un blanco: con la escala
     * completa un negro se leía plateado. Se escala con el valor del color. */
    const vmax = Math.max(p.base[o]!, p.base[o + 1]!, p.base[o + 2]!);
    const valor = vmax / 255;
    const sv = s * (0.3 + 0.7 * valor);
    /* EL HILO CONSERVA SU TONO (2026-11-23, 1000 SPECIAL PINK salía gris).
     * Antes: `v · f` por canal se recortaba en 255 —en un hilo claro el canal
     * alto topa y los otros siguen subiendo— y el brillo iba al BLANCO puro:
     * rgb(247,214,231) acababa en (219,217,222), sin rojo. Ahora la luz que
     * se pasa de 255 escala los tres canales juntos (misma proporción) y el
     * brillo va al blanco TEÑIDO del hilo: el color subido hasta tocar 255
     * conservando la diferencia entre canales. */
    const sobra = vmax * f > 255 ? 255 / (vmax * f) : 1;
    const sube = 255 - vmax;
    for (let c = 0; c < 3; c++) {
      const v = p.base[o + c]!;
      /* Sombra multiplica (un negro sigue negro), brillo acerca al tono más
       * claro del mismo hilo (un rojo brilla rosado, un rosa sigue rosa). */
      const sombreado = v * f * sobra;
      const blancoDelHilo = v + sube;
      const conBrillo = sombreado + (blancoDelHilo - sombreado) * sv;
      hilo[o + c] = Math.max(v - DMAX, Math.min(v + DMAX, conBrillo));
    }
  }

  /* Entorno: sombra de contacto proyectada por la altura, oscurecido de la
   * tela que la puntada jala y un fruncido leve que se apaga en ~2 mm. */
  const we = w + 2 * margen;
  const he = h + 2 * margen;
  const entorno = new Uint8ClampedArray(we * he * 4);
  /* La sombra y el oscurecido de la orilla, proporcionales al grosor real del
   * trazo en mm (2026-11-23): un trazo de 1 mm no levanta lo que uno de 3 mm,
   * y una sombra fija de ~1.2 mm tapaba la letra chica. Tope: la de siempre. */
  const kT = Math.max(0.3, Math.min(1, (p.semiTrazoMm || 0.9) / 0.9));
  const grosor =
    (tecnica === "parche" ? 2 : tecnica === "impreso" ? 0.25 : tecnica === "vinil" ? 0.5 : 1.5) *
    kT;
  const despl = (0.9 * grosor) / Math.tan(ELEV) / mm;
  const fruncido = tecnica === "bordado" || tecnica === "parche";
  const muestra = (x: number, y: number) => {
    const xi = Math.max(0, Math.min(we - 1, Math.round(x)));
    const yi = Math.max(0, Math.min(he - 1, Math.round(y)));
    return p.sombraBase[yi * we + xi]!;
  };
  for (let y = 0; y < he; y++)
    for (let x = 0; x < we; x++) {
      const i = y * we + x;
      const d = p.distFuera[i]!;
      if (d === 0) continue; // debajo del hilo: no se ve
      const dmm = d * mm;
      /* La sombra cae del lado contrario a la luz: aquí hay sombra si hacia
       * la luz hay bordado. */
      const proy = muestra(x + lx * despl, y + ly * despl);
      let oscuro = proy * 0.62 * Math.min(1, grosor);
      oscuro += Math.exp(-dmm / (0.5 * kT)) * 0.42 * Math.min(1, grosor);
      let claro = 0;
      if (fruncido && dmm < 3) {
        const ang = Math.atan2(y - he / 2, x - we / 2);
        const variar = Math.sin(ang * 9 + Math.sin(ang * 4) * 2) * 0.5 + 0.5;
        const onda =
          Math.sin((dmm / 1.6) * Math.PI * 2) * Math.exp(-dmm / 1.1) * (0.5 + 0.5 * variar);
        const cara = 0.6 + 0.4 * (Math.cos(ang) * lx + Math.sin(ang) * ly);
        const l = onda * cara;
        if (l > 0) claro = l * 0.12;
        else oscuro += -l * 0.2;
      }
      const o = i * 4;
      if (claro > oscuro) {
        entorno[o] = 255;
        entorno[o + 1] = 255;
        entorno[o + 2] = 255;
        entorno[o + 3] = Math.round((claro - oscuro) * 255);
      } else {
        entorno[o + 3] = Math.round(Math.min(0.78, oscuro - claro) * 255);
      }
    }

  return { hilo, entorno, anchoEntorno: we, altoEntorno: he, margen };
}

/** Atajo puro: prepara e ilumina de una vez (lo que mide el eval y el worker). */
export function bordadoRealista(
  img: ImagenRgba,
  opciones: OpcionesBordado & { luzGrados?: number; luzPrenda?: Float32Array | undefined } = {},
): BordadoIluminado & { preparado: BordadoPreparado } {
  const preparado = prepararBordado(img, opciones);
  return {
    ...iluminarBordado(preparado, opciones.luzGrados, { luzPrenda: opciones.luzPrenda }),
    preparado,
  };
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
