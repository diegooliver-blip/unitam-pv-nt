import matriz from "@/../datos-reales/derivados/tamanos-logotipos-precios.json";

/* La matriz de variantes · quién decide qué artículo es cada técnica × tamaño
 * (2026-09-15).
 *
 * POR QUÉ EXISTE ESTE MÓDULO. Había dos fuentes contestando la misma pregunta y
 * no coincidían:
 *
 *   · `datos-reales/derivados/tamanos-logotipos-precios.json` (39 renglones,
 *     del Excel SKUsPosicionesTamanosLogos) es el catálogo del ERP: dice QUÉ
 *     CLAVE sirve para cada técnica × tamaño.
 *   · La Lista de Precios OFICIAL dice CUÁNTO CUESTA cada clave, y en todas las
 *     listas, no solo menudeo.
 *
 * Buscar la variante por el TEXTO de la descripción de la lista de precios
 * salía mal de dos maneras, las dos caras:
 *
 *   1. «2 LOGOTIPO BORDADO CHICO» se leía como «Bordado / Chico». No lo es: es
 *      el artículo de DOS logotipos. Un solo logotipo chico es LG001A ($38.79)
 *      y se estaba cobrando LG002A ($48.28).
 *   2. LG001C —«1 LOGOTIPO BORDADO MEDIANO»— quedaba clasificado bajo una sola
 *      de las tres técnicas de bordado, así que «Bordado / Mediano» aparecía
 *      SIN PRECIO y se cobraba $0, cuando el ERP lo cotiza en $54.31.
 *
 * La regla, de aquí en adelante: **la clave la decide el catálogo del ERP; el
 * precio lo decide la Lista de Precios OFICIAL.** Ninguna de las dos hace el
 * trabajo de la otra.
 *
 * Las tres técnicas de bordado comparten claves a propósito: `pvcatborimp`
 * guarda un renglón por clave con la LETRA del tipo, y la letra 'B' cubre
 * Bordado, Bordado con Aplicación y Bordado dry action. Que las tres devuelvan
 * LG001A no es un error del dato: es cómo está modelado allá.
 */

export type FilaMatriz = {
  Tipo: string;
  Tamaño: string;
  Clave: string;
  Descripcion: string;
  Precio: number;
  ListaPrecio: string;
};

export const FILAS = matriz as FilaMatriz[];

const ORDEN = ["Chico", "Mediano", "Grande", "Extra Grande"];
export const ordenDeTamano = (t: string): number => {
  const i = ORDEN.indexOf(t);
  return i === -1 ? 99 : i;
};

/** Las claves que el ERP acepta para esta variante, en el orden del catálogo.
 * Puede haber más de una, y con precios muy distintos: eso no es ruido, es la
 * ambigüedad real que hay que resolver preguntando. */
export function clavesDeVariante(tipo: string, tamano: string): FilaMatriz[] {
  return FILAS.filter((f) => f.Tipo === tipo && f["Tamaño"] === tamano);
}

export const varianteExisteEnMatriz = (tipo: string, tamano: string): boolean =>
  clavesDeVariante(tipo, tamano).length > 0;

export const TIPOS_DE_LA_MATRIZ = [...new Set(FILAS.map((f) => f.Tipo))].sort();

export const TAMANOS_DE_LA_MATRIZ = [...new Set(FILAS.map((f) => f["Tamaño"]))]
  .filter(Boolean)
  .sort((a, b) => ordenDeTamano(a) - ordenDeTamano(b));

export function tamanosDeLaMatriz(tipo: string): string[] {
  return [...new Set(FILAS.filter((f) => f.Tipo === tipo).map((f) => f["Tamaño"]))]
    .filter(Boolean)
    .sort((a, b) => ordenDeTamano(a) - ordenDeTamano(b));
}
