/* Control de calidad del recorte sin fondo (comentario 25, tanda 2 de sucursal,
 * 2026-12-21 · P25-R3/R4). Puro: recibe la original y el recorte como RGBA
 * crudo del mismo tamaño y dice `pasa` o `revisar` con sus motivos. Lo usan
 * `scripts/fotos-sin-fondo.mjs` y `evals/datos/reglas-fotos-sin-fondo.ts`.
 * Nada se usa en el catálogo por pasar este control: lo aprueba Diego en la
 * galería (`docs/revision-sin-fondo/index.html`). */

/** Alfa ≥ esto cuenta como prenda (máscara binaria de la silueta). */
export const ALFA_PRENDA = 128;
/** (a) HALO — ancho del anillo interior del borde del alfa, en px. */
export const ANILLO_PX = 3;
/** (a) Banda de comparación: de 4 a 8 px adentro del borde. */
export const BANDA_INTERIOR = [4, 8];
/** (a) Un píxel del anillo es «fondo» si su L* ≥ esto (el fondo de estudio es blanco). */
export const L_FONDO = 90;
/** (a) Halo si más de esta fracción del anillo es fondo… */
export const HALO_FRACCION = 0.12;
/** (a) …y el anillo es al menos tantas unidades de L* más claro que la banda
 *  interior (una bata blanca tiene anillo claro, pero también su interior). */
export const HALO_SALTO_L = 8;
/** (b) HUECO — un hueco transparente encerrado por la prenda cuenta si supera
 *  esta fracción del área de la silueta… */
export const HUECO_FRACCION = 0.002;
/** (b) …y este mínimo absoluto de px (lo menor es ruido de la máscara). */
export const HUECO_MIN_PX = 150;
/** (c) CORTADA — umbral de «no blanco» de la original: el mismo 235 de
 *  `scripts/generar-fotos-sku.mjs`. */
export const UMBRAL_BLANCO = 235;
/** (c) Una fila/columna cuenta para la caja si tiene al menos tantos px no blancos. */
export const MIN_PX_LINEA = 3;
/** (c) Si la caja del recorte es más chica que la de la original en más de esta
 *  fracción de su lado por algún costado, probable manga/cuello cortado. */
export const CORTE_FRACCION = 0.03;
/** (d) COLOR — ΔE2000 medio entre original y recorte en la prenda opaca. */
export const DELTA_E_MAX = 2;
/** (d) Sólo se comparan píxeles con alfa ≥ esto (el interior, no el borde). */
export const ALFA_INTERIOR = 250;

const srgbALineal = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const LIN = Float64Array.from({ length: 256 }, (_, i) => srgbALineal(i));
const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);

export function lab(r, g, b) {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  const x = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
  const y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B;
  const z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883;
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** CIEDE2000 (Sharma, Wu, Dalal 2005). */
export function deltaE2000([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2);
  const Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const a1p = a1 * (1 + G), a2p = a2 * (1 + G);
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const h = (a, b) => (a === 0 && b === 0 ? 0 : (Math.atan2(b, a) / rad + 360) % 360);
  const h1p = h(a1p, b1), h2p = h(a2p, b2);
  const dLp = L2 - L1, dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad);
  const Lpm = (L1 + L2) / 2, Cpm = (C1p + C2p) / 2;
  let hpm = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hpm /= 2;
    else hpm = h1p + h2p < 360 ? (hpm + 360) / 2 : (hpm - 360) / 2;
  }
  const T =
    1 - 0.17 * Math.cos((hpm - 30) * rad) + 0.24 * Math.cos(2 * hpm * rad) +
    0.32 * Math.cos((3 * hpm + 6) * rad) - 0.2 * Math.cos((4 * hpm - 63) * rad);
  const dTheta = 30 * Math.exp(-(((hpm - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cpm ** 7 / (Cpm ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lpm - 50) ** 2) / Math.sqrt(20 + (Lpm - 50) ** 2);
  const Sc = 1 + 0.045 * Cpm, Sh = 1 + 0.015 * Cpm * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt(
    (dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * (dCp / Sc) * (dHp / Sh),
  );
}

/** Distancia (Chebyshev, en px, tope `tope`) de cada píxel de la silueta a su borde. */
function distanciaAlBorde(m, W, H, tope) {
  const d = new Uint8Array(W * H);
  let actual = Uint8Array.from(m);
  for (let paso = 1; paso <= tope; paso += 1) {
    const sig = new Uint8Array(W * H);
    for (let y = 0; y < H; y += 1)
      for (let x = 0; x < W; x += 1) {
        const i = y * W + x;
        if (!actual[i]) continue;
        let dentro = x > 0 && y > 0 && x < W - 1 && y < H - 1;
        for (let dy = -1; dentro && dy <= 1; dy += 1)
          for (let dx = -1; dx <= 1; dx += 1)
            if (!actual[i + dy * W + dx]) {
              dentro = false;
              break;
            }
        if (dentro) sig[i] = 1;
        else d[i] = paso;
      }
    actual = sig;
  }
  for (let i = 0; i < W * H; i += 1) if (actual[i]) d[i] = tope + 1;
  return d;
}

function caja(esta, W, H) {
  const filas = new Uint32Array(H), cols = new Uint32Array(W);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1)
      if (esta(y * W + x)) {
        filas[y] += 1;
        cols[x] += 1;
      }
  const primero = (a) => a.findIndex((v) => v >= MIN_PX_LINEA);
  const ultimo = (a) => a.length - 1 - [...a].reverse().findIndex((v) => v >= MIN_PX_LINEA);
  const y0 = primero(filas), x0 = primero(cols);
  if (y0 < 0 || x0 < 0) return null;
  return { x0, y0, x1: ultimo(cols), y1: ultimo(filas) };
}

/**
 * @param {{orig: Uint8Array, rec: Uint8Array, W: number, H: number}} e RGBA crudo, mismo tamaño
 * @returns {{resultado: "pasa"|"revisar", motivos: string[], medidas: Record<string, number|null>}}
 */
export function controlar({ orig, rec, W, H }) {
  const n = W * H;
  const m = new Uint8Array(n);
  let area = 0;
  for (let i = 0; i < n; i += 1) if (rec[i * 4 + 3] >= ALFA_PRENDA) (m[i] = 1), (area += 1);
  const motivos = [];
  const medidas = {};
  if (area === 0) {
    return { resultado: "revisar", motivos: ["sin prenda: el recorte quedó vacío"], medidas: { area: 0 } };
  }

  // (a) Halo.
  const d = distanciaAlBorde(m, W, H, BANDA_INTERIOR[1]);
  let nAn = 0, fondoAn = 0, sumaAn = 0, nIn = 0, sumaIn = 0;
  for (let i = 0; i < n; i += 1) {
    if (!d[i]) continue;
    const L = lab(rec[i * 4], rec[i * 4 + 1], rec[i * 4 + 2])[0];
    if (d[i] <= ANILLO_PX) {
      nAn += 1;
      sumaAn += L;
      if (L >= L_FONDO) fondoAn += 1;
    } else if (d[i] >= BANDA_INTERIOR[0] && d[i] <= BANDA_INTERIOR[1]) {
      nIn += 1;
      sumaIn += L;
    }
  }
  const fracHalo = nAn ? fondoAn / nAn : 0;
  const saltoL = nAn && nIn ? sumaAn / nAn - sumaIn / nIn : 0;
  medidas.haloFraccion = +fracHalo.toFixed(4);
  medidas.haloSaltoL = +saltoL.toFixed(2);
  if (fracHalo > HALO_FRACCION && saltoL > HALO_SALTO_L)
    motivos.push(
      `halo: ${(fracHalo * 100).toFixed(1)} % del anillo de ${ANILLO_PX} px es fondo claro (+${saltoL.toFixed(1)} L* sobre el interior)`,
    );

  // (b) Huecos: transparencia que no toca la orilla de la imagen.
  const visto = new Uint8Array(n);
  const pila = [];
  const sembrar = (i) => {
    if (!m[i] && !visto[i]) (visto[i] = 1), pila.push(i);
  };
  for (let x = 0; x < W; x += 1) sembrar(x), sembrar((H - 1) * W + x);
  for (let y = 0; y < H; y += 1) sembrar(y * W), sembrar(y * W + W - 1);
  const inundar = () => {
    let k = 0;
    while (pila.length) {
      const i = pila.pop();
      k += 1;
      const x = i % W;
      if (x > 0) sembrar(i - 1);
      if (x < W - 1) sembrar(i + 1);
      if (i >= W) sembrar(i - W);
      if (i < n - W) sembrar(i + W);
    }
    return k;
  };
  inundar();
  const minHueco = Math.max(HUECO_MIN_PX, Math.round(area * HUECO_FRACCION));
  let mayor = 0, huecos = 0;
  for (let i = 0; i < n; i += 1) {
    if (m[i] || visto[i]) continue;
    sembrar(i);
    const k = inundar();
    mayor = Math.max(mayor, k);
    if (k >= minHueco) huecos += 1;
  }
  medidas.huecoMayorPx = mayor;
  medidas.huecos = huecos;
  if (huecos)
    motivos.push(`hueco: ${huecos} zona(s) transparente(s) dentro de la prenda (la mayor, ${mayor} px)`);

  // (c) Partes cortadas.
  const cO = caja((i) => {
    const o = i * 4;
    return orig[o] < UMBRAL_BLANCO || orig[o + 1] < UMBRAL_BLANCO || orig[o + 2] < UMBRAL_BLANCO;
  }, W, H);
  const cR = caja((i) => m[i] === 1, W, H);
  if (cO && cR) {
    const ancho = cO.x1 - cO.x0 + 1, alto = cO.y1 - cO.y0 + 1;
    const lados = {
      izquierda: (cR.x0 - cO.x0) / ancho,
      derecha: (cO.x1 - cR.x1) / ancho,
      arriba: (cR.y0 - cO.y0) / alto,
      abajo: (cO.y1 - cR.y1) / alto,
    };
    for (const [lado, v] of Object.entries(lados)) {
      medidas[`corte_${lado}`] = +v.toFixed(4);
      if (v > CORTE_FRACCION)
        motivos.push(`cortada: el recorte queda ${(v * 100).toFixed(1)} % adentro por ${lado} (¿manga, cuello o bastilla?)`);
    }
  }

  // (d) Color en la prenda opaca (muestreo 1 de cada 3 px).
  let suma = 0, k = 0;
  for (let i = 0; i < n; i += 3) {
    const o = i * 4;
    if (rec[o + 3] < ALFA_INTERIOR) continue;
    suma += deltaE2000(lab(orig[o], orig[o + 1], orig[o + 2]), lab(rec[o], rec[o + 1], rec[o + 2]));
    k += 1;
  }
  const dE = k ? suma / k : 0;
  medidas.deltaE2000 = +dE.toFixed(3);
  if (dE >= DELTA_E_MAX) motivos.push(`color: ΔE2000 medio ${dE.toFixed(2)} (tope ${DELTA_E_MAX})`);

  medidas.areaPx = area;
  return { resultado: motivos.length ? "revisar" : "pasa", motivos, medidas };
}
