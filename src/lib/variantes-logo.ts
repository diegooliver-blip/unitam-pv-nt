import { clavesDelCatalogoErp } from "@/lib/catalogo-oficial";
import { FILAS, ordenDeTamano } from "@/lib/variantes-matriz";
import type { TamanoBordado } from "@/lib/bordado";

/* R3 · Un logotipo no es una imagen: es una VARIANTE = técnica × tamaño.
 *
 * Fuente: las colaboradoras (proceso-01, 2026-09-11) dijeron que el mismo
 * logotipo existe una vez por combinación de técnica y tamaño, y que elegir mal
 * la variante cambia lo que produce el área de bordado. Leyendo el ERP
 * (`PedidoItemPersonalizacion` tiene `IdTipoLogotipo` + `ClaveTamanio`) se
 * confirmó que así está modelado allá también.
 *
 * LO QUE ESTE MÓDULO ARREGLA, y es un error real que se estaba cometiendo:
 * la pantalla ofrecía los MISMOS tres tamaños para todas las técnicas. Pero la
 * Lista de Precios OFICIAL dice otra cosa, y es asimétrica:
 *
 *   Bordado, Bordado con Aplicación,
 *   Bordado dry action, Parche .......... Chico · Mediano · Grande
 *   Gorra .............................. Chico · Mediano          (NO hay Grande)
 *   Impreso, Vinil ..................... Chico · Mediano · Grande · Extra Grande
 *
 * Es decir: se le estaba ofreciendo "Grande" a una gorra —que no existe y el
 * ERP rechazaría— y se le estaba escondiendo "Extra Grande" a quien pide
 * impreso o vinil. Las dos cosas se arreglan leyendo el dato en vez de
 * escribir la lista a mano.
 *
 * DOS FUENTES REALES, Y CADA UNA HACE LO SUYO. Las pruebas de este módulo
 * destaparon que no coinciden, y la diferencia es legítima:
 *
 *   - `derivados/tamanos-logotipos-precios.json` (39 renglones, del Excel
 *     SKUsPosicionesTamanosLogos) es quien dice QUÉ COMBINACIONES EXISTEN.
 *     Es la autoridad sobre la matriz.
 *   - La Lista de Precios OFICIAL (25 artículos de la clase LOGOS, en
 *     `src/lib/precios.ts`) es quien dice CUÁNTO CUESTAN.
 *
 * No todas las combinaciones de la primera tienen precio en la segunda. Eso no
 * se tapa: `sinPrecio()` las señala, y la pantalla lo dice.
 */

/** Los nombres de tamaño tal como los escribe la Lista de Precios OFICIAL. */
export const TAMANOS_REALES = [...new Set(FILAS.map((f) => f["Tamaño"]))]
  .filter(Boolean)
  .sort((a, b) => orden(a) - orden(b));

function orden(t: string): number {
  return ordenDeTamano(t);
}

/** Las técnicas que existen de verdad, del Excel de SKUs. */
export const TIPOS_LOGO = [...new Set(FILAS.map((f) => f.Tipo))].sort();

/** Los tamaños que EXISTEN para esa técnica. Vacío si la técnica no existe. */
export function tamanosDe(tipo: string): string[] {
  return [...new Set(FILAS.filter((f) => f.Tipo === tipo).map((f) => f["Tamaño"]))]
    .filter(Boolean)
    .sort((a, b) => orden(a) - orden(b));
}

/** Combinaciones que EXISTEN pero que la Lista de Precios OFICIAL no cotiza.
 * Se declaran; no se ocultan ni se les inventa precio.
 *
 * SE PREGUNTA POR LA CLAVE, no por el texto de la técnica (2026-09-15). Antes
 * se buscaba en la lista de precios un artículo cuya descripción cayera en esta
 * técnica y este tamaño, y eso marcaba como «sin precio» cuatro combinaciones
 * que sí están cotizadas —Bordado/Mediano y las tres de Bordado con
 * Aplicación—, y que en el pedido se cobraban en CERO. Ahora se pregunta si
 * alguna de las claves que el ERP acepta para esta variante está en la lista.
 * Quedan dos sin cotizar de verdad: Impreso y Vinil en Extra Grande. */
export function sinPrecio(tipo: string, tamano: string): boolean {
  if (!varianteExiste(tipo, tamano)) return false;
  return !clavesDelCatalogoErp(tipo, tamano).some((c) => c.enListaOficial);
}

/** ¿Esta combinación de técnica y tamaño existe de verdad? */
export function varianteExiste(tipo: string, tamano: string): boolean {
  return FILAS.some((f) => f.Tipo === tipo && f["Tamaño"] === tamano);
}

/* ── Puente con el enum interno ──────────────────────────────────────────
 *
 * El flujo interno usa un enum en minúsculas heredado de PRUEBA 1. El catálogo
 * real usa los nombres de arriba. Se traduce en un solo lugar para que el día
 * que el enum se retire no haya que buscar conversiones por todo el repo.
 */

export const NOMBRE_TAMANO: Record<TamanoBordado, string> = {
  chico: "Chico",
  mediano: "Mediano",
  grande: "Grande",
};

export const TAMANO_DESDE_NOMBRE: Record<string, TamanoBordado> = {
  Chico: "chico",
  Mediano: "mediano",
  Grande: "grande",
  // "Extra Grande" no tiene equivalente en el enum interno: se declara abajo.
};

/** Tamaños reales de una técnica que el flujo interno TODAVÍA no puede ofrecer.
 *
 * Hoy es "Extra Grande" en Impreso y Vinil. No se ofrece porque el enum interno
 * no lo contempla y darle un factor de escala para la vista previa sería
 * inventar una medida. Se declara en pantalla en vez de desaparecerlo. */
export function tamanosNoOfrecidos(tipo: string): string[] {
  return tamanosDe(tipo).filter((t) => !(t in TAMANO_DESDE_NOMBRE));
}

/** Las opciones de tamaño que se le muestran a la vendedora para esa técnica:
 * las que existen en el catálogo Y el flujo interno sabe componer. */
export function opcionesTamanoDe(tipo: string): { valor: TamanoBordado; etiqueta: string }[] {
  return tamanosDe(tipo)
    .filter((t) => t in TAMANO_DESDE_NOMBRE)
    .map((t) => ({ valor: TAMANO_DESDE_NOMBRE[t]!, etiqueta: t }));
}

/* ── Lo que técnica × tamaño NO alcanza a decir ────────────────────────────
 *
 * HALLAZGO. Una combinación de técnica y tamaño no identifica un artículo: hay
 * combinaciones con DOS y TRES artículos distintos, con precios distintos. Y
 * `servicioLogo()` devuelve el primero que encuentra, así que la plataforma
 * cobra uno de ellos sin que nadie haya elegido cuál:
 *
 *   Bordado / Chico ... LG002A "2 logotipo bordado chico"      $48.28  ← cobra
 *                       LG003A "3 logotipo bordado chico"     $116.38
 *   Parche / Grande ... LG002D parche franquicia grande       $123.28  ← cobra
 *                       LG004D parche grande                  $123.28
 *                       LG005D parche 50 a 75 mil puntadas    $163.79
 *   Parche / Chico .... LG001D parche franquicia chico         $45.69  ← cobra
 *                       LG003D parche chico                    $45.69
 *   Bordado texto ..... LG006A "1 bordado texto"               $31.90  ← cobra
 *                       LG007A "2 bordado texto 1 y texto 2"   $50.00
 *
 * Y en la matriz de SKUs aparece además la gorra 3D (LG020A, $77.59) contra la
 * gorra normal (LG014A, $38.79), que es la que se cobra.
 *
 * Esto no se arregla solo desde el código: hay que decidir CÓMO se le pregunta
 * a la vendedora cuál artículo es —cuántos logotipos lleva la prenda, si es
 * franquicia, si pasa de 50 mil puntadas—. Mientras tanto se declara, que es lo
 * único honesto: la pantalla puede decir que hay más de un artículo y cuál está
 * cobrando.
 */

export type ArticuloVariante = { sku: string; descripcion: string };

/** Los artículos que el ERP acepta para esta combinación.
 *
 * Salen del catálogo del ERP, no de leer descripciones: «2 LOGOTIPO BORDADO
 * CHICO» es el artículo de DOS logotipos y no tiene nada que hacer en la
 * variante de uno solo. */
export function articulosDe(tipo: string, tamano: string): ArticuloVariante[] {
  return clavesDelCatalogoErp(tipo, tamano).map((c) => ({
    sku: c.clave,
    descripcion: c.descripcion,
  }));
}

/** true cuando la combinación no basta para saber qué se está cobrando. */
export function varianteAmbigua(tipo: string, tamano: string): boolean {
  return articulosDe(tipo, tamano).length > 1;
}

/** Todas las combinaciones ambiguas del catálogo, para poder auditarlas. */
export function variantesAmbiguas(): { tipo: string; tamano: string; skus: string[] }[] {
  const porCombinacion = new Map<string, string[]>();
  for (const fila of FILAS) {
    const llave = `${fila.Tipo}\u0000${fila["Tamaño"]}`;
    porCombinacion.set(llave, [...(porCombinacion.get(llave) ?? []), fila.Clave]);
  }
  return [...porCombinacion.entries()]
    .filter(([, skus]) => skus.length > 1)
    .map(([llave, skus]) => {
      const [tipo = "", tamano = ""] = llave.split("\u0000");
      return { tipo, tamano, skus };
    });
}
