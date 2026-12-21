import {
  derivarTamano,
  NOMBRE_ID_TAMANO,
  type IdTamano,
  type TipoLogotipo,
} from "@/lib/logo-compilador";

/* CAJAS INTELIGENTES DE MEDIDA (Diego, 2026-10-13): «que el usuario tenga la
 * libertad de definir un ancho y alto para un logotipo, y que automáticamente
 * se defina cuál es la clasificación de tamaño en la que entra».
 *
 * La clasificación NO se decide aquí: es `derivarTamano` (CalculaTamanoLogotipo,
 * `ManualMedidasEditor.cs:1828-1899`), la MISMA que usan el ajuste, el alta al
 * NT y el JSON del pedido. Este módulo sólo la explica en palabras de mostrador:
 * qué tamaño sale, con qué rangos se compara y por qué no sale ninguno. Así lo
 * que dice la pantalla es lo que se cobra y lo que viaja. Puro. */

export type RangoDeTamano = { idTamano: IdTamano; nombre: string; texto: string };

export type ClasificacionDeMedida = {
  /** El tamaño del ERP, o null si la medida no cae en ninguno. */
  idTamano: IdTamano | null;
  nombre: string | null;
  /** La medida con que se compara (el lado mayor). */
  ladoMayorCm: number | null;
  /** Los rangos de ESTE tipo de bordado, de chico a grande. */
  rangos: readonly RangoDeTamano[];
  /** El tipo no deriva tamaño: en el NT lo elige una persona (`:3037-3073`). */
  seElige: boolean;
  /** Por qué no hay tamaño, en palabras de mostrador. */
  aviso: string | null;
};

const r = (idTamano: IdTamano, texto: string): RangoDeTamano => ({
  idTamano,
  nombre: NOMBRE_ID_TAMANO[idTamano],
  texto,
});

/* Cortes del bordado sobre el LADO MAYOR: ≤13 Chico (4), ≤20 Mediano (3), >20
 * Grande (2) · `CalculaTamanoLogotipo`, `ManualMedidasEditor.cs:1828-1899`
 * (`conocimiento/logotipo/03-dimensiones-y-clave.md` §2.1-2.2 y §3). Son
 * tamaños de LOGOTIPO; «CH, M, 0L, XL» son tallas de prenda. */
const BORDADO: readonly RangoDeTamano[] = [
  r(4, "hasta 13 cm"),
  r(3, "de 13.1 a 20 cm"),
  r(2, "más de 20 cm"),
];
const IMPRESO: readonly RangoDeTamano[] = [
  r(4, "hasta 13 cm"),
  r(3, "de 13.1 a 20 cm"),
  r(2, "ancho hasta 36 cm o alto hasta 38 cm"),
  r(1, "ancho hasta 38 cm o alto hasta 58 cm"),
];
const VINIL: readonly RangoDeTamano[] = [
  r(4, "hasta 13 cm"),
  r(3, "de 13.1 a 20 cm"),
  r(2, "ancho hasta 27 cm o alto hasta 22 cm"),
  r(1, "tira: ancho de 27 a 60 cm y alto hasta 2.54 cm (1 pulgada)"),
];

/** Los rangos del tipo (vacío si el tipo no deriva tamaño). */
export function rangosDelTipo(tipo: TipoLogotipo): readonly RangoDeTamano[] {
  if (tipo === 1 || tipo === 2 || tipo === 5 || tipo === 7) return BORDADO;
  if (tipo === 3) return IMPRESO;
  if (tipo === 8) return VINIL;
  return [];
}

export function clasificarMedida(
  anchoCm: number | null | undefined,
  altoCm: number | null | undefined,
  tipo: TipoLogotipo,
): ClasificacionDeMedida {
  const rangos = rangosDelTipo(tipo);
  const seElige = rangos.length === 0;
  const valida =
    anchoCm != null && altoCm != null && Number.isFinite(anchoCm) && Number.isFinite(altoCm);
  if (!valida || !(anchoCm! > 0) || !(altoCm! > 0))
    return {
      idTamano: null,
      nombre: null,
      ladoMayorCm: null,
      rangos,
      seElige,
      aviso: "Escribe el ancho y el alto en centímetros.",
    };
  const ladoMayorCm = Math.max(anchoCm!, altoCm!);
  if (seElige)
    return {
      idTamano: null,
      nombre: null,
      ladoMayorCm,
      rangos,
      seElige,
      aviso: "En este tipo de logotipo el tamaño no sale de la medida: se elige.",
    };
  const idTamano = derivarTamano(anchoCm!, altoCm!, tipo);
  return {
    idTamano,
    nombre: idTamano ? NOMBRE_ID_TAMANO[idTamano] : null,
    ladoMayorCm,
    rangos,
    seElige,
    aviso: idTamano
      ? null
      : `${anchoCm} × ${altoCm} cm no entra en ningún tamaño del ERP para este tipo de logotipo. Ajusta la medida.`,
  };
}
