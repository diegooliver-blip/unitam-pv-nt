/* Motor de bordado HD — núcleo puro (sin DOM, sin canvas).
 *
 * Orden de Diego (2026-11-13): que TODO logotipo se vea como el render Wilcom
 * TrueView del IMSS BIENESTAR (PB534): satín con dirección en los trazos
 * angostos, tatami en hileras en las zonas anchas, relieve 3D, hilos visibles.
 *
 * Entra un arte plano RGBA (ya recortado, con alfa) y sale un RGBA del bordado
 * a la resolución pedida, SIN tela (alfa limpio fuera del logo, salvo la sombra
 * corta que el relieve proyecta sobre la tela).
 *
 * Etapas:
 *  1. Paleta de hilos: cuantización de los tonos del arte (o la paleta que pase
 *     quien llama, p. ej. los hilos del alta). No se inventan colores: cada
 *     píxel del bordado es el color de su hilo, oscurecido o aclarado por luz.
 *  2. Mapa de regiones a la resolución de salida (muestreo bilineal del arte →
 *     hilo más cercano).
 *  3. Transformada de distancia exacta (Felzenszwalb) a la orilla de región.
 *     El gradiente da la dirección que cruza el trazo; un máximo deslizante
 *     restringido a la región da el medio ancho local.
 *  4. Medio ancho ≤ umbral (4 mm por omisión, trazo de 8 mm) → SATÍN: puntadas
 *     de orilla a orilla en la dirección del gradiente (perpendicular al eje),
 *     cilindro de hilo iluminado. Más ancho → TATAMI: hileras paralelas a 45° o
 *     135° alternando por región, penetraciones escalonadas en ladrillo.
 *  5. Relieve: altura que sube desde la orilla (underlay), normal por
 *     gradiente, luz de arriba-izquierda, sombra suave abajo-derecha.
 */

export type ImagenRGBA = { width: number; height: number; data: Uint8ClampedArray };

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
};

export type DiagnosticoBordadoHD = {
  hilos: string[];
  /** 0 fuera, 1 satín, 2 tatami — a la resolución de salida. */
  tipo: Uint8Array;
  /** Ángulo de la puntada (rad) por píxel. */
  angulo: Float32Array;
  pxPorMm: number;
  /** Desplazamiento máximo de la sombra en px (alcance del alfa fuera). */
  alcanceSombraPx: number;
};

const INF = 1e20;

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
    if (data[i + 3] < 128) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const c = cubos.get(k);
    if (c) { c.n++; c.r += r; c.g += g; c.b += b; } else cubos.set(k, { n: 1, r, g, b });
    total++;
  }
  const lista = [...cubos.values()].map((c) => ({ n: c.n, rgb: [c.r / c.n, c.g / c.n, c.b / c.n] }));
  lista.sort((a, b) => b.n - a.n || a.rgb[0] - b.rgb[0]);
  const grupos: { n: number; rgb: number[] }[] = [];
  for (const c of lista) {
    let mejor = -1, md = 48 * 48;
    for (let j = 0; j < grupos.length; j++) {
      const g = grupos[j].rgb;
      const d = (g[0] - c.rgb[0]) ** 2 + (g[1] - c.rgb[1]) ** 2 + (g[2] - c.rgb[2]) ** 2;
      if (d < md) { md = d; mejor = j; }
    }
    if (mejor >= 0) {
      const g = grupos[mejor], n = g.n + c.n;
      g.rgb = g.rgb.map((v, q) => (v * g.n + c.rgb[q] * c.n) / n);
      g.n = n;
    } else grupos.push({ n: c.n, rgb: c.rgb });
  }
  return grupos
    .filter((g) => g.n >= total * 0.003)
    .sort((a, b) => b.n - a.n)
    .slice(0, maxHilos)
    .map((g) => rgbAHex(g.rgb));
}

/* ---------- 3. Transformada de distancia (Felzenszwalb–Huttenlocher) ---------- */

function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) ** 2 + f[v[k]];
  }
}

/** Distancia euclídea a la semilla más cercana (semilla = 0, resto = INF). */
function transformadaDistancia(semilla: Uint8Array, w: number, h: number): Float32Array {
  const n = Math.max(w, h);
  const f = new Float64Array(n), d = new Float64Array(n), z = new Float64Array(n + 1);
  const v = new Int32Array(n);
  const g = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = semilla[i] ? 0 : INF;
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) out[y * w + x] = Math.sqrt(d[x]);
  }
  return out;
}

/* Máximo deslizante 1D restringido a tramos de la misma región (deque). */
function maxDeslizante(src: Float32Array, lab: Uint8Array, w: number, h: number, r: number, vertical: boolean) {
  const out = new Float32Array(src.length);
  const largo = vertical ? h : w, lineas = vertical ? w : h;
  const dq = new Int32Array(largo);
  for (let l = 0; l < lineas; l++) {
    const idx = (p: number) => (vertical ? p * w + l : l * w + p);
    let ini = 0;
    while (ini < largo) {
      const et = lab[idx(ini)];
      let fin = ini;
      while (fin < largo && lab[idx(fin)] === et) fin++;
      // tramo [ini, fin): máximo en ventana [p-r, p+r]
      let cab = 0, col = 0, siguiente = ini;
      for (let p = ini; p < fin; p++) {
        const tope = Math.min(fin - 1, p + r);
        while (siguiente <= tope) {
          const val = src[idx(siguiente)];
          while (col > cab && src[idx(dq[col - 1])] <= val) col--;
          dq[col++] = siguiente++;
        }
        while (dq[cab] < p - r) cab++;
        out[idx(p)] = src[idx(dq[cab])];
      }
      ini = fin;
    }
  }
  return out;
}

function desenfoqueCaja(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    let s = 0;
    const o = y * w;
    for (let x = -r; x <= r; x++) s += src[o + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[o + x] = s / (2 * r + 1);
      s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = s / (2 * r + 1);
      s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

/* Ruido determinista. */
function hash2(a: number, b: number) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/* ---------- Render ---------- */

export function renderBordadoHDNucleo(
  arte: ImagenRGBA,
  op: OpcionesBordadoHD = {},
): { imagen: ImagenRGBA; diag: DiagnosticoBordadoHD } {
  const lado = Math.min(2048, Math.max(64, Math.round(op.ladoMayor ?? 1024)));
  const esc = lado / Math.max(arte.width, arte.height);
  const W = Math.max(1, Math.round(arte.width * esc)), H = Math.max(1, Math.round(arte.height * esc));
  const N = W * H;
  const pxPorMm = W / (op.anchoMm ?? 90);
  const hilos = (op.hilos && op.hilos.length ? op.hilos : medirPaleta(arte, op.maxHilos ?? 8)).slice(0, 254);
  const pal = hilos.map(hexARgb);

  // 2. Regiones (bilineal del arte → hilo más cercano). 0 = fuera.
  const lab = new Uint8Array(N);
  const alfaSuave = new Float32Array(N);
  const sd = arte.data, sw = arte.width, sh = arte.height;
  for (let y = 0; y < H; y++) {
    const fy = Math.min(sh - 1, Math.max(0, (y + 0.5) / esc - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(sh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.min(sw - 1, Math.max(0, (x + 0.5) / esc - 0.5));
      const x0 = Math.floor(fx), x1 = Math.min(sw - 1, x0 + 1), tx = fx - x0;
      const i00 = (y0 * sw + x0) * 4, i01 = (y0 * sw + x1) * 4, i10 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4;
      const w00 = (1 - tx) * (1 - ty) * sd[i00 + 3], w01 = tx * (1 - ty) * sd[i01 + 3];
      const w10 = (1 - tx) * ty * sd[i10 + 3], w11 = tx * ty * sd[i11 + 3];
      const ws = w00 + w01 + w10 + w11;
      const a = ws / 255;
      const p = y * W + x;
      alfaSuave[p] = a;
      if (a < 0.5 || pal.length === 0) continue;
      const r = (sd[i00] * w00 + sd[i01] * w01 + sd[i10] * w10 + sd[i11] * w11) / ws;
      const g = (sd[i00 + 1] * w00 + sd[i01 + 1] * w01 + sd[i10 + 1] * w10 + sd[i11 + 1] * w11) / ws;
      const b = (sd[i00 + 2] * w00 + sd[i01 + 2] * w01 + sd[i10 + 2] * w10 + sd[i11 + 2] * w11) / ws;
      let mejor = 0, md = Infinity;
      for (let k = 0; k < pal.length; k++) {
        const c = pal[k];
        const d = 2 * (c[0] - r) ** 2 + 4 * (c[1] - g) ** 2 + 3 * (c[2] - b) ** 2;
        if (d < md) { md = d; mejor = k; }
      }
      lab[p] = mejor + 1;
    }
  }
  // Limpieza: píxel solitario (≥3 vecinos de otra región) toma la región vecina.
  for (let pasada = 0; pasada < 2; pasada++) {
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const p = y * W + x, l = lab[p];
      if (!l) continue;
      const vs = [lab[p - 1], lab[p + 1], lab[p - W], lab[p + W]];
      let iguales = 0;
      for (const v of vs) if (v === l) iguales++;
      if (iguales <= 1) {
        const otro = vs.find((v) => v && v !== l);
        if (otro) lab[p] = otro;
      }
    }
  }

  // 2b. Hilos de franja: tonos que solo viven en la orilla antialias del arte
  // (p. ej. JPEG) no son hilos; sus píxeles pasan a la región vecina.
  {
    const orilla0 = new Uint8Array(N);
    for (let p = 0; p < N; p++) {
      const l = lab[p];
      if (!l) { orilla0[p] = 1; continue; }
      const x = p % W;
      if ((x > 0 && lab[p - 1] !== l) || (x < W - 1 && lab[p + 1] !== l) || (p >= W && lab[p - W] !== l) || (p < N - W && lab[p + W] !== l)) orilla0[p] = 1;
    }
    const d0 = transformadaDistancia(orilla0, W, H);
    const umbral = 1.2 * esc + 1;
    const tot = new Float64Array(pal.length + 1), dentro = new Float64Array(pal.length + 1);
    for (let p = 0; p < N; p++) if (lab[p]) { tot[lab[p]]++; if (d0[p] > umbral) dentro[lab[p]]++; }
    const franja = new Uint8Array(pal.length + 1);
    for (let k = 1; k <= pal.length; k++) if (tot[k] > 0 && dentro[k] / tot[k] < 0.2) franja[k] = 1;
    for (let it = 0; it < 64; it++) {
      let cambios = 0, quedan = 0;
      const prev = lab.slice();
      for (let p = 0; p < N; p++) {
        if (!franja[prev[p]]) continue;
        const x = p % W;
        const vs = [x > 0 ? prev[p - 1] : 0, x < W - 1 ? prev[p + 1] : 0, p >= W ? prev[p - W] : 0, p < N - W ? prev[p + W] : 0];
        const v = vs.find((q) => q && !franja[q]);
        if (v) { lab[p] = v; cambios++; } else quedan++;
      }
      if (!quedan || !cambios) break;
    }
  }

  // 3. Distancia a la orilla de región (incluye la orilla con la tela).
  const orilla = new Uint8Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x, l = lab[p];
    if (!l) { orilla[p] = 1; continue; }
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { orilla[p] = 1; continue; }
    if (lab[p - 1] !== l || lab[p + 1] !== l || lab[p - W] !== l || lab[p + W] !== l) orilla[p] = 1;
  }
  const dt = transformadaDistancia(orilla, W, H);
  for (let p = 0; p < N; p++) if (lab[p]) dt[p] += 0.5;

  const satinMaxPx = ((op.satinMaxMm ?? 8) / 2) * pxPorMm;
  const r = Math.max(2, Math.ceil(satinMaxPx * 1.15));
  const medioAncho = maxDeslizante(maxDeslizante(dt, lab, W, H, r, false), lab, W, H, r, true);
  // Ancho de verdad: un píxel es tatami si cerca (dentro de su región) hay
  // núcleo más ancho que el satín máximo. Una transformada por hilo.
  const esTatami = new Uint8Array(N);
  for (let k = 1; k <= pal.length; k++) {
    const sem = new Uint8Array(N);
    let hay = false;
    for (let p = 0; p < N; p++) if (lab[p] === k && dt[p] > satinMaxPx) { sem[p] = 1; hay = true; }
    if (!hay) continue;
    const dk = transformadaDistancia(sem, W, H);
    for (let p = 0; p < N; p++) if (lab[p] === k && dk[p] <= satinMaxPx * 1.05 + 1) esTatami[p] = 1;
  }

  // Dirección cruzando el trazo: gradiente de dt, promediado en ángulo doble.
  const c2 = new Float32Array(N), s2 = new Float32Array(N);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const p = y * W + x;
    if (!lab[p]) continue;
    const gx = dt[p + 1] - dt[p - 1], gy = dt[p + W] - dt[p - W];
    const m = gx * gx + gy * gy;
    if (m < 1e-6) continue;
    c2[p] = (gx * gx - gy * gy) / m;
    s2[p] = (2 * gx * gy) / m;
  }
  const rb = Math.max(2, Math.round(0.6 * pxPorMm));
  const c2b = desenfoqueCaja(desenfoqueCaja(c2, W, H, rb), W, H, rb);
  const s2b = desenfoqueCaja(desenfoqueCaja(s2, W, H, rb), W, H, rb);

  // Relieve: altura por región, sube en ~0.6 mm desde la orilla.
  const subida = Math.max(1.5, 0.6 * pxPorMm);
  const altura = new Float32Array(N);
  for (let p = 0; p < N; p++) {
    if (!lab[p]) continue;
    const t = Math.min(1, dt[p] / subida);
    altura[p] = Math.sqrt(t * (2 - t)); // perfil redondeado
  }

  // Sombra proyectada sobre la tela.
  const conSombra = op.sombra !== false;
  const dsx = Math.round(0.35 * pxPorMm), dsy = Math.round(0.5 * pxPorMm);
  const rs = Math.max(1, Math.round(0.4 * pxPorMm));
  let sombra: Float32Array | null = null;
  if (conSombra) {
    const m = new Float32Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const sx = x - dsx, sy = y - dsy;
      if (sx >= 0 && sy >= 0 && sx < W && sy < H && lab[sy * W + sx]) m[y * W + x] = 1;
    }
    sombra = desenfoqueCaja(desenfoqueCaja(m, W, H, rs), W, H, rs);
  }

  // Escala de puntada.
  const pasoSatin = Math.max(3, 0.38 * pxPorMm); // separación entre puntadas de satín
  const pasoFila = Math.max(3, 0.42 * pxPorMm); // separación entre hileras de tatami
  const largoTat = Math.max(8, 2.6 * pxPorMm); // largo de puntada de tatami
  const L = [-0.55, -0.62, 0.56]; // luz arriba-izquierda
  const Ln = Math.hypot(L[0], L[1], L[2]);
  const lx = L[0] / Ln, ly = L[1] / Ln, lz = L[2] / Ln;
  const hxv = lx, hyv = ly, hzv = lz + 1, hn = Math.hypot(hxv, hyv, hzv);

  const out = new Uint8ClampedArray(N * 4);
  const tipo = new Uint8Array(N);
  const angulo = new Float32Array(N);
  const alcanceSombraPx = conSombra ? Math.hypot(dsx, dsy) + 2 * rs + 2 : 1;

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x, l = lab[p], o = p * 4;
    if (!l) {
      if (sombra && sombra[p] > 0.002) {
        // Sombra suave en la tela; donde el arte tiene orilla AA, sin sombra dura.
        out[o] = 0; out[o + 1] = 0; out[o + 2] = 0;
        out[o + 3] = Math.round(255 * 0.32 * sombra[p]);
      }
      continue;
    }
    const satin = !esTatami[p];
    const th = satin ? 0.5 * Math.atan2(s2b[p], c2b[p]) : (l % 2 ? 45 : 135) * (Math.PI / 180);
    tipo[p] = satin ? 1 : 2;
    angulo[p] = th;
    const ct = Math.cos(th), st = Math.sin(th);
    const qx = -st, qy = ct; // perpendicular al hilo en el plano
    // brillo cilíndrico del satín (centro claro, orillas oscuras)
    const bri = satin ? 0.8 + 0.25 * Math.sqrt(Math.min(1, dt[p] / Math.max(1, medioAncho[p]))) : 1;
    // relieve de la región (orilla realzada que cae a la tela)
    const hx = (x > 0 && x < W - 1 ? altura[p + 1] - altura[p - 1] : 0) * 0.8;
    const hy = (y > 0 && y < H - 1 ? altura[p + W] - altura[p - W] : 0) * 0.8;
    const borde = 0.55 + 0.45 * altura[p];
    // Fase del satín por ruido fasorial: suma de núcleos locales con la misma
    // dirección; una proyección global se tuerce en remolinos al girar el trazo.
    let fase0 = 0;
    if (satin) {
      const G = pasoSatin * 3, sg = 1 / (2 * (G * 0.55) ** 2);
      const cx0 = Math.floor(x / G), cy0 = Math.floor(y / G);
      let re = 0, im = 0;
      for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) {
        const cx = (cx0 + i) * G, cy = (cy0 + j) * G;
        const ddx = x - cx, ddy = y - cy;
        const g = Math.exp(-(ddx * ddx + ddy * ddy) * sg);
        const ph = (2 * Math.PI * (ddx * qx + ddy * qy)) / pasoSatin;
        re += g * Math.cos(ph); im += g * Math.sin(ph);
      }
      fase0 = Math.atan2(im, re) / (2 * Math.PI);
    }
    let kk = 0, ss = 0;
    // 2×2 submuestras: el hilo fino no se serrucha (sin moiré).
    for (let sub = 0; sub < 4; sub++) {
      const xs = x + (sub & 1 ? 0.25 : -0.25), ys = y + (sub & 2 ? 0.25 : -0.25);
      let fase: number, pen = 1, ruido: number;
      if (satin) {
        const u = fase0 + ((xs - x) * qx + (ys - y) * qy) / pasoSatin + 8; // a lo largo del eje
        fase = u - Math.floor(u);
        ruido = (hash2(Math.floor(u) + Math.floor(x / pasoSatin) * 13, Math.floor(y / pasoSatin) * 7 + l * 131) - 0.5) * 0.06;
      } else {
        const v = (xs * qx + ys * qy) / pasoFila; // índice de hilera
        const fila = Math.floor(v);
        fase = v - fila;
        const along = (xs * ct + ys * st) / largoTat + (((fila % 3) + 3) % 3) / 3; // ladrillo
        const sti = Math.floor(along);
        const a = along - sti;
        pen = 1 - 0.35 * Math.exp(-((Math.min(a, 1 - a) * largoTat) ** 2) / 3);
        ruido = (hash2(fila * 7 + sti, l * 977) - 0.5) * 0.1;
      }
      const cf = (fase - 0.5) * 2; // -1..1 a través del hilo
      const inc = cf * 0.8;
      let nx = qx * inc - hx, ny = qy * inc - hy, nz = Math.sqrt(1 - inc * inc);
      const nn = Math.hypot(nx, ny, nz);
      nx /= nn; ny /= nn; nz /= nn;
      const lamb = Math.max(0, nx * lx + ny * ly + nz * lz);
      ss += Math.pow(Math.max(0, (nx * hxv + ny * hyv + nz * hzv) / hn), 20);
      const surco = 1 - 0.4 * Math.pow(Math.abs(cf), 4);
      kk += (0.3 + 0.85 * lamb) * surco * pen * (1 + ruido);
    }
    const k = (kk / 4) * borde * bri;
    const c = pal[l - 1];
    const blanco = (ss / 4) * 0.4;
    out[o] = c[0] * k + (255 - c[0] * k) * blanco;
    out[o + 1] = c[1] * k + (255 - c[1] * k) * blanco;
    out[o + 2] = c[2] * k + (255 - c[2] * k) * blanco;
    // alfa: orilla suave del arte + leve dentado de puntada en la orilla
    const den = dt[p] < 1.5 ? 0.85 + 0.15 * hash2(x, y) : 1;
    out[o + 3] = Math.round(255 * Math.min(1, Math.max(0, (alfaSuave[p] - 0.5) * 4 + 0.5)) * den);
  }

  return {
    imagen: { width: W, height: H, data: out },
    diag: { hilos, tipo, angulo, pxPorMm, alcanceSombraPx },
  };
}
