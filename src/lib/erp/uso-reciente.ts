/* Lo más vendido y las posiciones más usadas de los últimos 6 meses, leídos del
 * ERP (datos-reales/derivados/uso-reciente-6m.json). Mientras `_meta.pendiente`
 * sea true no hay ranking: quien lo pinte lo dice (placeholder honesto) y nunca
 * rellena con un orden inventado. */
import datos from "../../../datos-reales/derivados/uso-reciente-6m.json";
import porPrenda from "../../../datos-reales/derivados/uso-por-prenda-6m.json";
import porModeloJson from "../../../datos-reales/derivados/uso-por-prenda-talla-6m.json";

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

/* NIVEL MODELO Y TALLA (Diego, 2026-10-26: «la posición que más se utiliza para
 * esa prenda, en esa talla, de ese modelo y ese tipo de tela»). Mismo export,
 * agrupado por la clave completa de pvPedKitLog (`uso-por-prenda-talla-6m.json`).
 * HUECO DECLARADO: el 2026-10-26 `pvPedKitLog.clave` trae 13 caracteres
 * (modelo + color), SIN talla, así que `porModeloTalla` vino vacío; la talla
 * se consulta primero y, sin dato, cae al modelo, al genérico y al general. */
const USOS_POR_MODELO = porModeloJson.porModelo as Record<string, Record<string, number>>;
const USOS_POR_MODELO_TALLA = porModeloJson.porModeloTalla as Record<
  string,
  Record<string, number>
>;

export function usosDePosicionEnLaPrenda(
  sku: string,
  talla?: string | null,
): {
  usos: (clave: string) => number | null;
  fuente: "prenda" | "general";
  /** De qué nivel salió el orden: modelo+talla, modelo (13), genérico (10). */
  nivel: "talla" | "modelo" | "generico" | "general";
} {
  const S = sku.trim().toUpperCase();
  const T = (talla ?? "").trim().toUpperCase();
  if (!META_USO_POR_PRENDA.pendiente) {
    const deTalla = T ? USOS_POR_MODELO_TALLA[`${S.slice(0, 13)}|${T}`] : undefined;
    if (deTalla) return { usos: (c) => deTalla[c] ?? 0, fuente: "prenda", nivel: "talla" };
    const deModelo = S.length >= 13 ? USOS_POR_MODELO[S.slice(0, 13)] : undefined;
    if (deModelo) return { usos: (c) => deModelo[c] ?? 0, fuente: "prenda", nivel: "modelo" };
  }
  const propios = USOS_POR_PRENDA[S.slice(0, 10)];
  if (!propios || META_USO_POR_PRENDA.pendiente)
    return { usos: usosRecientesDePosicion, fuente: "general", nivel: "general" };
  return { usos: (clave) => propios[clave] ?? 0, fuente: "prenda", nivel: "generico" };
}
