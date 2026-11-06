import type { ColorCuantizado } from "@/lib/colorthief";
import {
  aLab,
  agruparTonos,
  deltaE2000Lab,
  fundirMezclas,
  sinElFondo,
  tonosQueImportan,
  DELTA_E_ES_FONDO,
  DELTA_E_MISMO_HILO,
  type Lab,
  type TonoDelArte,
} from "@/lib/hilos-mapa";
import { HILOS_SUGERIDOS_MAX, type Rgb } from "@/lib/logo-compilador";
import { TRAZO_ROJO_MM } from "@/lib/vector/bordabilidad";
import { PUNTADA, type MapasDelBordado } from "./tipos";

/* PROBADOR DE TELAS · PIEZA 1 · de la imagen del logotipo a los mapas del
 * bordado.
 *
 * ES UNA VISTA (ver `tipos.ts`): nada de aquí cambia el pedido ni lo que
 * viaja al NT. Puro y determinista: sin DOM, sin canvas, sin azar.
 *
 * El camino, en el orden en que un digitalizador lo piensa:
 *  1. Reducir a `ladoMaxPx` (promedio de área, alfa premultiplicado).
 *  2. Separar el fondo: por alfa si el recorte lo trae; si no, por el color de
 *     la orilla (fondo blanco o plano).
 *  3. Bloques de hilo PLANOS: la misma cadena que el mapa de hilos del
 *     estudio (`agruparTonos` → `sinElFondo` → `fundirMezclas` →
 *     `tonosQueImportan`, tope de 12 como el ERP). Cada píxel toma el tono más
 *     cercano: el antialias de la orilla cae en un hilo que ya existe, no crea
 *     uno. Si el estudio ya asignó hilos, cada bloque se encaja al más cercano.
 *  4. Regiones conexas por bloque (astillas de antialias entre dos colores se
 *     suman al vecino).
 *  5. Transformada de distancia a la orilla → ancho local → corrida / satín /
 *     relleno, con la regla de bordado real (constantes abajo).
 *  6. Ángulo y relieve por tipo de puntada.
 */

/* ── Constantes y su porqué ─────────────────────────────────────────────── */

/** Lado mayor del mapa. 1024 px sobre un logotipo de ~10 cm da ~0.1 mm/px:
 *  cabe el hilo (≈ 0.4 mm) en 4 px y el cálculo queda en < 1.5 s. */
export const LADO_MAX_PX = 1024;

/** Bajo este ancho el trazo sólo sobrevive como puntada corrida.
 *  `TRAZO_ROJO_MM` de `vector/bordabilidad.ts` (B1), American & Efird,
 *  *Common Embroidery Stitch Matrix* p. 1; `docs/investigacion-logotipo/
 *  03-requisitos-de-bordado.md` §2.1: «< 1 mm … running stitch». */
export const ANCHO_CORRIDA_MM = TRAZO_ROJO_MM;

/** Hasta este ancho la columna se borda en satín; arriba, relleno tatami.
 *  A&E, mismo boletín p. 3: satín «1.5 mm a 8 mm» (informe 03 §2.1). Wilcom
 *  permite hasta 10 mm (`SATIN_MAXIMO_MM`), pero se queda el 8 del
 *  fabricante de hilo: es el que el digitalizador usa para decidir, el 10 es
 *  el tope de riesgo de enganche. */
export const ANCHO_SATIN_MAX_MM = 8;

/** Alfa desde el que un píxel es logotipo (la mitad de la cobertura). */
export const ALFA_DEL_DIBUJO = 128;

/** Si más de esta fracción de píxeles es transparente, el recorte trae su
 *  fondo en el alfa; si no, el fondo es plano y se separa por color. */
const FRACCION_TRANSPARENTE = 0.001;

/** Una mancha conexa más chica que esto y pegada a otro bloque es antialias
 *  entre dos colores, no un detalle: se suma al vecino. 0.5 mm² es la mitad
 *  del piso de forma bordable de `bordabilidad.json` (1 mm², B3 del informe
 *  03), para no tragarse un punto real de 1 × 1 mm. */
export const ASTILLA_MM2 = 0.5;
const ASTILLA_MIN_PX = 4;

/** Radio del suavizado del ángulo del satín: medio milímetro, ~1 hilo y
 *  cuarto. Más chico y se ve el ruido de la rejilla; más grande y la
 *  dirección se dobla en las curvas cerradas de una letra. */
export const SUAVE_MM = 0.5;

/** Para seguir la cresta de la distancia sólo se sube si el vecino supera
 *  por esto (px): absorbe el escalón discreto a lo largo del eje medio. */
const SUBIDA_MINIMA_PX = 0.5;

/** Relieve. Satín: perfil circular (el hilo de satín se abomba). Relleno:
 *  casi plano, con bisel corto en la orilla. Corrida: un hilo, bajo. */
export const ALTURA_RELLENO = 0.62;
export const ALTURA_RELLENO_ORILLA = 0.35;
export const BISEL_MM = 0.4;
export const ALTURA_CORRIDA = 0.4;

/* ── Utilidades ─────────────────────────────────────────────────────────── */

type Hilo = { hex: string; nombre?: string; clave?: string };

const aHex = (c: Rgb) =>
  "#" + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

function deHex(hex: string): Rgb {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h.slice(0, 6), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

const cie76 = (p: Lab, q: Lab) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

/** Ángulo de una línea (sin sentido) a (-π/2, π/2]. */
function aLinea(t: number): number {
  let a = t % Math.PI;
  if (a > Math.PI / 2) a -= Math.PI;
  if (a <= -Math.PI / 2) a += Math.PI;
  return a;
}

/** 1. Reducción por promedio de área con alfa premultiplicado. */
function reducir(
  img: { ancho: number; alto: number; rgba: Uint8ClampedArray },
  lado: number,
): { w: number; h: number; rgba: Uint8ClampedArray } {
  const { ancho: W0, alto: H0, rgba: src } = img;
  const s = Math.min(1, lado / Math.max(W0, H0));
  if (s >= 1) return { w: W0, h: H0, rgba: src };
  const w = Math.max(1, Math.round(W0 * s));
  const h = Math.max(1, Math.round(H0 * s));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const y0 = Math.floor((y * H0) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * H0) / h));
    for (let x = 0; x < w; x += 1) {
      const x0 = Math.floor((x * W0) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * W0) / w));
      let r = 0, g = 0, b = 0, a = 0, n = 0; // prettier-ignore
      for (let yy = y0; yy < y1; yy += 1) {
        let i = (yy * W0 + x0) * 4;
        for (let xx = x0; xx < x1; xx += 1, i += 4) {
          const al = src[i + 3]!;
          r += src[i]! * al;
          g += src[i + 1]! * al;
          b += src[i + 2]! * al;
          a += al;
          n += 1;
        }
      }
      const o = (y * w + x) * 4;
      if (a > 0) {
        out[o] = r / a;
        out[o + 1] = g / a;
        out[o + 2] = b / a;
      }
      out[o + 3] = a / n;
    }
  }
  return { w, h, rgba: out };
}

const llave = (r: number, g: number, b: number) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

/** Transformada de distancia euclidiana exacta (Felzenszwalb y Huttenlocher,
 *  «Distance Transforms of Sampled Functions», 2012), al cuadrado. */
function edt(f: Float64Array, w: number, h: number): void {
  const n = Math.max(w, h);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const g = new Float64Array(n);
  const pasada = (
    len: number,
    leer: (i: number) => number,
    escribir: (i: number, x: number) => void,
  ) => {
    for (let i = 0; i < len; i += 1) g[i] = leer(i);
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < len; q += 1) {
      if (g[q] === Infinity) continue;
      if (g[v[k]!] === Infinity) {
        v[k] = q;
        continue;
      }
      let s = (g[q]! + q * q - (g[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      while (s <= z[k]!) {
        k -= 1;
        s = (g[q]! + q * q - (g[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      }
      k += 1;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < len; q += 1) {
      while (z[k + 1]! < q) k += 1;
      const p = v[k]!;
      d[q] = g[p] === Infinity ? Infinity : (q - p) * (q - p) + g[p]!;
    }
    for (let i = 0; i < len; i += 1) escribir(i, d[i]!);
  };
  for (let x = 0; x < w; x += 1)
    pasada(
      h,
      (i) => f[i * w + x]!,
      (i, val) => (f[i * w + x] = val),
    );
  for (let y = 0; y < h; y += 1)
    pasada(
      w,
      (i) => f[y * w + i]!,
      (i, val) => (f[y * w + i] = val),
    );
}

/** Suma en ventana (2r+1) separable, sin cruzar de una región a otra: cada
 *  renglón y cada columna se recorren por tramos de la misma región. */
function sumaPorRegion(c: Float64Array, region: Uint16Array, w: number, h: number, r: number) {
  const tmp = new Float64Array(c.length);
  const tramo = (ini: number, paso: number, len: number, de: Float64Array, a: Float64Array) => {
    let i = 0;
    while (i < len) {
      const id = region[ini + i * paso]!;
      let j = i;
      while (j < len && region[ini + j * paso] === id) j += 1;
      if (id !== 0) {
        let acc = 0;
        let lo = i, hi = i - 1; // prettier-ignore
        for (let k = i; k < j; k += 1) {
          const nhi = Math.min(j - 1, k + r);
          const nlo = Math.max(i, k - r);
          while (hi < nhi) acc += de[ini + ++hi * paso]!;
          while (lo < nlo) acc -= de[ini + lo++ * paso]!;
          a[ini + k * paso] = acc;
        }
      }
      i = j;
    }
  };
  for (let y = 0; y < h; y += 1) tramo(y * w, 1, w, c, tmp);
  for (let x = 0; x < w; x += 1) tramo(x, w, h, tmp, c);
}

/** Caja separable sin máscara (para la corrida, que vive en la orilla). */
function caja(c: Float64Array, w: number, h: number, r: number) {
  const tmp = new Float64Array(c.length);
  const linea = (ini: number, paso: number, len: number, de: Float64Array, a: Float64Array) => {
    let acc = 0;
    for (let k = 0; k <= Math.min(r, len - 1); k += 1) acc += de[ini + k * paso]!;
    for (let k = 0; k < len; k += 1) {
      a[ini + k * paso] = acc;
      if (k + r + 1 < len) acc += de[ini + (k + r + 1) * paso]!;
      if (k - r >= 0) acc -= de[ini + (k - r) * paso]!;
    }
  };
  for (let y = 0; y < h; y += 1) linea(y * w, 1, w, c, tmp);
  for (let x = 0; x < w; x += 1) linea(x, w, h, tmp, c);
}

/* ── La función ─────────────────────────────────────────────────────────── */

export function mapasDelBordado(
  img: { ancho: number; alto: number; rgba: Uint8ClampedArray },
  medida: { anchoCm: number; altoCm: number },
  opciones?: { ladoMaxPx?: number; hilos?: Hilo[] },
): MapasDelBordado {
  const { w, h, rgba } = reducir(img, opciones?.ladoMaxPx ?? LADO_MAX_PX);
  const N = w * h;
  const escalas = [medida.anchoCm / w, medida.altoCm / h].filter((v) => v > 0 && isFinite(v));
  const cmPorPx =
    escalas.length === 2 ? Math.sqrt(escalas[0]! * escalas[1]!) : (escalas[0] ?? 0.01);
  const mmPorPx = cmPorPx * 10;

  /* 2. El fondo. */
  let transparentes = 0;
  for (let i = 0; i < N; i += 1) if (rgba[i * 4 + 3]! < ALFA_DEL_DIBUJO) transparentes += 1;
  const porAlfa = transparentes > N * FRACCION_TRANSPARENTE;
  let fondo: Rgb | null = null;
  if (!porAlfa) {
    const cuenta = new Map<number, { n: number; r: number; g: number; b: number }>();
    const mirar = (x: number, y: number) => {
      const i = (y * w + x) * 4;
      const k = llave(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!);
      const e = cuenta.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
      e.n += 1;
      e.r += rgba[i]!;
      e.g += rgba[i + 1]!;
      e.b += rgba[i + 2]!;
      cuenta.set(k, e);
    };
    for (let x = 0; x < w; x += 1) {
      mirar(x, 0);
      mirar(x, h - 1);
    }
    for (let y = 1; y < h - 1; y += 1) {
      mirar(0, y);
      mirar(w - 1, y);
    }
    let mejor: { n: number; r: number; g: number; b: number } | null = null;
    let mejorK = 0;
    for (const [k, e] of cuenta)
      if (!mejor || e.n > mejor.n || (e.n === mejor.n && k < mejorK)) {
        mejor = e;
        mejorK = k;
      }
    fondo = { r: mejor!.r / mejor!.n, g: mejor!.g / mejor!.n, b: mejor!.b / mejor!.n };
  }

  /* 3. Paleta por cubos de 5 bits, sólo con la tinta. */
  const cubo = new Int32Array(N);
  const nCubo = new Float64Array(32768);
  const sCubo = new Float64Array(32768 * 3);
  const labCubo = new Map<number, Lab>();
  const fondoLab = fondo ? aLab(fondo) : null;
  const esFondoCubo = new Int8Array(32768).fill(-1);
  const tinta = new Uint8Array(N);
  for (let i = 0; i < N; i += 1) {
    const o = i * 4;
    const k = llave(rgba[o]!, rgba[o + 1]!, rgba[o + 2]!);
    cubo[i] = k;
    let es: boolean;
    if (porAlfa) es = rgba[o + 3]! >= ALFA_DEL_DIBUJO;
    else {
      if (esFondoCubo[k] === -1) {
        const c = {
          r: ((k >> 10) << 3) + 4,
          g: (((k >> 5) & 31) << 3) + 4,
          b: ((k & 31) << 3) + 4,
        };
        esFondoCubo[k] = cie76(aLab(c), fondoLab!) <= DELTA_E_ES_FONDO ? 1 : 0;
      }
      es = esFondoCubo[k] === 0;
    }
    if (!es) continue;
    tinta[i] = 1;
    nCubo[k] = nCubo[k]! + 1;
    sCubo[k * 3] = sCubo[k * 3]! + rgba[o]!;
    sCubo[k * 3 + 1] = sCubo[k * 3 + 1]! + rgba[o + 1]!;
    sCubo[k * 3 + 2] = sCubo[k * 3 + 2]! + rgba[o + 2]!;
  }
  const paleta: (ColorCuantizado & { k: number })[] = [];
  for (let k = 0; k < 32768; k += 1) {
    const n = nCubo[k]!;
    if (n === 0) continue;
    const color = {
      r: Math.round(sCubo[k * 3]! / n),
      g: Math.round(sCubo[k * 3 + 1]! / n),
      b: Math.round(sCubo[k * 3 + 2]! / n),
    };
    labCubo.set(k, aLab(color));
    paleta.push({ color, poblacion: n, k });
  }
  paleta.sort((a, b) => b.poblacion - a.poblacion || a.k - b.k);

  let tonos: TonoDelArte[] = sinElFondo(agruparTonos(paleta, DELTA_E_MISMO_HILO), fondo);
  if (fondo) {
    /* El halo hacia el fondo es mezcla del color y el fondo: se mete el fondo
     * como un padre más para que `fundirMezclas` lo reconozca, y se saca. */
    const total = tonos.reduce((a, t) => a + t.poblacion, 0);
    const pseudo: TonoDelArte = { color: fondo, poblacion: total * 4 + 1, tonosFundidos: 1 };
    tonos = fundirMezclas([pseudo, ...tonos]).filter((t) => t.color !== fondo);
  } else tonos = fundirMezclas(tonos);
  tonos = tonosQueImportan(tonos).slice(0, HILOS_SUGERIDOS_MAX);
  if (tonos.length === 0) tonos = [{ color: { r: 0, g: 0, b: 0 }, poblacion: 1, tonosFundidos: 1 }];
  const labTonos = tonos.map((t) => aLab(t.color));

  /* Cada tono → su hilo. Con hilos del estudio, el más cercano en ΔE00; dos
   * tonos que caen en el mismo hilo son un solo bloque. */
  const hilosDados = opciones?.hilos?.filter((x) => /^#?[0-9a-f]{3,6}$/i.test(x.hex)) ?? [];
  const bloqueDeTono: number[] = [];
  const bloques: Hilo[] = [];
  for (let t = 0; t < tonos.length; t += 1) {
    let hilo: Hilo;
    if (hilosDados.length > 0) {
      let mejor = 0;
      let dm = Infinity;
      for (let j = 0; j < hilosDados.length; j += 1) {
        const dd = deltaE2000Lab(labTonos[t]!, aLab(deHex(hilosDados[j]!.hex)));
        if (dd < dm) {
          dm = dd;
          mejor = j;
        }
      }
      const dado = hilosDados[mejor]!;
      hilo = { ...dado, hex: aHex(deHex(dado.hex)) };
    } else hilo = { hex: aHex(tonos[t]!.color) };
    let b = bloques.findIndex((x) => x.hex === hilo.hex && x.clave === hilo.clave);
    if (b < 0) {
      b = bloques.length;
      bloques.push(hilo);
    }
    bloqueDeTono.push(b);
  }

  const bloqueDeCubo = new Map<number, number>();
  for (const { k } of paleta) {
    const lab = labCubo.get(k)!;
    let mejor = 0;
    let dm = Infinity;
    for (let t = 0; t < labTonos.length; t += 1) {
      const dd = cie76(lab, labTonos[t]!);
      if (dd < dm) {
        dm = dd;
        mejor = t;
      }
    }
    bloqueDeCubo.set(k, bloqueDeTono[mejor]!);
  }
  const bloque = new Int32Array(N).fill(-1);
  for (let i = 0; i < N; i += 1) if (tinta[i]) bloque[i] = bloqueDeCubo.get(cubo[i]!)!;

  /* 4. Regiones conexas (8 vecinos); astillas pegadas a otro bloque se suman. */
  const comp = new Int32Array(N);
  const pila = new Int32Array(N);
  const etiquetar = (): number[] => {
    comp.fill(0);
    const areas: number[] = [0];
    let n = 0;
    for (let s = 0; s < N; s += 1) {
      if (bloque[s]! < 0 || comp[s] !== 0) continue;
      n += 1;
      const b = bloque[s]!;
      let top = 0;
      pila[top++] = s;
      comp[s] = n;
      let area = 0;
      while (top > 0) {
        const p = pila[--top]!;
        area += 1;
        const px = p % w;
        const py = (p - px) / w;
        for (let dy = -1; dy <= 1; dy += 1) {
          const yy = py + dy;
          if (yy < 0 || yy >= h) continue;
          for (let dx = -1; dx <= 1; dx += 1) {
            const xx = px + dx;
            if (xx < 0 || xx >= w) continue;
            const q = yy * w + xx;
            if (comp[q] === 0 && bloque[q] === b) {
              comp[q] = n;
              pila[top++] = q;
            }
          }
        }
      }
      areas.push(area);
    }
    return areas;
  };
  let areas = etiquetar();
  const astilla = Math.max(ASTILLA_MIN_PX, ASTILLA_MM2 / (mmPorPx * mmPorPx));
  const vecinos = new Map<number, Map<number, number>>();
  for (let p = 0; p < N; p += 1) {
    const c = comp[p]!;
    if (c === 0 || areas[c]! >= astilla) continue;
    const px = p % w;
    const py = (p - px) / w;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      // prettier-ignore
      const xx = px + dx;
      const yy = py + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const q = yy * w + xx;
      const b = bloque[q]!;
      if (b < 0 || comp[q] === c || b === bloque[p]) continue;
      const m = vecinos.get(c) ?? new Map<number, number>();
      m.set(b, (m.get(b) ?? 0) + 1);
      vecinos.set(c, m);
    }
  }
  if (vecinos.size > 0) {
    const nuevo = new Map<number, number>();
    for (const [c, m] of vecinos) {
      let mejor = -1;
      let mn = -1;
      for (const [b, n] of m)
        if (n > mn || (n === mn && b < mejor)) {
          mn = n;
          mejor = b;
        }
      nuevo.set(c, mejor);
    }
    for (let p = 0; p < N; p += 1) {
      const b = nuevo.get(comp[p]!);
      if (b !== undefined) bloque[p] = b;
    }
    areas = etiquetar();
  }
  const nRegiones = Math.min(areas.length - 1, 65535);
  const region = new Uint16Array(N);
  const hilos: Hilo[] = [];
  const bloqueDeRegion = new Int32Array(nRegiones + 1);
  for (let p = 0; p < N; p += 1) {
    const c = comp[p]!;
    if (c === 0 || c > nRegiones) continue;
    region[p] = c;
    bloqueDeRegion[c] = bloque[p]!;
  }
  for (let r = 1; r <= nRegiones; r += 1) hilos.push({ ...bloques[bloqueDeRegion[r]!]! });

  /* 5. Distancia a la orilla: a la frontera de píxeles con un vecino de otra
   *    región (o la orilla de la imagen). +0.5: la orilla está entre píxeles. */
  const dist = new Float64Array(N).fill(Infinity);
  for (let p = 0; p < N; p += 1) {
    const r = region[p]!;
    if (r === 0) continue;
    const px = p % w;
    const py = (p - px) / w;
    if (
      px === 0 ||
      py === 0 ||
      px === w - 1 ||
      py === h - 1 ||
      region[p - 1] !== r ||
      region[p + 1] !== r ||
      region[p - w] !== r ||
      region[p + w] !== r
    )
      // prettier-ignore
      dist[p] = 0;
  }
  edt(dist, w, h);
  const d = new Float32Array(N);
  let dMax = 0;
  for (let p = 0; p < N; p += 1)
    if (region[p]) {
      d[p] = Math.sqrt(dist[p]!) + 0.5;
      if (d[p]! > dMax) dMax = d[p]!;
    }

  /* Ancho local: cada píxel sube por la distancia hasta la cresta (eje medio)
   * y toma su valor. En orden de distancia descendente (cubetas de 1/4 px). */
  const cresta = new Float32Array(N);
  const nCub = Math.ceil(dMax * 4) + 2;
  const cuentaCub = new Int32Array(nCub + 1);
  for (let p = 0; p < N; p += 1) if (region[p]) cuentaCub[Math.floor(d[p]! * 4)]! += 1;
  for (let i = nCub - 1; i >= 0; i -= 1) cuentaCub[i] = cuentaCub[i]! + cuentaCub[i + 1]!;
  const orden = new Int32Array(cuentaCub[0]!);
  const cursor = new Int32Array(nCub + 1);
  for (let i = 0; i <= nCub; i += 1) cursor[i] = i + 1 <= nCub ? cuentaCub[i + 1]! : 0;
  for (let p = 0; p < N; p += 1) if (region[p]) orden[cursor[Math.floor(d[p]! * 4)]!++] = p;
  for (const p of orden) {
    const r = region[p]!;
    const px = p % w;
    const py = (p - px) / w;
    let q = -1;
    let dq = d[p]! + SUBIDA_MINIMA_PX;
    for (let dy = -1; dy <= 1; dy += 1) {
      const yy = py + dy;
      if (yy < 0 || yy >= h) continue;
      for (let dx = -1; dx <= 1; dx += 1) {
        const xx = px + dx;
        if (xx < 0 || xx >= w || (dx === 0 && dy === 0)) continue;
        const k = yy * w + xx;
        if (region[k] === r && d[k]! > dq) {
          dq = d[k]!;
          q = k;
        }
      }
    }
    cresta[p] = q < 0 ? d[p]! : cresta[q]!;
  }

  const tipo = new Uint8Array(N);
  let hayCorrida = false;
  let haySatin = false;
  for (let p = 0; p < N; p += 1) {
    if (!region[p]) continue;
    const anchoMm = 2 * cresta[p]! * mmPorPx;
    tipo[p] =
      anchoMm < ANCHO_CORRIDA_MM
        ? PUNTADA.corrida
        : anchoMm <= ANCHO_SATIN_MAX_MM
          ? PUNTADA.satin
          : PUNTADA.relleno;
    if (tipo[p] === PUNTADA.corrida) hayCorrida = true;
    if (tipo[p] === PUNTADA.satin) haySatin = true;
  }

  /* 6. Ángulo. */
  const angulo = new Float32Array(N);
  if (haySatin) {
    /* Satín: el hilo cruza la columna = gradiente de la distancia. Doble
     * ángulo (tensor de estructura) para que los dos lados de la columna, con
     * gradientes opuestos, sumen en vez de cancelarse; suavizado por región. */
    const c2 = new Float64Array(N);
    const s2 = new Float64Array(N);
    const dv = (k: number, r: number) => (region[k] === r ? d[k]! : 0);
    for (let p = 0; p < N; p += 1) {
      const r = region[p]!;
      if (!r) continue;
      const px = p % w;
      const py = (p - px) / w;
      const gx = ((px < w - 1 ? dv(p + 1, r) : 0) - (px > 0 ? dv(p - 1, r) : 0)) / 2;
      const gy = ((py < h - 1 ? dv(p + w, r) : 0) - (py > 0 ? dv(p - w, r) : 0)) / 2;
      c2[p] = gx * gx - gy * gy;
      s2[p] = 2 * gx * gy;
    }
    const rs = Math.max(2, Math.round(SUAVE_MM / mmPorPx));
    for (let k = 0; k < 2; k += 1) {
      sumaPorRegion(c2, region, w, h, rs);
      sumaPorRegion(s2, region, w, h, rs);
    }
    for (let p = 0; p < N; p += 1)
      if (tipo[p] === PUNTADA.satin) angulo[p] = aLinea(0.5 * Math.atan2(s2[p]!, c2[p]!));
  }
  if (hayCorrida) {
    /* Corrida: a lo largo del trazo. Un trazo de 1 px no tiene gradiente
     * adentro, así que se mira la orilla: tensor del indicador difuminado,
     * sumado alrededor, y se gira 90°. */
    const ind = new Float64Array(N);
    for (let p = 0; p < N; p += 1) if (tipo[p] === PUNTADA.corrida) ind[p] = 1;
    caja(ind, w, h, 1);
    const c2 = new Float64Array(N);
    const s2 = new Float64Array(N);
    for (let p = 0; p < N; p += 1) {
      const px = p % w;
      const py = (p - px) / w;
      const gx = ((px < w - 1 ? ind[p + 1]! : 0) - (px > 0 ? ind[p - 1]! : 0)) / 2;
      const gy = ((py < h - 1 ? ind[p + w]! : 0) - (py > 0 ? ind[p - w]! : 0)) / 2;
      c2[p] = gx * gx - gy * gy;
      s2[p] = 2 * gx * gy;
    }
    const rc = Math.max(2, Math.round(ANCHO_CORRIDA_MM / mmPorPx));
    caja(c2, w, h, rc);
    caja(s2, w, h, rc);
    for (let p = 0; p < N; p += 1)
      if (tipo[p] === PUNTADA.corrida)
        angulo[p] = aLinea(0.5 * Math.atan2(s2[p]!, c2[p]!) + Math.PI / 2);
  }
  /* Relleno: un ángulo por región, ±45° alternando entre vecinas, como el
   * digitalizador cambia la dirección del tatami de un objeto al de junto. */
  const conRelleno = new Uint8Array(nRegiones + 1);
  for (let p = 0; p < N; p += 1) if (tipo[p] === PUNTADA.relleno) conRelleno[region[p]!] = 1;
  const adj: Set<number>[] = Array.from({ length: nRegiones + 1 }, () => new Set<number>());
  for (let p = 0; p < N; p += 1) {
    const r = region[p]!;
    if (!r) continue;
    const px = p % w;
    if (px < w - 1 && region[p + 1] && region[p + 1] !== r) {
      adj[r]!.add(region[p + 1]!);
      adj[region[p + 1]!]!.add(r);
    }
    if (p + w < N && region[p + w] && region[p + w] !== r) {
      adj[r]!.add(region[p + w]!);
      adj[region[p + w]!]!.add(r);
    }
  }
  const anguloRelleno = new Float32Array(nRegiones + 1);
  for (let r = 1; r <= nRegiones; r += 1) {
    if (!conRelleno[r]) continue;
    let ocupado = false;
    for (const v of adj[r]!) if (v < r && conRelleno[v] && anguloRelleno[v]! > 0) ocupado = true;
    anguloRelleno[r] = ocupado ? -Math.PI / 4 : Math.PI / 4;
  }

  /* Relieve y color. */
  const altura = new Float32Array(N);
  const color = new Uint8ClampedArray(N * 4);
  const rgbRegion = hilos.map((x) => deHex(x.hex));
  for (let p = 0; p < N; p += 1) {
    const r = region[p]!;
    if (!r) continue;
    const t = tipo[p]!;
    const dp = d[p]! - 0.5;
    if (t === PUNTADA.satin) {
      const u = Math.min(1, dp / Math.max(cresta[p]! - 0.5, 0.5));
      altura[p] = Math.sqrt(1 - (1 - u) * (1 - u));
    } else if (t === PUNTADA.relleno) {
      angulo[p] = anguloRelleno[r]!;
      const u = Math.min(1, (dp * mmPorPx) / BISEL_MM);
      const s = u * u * (3 - 2 * u);
      altura[p] = ALTURA_RELLENO_ORILLA + (ALTURA_RELLENO - ALTURA_RELLENO_ORILLA) * s;
    } else altura[p] = ALTURA_CORRIDA;
    const c = rgbRegion[r - 1]!;
    color[p * 4] = c.r;
    color[p * 4 + 1] = c.g;
    color[p * 4 + 2] = c.b;
    color[p * 4 + 3] = 255;
  }

  return { ancho: w, alto: h, cmPorPx, color, altura, angulo, tipo, region, hilos };
}
