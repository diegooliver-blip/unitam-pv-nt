/* GENERADO, no se edita a mano. Medidas dudosas del ERP (plan de calibración v2 §3.3):
 * filas de pvuPosicionPrendaDetalle (bordado, sublínea 01/03, Estatus 1) cuyo ancho o alto
 * está 5 veces o más lejos de la moda de su serie (misma posición, todas las tallas).
 * Fuente: consulta outliers.sql contra el ERP vivo, 2026-11-18 (solo SELECT).
 * Uso: para DIBUJAR se toma la moda con el aviso «medida dudosa del ERP»; para VALIDAR se
 * respeta el valor del ERP tal cual, porque el NT valida contra él
 * (UscImagenPrendaPosicion.cs:640). Se reportan a Bordados; no se corrigen en silencio. */

export type MedidaDudosa = {
  idPosicionPrenda: number;
  clave: string;
  idTipoPrenda: number;
  talla: string;
  /** [ancho, alto] en cm tal como los trae el ERP. */
  erp: readonly [number | null, number | null];
  /** [ancho, alto] en cm: la moda de la serie de la posición. */
  moda: readonly [number | null, number | null];
  filasEnLaSerie: number;
};

export const AVISO_MEDIDA_DUDOSA = "medida dudosa del ERP";

export const MEDIDAS_DUDOSAS: readonly MedidaDudosa[] = [
  {
    idPosicionPrenda: 3543,
    clave: "0801HE",
    idTipoPrenda: 19,
    talla: "58",
    erp: [27, 1],
    moda: [27, 12],
    filasEnLaSerie: 17,
  },
  {
    idPosicionPrenda: 5991,
    clave: "0801NR",
    idTipoPrenda: 120,
    talla: "XL",
    erp: [0.5, 5],
    moda: [8.5, 5],
    filasEnLaSerie: 7,
  },
  {
    idPosicionPrenda: 3898,
    clave: "0801US",
    idTipoPrenda: 46,
    talla: "0S",
    erp: [270, 24],
    moda: [27, 24],
    filasEnLaSerie: 7,
  },
  {
    idPosicionPrenda: 1685,
    clave: "0801Z4",
    idTipoPrenda: 46,
    talla: "4L",
    erp: [27, 2],
    moda: [27, 27],
    filasEnLaSerie: 8,
  },
  {
    idPosicionPrenda: 145,
    clave: "0803WC",
    idTipoPrenda: 2,
    talla: "3L",
    erp: [20, 2],
    moda: [20, 20],
    filasEnLaSerie: 7,
  },
  {
    idPosicionPrenda: 849,
    clave: "0803QF",
    idTipoPrenda: 13,
    talla: "0S",
    erp: [2, 16],
    moda: [2, 1.6],
    filasEnLaSerie: 20,
  },
  {
    idPosicionPrenda: 849,
    clave: "0803QF",
    idTipoPrenda: 13,
    talla: "28",
    erp: [2, 16],
    moda: [2, 1.6],
    filasEnLaSerie: 20,
  },
  {
    idPosicionPrenda: 3970,
    clave: "0803R0",
    idTipoPrenda: 81,
    talla: "CH",
    erp: [13, 22],
    moda: [13, 2],
    filasEnLaSerie: 5,
  },
  {
    idPosicionPrenda: 5990,
    clave: "0803I9",
    idTipoPrenda: 52,
    talla: "38",
    erp: [0.5, 3],
    moda: [8.5, 3],
    filasEnLaSerie: 13,
  },
  {
    idPosicionPrenda: 5274,
    clave: "0803NU",
    idTipoPrenda: 5,
    talla: "3L",
    erp: [27, 2],
    moda: [27, 27],
    filasEnLaSerie: 8,
  },
];

const llave = (id: number, talla: string) => `${id}|${talla.trim().toUpperCase()}`;
const INDICE = new Map(MEDIDAS_DUDOSAS.map((m) => [llave(m.idPosicionPrenda, m.talla), m]));

/** La medida dudosa de esa posición en esa talla, o null si la del ERP es coherente. */
export const medidaDudosa = (
  idPosicionPrenda: number | undefined,
  talla: string,
): MedidaDudosa | null =>
  idPosicionPrenda == null ? null : (INDICE.get(llave(idPosicionPrenda, talla)) ?? null);
