/* LABORATORIO · las metas de v38, con nombre. El corredor las lee de aquí. */

/** hayLogo correcto en ≥ 97 % de los casos. */
export const META_HAY_LOGO = 0.97;
/** En los casos sin logo, cuántos logotipos inventados se toleran: cero. */
export const META_INVENTADOS_EN_SIN_LOGO = 0;
/** IoU de caja que cuenta como acierto, y en qué parte de los casos con logo. */
export const IOU_CAJA_ACIERTO = 0.85;
/** Criterio estándar de detección: una caja con IoU < 0.5 contra el logotipo no lo detectó. Rige dos cosas: «¿hay logo?» en un caso con logo solo acierta si la caja lo tocó (decir «sí hay» señalando otra cosa es falso positivo + no encontrado), y los colores solo son «del logotipo» si se leyeron sobre él. */
export const IOU_DE_DETECCION = 0.5;
export const META_IOU_CAJA = 0.95;
/** IoU de máscara que cuenta como acierto, y en qué parte de los casos con máscara. */
export const IOU_MASCARA_ACIERTO = 0.9;
export const META_IOU_MASCARA = 0.9;
/** nColores correcto (igual a la referencia) en ≥ 90 % de los casos que la traen. */
export const META_N_COLORES = 0.9;
/** Dos corridas, mismo sha256: 100 %. */
export const META_DETERMINISMO = 1;
/** Percentil 95 del tiempo por caso, en ms. */
export const META_P95_MS = 20_000;
/** TEXTO: HUECO DECLARADO. No hay OCR en el repo; el banco trae el texto de
 *  referencia cuando se sabe, pero el pipeline no lee texto y no se inventa
 *  una métrica. Se mide cuando exista el lector. */
export const META_TEXTO: null = null;
/** Varios logos: IoU con el que una caja del pipeline cuenta como «encontró ese logotipo». */
export const IOU_EMPAREJAR = 0.5;

/* ── EL VECTOR ENTREGADO (contra la VERDAD del caso; ver metricas.ts) ──── */
/** IoU de la silueta del vector contra la forma verdadera. */
export const META_IOU_SILUETA = 0.9;
/** Orilla p95 dentro de su tolerancia (ORILLA_P95_MAXIMA de la compuerta) en esta parte de los casos. */
export const META_ORILLA_P95 = 0.9;
/** Contraformas: huecos del vector == huecos de la verdad, por color (huecos = 1). */
export const META_HUECOS_EXACTOS = 0.9;
/** Nodos del vector entregado (el mismo tope que META_DE_NODOS de post-proceso). */
export const MAX_NODOS = 300;
export const META_NODOS = 0.9;
/** Vector OFRECIDO («listo») con veredicto de la compuerta distinto de «fiel»: cero. */
export const META_OFRECIDO_NO_FIEL = 0;
/** Vector «fiel» en un caso SIN logo (el rectángulo de 4 nodos): cero. */
export const META_FIEL_SIN_LOGO = 0;
/** Un vector de a lo más estos nodos es un rectángulo: no es un logotipo. */
export const NODOS_DE_RECTANGULO = 4;

/* ── TOLERANCIAS del juez (juez.ts). Un candidato se RECHAZA si rompe una. ── */
/** Caída máxima de una métrica global (tasa), en puntos porcentuales. */
export const TOL_CAIDA_GLOBAL_PP = 1;
/** Caída máxima de una métrica dentro de una categoría o un tipo, en pp. Con
 *  grupos chicos (n=7) un solo caso ya la rompe: es a propósito, el pipeline
 *  es determinista y todo cambio es real. */
export const TOL_CAIDA_GRUPO_PP = 3;
/** El p95 del tiempo por caso puede subir a lo más esta fracción (0.2 = +20 %). */
export const TOL_SUBIDA_P95 = 0.2;
/** Logotipos inventados en sin-logo: cuántos más que la base se toleran. */
export const TOL_INVENTADOS_EXTRA = 0;
/** El determinismo no puede bajar NADA (tolerancia 0 pp). */
export const TOL_CAIDA_DETERMINISMO_PP = 0;
/** Validación: ningún chequeo (hayLogo, caja, nColores) de las 7 fotos del
 *  negocio que pasaba en la base puede dejar de pasar. */
export const VALIDACION_SIN_REGRESION = true;
/** Con --objetivo, la métrica objetivo debe mejorar al menos esto (pp; para
 *  p95, fracción de baja; para inventados, casos). */
export const MEJORA_MINIMA_OBJETIVO_PP = 0.1;

/* ── I1 · LABORATORIO HONESTO (docs/investigacion-logotipo/04 y 05) ────── */
/** Precisión de «listo»: de lo que el mostrador ofrece como listo, qué parte
 *  está bien de verdad (caja ≥ IOU_CAJA_ACIERTO, máscara ≥ IOU_MASCARA_ACIERTO
 *  cuando el caso la trae, colores a un hilo cuando se conocen). */
export const META_PRECISION_LISTO = 0.9;
/** La precisión de «listo» no puede bajar NADA (pp). */
export const TOL_CAIDA_PRECISION_LISTO_PP = 0;
/** Un color de la verdad está «a un hilo» si alguna capa entregada queda a
 *  ΔE00 ≤ esto (la misma frontera que leer-colores.ts usa para elegir hilo). */
export const DELTA_E_A_UN_HILO = 20;
/** «Colores a un hilo»: el número de capas puede diferir de la referencia en a lo más esto. */
export const HILOS_DE_HOLGURA = 1;
