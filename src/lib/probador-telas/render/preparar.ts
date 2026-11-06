/* PROBADOR DE TELAS · pieza 2 · lo que se calcula UNA vez por logotipo, en
 * el CPU, antes de subir las texturas. Puro: sin DOM ni WebGL.
 *
 *  - `distanciaFirmada`: distancia (px del mapa) a la orilla del bordado,
 *    positiva adentro. Filtrada linealmente en la GPU da una orilla suave y
 *    subpíxel, sin la escalera del píxel del mapa.
 *  - `faseDelSatin`: la coordenada «cuántos hilos van» a lo ancho de cada
 *    columna de satín, integrada a lo largo de la columna. Así el hilo es
 *    continuo aunque el ángulo gire (aros, curvas), sin costuras.
 */

const INF = 1e20;

// Felzenszwalb–Huttenlocher: transformada de distancia exacta en 1D.
function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s: number;
    for (;;) {
      const vk = v[k]!;
      s = (f[q]! + q * q - (f[vk]! + vk * vk)) / (2 * q - 2 * vk);
      if (s <= z[k]! && k > 0) k--;
      else break;
    }
    if (s <= z[k]!) {
      v[0] = q;
      z[0] = -INF;
      z[1] = INF;
      k = 0;
      continue;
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
    d[q] = (q - vk) * (q - vk) + f[vk]!;
  }
}

function edt2d(dentro: Uint8Array, w: number, h: number): Float64Array {
  const g = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = dentro[i] ? 0 : INF;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x]!;
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y]!;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x]!;
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) g[y * w + x] = d[x]!;
  }
  return g;
}

/** Distancia firmada a la orilla (px), + adentro, medida al borde del píxel. */
export function distanciaFirmada(alfa: Uint8ClampedArray, w: number, h: number): Float32Array {
  const n = w * h;
  const dentro = new Uint8Array(n);
  const fuera = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const a = (alfa[i * 4 + 3] ?? 0) >= 128;
    dentro[i] = a ? 1 : 0;
    fuera[i] = a ? 0 : 1;
  }
  const aFuera = edt2d(fuera, w, h); // distancia² al píxel de fondo más cercano
  const aDentro = edt2d(dentro, w, h);
  let s: Float32Array = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    s[i] = dentro[i] ? Math.sqrt(aFuera[i]!) - 0.5 : 0.5 - Math.sqrt(aDentro[i]!);
  }
  // La distancia de una máscara binaria conserva su escalera; tres pasadas
  // de caja 3×3 (≈ gaussiana de 1 px) la vuelven una curva suave.
  s = suavizar(s, w, h, 3);
  return s;
}

/**
 * Fase del satín en HILOS: φ crece `mmPorPx / paso` por píxel a lo ancho de
 * la columna (perpendicular al hilo). Se integra por anchura desde una semilla
 * por columna (BFS), orientando el ángulo (que vale módulo π) para que no se
 * voltee, y luego se relaja unas vueltas (mínimos cuadrados de ∇φ = n/paso)
 * para borrar las costuras donde se encuentran dos frentes.
 * Devuelve la fase y la tangente orientada (cos, sin) por píxel.
 */
export function faseDelSatin(
  tipo: Uint8Array,
  region: Uint16Array,
  angulo: Float32Array,
  w: number,
  h: number,
  hilosPorPx: number,
  esSatin: number,
): { fase: Float32Array; tx: Float32Array; ty: Float32Array } {
  const n = w * h;
  const fase = new Float32Array(n);
  const tx = new Float32Array(n);
  const ty = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    tx[i] = Math.cos(angulo[i] ?? 0);
    ty[i] = Math.sin(angulo[i] ?? 0);
  }
  const visto = new Uint8Array(n);
  const cola = new Int32Array(n);
  const vec = [1, -1, w, -w];
  for (let s = 0; s < n; s++) {
    if (visto[s] || tipo[s] !== esSatin) continue;
    const reg = region[s];
    let ini = 0;
    let fin = 0;
    cola[fin++] = s;
    visto[s] = 1;
    fase[s] = 0;
    while (ini < fin) {
      const p = cola[ini++]!;
      const px = p % w;
      for (let k = 0; k < 4; k++) {
        const q = p + vec[k]!;
        if (k === 0 && px === w - 1) continue;
        if (k === 1 && px === 0) continue;
        if (q < 0 || q >= n || visto[q] || tipo[q] !== esSatin || region[q] !== reg) continue;
        // orientar: que la tangente de q no apunte al revés que la de p
        if (tx[q]! * tx[p]! + ty[q]! * ty[p]! < 0) {
          tx[q] = -tx[q]!;
          ty[q] = -ty[q]!;
        }
        // normal n = (-ty, tx); paso de p a q
        const dx = k === 0 ? 1 : k === 1 ? -1 : 0;
        const dy = k === 2 ? 1 : k === 3 ? -1 : 0;
        const nx = -(ty[p]! + ty[q]!) * 0.5;
        const ny = (tx[p]! + tx[q]!) * 0.5;
        fase[q] = fase[p]! + (dx * nx + dy * ny) * hilosPorPx;
        visto[q] = 1;
        cola[fin++] = q;
      }
    }
  }
  // relajación de Gauss-Seidel: φ_q ≈ promedio de (φ_vecino + n·d)
  for (let it = 0; it < 40; it++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (tipo[p] !== esSatin) continue;
        let suma = 0;
        let cuenta = 0;
        for (let k = 0; k < 4; k++) {
          if (k === 0 && x === w - 1) continue;
          if (k === 1 && x === 0) continue;
          const q = p + vec[k]!;
          if (q < 0 || q >= n || tipo[q] !== esSatin || region[q] !== region[p]) continue;
          const dx = k === 0 ? 1 : k === 1 ? -1 : 0;
          const dy = k === 2 ? 1 : k === 3 ? -1 : 0;
          const nx = -(ty[p]! + ty[q]!) * 0.5;
          const ny = (tx[p]! + tx[q]!) * 0.5;
          suma += fase[q]! - (dx * nx + dy * ny) * hilosPorPx;
          cuenta++;
        }
        if (cuenta) fase[p] = suma / cuenta;
      }
    }
  }
  return { fase, tx, ty };
}

/** Caja 3×3 repetida (≈ gaussiana): quita la escalera del píxel del mapa. */
export function suavizar(src: Float32Array, w: number, h: number, pasadas: number): Float32Array {
  let s = Float32Array.from(src);
  let t = new Float32Array(s.length);
  for (let pasada = 0; pasada < pasadas; pasada++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let suma = 0;
        let c = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= w) continue;
            suma += s[yy * w + xx]!;
            c++;
          }
        }
        t[y * w + x] = suma / c;
      }
    }
    [s, t] = [t, s];
  }
  return s;
}
