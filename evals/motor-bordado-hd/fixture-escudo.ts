/* Fixture del caso real del 2026-11-16 (escudo con flama, rociador con gotas
 * azules y texto rojo/negro, JPG sobre blanco): lo convierte en el ARTE
 * RECORTADO que recibe el motor HD (alfa 0 en el fondo y en las contraformas de
 * las letras; el relleno blanco del escudo y el rociador se quedan). Como el
 * recorte de producción, deja manchas blancas opacas en los rincones angostos
 * de las letras (`mancha`): el motor no debe bordarlas.
 * Sólo fixture: el recorte de producción vive en el pipeline del logotipo. */
import sharp from "sharp";
import type { ImagenRGBA } from "../../src/lib/bordado/motor-hd/nucleo";

export const RUTA_ESCUDO = "evals/logos-de-prueba/casos-reales/escudo-flama-rociador.jpeg";
/** Debajo de esta fila (en el JPG de 895×799) sólo hay texto. */
const FILA_TEXTO = 520;

export type FixtureEscudo = {
  arte: ImagenRGBA;
  /** 1 = contraforma de letra (transparente y encerrada por la letra). */
  contraforma: Uint8Array;
  /** 1 = gota azul del rociador. */
  gotaAzul: Uint8Array;
  /** 1 = blanco opaco que el recorte dejó pegado a las letras (no es diseño). */
  mancha: Uint8Array;
};

export async function cargarEscudoRecortado(): Promise<FixtureEscudo> {
  const { data, info } = await sharp(RUTA_ESCUDO)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height,
    n = w * h;
  const d = new Uint8ClampedArray(data);
  const claro = (p: number) => {
    const i = p * 4;
    const mn = Math.min(d[i]!, d[i + 1]!, d[i + 2]!),
      mx = Math.max(d[i]!, d[i + 1]!, d[i + 2]!);
    return mn > 205 && mx - mn < 40;
  };
  // La flama rompe el escudo por arriba y deja una rendija entre el contorno
  // negro y la flama: para que el relleno blanco no se vaya con el fondo, el
  // marco se inunda con la tinta engordada R px y luego se le devuelven los
  // R px de orilla.
  const R = 8;
  const tinta = new Uint8Array(n);
  for (let p = 0; p < n; p++) if (!claro(p)) tinta[p] = 1;
  const gorda = new Uint8Array(n);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!tinta[y * w + x]) continue;
      for (let dy = -R; dy <= R; dy++)
        for (let dx = -R; dx <= R; dx++) {
          const xx = x + dx,
            yy = y + dy;
          if (dx * dx + dy * dy <= R * R && xx >= 0 && yy >= 0 && xx < w && yy < h)
            gorda[yy * w + xx] = 1;
        }
    }
  const afuera = new Uint8Array(n);
  {
    const pila0 = new Int32Array(n);
    let t = 0;
    for (let p = 0; p < n; p++) {
      const x = p % w,
        y = (p / w) | 0;
      if ((x === 0 || y === 0 || x === w - 1 || y === h - 1) && !gorda[p]) {
        afuera[p] = 1;
        pila0[t++] = p;
      }
    }
    while (t) {
      const p = pila0[--t]!;
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
        if (q >= 0 && q < n && !afuera[q] && !gorda[q]) {
          afuera[q] = 1;
          pila0[t++] = q;
        }
    }
    // devolver la orilla: R pasos de crecimiento sólo sobre lo claro
    for (let k = 0; k < R + 1; k++) {
      const prev = afuera.slice();
      for (let p = 0; p < n; p++) {
        if (prev[p] || !claro(p)) continue;
        const x = p % w;
        if (
          (x > 0 && prev[p - 1]) ||
          (x < w - 1 && prev[p + 1]) ||
          (p >= w && prev[p - w]) ||
          (p < n - w && prev[p + w])
        )
          afuera[p] = 1;
      }
    }
  }
  // componentes claros 4-conexos
  const comp = new Int32Array(n).fill(-1);
  const datos: { tocaMarco: boolean; yMin: number }[] = [];
  const pila = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (comp[s] !== -1 || !claro(s)) continue;
    const c = datos.length;
    const ci = { tocaMarco: false, yMin: h };
    datos.push(ci);
    let tope = 0;
    pila[tope++] = s;
    comp[s] = c;
    while (tope) {
      const p = pila[--tope]!;
      const x = p % w,
        y = (p / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) ci.tocaMarco = true;
      if (y < ci.yMin) ci.yMin = y;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
        if (q >= 0 && q < n && comp[q] === -1 && claro(q)) {
          comp[q] = c;
          pila[tope++] = q;
        }
    }
  }
  const fondo = new Uint8Array(n),
    contraforma = new Uint8Array(n),
    gotaAzul = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    const c = comp[p]!;
    if (c < 0) continue;
    const ci = datos[c]!;
    if (ci.tocaMarco) {
      if (afuera[p]) fondo[p] = 1;
    } else if (ci.yMin >= FILA_TEXTO) {
      fondo[p] = 1;
      contraforma[p] = 1;
    }
  }
  // Manchas: blanco que el recorte dejó opaco en la zona del texto (rincones
  // de la S, la A y entre letras), como el arte de producción del 2026-11-16.
  const mancha = new Uint8Array(n);
  for (let p = 0; p < n; p++)
    if (claro(p) && !fondo[p] && Math.floor(p / w) >= FILA_TEXTO) mancha[p] = 1;
  for (let p = 0; p < n; p++) {
    const i = p * 4;
    const r = d[i]!,
      g = d[i + 1]!,
      b = d[i + 2]!;
    if (b > r + 35 && b > g + 10 && b < 200) gotaAzul[p] = 1;
    if (fondo[p]) {
      d[i + 3] = 0;
      continue;
    }
    // orilla antialias contra el fondo: alfa por cuánto se aleja del blanco
    const x = p % w;
    const junto =
      (x > 0 && fondo[p - 1]) ||
      (x < w - 1 && fondo[p + 1]) ||
      (p >= w && fondo[p - w]) ||
      (p < n - w && fondo[p + w]);
    if (junto) {
      const mn = Math.min(r, g, b);
      d[i + 3] = Math.round(255 * Math.min(1, Math.max(0.25, (255 - mn) / 160)));
    }
  }
  return { arte: { width: w, height: h, data: d }, contraforma, gotaAzul, mancha };
}
