/* Lo más vendido y las posiciones más usadas de los últimos 6 meses, leídos del
 * ERP (datos-reales/derivados/uso-reciente-6m.json). Mientras `_meta.pendiente`
 * sea true no hay ranking: quien lo pinte lo dice (placeholder honesto) y nunca
 * rellena con un orden inventado. */
import datos from "../../../datos-reales/derivados/uso-reciente-6m.json";
import porPrenda from "../../../datos-reales/derivados/uso-por-prenda-6m.json";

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

/* LA POPULARIDAD DE ESTA PRENDA (Diego, 2026-10-23: «la popularidad real del
 * ERP para esa prenda, no la de la polo para todas»). COUNT(*) de pvPedKitLog
 * por genérico de 10 + línea+sublínea+posición, 6 meses
 * (datos-reales/derivados/uso-por-prenda-6m.json, script
 * exportar-uso-por-prenda-6m.mjs). La prenda sin bordados en la ventana cae al
 * ranking general de arriba, y `fuente` lo dice. */
const USOS_POR_PRENDA = porPrenda.usos as Record<string, Record<string, number>>;
export const META_USO_POR_PRENDA: MetaUsoReciente = porPrenda._meta;

export function usosDePosicionEnLaPrenda(sku: string): {
  usos: (clave: string) => number | null;
  fuente: "prenda" | "general";
} {
  const propios = USOS_POR_PRENDA[sku.trim().toUpperCase().slice(0, 10)];
  if (!propios || META_USO_POR_PRENDA.pendiente)
    return { usos: usosRecientesDePosicion, fuente: "general" };
  return { usos: (clave) => propios[clave] ?? 0, fuente: "prenda" };
}
