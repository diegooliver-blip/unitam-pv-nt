/* Los parámetros del motor de puntadas, con su fuente.
 *
 * NINGUNO ES DE UNITAM. Todos salen de documentación publicada de terceros
 * (Wilcom, fabricantes de hilo, guías de digitalizadores) y están reunidos en
 * `docs/investigacion-logotipo/03-requisitos-de-bordado.md`. Nadie los ha
 * medido en las máquinas, agujas, hilos ni telas de UNITAM; por eso cada uno
 * dice `origen: "externo"`. Cuando el área de Bordado confirme o corrija un
 * número, se cambia aquí y su `origen` pasa a "unitam" con la fuente.
 *
 * Están en un objeto y no regados por el código para que una corrida se pueda
 * repetir con otros valores (`{ ...CONFIG_POR_OMISION, tatamiEspaciadoMm: 0.4 }`)
 * y para que el reporte pueda decir con qué se digitalizó. */

export type OrigenDelParametro = "externo" | "unitam";

export type ConfigDePuntadas = {
  /** Distancia entre filas del relleno tatami. Wilcom trae 0.38 mm por omisión
   *  («Mastering basic stitch types: satin and tatami»); con hilo 40 rara vez se
   *  baja de 0.40 mm (Impressions Magazine, «Preventing Embroidery Digitizing
   *  Disasters», parte 2). */
  tatamiEspaciadoMm: number;
  /** Largo de la puntada del tatami. Wilcom: 4 mm por omisión (mismo artículo). */
  tatamiLargoMm: number;
  /** Desfase entre filas, en fracción del largo. Con 1/3 las perforaciones de
   *  tres filas seguidas no caen en la misma columna y no se abre un surco. */
  tatamiDesfase: number;
  /** Ángulo del tatami en grados. 45° es el ángulo de relleno más común en las
   *  guías: no coincide con el hilo de la tela ni con el de la máquina. */
  tatamiAnguloGrados: number;
  /** Distancia entre perforaciones del MISMO lado del satín (pico a pico,
   *  como la define Ink/Stitch: «zig-zag spacing … peak-to-peak»): el zig y el
   *  zag quedan a la mitad. 0.40 mm (Wilcom, mismo artículo; Ink/Stitch). */
  satinEspaciadoMm: number;
  /** Ancho máximo de columna satín. Wilcom parte el satín a 7 mm («Auto Split»)
   *  y sugiere no pasar de 10 mm; A&E da 1.5–8 mm. Se usa 7 mm: lo que pase de
   *  ahí se borda en tatami, como hace el «Auto Split». */
  satinMaxMm: number;
  /** Debajo de este ancho no hay columna satín que cubra: se borda en corrida.
   *  A&E: «< 1 mm usually done with a running stitch». */
  corridaMaxAnchoMm: number;
  /** Largo de la puntada corrida (contorno, base, traslado). Guías: 2–2.5 mm. */
  corridaLargoMm: number;
  /** Corrida «frijol» (cada puntada ida-vuelta-ida): línea más gruesa para
   *  contornos finos. Apagada por omisión. */
  corridaFrijol: boolean;
  /** Largo de la puntada de la base (tatami y zigzag). Guías: 2.5–3.5 mm. */
  baseLargoMm: number;
  /** Compensación de tirón por orilla. Absolute Digitizing: +0.15 mm en satín
   *  de 2 mm, +0.25–0.30 mm en 5–6 mm, hasta +0.40 mm en piqué. Se usa 0.25. */
  compensacionMm: number;
  /** Cuánto se mete la base dentro de la orilla. Impressions Magazine: ≥ 0.40 mm. */
  baseMetidaMm: number;
  /** Espaciado de la base tatami (perpendicular a la cara). Guías: 1.5–3 mm. */
  baseTatamiEspaciadoMm: number;
  /** Satín por debajo de este ancho: base de corrida al centro. Encima y hasta
   *  `baseOrillaHastaMm`, corrida de orilla; más ancho, zigzag. Es la escalera
   *  de las guías citadas en la documentación de fuentes de Wilcom. */
  baseCentroHastaMm: number;
  baseOrillaHastaMm: number;
  /** Separación de las filas del zigzag de base. */
  baseZigzagEspaciadoMm: number;
  /** Un salto más largo que esto se corta (trim). Guías: 2–3 mm; abajo de eso
   *  la máquina pasa el hilo de una forma a otra sin cortar. */
  trimDesdeMm: number;
  /** Tope físico de una puntada (Wilcom: 12.5 mm, `bordabilidad.json`) y de un
   *  movimiento DST de un solo registro (12.1 mm). Se usa 12.0 y no 12.1:
   *  al redondear a décimas, una puntada de 12.1 podría salir de 12.2. */
  puntadaMaximaMm: number;
  /** Puntadas más cortas que esto se descartan: la aguja cae en el mismo hoyo. */
  puntadaMinimaMm: number;
  /** Velocidad de máquina y tiempos muertos, sólo para estimar el tiempo de
   *  bordado. Máquinas comerciales de cabeza múltiple: 700–1000 ppm; cada
   *  corte y cada cambio de hilo, unos segundos. Externo y sin confirmar. */
  puntadasPorMinuto: number;
  segundosPorTrim: number;
  segundosPorCambioDeHilo: number;
  /** CRITERIOS PROPIOS DEL MOTOR (2026-10-28), no de una fuente publicada:
   *  salen de mirar el TrueView de BIMBO y de las fotos de entrenamiento, y
   *  se cambian aquí si Bordado dice otra cosa.
   *
   *  Satín de anillo sólo si el ancho de la columna no cambia más de esto
   *  (percentil 90 / percentil 10). Más, y el satín se abre en abanico. */
  anilloVariacionMaxima: number;
  /** Y, si la pared pasa de `anilloAnchoLibreMm`, sólo si la orilla del hueco
   *  mide al menos esta parte de la de afuera: más corta, y las puntadas
   *  convergen hacia el hueco (abanico). */
  anilloRazonMinima: number;
  anilloAnchoLibreMm: number;
  /** Una pieza de menos de este área (mm²) es del tamaño de dos o tres
   *  puntadas: casi siempre es la orilla suavizada entre dos colores que el
   *  trazo partió en islas. Si toca otra pieza (a `juntarHastaMm`), se junta
   *  con ella: la cubre la compensación y el grueso del hilo vecino, y se
   *  ahorra el corte de ir y venir. Aislada, se borda. */
  piezaMinimaMm2: number;
  juntarHastaMm: number;
  /** En los bordes (`detalle`), hasta qué grosor va en corrida: el ancho de un
   *  hilo (0.42 mm en el TrueView). Más grueso, satín angosto: una corrida por
   *  las dos orillas dejaría el centro del borde sin hilo. */
  corridaDetalleMm: number;
  origen: OrigenDelParametro;
};

export const CONFIG_POR_OMISION: ConfigDePuntadas = {
  tatamiEspaciadoMm: 0.38,
  tatamiLargoMm: 4,
  tatamiDesfase: 1 / 3,
  tatamiAnguloGrados: 45,
  satinEspaciadoMm: 0.4,
  satinMaxMm: 7,
  corridaMaxAnchoMm: 1,
  corridaLargoMm: 2.5,
  corridaFrijol: false,
  baseLargoMm: 3,
  compensacionMm: 0.25,
  baseMetidaMm: 0.4,
  baseTatamiEspaciadoMm: 2,
  baseCentroHastaMm: 3,
  baseOrillaHastaMm: 5,
  baseZigzagEspaciadoMm: 2,
  trimDesdeMm: 3,
  puntadaMaximaMm: 12,
  puntadaMinimaMm: 0.3,
  puntadasPorMinuto: 800,
  segundosPorTrim: 4,
  segundosPorCambioDeHilo: 6,
  anilloVariacionMaxima: 2,
  anilloRazonMinima: 0.75,
  anilloAnchoLibreMm: 3.5,
  piezaMinimaMm2: 1,
  juntarHastaMm: 0.6,
  corridaDetalleMm: 0.45,
  origen: "externo",
};
