/* Del arte (PNG) al TrueView pegado en la prenda.
 *
 * Es la costura que usa la pantalla (por `trueview-worker.ts`) y el demo:
 *
 *   arte RGBA → bordes y regiones (`por-bordes.ts`: contornos encima,
 *               rellenos con el color medio de cada región, en mm)
 *             → puntadas (`digitalizar`)
 *             → TrueView con sombra de contacto y relieve (`pintarTrueView`)
 *
 * LA GEOMETRÍA DE COLOCACIÓN NO SE TOCA. Quien compone ya sabe dónde va el
 * arte y cuánto mide la imagen en la prenda (`anchoDeLaImagenMm`, la misma
 * cuenta de `anchoDelBordadoPct`). Aquí sólo se mide qué parte de la imagen
 * es tinta, se digitaliza la tinta a SU medida en mm (ancho de la imagen ×
 * parte entintada) y se devuelve dónde cae el TrueView en % de la imagen,
 * para que la capa nueva quede exactamente sobre la del arte.
 *
 * MÓDULO PURO: sin DOM. */

import { capasPorBordes } from "@/lib/puntadas/por-bordes";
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
  /** Regiones de relleno que salieron entre bordes. */
  regiones: number;
  /** Parte de los píxeles de borde del arte bajo una puntada de contorno. */
  bordesCubiertos: number;
};

/** Dónde va el TrueView, en % de la caja de la imagen del arte. */
export type Colocacion = {
  izquierdaPct: number;
  arribaPct: number;
  anchoPct: number;
  altoPct: number;
};

const ahora = () => (typeof performance === "undefined" ? Date.now() : performance.now());

/** Digitaliza el arte POR SUS BORDES (`por-bordes.ts`). `null` si no hay
 *  tinta.
 *
 *  NUNCA QUITA FONDO NI BLANCO POR SU CUENTA. La entrada es el arte que ya se
 *  ve en la prenda (el recorte de 4.1 con su alfa, o el PNG del catálogo tal
 *  cual): se digitaliza TODO lo que tiene alfa ≥ 128 —el mismo umbral que la
 *  vista actual (`ALFA_DENTRO`, `bordado-realista.ts`)—, el blanco interior
 *  incluido. Decidir qué es fondo es de 4.1, no de esta vista: si aquí se
 *  volviera a separar, el TrueView diría otra forma que la que se firmó
 *  (al osito de BIMBO se le iba el cuerpo blanco). */
export function digitalizarArte(
  img: ImagenRgba,
  o: { anchoDeLaImagenMm: number },
): ArteDigitalizado | null {
  const t0 = ahora();
  const seg = capasPorBordes(img, o);
  const t1 = ahora();
  if (!seg || seg.capas.length === 0) return null;
  const diseno = digitalizar(seg.capas);
  const t2 = ahora();
  const arte: ArteDigitalizado = {
    diseno,
    caja: seg.caja,
    ancho: img.width,
    alto: img.height,
    anchoTintaMm: seg.anchoTintaMm,
    msVector: t1 - t0,
    msPuntadas: t2 - t1,
    regiones: seg.regiones,
    bordesCubiertos: 0,
  };
  arte.bordesCubiertos = bordesCubiertos(arte, seg.bordes);
  return arte;
}

/** Qué parte de los píxeles de borde del arte queda bajo una puntada de
 *  contorno (cara de un objeto `encima`), con el grosor del hilo (0.42 mm,
 *  el del TrueView) y medio píxel de tolerancia. El detalle fino que no se
 *  bordara bajaría este número. */
export function bordesCubiertos(a: ArteDigitalizado, bordes: Uint8Array): number {
  const w = a.ancho;
  const h = a.alto;
  const pxPorMm = (a.caja.x1 - a.caja.x0) / a.anchoTintaMm;
  const r = 0.21 * pxPorMm + 0.5;
  const marca = new Uint8Array(w * h);
  const pinta = (x: number, y: number) => {
    const xa = Math.max(0, Math.floor(x - r));
    const xb = Math.min(w - 1, Math.ceil(x + r));
    const ya = Math.max(0, Math.floor(y - r));
    const yb = Math.min(h - 1, Math.ceil(y + r));
    for (let py = ya; py <= yb; py += 1)
      for (let px = xa; px <= xb; px += 1)
        if ((px + 0.5 - x) ** 2 + (py + 0.5 - y) ** 2 <= r * r) marca[py * w + px] = 1;
  };
  let previo: { x: number; y: number } | null = null;
  for (const c of a.diseno.comandos) {
    const p = { x: a.caja.x0 + c.x * pxPorMm, y: a.caja.y0 + c.y * pxPorMm };
    if (c.tipo !== "stitch") {
      previo = c.tipo === "jump" ? p : null;
      continue;
    }
    const o = c.objeto === undefined ? undefined : a.diseno.objetos[c.objeto];
    if (previo && o?.encima && c.capa === "cara") {
      const pasos = Math.max(1, Math.ceil(Math.hypot(p.x - previo.x, p.y - previo.y) / 0.5));
      for (let k = 0; k <= pasos; k += 1)
        pinta(previo.x + ((p.x - previo.x) * k) / pasos, previo.y + ((p.y - previo.y) * k) / pasos);
    }
    previo = p;
  }
  let total = 0;
  let cubiertos = 0;
  for (let i = 0; i < w * h; i += 1)
    if (bordes[i]) {
      total += 1;
      if (marca[i]) cubiertos += 1;
    }
  return total ? cubiertos / total : 1;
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
> & { regiones: number; bordesCubiertos: number };
