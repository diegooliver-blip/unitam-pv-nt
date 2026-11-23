import type { ColorRgb } from "@/components/erp/bordado/portal/realista/bordado-realista";

/* EL TEXTO, PASADO POR EL MISMO MOTOR DE BORDADO QUE LOS LOGOTIPOS (2026-11-23).
 *
 * Antes el texto se dibujaba con un filtro SVG (ruido + luz) que se leía como
 * tipografía con textura, junto a un logotipo con satín, tatami, relieve y luz
 * de `bordado-realista.ts`. Ahora el bloque de texto se rasteriza a su medida
 * física (cm × `PX_POR_MM_TEXTO`) con SU letra y SU hilo por renglón, y la
 * imagen entra al motor con técnica «bordado»: las letras de un nombre bordado
 * son trazos delgados (< `SATIN_MAX_MM`), así que el motor les pone satín solo.
 *
 * Este archivo es PURO (medidas, llave de caché, caché acotada, paleta): corre
 * igual en Node (eval) y en el navegador. El rasterizado en canvas vive en
 * `texto-a-bordado-navegador.ts`.
 *
 * LA ESCALA FÍSICA NO SE TOCA: el lienzo mide exactamente `anchoCm` × `altoCm`
 * de la caja de siempre (la del viewBox de `TextoEnLaPrenda`); si el texto es
 * muy largo se baja la DENSIDAD (px por mm), nunca el tamaño en cm. */

/** Densidad del rasterizado y del cálculo: px por mm de la medida real.
 *  Segunda vuelta (2026-11-23): a 8 px/mm —el mínimo de 384 px del logotipo—
 *  la puntada se leía como cuentas; a 24 px/mm cada puntada de satín mide
 *  ~10 px y se lee hilo. `BordadoRealista` la recibe como `pxPorMm` y no la
 *  topa al lado mínimo/máximo del logotipo. */
export const PX_POR_MM_TEXTO = 24;
/** Lado máximo del lienzo; por encima se baja la densidad, no la medida. */
export const LADO_MAX_TEXTO_PX = 2400;
/** LA DENSIDAD A LA QUE SE VE (2026-11-23, texto pixelado al acercar). El
 *  bordado del texto se calcula a ~2× los px de pantalla que de verdad ocupa
 *  (ancho CSS × aumento de la lente/cámara × devicePixelRatio), en escalones
 *  de potencia de 2 —uno por caché— y con tope `PX_POR_MM_TEXTO`. Calcularlo
 *  siempre a 24 px/mm y dejar que el navegador lo achique 10–20× dejaba la
 *  puntada en dientes y la letra chica gris. Sin medida de pantalla: el tope. */
export function densidadDelTexto(pxEnPantalla: number, anchoMm: number): number {
  if (!(pxEnPantalla > 0) || !(anchoMm > 0)) return PX_POR_MM_TEXTO;
  const lado = Math.max(128, 2 ** Math.ceil(Math.log2(pxEnPantalla * 2)));
  const d = Math.min(PX_POR_MM_TEXTO, Math.max(3, lado / anchoMm));
  return Math.round(d * 100) / 100;
}
/** Separación entre puntadas del satín de la letra, en mm (0.35–0.45 en un
 *  nombre bordado real). El logotipo usa 3.5 mm en la vista
 *  (`PASO_HILO_VISTA_MM`); en una letra de 7 mm eso deja dos hilos y se veían
 *  perlas. La dirección la pone el motor: perpendicular al eje de cada trazo
 *  (gradiente de la distancia al borde), así que la puntada cruza el trazo de
 *  orilla a orilla y gira con las curvas. */
export const PASO_HILO_TEXTO_MM = 0.4;
/** Cuántos bordados de texto se guardan en memoria. */
export const TOPE_CACHE_TEXTO = 64;

export type RenglonABordar = {
  linea: string;
  /** Familia CSS de la vista previa (`familiaDeLaPrevia`). */
  familia: string;
  /** Color del hilo del renglón, «#rrggbb». */
  colorHex: string;
  /** Alto de la mayúscula, en cm (el de SU letra del ERP). */
  altoCm: number;
  /** Ancho del renglón, en cm (`anchoDelErpCm` o estimado). */
  anchoCm: number;
  /** Borde superior del renglón, en cm desde el arriba del bloque. */
  arribaCm: number;
};

export type TextoABordar = {
  renglones: RenglonABordar[];
  anchoCm: number;
  /** Alto del bloque sin el aire de acentos. */
  altoCm: number;
  /** Aire arriba (acentos) y abajo (ñ, coma), en cm: la caja = la del SVG. */
  aireArribaCm: number;
  aireAbajoCm: number;
};

export type RenglonEnLienzo = {
  linea: string;
  familia: string;
  colorHex: string;
  /** Centro horizontal, línea de base y ancho exacto, en px. */
  x: number;
  base: number;
  anchoPx: number;
  /** Tamaño de fuente en px (cuerpo, no mayúscula). */
  fuentePx: number;
};

export type LienzoDelTexto = {
  anchoPx: number;
  altoPx: number;
  pxPorMm: number;
  mmPorPx: number;
  /** Medida física de la caja completa (con aire), en mm. */
  anchoMm: number;
  altoMm: number;
  renglones: RenglonEnLienzo[];
};

/** Proporción alto de mayúscula / cuerpo de la fuente (`ALTURA_DE_MAYUSCULA`). */
const MAYUSCULA = 0.72;

/** Las medidas del lienzo: la caja física de siempre × la densidad. `null`
 *  si el bloque no tiene medida. */
export function lienzoDelTexto(t: TextoABordar): LienzoDelTexto | null {
  const altoCajaCm = t.altoCm + t.aireArribaCm + t.aireAbajoCm;
  if (!(t.anchoCm > 0) || !(altoCajaCm > 0) || t.renglones.length === 0) return null;
  const anchoMm = t.anchoCm * 10;
  const altoMm = altoCajaCm * 10;
  const pxPorMm = Math.min(PX_POR_MM_TEXTO, LADO_MAX_TEXTO_PX / Math.max(anchoMm, altoMm));
  const anchoPx = Math.max(1, Math.round(anchoMm * pxPorMm));
  const altoPx = Math.max(1, Math.round(altoMm * pxPorMm));
  /* La densidad real tras redondear, para que px × mmPorPx = mm exactos. */
  const mmPorPx = anchoMm / anchoPx;
  const k = 10 / mmPorPx; // px por cm
  return {
    anchoPx,
    altoPx,
    pxPorMm: 1 / mmPorPx,
    mmPorPx,
    anchoMm,
    altoMm,
    renglones: t.renglones.map((r) => ({
      linea: r.linea,
      familia: r.familia,
      colorHex: r.colorHex,
      x: anchoPx / 2,
      base: (t.aireArribaCm + r.arribaCm + r.altoCm) * k,
      anchoPx: r.anchoCm * k,
      fuentePx: (r.altoCm / MAYUSCULA) * k,
    })),
  };
}

/** La llave de la caché: texto, letra, hilo y tamaño de cada renglón. */
export function llaveDelTexto(t: TextoABordar): string {
  const n = (x: number) => x.toFixed(3);
  return [
    n(t.anchoCm),
    n(t.altoCm),
    n(t.aireArribaCm),
    n(t.aireAbajoCm),
    ...t.renglones.map((r) =>
      [r.linea, r.familia, r.colorHex.toLowerCase(), n(r.altoCm), n(r.anchoCm), n(r.arribaCm)].join(
        "~",
      ),
    ),
  ].join("|");
}

/** «#rgb» / «#rrggbb» → RGB; `null` si no se deja leer (no se inventa color). */
export function hexARgb(hex: string): ColorRgb | null {
  const h = hex.trim().replace(/^#/, "");
  const largo = h.length === 3 ? h.replace(/./g, (c) => c + c) : h;
  if (!/^[0-9a-f]{6}$/i.test(largo)) return null;
  return {
    r: parseInt(largo.slice(0, 2), 16),
    g: parseInt(largo.slice(2, 4), 16),
    b: parseInt(largo.slice(4, 6), 16),
  };
}

/** Los hilos del texto, sin repetir: la paleta que recibe el motor para que no
 *  invente tonos al separar regiones. */
export function paletaDelTexto(t: TextoABordar): ColorRgb[] {
  const vistos = new Set<string>();
  const paleta: ColorRgb[] = [];
  for (const r of t.renglones) {
    const c = hexARgb(r.colorHex);
    if (!c) continue;
    const k = `${c.r},${c.g},${c.b}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    paleta.push(c);
  }
  return paleta;
}

/** Caché acotada (la entrada más vieja sale primero; leer la refresca). */
export class CacheAcotada<V> {
  private mapa = new Map<string, V>();
  constructor(private readonly tope: number) {}
  get(k: string): V | undefined {
    const v = this.mapa.get(k);
    if (v !== undefined) {
      this.mapa.delete(k);
      this.mapa.set(k, v);
    }
    return v;
  }
  set(k: string, v: V): void {
    this.mapa.delete(k);
    this.mapa.set(k, v);
    while (this.mapa.size > this.tope) this.mapa.delete(this.mapa.keys().next().value as string);
  }
  get size(): number {
    return this.mapa.size;
  }
}

/** Alfa limpio: dentro (≥ 128) va el color exacto de su hilo y opaco; fuera,
 *  transparente. Sin bordes mezclados el motor no ve regiones de más. */
export function limpiarAlfa(data: Uint8ClampedArray | Uint8Array, paleta: ColorRgb[]): void {
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 128) {
      data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
      continue;
    }
    let mejor = paleta[0];
    let d0 = Infinity;
    for (const c of paleta) {
      const d = (c.r - data[i]!) ** 2 + (c.g - data[i + 1]!) ** 2 + (c.b - data[i + 2]!) ** 2;
      if (d < d0) {
        d0 = d;
        mejor = c;
      }
    }
    if (mejor) {
      data[i] = mejor.r;
      data[i + 1] = mejor.g;
      data[i + 2] = mejor.b;
    }
    data[i + 3] = 255;
  }
}
