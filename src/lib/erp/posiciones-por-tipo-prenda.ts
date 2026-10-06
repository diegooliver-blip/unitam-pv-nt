import catalogo from "@/../datos-reales/derivados/erp-posiciones-por-tipo-prenda.json";

/* POSICIONES POR TIPO DE PRENDA · pvuPosicionPrenda (Estatus = 1), el mismo
 * filtro de spu_PosicionesPorTipoPrenda_Sel(@pIdTipoPrenda)
 * (erp-posiciones-por-tipo-prenda.json). Es lo que alimenta xmlPosiciones del
 * alta (LogosRepository.XMLPartidas): IdPosicionPrenda, ClavePosic, Lin, SubLin,
 * IdClase, IdTipoPrenda.
 *
 * LO QUE NO ESTÁ: el Id_TipoPrenda de un MODELO. pvuTiposPrenda se agrupa por
 * clase y grupo, no por SKU; con sólo la clase quedan varios tipos candidatos
 * (p. ej. PT_BLUSA: Casual, Ejecutiva, Línea de oro). Por eso una posición del
 * pedido (lin+sublin+clave) da una lista de filas candidatas y no una sola:
 * es hueco declarado, no se elige el tipo a ojo. Puro.
 *
 * NOTA DE TAMAÑO: el JSON pesa ~0.9 MB; este módulo NO se importa desde el
 * armador del alta (que corre en la tablet) sino desde las evals y el servidor. */

const COL = catalogo.columnas;
const i = (n: string) => COL.indexOf(n);

export type PosicionPorTipoPrenda = {
  id: number;
  posicion: string;
  linea: string;
  sublinea: string;
  clase: string;
  tipoPrenda: number;
  region: number | null;
  cDiametro: string | null;
  vDiametro: number | null;
  girado: number | null;
  descripcion: string | null;
};

type Fila = (string | number | null)[];
export const POSICIONES_POR_TIPO: readonly PosicionPorTipoPrenda[] = (catalogo.filas as Fila[]).map(
  (f) => ({
    id: Number(f[i("id")]),
    posicion: String(f[i("posicion")]),
    linea: String(f[i("linea")]),
    sublinea: String(f[i("sublinea")]),
    clase: String(f[i("clase")]),
    tipoPrenda: Number(f[i("tipoPrenda")]),
    region: f[i("region")] == null ? null : Number(f[i("region")]),
    cDiametro: f[i("cDiametro")] == null ? null : String(f[i("cDiametro")]),
    vDiametro: f[i("vDiametro")] == null ? null : Number(f[i("vDiametro")]),
    girado: f[i("girado")] == null ? null : Number(f[i("girado")]),
    descripcion: f[i("descripcion")] == null ? null : String(f[i("descripcion")]),
  }),
);

export const TIPOS_PRENDA: readonly {
  id: number;
  descripcion: string;
  clase: string;
  grupo: number;
  activo: boolean;
}[] = catalogo.tiposPrenda;

/** spu_PosicionesPorTipoPrenda_Sel(@pIdTipoPrenda). */
export const posicionesDelTipo = (idTipoPrenda: number): PosicionPorTipoPrenda[] =>
  POSICIONES_POR_TIPO.filter((p) => p.tipoPrenda === idTipoPrenda);

/** Tipos de prenda activos de una clase (ITMCLSCD). */
export const tiposDeLaClase = (clase: string) =>
  TIPOS_PRENDA.filter((t) => t.activo && t.clase === clase.trim().toUpperCase());

/** Las filas candidatas para una posición del pedido (`linea+sublinea+clave`,
 *  6 caracteres) en una clase. Varias = hay que saber el tipo de prenda. */
export function filasDeLaPosicion(clavePosicion: string, clase: string): PosicionPorTipoPrenda[] {
  const m = /^(\d{2})(\d{2})([A-Z0-9]{2})$/.exec(clavePosicion.trim().toUpperCase());
  if (!m) return [];
  return POSICIONES_POR_TIPO.filter(
    (p) => p.linea === m[1] && p.sublinea === m[2] && p.posicion === m[3] && p.clase === clase,
  );
}
