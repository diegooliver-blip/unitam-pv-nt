/* Motor de bordado HD — núcleo puro (sin DOM, sin canvas).
 *
 * Orden de Diego (2026-11-13): que TODO logotipo se vea como el render Wilcom
 * TrueView del IMSS BIENESTAR (PB534): satín con dirección en los trazos
 * angostos, tatami en hileras en las zonas anchas, relieve 3D, hilos visibles.
 *
 * Entra un arte plano RGBA y sale un RGBA del bordado a la resolución pedida,
 * SIN tela (alfa limpio fuera del logo, salvo la sombra corta del relieve).
 *
 * Etapas:
 *  0. Fondo: es fondo SÓLO lo transparente y lo claro CONECTADO a la orilla
 *     de la imagen (relleno desde el marco). El blanco DENTRO del diseño (letras
 *     NASA, órbita, estrellas) es hilo blanco y se borda como cualquier otro.
 *  1. Paleta de hilos: `opciones.hilos` si viene (los hilos del alta); si no,
 *     se mide del arte. No se inventan colores: cada píxel es su hilo
 *     oscurecido/aclarado por la luz.
 *     Ajuste al catálogo de hilos: quien llama puede pasar los tonos ya
 *     agrupados con `agruparTonos`/`tonosQueImportan` de src/lib/hilos-mapa.ts
 *     (ΔE ≤ DELTA_E_MISMO_HILO = mismo hilo) o, cuando el alta trae colores de
 *     hilo del NT, esos hex tal cual. Este núcleo nunca crea un tono que no
 *     venga del arte o de `opciones.hilos`.
 *  2. Mapa de regiones a la resolución de salida (bilineal → hilo cercano).
 *     Limpieza de franjas antialias: un tono que sólo vive en la orilla pasa a
 *     la región vecina, PERO un componente compacto (estrella) se respeta.
 *  3. Transformada de distancia exacta (Felzenszwalb) a la orilla de región.
 *  4. Satín vs tatami: el ancho se mide ignorando huecos pequeños (estrellas,
 *     puntos) y una zona de baja coherencia de dirección va a tatami: nada de
 *     «gusanos» de satín revuelto. Tatami en hileras casi horizontales (174°,
 *     medido sobre PB534 con tensor de estructura: 173–176° en las bandas de
 *     relleno), penetraciones escalonadas en ladrillo.
 *  5. Relieve: altura que sube desde la orilla, normal por gradiente, luz de
 *     arriba-izquierda; el hilo se OSCURECE en los valles entre puntadas (así el
 *     blanco también muestra sus hilos), sombra suave abajo-derecha.
 */

export type ImagenRGBA = { width: number; height: number; data: Uint8ClampedArray<ArrayBuffer> };

export type OpcionesBordadoHD = {
  /** Lado mayor de la salida en px (se recorta a 2048). */
  ladoMayor?: number;
  /** Ancho real del logotipo en mm (escala de puntadas). Omisión 90 mm. */
  anchoMm?: number;
  /** Paleta de hilos en hex (#rrggbb). Si falta, se mide del arte. */
  hilos?: string[];
  /** Máximo de hilos al medir la paleta. */
  maxHilos?: number;
  /** Ancho máximo del satín en mm (trazos más anchos van en tatami). */
  satinMaxMm?: number;
  /** Proyectar sombra sobre la tela (dentro del alfa). Omisión true. */
  sombra?: boolean;
  /** «auto» (omisión): si el arte trae alfa, sólo lo transparente; si es opaco
   * (JPEG sobre blanco), además lo claro conectado a la orilla. «alfa»: sólo transparente. */
  fondo?: "auto" | "alfa";
  /** Ángulo de las hileras del tatami en grados (eje x, y hacia abajo). Omisión 174. */
  anguloTatami?: number;
  /** Lado mayor con el que el logo se VE en pantalla (px de dispositivo). Si
   * es mucho menor que `ladoMayor` (logo de 40–120 px pintado desde una capa
   * de 512), el hilo, el relieve y la sombra se engruesan a esa escala para
   * que se sigan leyendo como bordado (lo que hacía BordadoRealista con su
   * hilo de vista de 3.5 mm). Omisión: `ladoMayor`. */
  ladoPantalla?: number;
};

export type DiagnosticoBordadoHD = {
  hilos: string[];
  /** 0 fuera, 1 satín, 2 tatami — a la resolución de salida. */
  tipo: Uint8Array;
  /** Ángulo de la puntada (rad) por píxel. */
  angulo: Float32Array;
  /** Coherencia de la dirección (0–1) por píxel. */
  coherencia: Float32Array;
  pxPorMm: number;
  /** Desplazamiento máximo de la sombra en px (alcance del alfa fuera). */
  alcanceSombraPx: number;
  /** Distancia a la orilla ignorando huecos chicos (px). */
  anchoGrueso: Float32Array;
  /** Hilo por píxel (índice en `hilos` + 1; 0 fuera) a la resolución de salida. */
  region: Uint8Array;
  /** Píxeles del arte original tomados como fondo. */
  pxFondo: number;
};

const INF = 1e20;

/* ---------- 0. Fondo ---------- */

/** Copia del arte con alfa 0 en lo transparente y en lo claro conectado al marco. */
export function quitarFondoConectado(arte: ImagenRGBA): { arte: ImagenRGBA; pxFondo: number } {
  const { width: w, height: h } = arte;
  const n = w * h;
  // Arte que YA trae alfa (recortado): no se quita nada. El blanco que toca la
  // orilla de un arte recortado al ras es diseño, no tela.
  let transparentes = 0;
  for (let p = 0; p < n; p++) if (arte.data[p * 4 + 3]! < 128) transparentes++;
  if (transparentes > 0) return { arte, pxFondo: transparentes };
  const d = new Uint8ClampedArray(arte.data);
  const claro = (p: number) => {
    const i = p * 4;
    const r = d[i]!,
      g = d[i + 1]!,
      b = d[i + 2]!;
    const mn = Math.min(r, g, b),
      mx = Math.max(r, g, b);
    return d[i + 3]! >= 128 && mn > 205 && mx - mn < 40;
  };
  const visto = new Uint8Array(n);
  const pila = new Int32Array(n);
  let tope = 0;
  const sembrar = (p: number) => {
    if (!visto[p] && claro(p)) {
      visto[p] = 1;
      pila[tope++] = p;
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
  while (tope) {
    const p = pila[--tope]!;
    const x = p % w;
    if (x > 0) sembrar(p - 1);
    if (x < w - 1) sembrar(p + 1);
    if (p >= w) sembrar(p - w);
    if (p < n - w) sembrar(p + w);
  }
  let pxFondo = 0;
  for (let p = 0; p < n; p++) {
    if (visto[p]) d[p * 4 + 3] = 0;
    if (d[p * 4 + 3]! < 128) pxFondo++;
  }
  return { arte: { width: w, height: h, data: d }, pxFondo };
}

/* ---------- 1. Paleta ---------- */

function hexARgb(h: string): [number, number, number] {
  const s = h.replace("#", "");
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
function rgbAHex(c: number[]) {
  return "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}

/** Paleta por histograma 4 bits/canal + fusión de tonos cercanos (determinista). */
export function medirPaleta(img: ImagenRGBA, maxHilos = 8): string[] {
  const { data } = img;
  const cubos = new Map<number, { n: number; r: number; g: number; b: number }>();
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 128) continue;
    const r = data[i]!,
      g = data[i + 1]!,
      b = data[i + 2]!;
    const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const c = cubos.get(k);
    if (c) {
      c.n++;
      c.r += r;
      c.g += g;
      c.b += b;
    } else cubos.set(k, { n: 1, r, g, b });
    total++;
  }
  const lista = [...cubos.values()].map((c) => ({
    n: c.n,
    rgb: [c.r / c.n, c.g / c.n, c.b / c.n],
  }));
  lista.sort((a, b) => b.n - a.n || a.rgb[0]! - b.rgb[0]!);
  const grupos: { n: number; rgb: number[] }[] = [];
  for (const c of lista) {
    let mejor = -1,
      md = 48 * 48;
    for (let j = 0; j < grupos.length; j++) {
      const g = grupos[j]!.rgb;
      const d = (g[0]! - c.rgb[0]!) ** 2 + (g[1]! - c.rgb[1]!) ** 2 + (g[2]! - c.rgb[2]!) ** 2;
      if (d < md) {
        md = d;
        mejor = j;
      }
    }
    const g = grupos[mejor];
    if (g) {
      const n = g.n + c.n;
      g.rgb = g.rgb.map((v, q) => (v * g.n + c.rgb[q]! * c.n) / n);
      g.n = n;
    } else grupos.push({ n: c.n, rgb: c.rgb });
  }
  return grupos
    .filter((g) => g.n >= total * 0.003)
    .sort((a, b) => b.n - a.n)
    .slice(0, maxHilos)
    .map((g) => rgbAHex(g.rgb));
}

/** Distancia RGB de `c` al segmento a→b (la mezcla antialias/JPEG de dos tonos). */
function distASegmento(c: number[], a: number[], b: number[]): number {
  const ab = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
  const l2 = ab[0]! ** 2 + ab[1]! ** 2 + ab[2]! ** 2;
  const t =
    l2 < 1
      ? 0
      : Math.min(
          1,
          Math.max(
            0,
            ((c[0]! - a[0]!) * ab[0]! + (c[1]! - a[1]!) * ab[1]! + (c[2]! - a[2]!) * ab[2]!) / l2,
          ),
        );
  return Math.hypot(
    c[0]! - a[0]! - t * ab[0]!,
    c[1]! - a[1]! - t * ab[1]!,
    c[2]! - a[2]! - t * ab[2]!,
  );
}

/** Un color del arte que no está en la paleta que llegó (caso real 2026-11-16:
 * las gotas AZULES de un rociador salían rojas porque el mapa de hilos sólo
 * traía rojo, negro y blanco). Un tono medido del arte que no es ningún hilo
 * ni la mezcla de dos (ni de un hilo con el blanco del papel) es un hilo más,
 * con el color del ARTE: nunca se cambia por el hilo más cercano de otro tono. */
export const MEZCLA_MAX_RGB = 36;
export function completarHilos(arte: ImagenRGBA, hilos: string[]): string[] {
  const extremos = [...hilos.map(hexARgb), [255, 255, 255] as [number, number, number]];
  const salida = [...hilos];
  for (const hex of medirPaleta(arte, 12)) {
    const c = hexARgb(hex);
    let lejos = true;
    for (let i = 0; i < extremos.length && lejos; i++)
      for (let j = i; j < extremos.length && lejos; j++)
        if (distASegmento(c, extremos[i]!, extremos[j]!) <= MEZCLA_MAX_RGB) lejos = false;
    if (!lejos) continue;
    salida.push(hex);
    extremos.push(c);
  }
  return salida;
}

/* ---------- 3. Transformada de distancia (Felzenszwalb–Huttenlocher) ---------- */

function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let vk = v[k]!;
    let s = (f[q]! + q * q - (f[vk]! + vk * vk)) / (2 * q - 2 * vk);
    while (s <= z[k]!) {
      k--;
      vk = v[k]!;
      s = (f[q]! + q * q - (f[vk]! + vk * vk)) / (2 * q - 2 * vk);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1]! < q) k++;
    const vk = v[k]!;
    d[q] = (q - vk) ** 2 + f[vk]!;
  }
}

/** Distancia euclídea a la semilla más cercana (semilla = 1). */
function transformadaDistancia(semilla: Uint8Array, w: number, h: number): Float32Array {
  const n = Math.max(w, h);
  const f = new Float64Array(n),
    d = new Float64Array(n),
    z = new Float64Array(n + 1);
  const v = new Int32Array(n);
  const g = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = semilla[i] ? 0 : INF;
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x]!;
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y]!;
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x]!;
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) out[y * w + x] = Math.sqrt(d[x]!);
  }
  return out;
}

/* Máximo deslizante 1D restringido a tramos de la misma región (deque). */
function maxDeslizante(
  src: Float32Array,
  lab: Uint8Array,
  w: number,
  h: number,
  r: number,
  vertical: boolean,
) {
  const out = new Float32Array(src.length);
  const largo = vertical ? h : w,
    lineas = vertical ? w : h;
  const dq = new Int32Array(largo);
  for (let l = 0; l < lineas; l++) {
    const idx = (p: number) => (vertical ? p * w + l : l * w + p);
    let ini = 0;
    while (ini < largo) {
      const et = lab[idx(ini)];
      let fin = ini;
      while (fin < largo && lab[idx(fin)] === et) fin++;
      let cab = 0,
        col = 0,
        siguiente = ini;
      for (let p = ini; p < fin; p++) {
        const tope = Math.min(fin - 1, p + r);
        while (siguiente <= tope) {
          const val = src[idx(siguiente)]!;
          while (col > cab && src[idx(dq[col - 1]!)]! <= val) col--;
          dq[col++] = siguiente++;
        }
        while (dq[cab]! < p - r) cab++;
        out[idx(p)] = src[idx(dq[cab]!)]!;
      }
      ini = fin;
    }
  }
  return out;
}

function desenfoqueCaja(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length),
    out = new Float32Array(src.length);
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    let s = 0;
    const o = y * w;
    for (let x = -r; x <= r; x++) s += src[o + Math.min(w - 1, Math.max(0, x))]!;
    for (let x = 0; x < w; x++) {
      tmp[o + x] = s * k;
      s += src[o + Math.min(w - 1, x + r + 1)]! - src[o + Math.max(0, x - r)]!;
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]!;
    for (let y = 0; y < h; y++) {
      out[y * w + x] = s * k;
      s += tmp[Math.min(h - 1, y + r + 1) * w + x]! - tmp[Math.max(0, y - r) * w + x]!;
    }
  }
  return out;
}

/** Componentes 4-conexos de igual etiqueta (incluye la etiqueta 0). */
function componentes(lab: Uint8Array, w: number, h: number): { id: Int32Array; area: number[] } {
  const n = w * h;
  const id = new Int32Array(n).fill(-1);
  const area: number[] = [];
  const pila = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (id[s] !== -1) continue;
    const c = area.length,
      l = lab[s];
    let tope = 0,
      a = 0;
    id[s] = c;
    pila[tope++] = s;
    while (tope) {
      const p = pila[--tope]!;
      a++;
      const x = p % w;
      if (x > 0 && id[p - 1] === -1 && lab[p - 1] === l) {
        id[p - 1] = c;
        pila[tope++] = p - 1;
      }
      if (x < w - 1 && id[p + 1] === -1 && lab[p + 1] === l) {
        id[p + 1] = c;
        pila[tope++] = p + 1;
      }
      if (p >= w && id[p - w] === -1 && lab[p - w] === l) {
        id[p - w] = c;
        pila[tope++] = p - w;
      }
      if (p < n - w && id[p + w] === -1 && lab[p + w] === l) {
        id[p + w] = c;
        pila[tope++] = p + w;
      }
    }
    area.push(a);
  }
  return { id, area };
}

/* Ruido determinista. */
function hash2(a: number, b: number) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/* ---------- Render ---------- */

/** Ganancia de luz por omisión del hilo de color (2026-11-13: «se ve muy oscuro»). */
const BRILLO_HILO = 1.45;
/** Luminancia media del hilo ÷ la del arte que se busca (≥ 0.97). */
const BRILLO_META = 1.02;
/** Tope de luz del hilo de color; arriba de 1 es lustre hacia blanco. */
const BRILLO_TOPE = 1.6;
/** Cuánto aclara hacia blanco cada unidad de luz arriba de 1 (cresta). */
const LUSTRE_CRESTA = 0.55;

export function renderBordadoHDNucleo(
  arteEntrada: ImagenRGBA,
  op: OpcionesBordadoHD = {},
): { imagen: ImagenRGBA; diag: DiagnosticoBordadoHD } {
  const { arte, pxFondo } =
    op.fondo === "alfa" ? { arte: arteEntrada, pxFondo: 0 } : quitarFondoConectado(arteEntrada);
  const lado = Math.min(2048, Math.max(64, Math.round(op.ladoMayor ?? 1024)));
  const esc = lado / Math.max(arte.width, arte.height);
  const W = Math.max(1, Math.round(arte.width * esc)),
    H = Math.max(1, Math.round(arte.height * esc));
  const N = W * H;
  const pxPorMm = W / (op.anchoMm ?? 90);
  const hilos = (
    op.hilos && op.hilos.length
      ? completarHilos(arte, op.hilos)
      : medirPaleta(arte, op.maxHilos ?? 8)
  ).slice(0, 254);
  const pal = hilos.map(hexARgb);

  // 2. Regiones (bilineal del arte → hilo más cercano). 0 = fuera.
  const lab = new Uint8Array(N);
  const alfaSuave = new Float32Array(N);
  const sd = arte.data,
    sw = arte.width,
    sh = arte.height;
  for (let y = 0; y < H; y++) {
    const fy = Math.min(sh - 1, Math.max(0, (y + 0.5) / esc - 0.5));
    const y0 = Math.floor(fy),
      y1 = Math.min(sh - 1, y0 + 1),
      ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.min(sw - 1, Math.max(0, (x + 0.5) / esc - 0.5));
      const x0 = Math.floor(fx),
        x1 = Math.min(sw - 1, x0 + 1),
        tx = fx - x0;
      const i00 = (y0 * sw + x0) * 4,
        i01 = (y0 * sw + x1) * 4,
        i10 = (y1 * sw + x0) * 4,
        i11 = (y1 * sw + x1) * 4;
      const w00 = (1 - tx) * (1 - ty) * sd[i00 + 3]!,
        w01 = tx * (1 - ty) * sd[i01 + 3]!;
      const w10 = (1 - tx) * ty * sd[i10 + 3]!,
        w11 = tx * ty * sd[i11 + 3]!;
      const ws = w00 + w01 + w10 + w11;
      const a = ws / 255;
      const p = y * W + x;
      alfaSuave[p] = a;
      if (a < 0.5 || pal.length === 0) continue;
      const r = (sd[i00]! * w00 + sd[i01]! * w01 + sd[i10]! * w10 + sd[i11]! * w11) / ws;
      const g =
        (sd[i00 + 1]! * w00 + sd[i01 + 1]! * w01 + sd[i10 + 1]! * w10 + sd[i11 + 1]! * w11) / ws;
      const b =
        (sd[i00 + 2]! * w00 + sd[i01 + 2]! * w01 + sd[i10 + 2]! * w10 + sd[i11 + 2]! * w11) / ws;
      let mejor = 0,
        md = Infinity;
      // Junto a la tela (alfa < 1 tras quitar el fondo) el píxel es hilo
      // mezclado con blanco por el antialias/JPEG: se compara también contra
      // el hilo aclarado (t ≤ 0.6) para que una línea fina roja no salga gris.
      const mezcla = a < 0.999;
      for (let k = 0; k < pal.length; k++) {
        const c = pal[k]!;
        let d = 2 * (c[0] - r) ** 2 + 4 * (c[1] - g) ** 2 + 3 * (c[2] - b) ** 2;
        if (mezcla) {
          const e0 = 255 - c[0],
            e1 = 255 - c[1],
            e2 = 255 - c[2];
          const den = 2 * e0 * e0 + 4 * e1 * e1 + 3 * e2 * e2;
          if (den > 1) {
            const t = Math.min(
              0.6,
              Math.max(0, (2 * e0 * (r - c[0]) + 4 * e1 * (g - c[1]) + 3 * e2 * (b - c[2])) / den),
            );
            const dt2 =
              2 * (c[0] + t * e0 - r) ** 2 +
              4 * (c[1] + t * e1 - g) ** 2 +
              3 * (c[2] + t * e2 - b) ** 2;
            if (dt2 < d) d = dt2;
          }
        }
        if (d < md) {
          md = d;
          mejor = k;
        }
      }
      lab[p] = mejor + 1;
    }
  }
  // Limpieza: píxel solitario (≤1 vecino igual) toma la región vecina.
  for (let pasada = 0; pasada < 2; pasada++) {
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const p = y * W + x,
          l = lab[p];
        if (!l) continue;
        const vs = [lab[p - 1]!, lab[p + 1]!, lab[p - W]!, lab[p + W]!];
        let iguales = 0;
        for (const v of vs) if (v === l) iguales++;
        if (iguales <= 1) {
          const otro = vs.find((v) => v && v !== l);
          if (otro) lab[p] = otro;
        }
      }
  }

  // 2b. Franjas: un tono que sólo vive en la orilla antialias no es hilo y sus
  // píxeles pasan a la región vecina — salvo componentes compactos
  // (estrellas, puntos): ésos son diseño aunque sean pequeños.
  {
    const orilla0 = new Uint8Array(N);
    for (let p = 0; p < N; p++) {
      const l = lab[p];
      if (!l) {
        orilla0[p] = 1;
        continue;
      }
      const x = p % W;
      if (
        (x > 0 && lab[p - 1] !== l) ||
        (x < W - 1 && lab[p + 1] !== l) ||
        (p >= W && lab[p - W] !== l) ||
        (p < N - W && lab[p + W] !== l)
      )
        orilla0[p] = 1;
    }
    const d0 = transformadaDistancia(orilla0, W, H);
    const umbral = 1.2 * esc + 1;
    const tot = new Float64Array(pal.length + 1),
      dentro = new Float64Array(pal.length + 1);
    for (let p = 0; p < N; p++) {
      const l = lab[p]!;
      if (l) {
        tot[l]!++;
        if (d0[p]! > umbral) dentro[l]!++;
      }
    }
    const franja = new Uint8Array(pal.length + 1);
    for (let k = 1; k <= pal.length; k++)
      if (tot[k]! > 0 && dentro[k]! / tot[k]! < 0.2) franja[k] = 1;
    // compacidad por componente: perímetro² / área (círculo ≈ 16, franja ≫ 60)
    const { id, area } = componentes(lab, W, H);
    const perim = new Float64Array(area.length);
    for (let p = 0; p < N; p++) if (lab[p] && orilla0[p]) perim[id[p]!]!++;
    // Un tono intermedio entre sus vecinos (halo JPEG alrededor de una
    // estrella) no se respeta; uno extremo (la estrella misma) sí.
    const lumPal = pal.map((c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]);
    const minV = new Float64Array(area.length).fill(1e9),
      maxV = new Float64Array(area.length).fill(-1e9),
      minDc = new Float64Array(area.length).fill(1e9);
    for (let p = 0; p < N; p++) {
      if (!lab[p] || !orilla0[p]) continue;
      const x = p % W,
        c = id[p]!;
      for (let j = 0; j < 4; j++) {
        const q =
          j === 0
            ? x > 0
              ? p - 1
              : -1
            : j === 1
              ? x < W - 1
                ? p + 1
                : -1
              : j === 2
                ? p - W
                : p + W;
        if (q < 0 || q >= N || !lab[q] || lab[q] === lab[p]) continue;
        const v = lumPal[lab[q]! - 1]!;
        const ca = pal[lab[p]! - 1]!,
          cb = pal[lab[q]! - 1]!;
        const dc = Math.hypot(ca[0] - cb[0], ca[1] - cb[1], ca[2] - cb[2]);
        if (dc < minDc[c]!) minDc[c] = dc;
        if (v < minV[c]!) minV[c] = v;
        if (v > maxV[c]!) maxV[c] = v;
      }
    }
    const respetar = new Uint8Array(area.length);
    for (let p = 0; p < N; p++) {
      const c = id[p]!;
      if (!lab[p] || respetar[c] === 2) continue;
      respetar[c] = 2;
      const v = lumPal[lab[p]! - 1]!;
      // halo JPEG: tono intermedio entre vecinos, o casi igual a un vecino
      // (anillo azul oscuro alrededor de una estrella sobre azul)
      const intermedio = (minV[c]! < v - 12 && maxV[c]! > v + 12) || minDc[c]! < 70;
      if (!intermedio && (perim[c]! * perim[c]!) / area[c]! < 40 && area[c]! >= 6) respetar[c] = 3;
    }
    for (let c = 0; c < area.length; c++) respetar[c] = respetar[c] === 3 ? 1 : 0;
    const esFranja = (p: number) => franja[lab[p]!] === 1 && !respetar[id[p]!];
    for (let it = 0; it < 64; it++) {
      let cambios = 0,
        quedan = 0;
      const prev = lab.slice();
      for (let p = 0; p < N; p++) {
        if (!esFranja(p) || prev[p] !== lab[p]) continue;
        const x = p % W;
        const vs = [
          x > 0 ? p - 1 : -1,
          x < W - 1 ? p + 1 : -1,
          p >= W ? p - W : -1,
          p < N - W ? p + W : -1,
        ];
        let v = 0;
        for (const q of vs)
          if (q >= 0 && prev[q] && !franja[prev[q]!]) {
            v = prev[q]!;
            break;
          }
        if (v) {
          lab[p] = v;
          cambios++;
        } else quedan++;
      }
      if (!quedan || !cambios) break;
    }
  }

  // 2c. Gotitas sueltas: islas de hilo de < 3 px rodeadas de tela se quitan.
  {
    const { id, area } = componentes(lab, W, H);
    const minIsla = Math.max(3, Math.round(0.08 * esc * esc));
    for (let p = 0; p < N; p++)
      if (lab[p] && area[id[p]!]! < minIsla) {
        const x = p % W;
        let vecino = 0;
        for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W])
          if (q >= 0 && q < N && lab[q] && id[q] !== id[p]) vecino = lab[q]!;
        lab[p] = vecino;
      }
  }

  // 2d. Manchas de papel (caso real 2026-11-16): blanco opaco que el recorte
  // dejó en el rincón de una letra (S, A). Una isla CLARA chica (< ~20 mm²)
  // metida en el rincón de otro hilo y con boca a la tela (la rendija por
  // donde el recorte no entró) es papel, no diseño: vuelve a ser tela. El blanco ENCERRADO por el diseño
  // (relleno del escudo, rociador) no toca la tela y no se toca; un elemento
  // blanco suelto sobre la tela (no pegado a otro hilo) tampoco.
  {
    const claroHilo = pal.map((c) => Math.min(c[0], c[1], c[2]) > 200);
    if (claroHilo.some(Boolean)) {
      const { id, area } = componentes(lab, W, H);
      const maxMancha = Math.PI * (2.5 * pxPorMm) ** 2;
      const nTela = new Float64Array(area.length),
        nOtro = new Float64Array(area.length),
        nOrilla = new Float64Array(area.length);
      for (let p = 0; p < N; p++) {
        const l = lab[p]!;
        if (!l || !claroHilo[l - 1] || area[id[p]!]! >= maxMancha) continue;
        const x = p % W;
        let tela = false,
          otro = false;
        for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
          if (q < 0 || q >= N || !lab[q]) tela = true;
          else if (lab[q] !== l) otro = true;
        }
        if (tela || otro) nOrilla[id[p]!]!++;
        if (tela) nTela[id[p]!]!++;
        if (otro) nOtro[id[p]!]!++;
      }
      for (let p = 0; p < N; p++) {
        const c = id[p]!;
        if (lab[p] && nOtro[c]! > 0 && nTela[c]! >= Math.max(2, 0.04 * nOrilla[c]!)) lab[p] = 0;
      }
    }
  }

  // 3. Distancia a la orilla de región (incluye la orilla con la tela).
  const orilla = new Uint8Array(N);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x,
        l = lab[p];
      if (!l) {
        orilla[p] = 1;
        continue;
      }
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) {
        orilla[p] = 1;
        continue;
      }
      if (lab[p - 1] !== l || lab[p + 1] !== l || lab[p - W] !== l || lab[p + W] !== l)
        orilla[p] = 1;
    }
  const dt = transformadaDistancia(orilla, W, H);
  for (let p = 0; p < N; p++) if (lab[p]) dt[p]! += 0.5;

  const satinMaxPx = ((op.satinMaxMm ?? 8) / 2) * pxPorMm;

  // 4a. Ancho «grueso»: huecos pequeños (estrellas, puntos, letras chicas)
  // no angostan la región que los rodea.
  const { id: cid, area: carea } = componentes(lab, W, H);
  const huecoChico = Math.PI * (satinMaxPx * 1.2) ** 2;
  const orillaG = new Uint8Array(N);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x,
        l = lab[p];
      if (!l) {
        orillaG[p] = 1;
        continue;
      }
      if (carea[cid[p]!]! < huecoChico) continue; // el hueco chico no es orilla de nadie
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) {
        orillaG[p] = 1;
        continue;
      }
      for (let j = 0; j < 4; j++) {
        const q = j === 0 ? p - 1 : j === 1 ? p + 1 : j === 2 ? p - W : p + W;
        if (lab[q] !== l && (lab[q] === 0 || carea[cid[q]!]! >= huecoChico)) {
          orillaG[p] = 1;
          break;
        }
      }
    }
  const dtG = transformadaDistancia(orillaG, W, H);

  const r = Math.max(2, Math.ceil(satinMaxPx * 1.15));
  const medioAncho = maxDeslizante(maxDeslizante(dt, lab, W, H, r, false), lab, W, H, r, true);
  // Tatami: cerca (dentro de su región) de un núcleo más ancho que el satín.
  const esTatami = new Uint8Array(N);
  for (let k = 1; k <= pal.length; k++) {
    const sem = new Uint8Array(N);
    let hay = false;
    for (let p = 0; p < N; p++)
      if (lab[p] === k && dtG[p]! > satinMaxPx && carea[cid[p]!]! >= huecoChico) {
        sem[p] = 1;
        hay = true;
      }
    if (!hay) continue;
    const dk = transformadaDistancia(sem, W, H);
    for (let p = 0; p < N; p++) if (lab[p] === k && dk[p]! <= satinMaxPx * 1.6 + 1) esTatami[p] = 1;
  }

  // Dirección cruzando el trazo: gradiente de dt, promediado en ángulo doble.
  // Campo de dirección: en regiones grandes se usa el ancho «grueso» (las
  // estrellas no tuercen el satín que las rodea); en las chicas, el propio.
  const campo = new Float32Array(N);
  for (let p = 0; p < N; p++)
    campo[p] =
      lab[p] && carea[cid[p]!]! < huecoChico ? dt[p]! : Math.min(dtG[p]!, dt[p]! + 3 * satinMaxPx);
  const c2 = new Float32Array(N),
    s2 = new Float32Array(N);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const p = y * W + x;
      if (!lab[p]) continue;
      const gx = campo[p + 1]! - campo[p - 1]!,
        gy = campo[p + W]! - campo[p - W]!;
      const m = gx * gx + gy * gy;
      if (m < 1e-6) continue;
      c2[p] = (gx * gx - gy * gy) / m;
      s2[p] = (2 * gx * gy) / m;
    }
  const rb = Math.max(2, Math.round(0.6 * pxPorMm));
  const c2b = desenfoqueCaja(desenfoqueCaja(c2, W, H, rb), W, H, rb);
  const s2b = desenfoqueCaja(desenfoqueCaja(s2, W, H, rb), W, H, rb);
  const coherencia = new Float32Array(N);
  for (let p = 0; p < N; p++) {
    if (!lab[p]) continue;
    coherencia[p] = Math.min(1, Math.sqrt(c2b[p]! * c2b[p]! + s2b[p]! * s2b[p]!));
    // Satín revuelto («gusano»): zona no tan angosta con dirección incoherente → tatami.
    if (!esTatami[p] && coherencia[p]! < 0.7 && medioAncho[p]! > 0.3 * satinMaxPx) esTatami[p] = 1;
  }

  // 4b. Huecos chicos ENCERRADOS (interior de la A, entre letra y swoosh):
  // tatami a la dirección de la región vecina (el tatami del logo, 174°), no
  // satín revuelto. Los puntos/estrellas diminutos (< ~1 mm) siguen en satín.
  const nComp = carea.length;
  const tocaTela = new Uint8Array(nComp);
  const nSat = new Float64Array(nComp),
    nTat = new Float64Array(nComp);
  for (let p = 0; p < N; p++) {
    if (!lab[p]) continue;
    const c = cid[p]!;
    if (esTatami[p]) nTat[c]!++;
    else nSat[c]!++;
    const x = p % W;
    if (
      x === 0 ||
      x === W - 1 ||
      p < W ||
      p >= N - W ||
      !lab[p - 1] ||
      !lab[p + 1] ||
      !lab[p - W] ||
      !lab[p + W]
    )
      tocaTela[c] = 1;
  }
  const huecoMin = Math.PI * pxPorMm * pxPorMm;
  // 4c. Satín ancho que ya tiene parte en tatami (el swoosh): una sola
  // puntada por componente — si domina el satín, todo va en satín PARTIDO
  // (penetraciones escalonadas), sin costura satín/tatami.
  // Hilo cuyo cuerpo grande va en tatami (el fondo azul): sus huecos chicos
  // encerrados también; los pedazos de un hilo de satín (swoosh cortado por
  // las letras) siguen en satín.
  const tatHilo = new Float64Array(pal.length + 1),
    satHilo = new Float64Array(pal.length + 1),
    labComp = new Uint8Array(nComp);
  for (let p = 0; p < N; p++) if (lab[p]) labComp[cid[p]!] = lab[p]!;
  for (let c = 0; c < nComp; c++)
    if (carea[c]! >= huecoChico) {
      tatHilo[labComp[c]!]! += nTat[c]!;
      satHilo[labComp[c]!]! += nSat[c]!;
    }
  const modo = new Uint8Array(nComp); // 0 normal, 1 todo tatami, 2 todo satín partido
  for (let c = 0; c < nComp; c++) {
    if (nSat[c]! + nTat[c]! === 0) continue;
    const l = labComp[c]!;
    if (
      !tocaTela[c] &&
      carea[c]! < huecoChico &&
      carea[c]! >= huecoMin &&
      tatHilo[l]! > satHilo[l]!
    )
      modo[c] = 1;
    else if (nTat[c]! > 0 && nSat[c]! >= 0.4 * (nSat[c]! + nTat[c]!)) modo[c] = 2;
  }
  for (let p = 0; p < N; p++) {
    if (!lab[p]) continue;
    const m = modo[cid[p]!]!;
    if (m === 1) esTatami[p] = 1;
    else if (m === 2) esTatami[p] = 0;
  }
  // Dirección del satín ancho: promedio amplio SÓLO sobre satín (el tatami
  // no tuerce), así el swoosh no hace chevrones en su eje.
  const rAncho = Math.max(rb + 1, Math.round(satinMaxPx * 0.9));
  const c2s = new Float32Array(N),
    s2s = new Float32Array(N);
  for (let p = 0; p < N; p++)
    if (lab[p] && !esTatami[p]) {
      c2s[p] = c2[p]!;
      s2s[p] = s2[p]!;
    }
  const c2a = desenfoqueCaja(desenfoqueCaja(c2s, W, H, rAncho), W, H, rAncho);
  const s2a = desenfoqueCaja(desenfoqueCaja(s2s, W, H, rAncho), W, H, rAncho);
  const satinAncho = (p: number) =>
    Math.min(1, Math.max(0, (medioAncho[p]! - 0.3 * satinMaxPx) / (0.3 * satinMaxPx)));

  // Relieve: altura por región, sube en ~0.6 mm desde la orilla.
  // Salida chica (logo de 70–200 px en pantalla): puntada y relieve más
  // marcados para que se noten, sin ensuciar (fChico 0 a ≥500 px, 1 a ≤150 px).
  // A TAMAÑO DE PRENDA (2026-11-16): la capa de 512 px se ve a 40–120 px; el
  // navegador promedia ~8 px de capa en uno de pantalla y la puntada de 2 px se
  // borra (se veía plano). `ev` = px de capa por px de pantalla: el relieve, la
  // sombra y el hilo se engruesan a esa escala (como el hilo de vista de
  // BordadoRealista), así se leen a 60 px sin cambiar nada a 1:1.
  const ladoVista = Math.max(16, Math.min(lado, op.ladoPantalla ?? lado));
  const ev = lado / ladoVista;
  const fChico = Math.min(1, Math.max(0, (500 - ladoVista) / 350));
  const subida0 = Math.max(1.5, 0.6 * pxPorMm);
  const subida = Math.max(subida0, ev > 1.5 ? Math.max(2 * ev, 1.0 * pxPorMm) : 0);
  // RELIEVE 3D A TAMAÑO DE PRENDA (2026-11-16, «como el 3D» de PB534): con la
  // subida ancha la pendiente por px de capa se aplanaba y el bisel no se
  // iluminaba. La pendiente se mide por px de PANTALLA (`gBisel`), como el
  // relieve en mm de BordadoRealista, y la orilla se hunde en la tela con
  // oclusión a esa escala (`HUNDE_ORILLA`, su 0.55 → 1 en ~0.9 mm).
  const gBisel = ev > 1.5 ? subida / subida0 : 1;
  const altura = new Float32Array(N);
  for (let p = 0; p < N; p++) {
    if (!lab[p]) continue;
    // un trazo fino (línea punteada) alcanza su altura: no se apaga a gris
    const sub = Math.max(1, Math.min(subida, medioAncho[p]! * 0.9));
    const t = Math.min(1, dt[p]! / sub);
    altura[p] = Math.sqrt(t * (2 - t));
  }

  // Sombra proyectada sobre la tela.
  const conSombra = op.sombra !== false;
  const evS = ev > 1.5 ? ev : 0;
  const dsx = Math.max(1, Math.round(0.35 * pxPorMm), Math.round(0.8 * evS)),
    dsy = Math.max(1, Math.round(0.5 * pxPorMm), Math.round(1.1 * evS));
  const rs = Math.max(1, Math.round(0.4 * pxPorMm), Math.round(0.7 * evS));
  let sombra: Float32Array | null = null;
  if (conSombra) {
    const m = new Float32Array(N);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const sx = x - dsx,
          sy = y - dsy;
        if (sx >= 0 && sy >= 0 && sx < W && sy < H && lab[sy * W + sx]) m[y * W + x] = 1;
      }
    sombra = desenfoqueCaja(desenfoqueCaja(m, W, H, rs), W, H, rs);
  }

  // Escala de puntada.
  // hilo de vista: al menos ~2 px de pantalla por hilo (con menos, el
  // navegador lo promedia y se ve plano)
  const pasoSatin = Math.max(3, 0.38 * pxPorMm, 2.2 * evS);
  const pasoFila = Math.max(3, 0.42 * pxPorMm, 2.4 * evS);
  const largoTat = Math.max(8, 2.6 * pxPorMm, 8 * evS);
  const thTat = ((op.anguloTatami ?? 174) * Math.PI) / 180;
  const L = [-0.55, -0.62, 0.56] as const; // luz arriba-izquierda
  const Ln = Math.hypot(L[0], L[1], L[2]);
  const lx = L[0] / Ln,
    ly = L[1] / Ln,
    lz = L[2] / Ln;
  const hxv = lx,
    hyv = ly,
    hzv = lz + 1,
    hn = Math.hypot(hxv, hyv, hzv);

  const out = new Uint8ClampedArray(N * 4);
  const tipo = new Uint8Array(N);
  const angulo = new Float32Array(N);
  const bordeVista = ev > 1.5 ? new Float32Array(N) : null;
  const kRaw = new Float32Array(N),
    espec = new Float32Array(N),
    fino = new Uint8Array(N);
  const alcanceSombraPx = conSombra ? Math.hypot(dsx, dsy) + 2 * rs + 2 : 1;

  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x,
        l = lab[p]!,
        o = p * 4;
      if (!l) {
        const sm = sombra ? sombra[p]! : 0;
        if (sm > 0.002) {
          out[o] = 0;
          out[o + 1] = 0;
          out[o + 2] = 0;
          out[o + 3] = Math.round(255 * (0.26 + 0.16 * fChico) * sm);
        }
        continue;
      }
      const satin = !esTatami[p];
      // tatami: misma inclinación en todo el logo, desfase leve por región
      const wA = satin ? satinAncho(p) : 0;
      const th = satin
        ? 0.5 * Math.atan2(s2b[p]! * (1 - wA) + s2a[p]! * wA, c2b[p]! * (1 - wA) + c2a[p]! * wA)
        : thTat + (l % 2 ? 0 : 0.05);
      tipo[p] = satin ? 1 : 2;
      angulo[p] = th;
      const ct = Math.cos(th),
        st = Math.sin(th);
      const qx = -st,
        qy = ct;
      const bri = satin
        ? 0.8 + 0.25 * Math.sqrt(Math.min(1, dt[p]! / Math.max(1, medioAncho[p]!)))
        : 1;
      const hx = (x > 0 && x < W - 1 ? altura[p + 1]! - altura[p - 1]! : 0) * 0.8 * gBisel;
      const hy = (y > 0 && y < H - 1 ? altura[p + W]! - altura[p - W]! : 0) * 0.8 * gBisel;
      const borde = 0.55 + 0.45 * altura[p]!;
      let fase0 = 0;
      if (satin) {
        const G = pasoSatin * 3,
          sg = 1 / (2 * (G * 0.55) ** 2);
        const cx0 = Math.floor(x / G),
          cy0 = Math.floor(y / G);
        let re = 0,
          im = 0;
        for (let j = -1; j <= 2; j++)
          for (let i = -1; i <= 2; i++) {
            const cx = (cx0 + i) * G,
              cy = (cy0 + j) * G;
            const ddx = x - cx,
              ddy = y - cy;
            const g = Math.exp(-(ddx * ddx + ddy * ddy) * sg);
            const ph = (2 * Math.PI * (ddx * qx + ddy * qy)) / pasoSatin;
            re += g * Math.cos(ph);
            im += g * Math.sin(ph);
          }
        fase0 = Math.atan2(im, re) / (2 * Math.PI);
      }
      let kk = 0,
        ss = 0;
      for (let sub = 0; sub < 4; sub++) {
        const xs = x + (sub & 1 ? 0.25 : -0.25),
          ys = y + (sub & 2 ? 0.25 : -0.25);
        let fase: number,
          pen = 1,
          ruido: number;
        if (satin) {
          const u = fase0 + ((xs - x) * qx + (ys - y) * qy) / pasoSatin + 8;
          fase = u - Math.floor(u);
          if (wA > 0) {
            // satín partido: puntada larga cortada en ladrillo
            const along = (xs * ct + ys * st) / (largoTat * 1.3) + (Math.floor(u) % 2) * 0.5;
            const a = along - Math.floor(along);
            pen = 1 - 0.3 * wA * Math.exp(-((Math.min(a, 1 - a) * largoTat * 1.3) ** 2) / 3);
          }
          ruido =
            (hash2(
              Math.floor(u) + Math.floor(x / pasoSatin) * 13,
              Math.floor(y / pasoSatin) * 7 + l * 131,
            ) -
              0.5) *
            0.06;
        } else {
          const v = (xs * qx + ys * qy) / pasoFila;
          const fila = Math.floor(v);
          fase = v - fila;
          const along = (xs * ct + ys * st) / largoTat + (((fila % 3) + 3) % 3) / 3;
          const sti = Math.floor(along);
          const a = along - sti;
          pen = 1 - 0.35 * Math.exp(-((Math.min(a, 1 - a) * largoTat) ** 2) / 3);
          ruido = (hash2(fila * 7 + sti, l * 977) - 0.5) * 0.1;
        }
        const cf = (fase - 0.5) * 2;
        const inc = cf * 0.8;
        let nx = qx * inc - hx,
          ny = qy * inc - hy,
          nz = Math.sqrt(1 - inc * inc);
        const nn = Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx /= nn;
        ny /= nn;
        nz /= nn;
        const lamb = Math.max(0, nx * lx + ny * ly + nz * lz);
        const e1 = Math.max(0, (nx * hxv + ny * hyv + nz * hzv) / hn);
        const e5 = e1 * e1 * e1 * e1 * e1,
          e10 = e5 * e5;
        ss += e10 * e10; // especular^20 sin Math.pow
        // valle entre hilos: oscurece (también el blanco muestra sus hilos)
        const acf = Math.abs(cf);
        const surco = 1 - (0.45 + 0.2 * fChico) * acf * acf * acf;
        kk += (0.3 + 0.8 * lamb) * surco * pen * (1 + ruido);
      }
      kRaw[p] = (kk / 4) * borde * bri;
      if (bordeVista) bordeVista[p] = borde;
      espec[p] = ss / 4;
      if (medioAncho[p]! < 3) fino[p] = 1;
      out[o + 3] = Math.round(255 * Math.min(1, Math.max(0, (alfaSuave[p]! - 0.5) * 4 + 0.5)));
    }

  // MÁS BRILLO AL HILO (Diego, 2026-11-13: «se ve muy oscuro»): misma puntada
  // y mismo relieve, sólo más luz. Por hilo se busca la ganancia que deja el
  // color medio ≈ al del arte (nunca más oscuro); la cresta pasa del color
  // del arte hacia el lustre del hilo en vez de recortarse.
  const Yl = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
  const tonear = (c: readonly number[], p: number, G: number, rgb: number[]) => {
    const lum = (0.3 * c[0]! + 0.59 * c[1]! + 0.11 * c[2]!) / 255;
    const k0 = kRaw[p]!;
    // trazo fino (línea punteada, 1–3 px): piso de luz para que conserve su
    // color y no se vuelva un punto negro/gris
    const piso = fino[p] ? 0.75 : 0.4;
    // hilos claros: rango comprimido y tope bajo — el relieve no se quema a
    // blanco plano y el valle se ve gris de hilo, no negro
    // A tamaño de prenda la orilla del hilo claro se hunde FUERA del rango
    // comprimido (si no, el blanco se veía plano a 60 y 300 px).
    const bo = bordeVista ? bordeVista[p]! : 1;
    const k = Math.max(
      piso,
      lum > 0.8
        ? bordeVista
          ? Math.min(0.97, 0.36 + (0.8 * k0) / bo) * bo * bo
          : Math.min(0.97, 0.46 + 0.68 * k0)
        : Math.min(BRILLO_TOPE, k0 * G),
    );
    const kc = Math.min(1, k);
    const blanco = Math.min(
      1,
      Math.max(0, k - 1) * LUSTRE_CRESTA + espec[p]! * (lum > 0.8 ? 0.15 : 0.5),
    );
    for (let i = 0; i < 3; i++) rgb[i] = c[i]! * kc + (255 - c[i]! * kc) * blanco;
  };
  const rgb = [0, 0, 0];
  const ganancia = pal.map((c, t) => {
    const meta = Yl(c[0]!, c[1]!, c[2]!);
    if (meta < 1) return 1;
    let lo = 1,
      hi = 2.4;
    for (let it = 0; it < 7; it++) {
      const G = (lo + hi) / 2;
      let s = 0,
        n = 0;
      for (let p = 0; p < N; p += 3) {
        if (lab[p] !== t + 1) continue;
        tonear(c, p, G, rgb);
        s += Yl(rgb[0]!, rgb[1]!, rgb[2]!);
        n++;
      }
      if (!n) return BRILLO_HILO;
      if (s / n < meta * BRILLO_META) lo = G;
      else hi = G;
    }
    return hi;
  });
  for (let p = 0; p < N; p++) {
    const l = lab[p]!;
    if (!l) continue;
    tonear(pal[l - 1]!, p, ganancia[l - 1]!, rgb);
    const o = p * 4;
    out[o] = rgb[0]!;
    out[o + 1] = rgb[1]!;
    out[o + 2] = rgb[2]!;
  }

  return {
    imagen: { width: W, height: H, data: out },
    diag: {
      hilos,
      tipo,
      angulo,
      coherencia,
      pxPorMm,
      alcanceSombraPx,
      pxFondo,
      anchoGrueso: dtG,
      region: lab,
    },
  };
}
