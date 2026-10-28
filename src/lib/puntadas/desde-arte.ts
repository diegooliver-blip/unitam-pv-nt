/* Del arte (PNG) al TrueView pegado en la prenda.
 *
 * Es la costura que usa la pantalla (por `trueview-worker.ts`) y el demo:
 *
 *   arte RGBA → compilador vectorial (`compilarVector`, el mismo de 4.1)
 *             → capas en mm (`capasDesdeTrazo`) → puntadas (`digitalizar`)
 *             → TrueView con sombra de contacto y relieve (`pintarTrueView`)
 *
 * LA GEOMETRÍA DE COLOCACIÓN NO SE TOCA. Quien compone ya sabe dónde va el
 * arte y cuánto mide la imagen en la prenda (`anchoDeLaImagenMm`, la misma
 * cuenta de `anchoDelBordadoPct`). Aquí sólo se mide qué parte de la imagen
 * es tinta, se digitaliza la tinta a SU medida en mm (ancho de la imagen ×
 * parte entintada) y se devuelve dónde cae el TrueView en % de la imagen,
 * para que la capa nueva quede exactamente sobre la del arte.
 *
 * MÓDULO PURO: sin DOM. El compilador necesita vtracer preparado
 * (`prepararTrazador`); si no lo está, traza con su respaldo y lo declara. */

import { compilarVector } from "@/lib/vector/compilar";
import { capasDesdeTrazo } from "@/lib/puntadas/desde-compilado";
import { digitalizar, type Diseno, type Estadisticas } from "@/lib/puntadas/diseno";
import { pintarTrueView, type ImagenTrueView } from "@/lib/puntadas/trueview";

export type ImagenRgba = { data: Uint8ClampedArray; width: number; height: number };

/** Caja de la tinta en píxeles de la imagen que se compiló. */
export type CajaDeTinta = { x0: number; y0: number; x1: number; y1: number };

export type ArteDigitalizado = {
  diseno: Diseno;
  caja: CajaDeTinta;
  /** Ancho y alto de la imagen compilada (px). */
  ancho: number;
  alto: number;
  /** Ancho real de la tinta, en mm. */
  anchoTintaMm: number;
  msVector: number;
  msPuntadas: number;
};

/** Dónde va el TrueView, en % de la caja de la imagen del arte. */
export type Colocacion = {
  izquierdaPct: number;
  arribaPct: number;
  anchoPct: number;
  altoPct: number;
};

const ahora = () => (typeof performance === "undefined" ? Date.now() : performance.now());

/** ¿La imagen trae fondo opaco? Se mira la orilla: si casi toda es opaca, el
 *  arte no viene recortado (un logotipo del catálogo del ERP sobre blanco) y
 *  hay que quitar el fondo antes de trazar, o se bordaría un rectángulo. */
export function traeFondoOpaco(img: ImagenRgba): boolean {
  const { data, width: w, height: h } = img;
  let opacos = 0;
  let total = 0;
  const mira = (x: number, y: number) => {
    total += 1;
    if (data[(y * w + x) * 4 + 3]! >= 250) opacos += 1;
  };
  for (let x = 0; x < w; x += 1) {
    mira(x, 0);
    mira(x, h - 1);
  }
  for (let y = 1; y < h - 1; y += 1) {
    mira(0, y);
    mira(w - 1, y);
  }
  return total > 0 && opacos / total > 0.9;
}

export function cajaDeTinta(trazo: {
  capas: readonly { contornos: readonly { puntos: readonly { x: number; y: number }[] }[] }[];
}): CajaDeTinta | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const c of trazo.capas)
    for (const k of c.contornos)
      for (const p of k.puntos) {
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
  return Number.isFinite(x0) && x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
}

/** Compila el arte y lo digitaliza. `null` si el trazo no encontró tinta. */
export function digitalizarArte(
  img: ImagenRgba,
  o: {
    anchoDeLaImagenMm: number;
    /** Permiso para quitar el fondo si la imagen lo trae opaco. */
    quitarFondo: boolean;
  },
): ArteDigitalizado | null {
  const t0 = ahora();
  const compilado = compilarVector(img, {
    /* Se pide quitar el fondo sólo si de verdad lo trae: un PNG ya recortado
     * pasa tal cual (su alfa ya dice qué es tinta). */
    quitarFondo: o.quitarFondo && traeFondoOpaco(img),
    chequeoDeBordabilidad: false,
  });
  const t1 = ahora();
  const caja = cajaDeTinta(compilado.trazo);
  if (!caja) return null;
  const anchoTintaMm = (o.anchoDeLaImagenMm * (caja.x1 - caja.x0)) / img.width;
  const capas = capasDesdeTrazo(compilado.trazo, anchoTintaMm);
  if (capas.length === 0) return null;
  const diseno = digitalizar(capas);
  const t2 = ahora();
  return {
    diseno,
    caja,
    ancho: img.width,
    alto: img.height,
    anchoTintaMm,
    msVector: t1 - t0,
    msPuntadas: t2 - t1,
  };
}

/** Pinta el TrueView sobre tela y calcula dónde cae sobre la imagen. */
export function trueviewSobreTela(
  a: ArteDigitalizado,
  o: { dpi: number; supermuestreo?: number },
): { imagen: ImagenTrueView; colocacion: Colocacion; msTrueView: number } {
  const t0 = ahora();
  const imagen = pintarTrueView(a.diseno, {
    dpi: o.dpi,
    supermuestreo: o.supermuestreo ?? 2,
    sobreTela: true,
  });
  return { imagen, colocacion: colocacionDe(a, imagen), msTrueView: ahora() - t0 };
}

/** Píxeles de la imagen por mm de la tinta: el diseño (0,0) es la esquina de
 *  la tinta y el TrueView empieza en `origenMm`. */
export function colocacionDe(a: ArteDigitalizado, tv: ImagenTrueView): Colocacion {
  const k = (a.caja.x1 - a.caja.x0) / a.anchoTintaMm;
  const izquierda = a.caja.x0 + tv.origenMm.x * k;
  const arriba = a.caja.y0 + tv.origenMm.y * k;
  return {
    izquierdaPct: (100 * izquierda) / a.ancho,
    arribaPct: (100 * arriba) / a.alto,
    anchoPct: (100 * (tv.width / tv.pxPorMm) * k) / a.ancho,
    altoPct: (100 * (tv.height / tv.pxPorMm) * k) / a.alto,
  };
}

/** La resolución del TrueView para una caja de `pxEnPantalla` que representa
 *  `anchoMm`. Escalones fijos para que la caché sirva entre vistas. */
export function dpiPara(pxEnPantalla: number, anchoMm: number): number {
  const deseado = (pxEnPantalla * 25.4) / Math.max(1, anchoMm);
  const escalones = [48, 72, 96, 128, 160];
  return escalones.find((e) => e >= deseado) ?? escalones[escalones.length - 1]!;
}

export type ResumenDePuntadas = Pick<
  Estadisticas,
  "puntadas" | "trims" | "colores" | "anchoMm" | "altoMm" | "piezasJuntadas"
>;
