import limites from "@/../datos-reales/negocio/limites-bordado.json";
import tamanos from "@/../datos-reales/negocio/tamanos-logotipo.json";
import { POSICIONES_BORDADO } from "@/lib/datos-reales";
import { topePorClave } from "@/lib/aro-posicion";
import type { Tope } from "@/lib/posicion-talla";

/* Los límites del bordado, y qué tanto de ellos conocemos.
 *
 * v32 pidió esta matriz y la dejó vacía. v33 mandaba crear doce ranuras de
 * frente y tres de espalda con todos los máximos en `null`. Al leer el repo y el
 * ERP resultó que **los máximos no faltan: están completos**. Lo que falta es
 * otra cosa, y este archivo la separa en dos capas para que el reporte de
 * cobertura diga la verdad en vez de un 0 % que no corresponde a nada.
 *
 *  - CAPA CATÁLOGO. Las reglas de medida reales: 131 posiciones, 9 548
 *    combinaciones posición × talla, **todas con medida**. Es lo que valida si
 *    el logotipo cabe. Ya se leía con `topePorClave()`.
 *  - CAPA PREVISUALIZACIÓN. Las casillas tocables del dibujo de la prenda: doce
 *    de frente y tres de espalda (Diego, 2026-09-15). El conteo es real; sus
 *    coordenadas y su correspondencia con las claves del catálogo son lo único
 *    que de verdad está en cero.
 *
 * Escribir quince ranuras vacías encima del catálogo habría creado una segunda
 * fuente de verdad que contradice la primera, y el reporte habría dicho "0 % de
 * restricciones cargadas" mientras el repo tenía 9 548 renglones de ellas.
 */

/** El nombre con el que v32 pidió esta función. Es `topePorClave()`: no se
 *  duplicó la lectura, se le puso el nombre que el prompt esperaba. */
export const maximoPara = (clave: string): Tope | null => topePorClave(clave);

/* ── La capa de previsualización ─────────────────────────────────────────── */

export type Vista = "frente" | "espalda";

export type RanuraDePrevisualizacion = {
  posicion: number;
  vista: Vista;
  nombreRegion: string | null;
  poscTop: number | null;
  poscLeft: number | null;
  clavesCatalogo: readonly string[];
  maxAncho: number | null;
  maxAlto: number | null;
  maxDiametro: number | null;
  estado: "REAL" | "PENDIENTE";
};

export const RANURAS_FRENTE = limites.ranurasPrevisualizacion.frente as RanuraDePrevisualizacion[];
export const RANURAS_ESPALDA = limites.ranurasPrevisualizacion
  .espalda as RanuraDePrevisualizacion[];
export const RANURAS: readonly RanuraDePrevisualizacion[] = [...RANURAS_FRENTE, ...RANURAS_ESPALDA];

/** Una ranura sin máximo cargado se puede VER, pero no afirma que el logotipo
 *  quepa. La previsualización se marca como no validada. */
export const ranuraValidada = (r: RanuraDePrevisualizacion): boolean =>
  r.maxAncho != null || r.maxAlto != null || r.maxDiametro != null;

export const MOTIVO_NO_VALIDADA =
  "Esta vista previa todavía no se puede validar: falta la restricción de tamaño de esta posición. Se ve dónde quedaría, no se promete que quepa.";

/* ── Aros y áreas, que sí son reales ─────────────────────────────────────── */

/** Lista cerrada del ERP (`spu_MedidasAros_Lkp`). Un ancho o alto que sea aro y
 *  no esté aquí, el ERP lo rechaza. */
export const AROS: readonly number[] = limites.aros.valores;

export type AreaDeMedida = { ancho: number; alto: number };

/** Áreas de medida por tipo de logotipo (`spu_MedidasAreas_Lkp`). No confundir
 *  con las áreas de color del mapa de hilos: eso es otra cosa y el ERP no la
 *  tiene. */
export function areasDeTipoLogotipo(idTipoLogo: number): AreaDeMedida[] {
  const tabla = limites.areasDeMedida.porTipoLogotipo as Record<
    string,
    { tipo: string; areas: AreaDeMedida[] }
  >;
  return tabla[String(idTipoLogo)]?.areas ?? [];
}

/** Tope de puntos del manual de medidas (`Spu_LimitePuntosManualMed_Sel`). */
export const LIMITE_PUNTOS_MANUAL_MEDIDAS: number = limites.limitePuntosManualMedidas.puntos;

/* ── El tamaño del logotipo ──────────────────────────────────────────────── */

export type TamanoDeLogotipo = {
  nombre: string;
  ancho: number | null;
  alto: number | null;
  unidad: string;
  claveTamano: string | null;
  estado: string;
};

export const TAMANOS: readonly TamanoDeLogotipo[] = tamanos.tamanos as TamanoDeLogotipo[];

/** La medida de un tamaño sale del dato, nunca de una constante en un
 *  componente. `8 × 7.6` existe una sola vez en el repo, y es en
 *  `datos-reales/negocio/tamanos-logotipo.json`. */
export function medidaDeTamano(nombre: string): { ancho: number; alto: number } | null {
  const t = TAMANOS.find((x) => x.nombre === nombre.toLowerCase());
  if (!t || t.ancho == null || t.alto == null) return null;
  return { ancho: t.ancho, alto: t.alto };
}

/** No sabemos si la medida de un tamaño es FIJA o es su TOPE. Hasta que Diego lo
 *  confirme se trata como tope, y la pantalla lo dice en vez de callárselo.
 *
 *  La evidencia que inclina la balanza: el ERP valida siempre por exceso y nunca
 *  por defecto (`Spu_ValMedLogoXPedido`). Un tamaño fijo habría exigido
 *  igualdad. Es evidencia fuerte, no confirmación. */
export const TAMANO_ES_FIJO_O_MAXIMO: "FIJO" | "MAXIMO" | "SIN_CONFIRMAR" = "SIN_CONFIRMAR";

export const MOTIVO_TAMANO_MAXIMO =
  "Es la medida máxima de este tamaño. Falta confirmar con UNITAM si además es fija.";

/* ── El reporte de cobertura ─────────────────────────────────────────────── */

export type Cobertura = {
  catalogo: {
    tiposDePrendaConDatos: number;
    posiciones: number;
    clavesDistintas: number;
    combinacionesPosicionTalla: number;
    combinacionesConMedida: number;
    porcentajeConMedida: number;
  };
  previsualizacion: {
    ranurasConocidas: number;
    frente: number;
    espalda: number;
    ranurasMapeadas: number;
    porcentajeMapeado: number;
  };
  faltaDeVerdad: readonly string[];
};

/** Se cuenta sobre los datos que de verdad están cargados, no sobre el archivo:
 *  si alguien vacía el catálogo, el reporte lo dice. */
export function cobertura(): Cobertura {
  const catalogo: readonly {
    clave: string;
    ancho: number | null;
    alto: number | null;
    diametro: number | null;
  }[] = POSICIONES_BORDADO;
  const claves = new Set(catalogo.map((p) => p.clave));
  const conMedida = catalogo.filter(
    (p) => p.ancho != null || p.alto != null || p.diametro != null,
  ).length;
  const mapeadas = RANURAS.filter((r) => r.clavesCatalogo.length > 0).length;
  const c = limites.cobertura.catalogo;
  return {
    catalogo: {
      tiposDePrendaConDatos: c.tiposDePrendaConDatos,
      posiciones: catalogo.length,
      clavesDistintas: claves.size,
      combinacionesPosicionTalla: c.combinacionesPosicionTalla,
      combinacionesConMedida: c.combinacionesConMedida,
      porcentajeConMedida:
        catalogo.length === 0 ? 0 : Math.round((conMedida / catalogo.length) * 100),
    },
    previsualizacion: {
      ranurasConocidas: RANURAS.length,
      frente: RANURAS_FRENTE.length,
      espalda: RANURAS_ESPALDA.length,
      ranurasMapeadas: mapeadas,
      porcentajeMapeado: RANURAS.length === 0 ? 0 : Math.round((mapeadas / RANURAS.length) * 100),
    },
    faltaDeVerdad: limites.cobertura.loQueFaltaDeVerdad,
  };
}

/** El reporte en texto, para leerlo sin abrir el JSON. */
export function reporteDeCobertura(): string {
  const c = cobertura();
  return [
    `Catálogo de posiciones: ${c.catalogo.posiciones} posiciones (${c.catalogo.clavesDistintas} claves distintas), ${c.catalogo.porcentajeConMedida} % con medida.`,
    `Combinaciones posición × talla: ${c.catalogo.combinacionesConMedida} de ${c.catalogo.combinacionesPosicionTalla}.`,
    `Tipos de prenda con datos: ${c.catalogo.tiposDePrendaConDatos}.`,
    `Previsualización: ${c.previsualizacion.ranurasConocidas} ranuras conocidas (${c.previsualizacion.frente} de frente, ${c.previsualizacion.espalda} de espalda), ${c.previsualizacion.porcentajeMapeado} % mapeadas al catálogo.`,
    ...c.faltaDeVerdad.map((f) => `Falta: ${f}`),
  ].join("\n");
}
