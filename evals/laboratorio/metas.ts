/* LABORATORIO · las metas de v38, con nombre. El corredor las lee de aquí. */

/** hayLogo correcto en ≥ 97 % de los casos. */
export const META_HAY_LOGO = 0.97;
/** En los casos sin logo, cuántos logotipos inventados se toleran: cero. */
export const META_INVENTADOS_EN_SIN_LOGO = 0;
/** IoU de caja que cuenta como acierto, y en qué parte de los casos con logo. */
export const IOU_CAJA_ACIERTO = 0.85;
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
