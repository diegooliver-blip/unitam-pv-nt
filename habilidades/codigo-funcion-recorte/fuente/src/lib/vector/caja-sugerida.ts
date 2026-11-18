/* ═══════════════════════════════════════════════════════════════════════════
 * LA CAJA SUGERIDA DE «MARCA TU LOGOTIPO» · el logotipo entero, no un pedazo
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Caso FIRESA (C36, 2026-11-16): escudo con flama arriba y «FIRESA / SISTEMAS
 * CONTRA INCENDIO» abajo, sobre blanco. La red ve sólo el escudo (score 0.98),
 * el clásico sólo el texto; no coinciden y gana el clásico, así que el
 * recuadro sugerido encerraba el texto y dejaba fuera la mitad de arriba.
 *
 * Regla: cuando la foto viene SIN recortar (`aplicado = false`, la caja está
 * en las coordenadas de `preAnalisis.imagen`) y el fondo es LISO (la orilla de
 * la foto es de un solo color), la caja CRECE (nunca encoge) a la tinta: se juntan las piezas
 * de tinta que tocan la caja y, repetidamente, las que quedan a menos de
 * `HUECO_ENTRE_PIEZAS` del lado mayor de lo ya juntado. La basura lejana no
 * se junta. Sólo cambia la SUGERENCIA de la pantalla, no el recorte ni la caja
 * del pipeline. */
import type { Caja, ImagenRgba, PreAnalisis } from "@/lib/vector/pre-analisis";

/** Diferencia máxima por canal contra el fondo para que un píxel sea fondo. */
export const TINTA_CONTRA_EL_FONDO = 60;
/** Parte de la orilla que debe ser del color del fondo para llamarlo liso. */
export const ORILLA_LISA = 0.9;
/** Hueco máximo entre piezas del mismo logotipo, en fracción del lado mayor
 *  de lo ya juntado. */
export const HUECO_ENTRE_PIEZAS = 0.1;
/** Lado de la rejilla de trabajo (celdas por lado mayor). */
const CELDAS = 600;

function mediana(v: number[]): number {
  const s = [...v].sort((a, b) => a - b);
  return s[s.length >> 1] ?? 0;
}

/** Color del fondo si la orilla de la foto es lisa; si no, `null`. */
export function fondoLiso(img: ImagenRgba): [number, number, number] | null {
  const { width: w, height: h, data } = img;
  if (w < 8 || h < 8) return null;
  const banda = Math.max(1, Math.round(Math.min(w, h) * 0.01));
  const paso = Math.max(1, Math.round(Math.max(w, h) / 400));
  const px: number[] = [];
  for (let y = 0; y < h; y += paso)
    for (let x = 0; x < w; x += paso)
      if (x < banda || y < banda || x >= w - banda || y >= h - banda) px.push((y * w + x) * 4);
  const opacos = px.filter((i) => data[i + 3]! >= 128);
  if (opacos.length < px.length * ORILLA_LISA) return null;
  const c: [number, number, number] = [
    mediana(opacos.map((i) => data[i]!)),
    mediana(opacos.map((i) => data[i + 1]!)),
    mediana(opacos.map((i) => data[i + 2]!)),
  ];
  const iguales = opacos.filter(
    (i) =>
      Math.max(
        Math.abs(data[i]! - c[0]),
        Math.abs(data[i + 1]! - c[1]),
        Math.abs(data[i + 2]! - c[2]),
      ) <= TINTA_CONTRA_EL_FONDO,
  ).length;
  return iguales >= px.length * ORILLA_LISA ? c : null;
}

type Pieza = { x0: number; y0: number; x1: number; y1: number };

/** La caja `caja` crecida a las piezas de tinta vecinas (ver arriba). Devuelve
 *  la misma caja si el fondo no es liso o no hay tinta que la toque. */
export function cajaALaTintaVecina(img: ImagenRgba, caja: Caja): Caja {
  const fondo = fondoLiso(img);
  if (!fondo) return caja;
  const { width: w, height: h, data } = img;
  const s = Math.max(1, Math.ceil(Math.max(w, h) / CELDAS));
  const cw = Math.ceil(w / s);
  const ch = Math.ceil(h / s);
  /* Una celda es tinta si tiene al menos 2 píxeles lejos del fondo. */
  const cuenta = new Uint16Array(cw * ch);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3]! < 128) continue;
      const d = Math.max(
        Math.abs(data[i]! - fondo[0]),
        Math.abs(data[i + 1]! - fondo[1]),
        Math.abs(data[i + 2]! - fondo[2]),
      );
      if (d > TINTA_CONTRA_EL_FONDO) cuenta[((y / s) | 0) * cw + ((x / s) | 0)]! += 1;
    }
  const etiqueta = new Int32Array(cw * ch).fill(-1);
  const piezas: Pieza[] = [];
  const pila: number[] = [];
  for (let k = 0; k < cw * ch; k++) {
    if (cuenta[k]! < 2 || etiqueta[k]! >= 0) continue;
    const id = piezas.length;
    const p: Pieza = { x0: cw, y0: ch, x1: -1, y1: -1 };
    etiqueta[k] = id;
    pila.push(k);
    while (pila.length) {
      const q = pila.pop()!;
      const qx = q % cw;
      const qy = (q / cw) | 0;
      p.x0 = Math.min(p.x0, qx);
      p.y0 = Math.min(p.y0, qy);
      p.x1 = Math.max(p.x1, qx);
      p.y1 = Math.max(p.y1, qy);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = qx + dx;
          const ny = qy + dy;
          if (nx < 0 || ny < 0 || nx >= cw || ny >= ch) continue;
          const n = ny * cw + nx;
          if (cuenta[n]! >= 2 && etiqueta[n]! < 0) {
            etiqueta[n] = id;
            pila.push(n);
          }
        }
    }
    piezas.push(p);
  }
  const c: Pieza = {
    x0: Math.floor(caja.x / s),
    y0: Math.floor(caja.y / s),
    x1: Math.ceil((caja.x + caja.ancho) / s) - 1,
    y1: Math.ceil((caja.y + caja.alto) / s) - 1,
  };
  const hueco = (a: Pieza, b: Pieza) =>
    Math.max(0, a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1);
  const usadas = new Set<number>();
  let junta: Pieza | null = null;
  piezas.forEach((p, i) => {
    if (hueco(p, c) > 0) return;
    usadas.add(i);
    junta = junta ? unir(junta, p) : { ...p };
  });
  if (!junta) return caja;
  for (let crecio = true; crecio;) {
    crecio = false;
    const j: Pieza = junta;
    const tope = Math.max(2, HUECO_ENTRE_PIEZAS * Math.max(j.x1 - j.x0 + 1, j.y1 - j.y0 + 1));
    piezas.forEach((p, i) => {
      if (usadas.has(i) || hueco(p, junta!) > tope) return;
      usadas.add(i);
      junta = unir(junta!, p);
      crecio = true;
    });
  }
  /* SÓLO CRECE: la caja de antes queda dentro. Sobre un fondo liso de color
   * (el marco verde de 7-Eleven, el negro de Snickers) el fondo puede ser
   * parte del logotipo; encoger la caja a la tinta lo dejaría fuera. */
  const f: Pieza = junta;
  const x = Math.min(caja.x, f.x0 * s);
  const y = Math.min(caja.y, f.y0 * s);
  return {
    x,
    y,
    ancho: Math.max(caja.x + caja.ancho, Math.min(w, (f.x1 + 1) * s)) - x,
    alto: Math.max(caja.y + caja.alto, Math.min(h, (f.y1 + 1) * s)) - y,
  };
}

function unir(a: Pieza, b: Pieza): Pieza {
  return {
    x0: Math.min(a.x0, b.x0),
    y0: Math.min(a.y0, b.y0),
    x1: Math.max(a.x1, b.x1),
    y1: Math.max(a.y1, b.y1),
  };
}

/** La caja que se SUGIERE en «Marca tu logotipo», a partir del pre-análisis. */
export function cajaSugeridaDe(p: PreAnalisis): Caja | null {
  const caja = p.diagnostico.logo.caja;
  if (!caja || p.aplicado) return caja;
  if (p.imagen.width !== p.diagnostico.anchoPx || p.imagen.height !== p.diagnostico.altoPx)
    return caja;
  return cajaALaTintaVecina(p.imagen, caja);
}
