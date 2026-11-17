/* La medida sale del vector, no de los píxeles.
 *
 * ÉSTA ES LA REGLA QUE ESTE ARCHIVO EXISTE PARA SOSTENER. Hoy la medida del
 * bordado se calcula sobre una máscara de píxeles (`logo-imagen.ts`), y eso
 * está bien mientras el entregable sea un JPEG. Con vector deja de estarlo: la
 * caja del SVG es la geometría real del arte y es la que Wilcom va a leer. Si
 * la pantalla declarara una medida de píxeles y el SVG trajera otra, habría dos
 * medidas del mismo logotipo, que es exactamente el error que este proyecto
 * viene a quitar.
 *
 * CABER, NO RELLENAR. El lienzo es el MÁXIMO de esa posición en esa talla
 * (`limites-bordado.ts → maximoPara`, que es `topePorClave`). El vector se
 * escala uniformemente hasta tocar el lado que se acabe primero —`contain`, no
 * `cover`— y se centra. Nunca se estira un eje más que el otro: deformar el
 * logotipo del cliente es la falta que no se comete.
 *
 * CUANDO NO HAY MÁXIMO. La posición cuyo tope no está capturado no se rellena a
 * ojo: se usa el lienzo por omisión, que es una medida REAL del catálogo —el
 * tamaño «chico» de bordado, 8 × 7.6 cm (`tamanos-logotipo.json`)— y el `Lienzo`
 * sale con `validado: false`. La pantalla lo dice y la ficha lo imprime.
 */

import { maximoPara, medidaDeTamano } from "@/lib/limites-bordado";
import type { Tope } from "@/lib/posicion-talla";
import type { Lienzo } from "@/lib/arte-vectorial";
import type { Trazo, Punto } from "@/lib/vector/trazar";

/* ── 1. El lienzo por omisión ────────────────────────────────────────────── */

const CHICO = medidaDeTamano("chico");

/** 80 × 76 mm. NO es un número inventado: es el tamaño «chico» de bordado del
 *  catálogo real, el único de los cuatro que hoy tiene medida confirmada. */
export const LIENZO_POR_OMISION = {
  anchoMm: (CHICO?.ancho ?? 8) * 10,
  altoMm: (CHICO?.alto ?? 7.6) * 10,
};

export const MOTIVO_LIENZO_POR_OMISION =
  "Esta posición todavía no tiene máximo capturado: se usó el lienzo del tamaño chico de bordado (8 × 7.6 cm) y la medida NO está validada contra el ERP.";

/** El tope del ERP, ya en milímetros y ya como caja.
 *
 * El modo `diametro` es un aro, y contra un aro el ERP compara el LADO MAYOR
 * del logotipo, no ancho contra ancho (`excedeElTope`, que cita
 * `ManualMedidasEditor.cs:684-713`). Por eso un aro se traduce a un cuadrado de
 * lado igual al diámetro: es la caja que reproduce esa misma comparación. */
export function cajaDelTope(tope: Tope): { anchoMm: number; altoMm: number } {
  switch (tope.modo) {
    case "diametro":
      return { anchoMm: tope.aroCm * 10, altoMm: tope.aroCm * 10 };
    case "diametro-en-ancho":
      return { anchoMm: tope.aroCm * 10, altoMm: tope.altoCm * 10 };
    case "diametro-en-alto":
      return { anchoMm: tope.anchoCm * 10, altoMm: tope.aroCm * 10 };
    case "ancho-y-alto":
      return { anchoMm: tope.anchoCm * 10, altoMm: tope.altoCm * 10 };
  }
}

/** El lienzo de una posición. `clave` es la clave de posición del catálogo; con
 *  `null` o con una clave que no existe se cae al lienzo por omisión, marcado. */
export function lienzoDe(clave: string | null): Lienzo {
  const tope = clave === null ? null : maximoPara(clave);
  if (!tope) {
    return {
      posicion: clave ?? "(sin posición)",
      maxAnchoMm: LIENZO_POR_OMISION.anchoMm,
      maxAltoMm: LIENZO_POR_OMISION.altoMm,
      validado: false,
    };
  }
  const caja = cajaDelTope(tope);
  return {
    posicion: clave ?? "",
    maxAnchoMm: caja.anchoMm,
    maxAltoMm: caja.altoMm,
    validado: true,
  };
}

/* ── 2. La caja del vector ───────────────────────────────────────────────── */

export type Caja = { x: number; y: number; ancho: number; alto: number };

const cajaDePuntos = (puntos: readonly Punto[]): Caja | null => {
  if (puntos.length === 0) return null;
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const p of puntos) {
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
  }
  return { x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 };
};

/** La caja del ARTE, en píxeles: sólo los contornos que de verdad se trazaron.
 *  No es la caja de la imagen; una imagen con margen blanco declararía una
 *  medida más grande que el logotipo. */
export function cajaDelTrazo(trazo: Trazo): Caja | null {
  const puntos: Punto[] = [];
  for (const capa of trazo.capas) for (const c of capa.contornos) puntos.push(...c.puntos);
  return cajaDePuntos(puntos);
}

/* ── 3. El encaje ────────────────────────────────────────────────────────── */

export type Encaje = {
  /** Cuántos milímetros mide un píxel de la imagen de entrada. */
  escalaMmPorPx: number;
  /** La caja del vector, ya escalada. **Es la medida que se declara.** */
  anchoMm: number;
  altoMm: number;
  /** Dónde queda el arte dentro del lienzo, centrado. Lo consume quien coloca
   *  el bordado sobre la prenda; el SVG entregable va ceñido al arte. */
  desplazamientoXMm: number;
  desplazamientoYMm: number;
  /** La caja en píxeles de la que se partió, para poder rehacer la cuenta. */
  cajaPx: Caja;
  lienzo: Lienzo;
  motivo: string;
};

/** Escala uniforme para CABER, y centrado. Nunca deforma y nunca rellena. */
export function encajarEnLienzo(cajaPx: Caja, lienzo: Lienzo): Encaje {
  const maxAncho = lienzo.maxAnchoMm ?? LIENZO_POR_OMISION.anchoMm;
  const maxAlto = lienzo.maxAltoMm ?? LIENZO_POR_OMISION.altoMm;

  const anchoPx = cajaPx.ancho > 0 ? cajaPx.ancho : 1;
  const altoPx = cajaPx.alto > 0 ? cajaPx.alto : 1;

  const porAncho = maxAncho / anchoPx;
  const porAlto = maxAlto / altoPx;
  const escala = Math.min(porAncho, porAlto);

  const anchoMm = anchoPx * escala;
  const altoMm = altoPx * escala;

  const lado = porAncho <= porAlto ? "ancho" : "alto";
  const motivo = lienzo.validado
    ? `El arte se escaló hasta llenar el ${lado} del lienzo de ${maxAncho.toFixed(1)} × ${maxAlto.toFixed(1)} mm y quedó de ${anchoMm.toFixed(1)} × ${altoMm.toFixed(1)} mm, centrado.`
    : `${MOTIVO_LIENZO_POR_OMISION} Con ese lienzo el arte quedaría de ${anchoMm.toFixed(1)} × ${altoMm.toFixed(1)} mm.`;

  return {
    escalaMmPorPx: escala,
    anchoMm,
    altoMm,
    desplazamientoXMm: (maxAncho - anchoMm) / 2,
    desplazamientoYMm: (maxAlto - altoMm) / 2,
    cajaPx,
    lienzo,
    motivo,
  };
}

/** De un trazo y una clave de posición, la medida declarada. `null` cuando el
 *  trazo salió vacío: sin geometría no hay medida, y eso se dice en voz alta en
 *  vez de devolver ceros. */
export function medidaDelVector(trazo: Trazo, clave: string | null): Encaje | null {
  const caja = cajaDelTrazo(trazo);
  if (!caja) return null;
  return encajarEnLienzo(caja, lienzoDe(clave));
}
