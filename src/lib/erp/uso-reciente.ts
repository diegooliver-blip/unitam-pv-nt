/* Lo más vendido y las posiciones más usadas de los últimos 6 meses, leídos del
 * ERP (datos-reales/derivados/uso-reciente-6m.json). Mientras `_meta.pendiente`
 * sea true no hay ranking: quien lo pinte lo dice (placeholder honesto) y nunca
 * rellena con un orden inventado. */
import datos from "../../../datos-reales/derivados/uso-reciente-6m.json";

export type MetaUsoReciente = {
  fuente: string;
  desde: string | null;
  hasta: string | null;
  generado: string | null;
  pendiente: boolean;
  motivo?: string;
};

/** `modelo` es el modelo de 13 caracteres del catálogo (p. ej. PLCSTPCJ6316C). */
export type ModeloVendido = { modelo: string; piezas: number };

export const META_USO_RECIENTE: MetaUsoReciente = datos._meta;

/** Más vendido primero. Vacío mientras el dato esté pendiente. */
export const MODELOS_MAS_VENDIDOS: readonly ModeloVendido[] =
  datos.modelosMasVendidos as ModeloVendido[];

const USOS = datos.usosDePosicion as Record<string, number>;

/** Veces que se usó la posición exacta (`PosicionEspecifica.clave`) en 6 meses; null si no hay dato. */
export const usosRecientesDePosicion = (clave: string): number | null =>
  META_USO_RECIENTE.pendiente ? null : (USOS[clave] ?? 0);
