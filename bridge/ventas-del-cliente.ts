import type { VentasAcumuladasDelCliente } from "@/lib/erp/contrato-bridge";
import type { Fila } from "./adaptadores";

/* VENTAS ACUMULADAS DEL CLIENTE · últimos 6 meses, por mes (orden de Diego,
 * 2026-12-09). Réplica en SOLO LECTURA de `spu_VentasRFC`, la pantalla «Ventas
 * de 6 meses» del ERP (definición VIVA leída de sys.sql_modules el 2026-12-09,
 * modificada 2024-04-25). Aquí no se ejecuta el SP: son dos SELECT.
 *
 *   1. SQL_RAMA_DE_VENTAS: quién es el cliente en GP (RFC, cliente padre, si
 *      tiene hijos) y la fecha del ERP. Con eso `ramaDeVentas` elige la rama.
 *   2. SQL_VENTAS_POR_RAMA[rama]: `pvventas` por año y mes. Monto = subtotales
 *      SIN IVA, facturas menos notas de crédito (`tipo_docto = 'N'` resta);
 *      todas las sucursales; ventana `fecha >= hoy − 6 meses`.
 *
 * Las cuatro ramas del SP (el parámetro es la CLAVE del cliente):
 *   padre  · hay clientes con `CPRCSTNM = @cte`      → las ventas de sus hijos
 *   hijo   · el cliente tiene `CPRCSTNM <> ''`       → las de todo su grupo
 *   cliente· RFC genérico (XAXX… / XEXX…)            → sólo las de esa clave
 *   rfc    · el resto                                → las de todo su RFC
 *            (y esta rama además excluye `tipo_fac = 'R'`)
 * Rareza del SP que se replica: si la clave coincide con una clave de
 * `pvcatsucursal`, va directo a la rama `rfc`.
 *
 * DOS DIFERENCIAS DECLARADAS contra el SP:
 *   · Un cliente SIN RFC en GP caería en la rama `rfc` con `TXRGNNUM = ''` y
 *     sumaría a todos los clientes sin RFC: aquí se queda en sólo su clave.
 *   · El acumulado corrido y los meses sin venta se arman en TypeScript
 *     (`armarVentasAcumuladas`), no con las tablas temporales del SP.
 *
 * El RFC se usa sólo como parámetro de la segunda consulta: NO sale del bridge. */

export type RamaDeVentas = "padre" | "hijo" | "cliente" | "rfc";

/** Los RFC genéricos del SAT (público en general y extranjero). */
export const RFC_GENERICOS: readonly string[] = ["XAXX010101000", "XEXX010101000"];

export const SQL_RAMA_DE_VENTAS = `SELECT TOP 1
  RTRIM(ISNULL(c.TXRGNNUM, '')) AS rfc,
  RTRIM(ISNULL(c.CPRCSTNM, '')) AS padre,
  (SELECT COUNT(*) FROM UNITA..RM00101 h WHERE ISNULL(h.CPRCSTNM, '') = @cte) AS hijos,
  (SELECT COUNT(*) FROM pvcatsucursal s WHERE s.cve_sucursal = @cte) AS esSucursal,
  CONVERT(varchar(10), GETDATE(), 23) AS hoy
FROM (SELECT 1 AS uno) u
LEFT JOIN UNITA..RM00101 c ON c.CUSTNMBR = @cte`;

const COLUMNAS = `YEAR(a.fecha) AS anio, MONTH(a.fecha) AS mes,
  SUM(CASE WHEN a.tipo_docto = 'N' THEN a.subtotal * -1 ELSE a.subtotal END) AS monto,
  SUM(CASE WHEN a.tipo_docto = 'N' THEN -1 ELSE 1 END) AS ventas`;
const VENTANA = `AND a.fecha >= CONVERT(DATE, DATEADD(MM, -6, GETDATE()))
GROUP BY YEAR(a.fecha), MONTH(a.fecha)
ORDER BY YEAR(a.fecha) DESC, MONTH(a.fecha) DESC`;

/** Una consulta por rama, con el mismo `WHERE` que `spu_VentasRFC`. Seis meses
 *  corridos tocan a lo más 7 meses calendario: TOP 12 sobra. */
export const SQL_VENTAS_POR_RAMA: Readonly<Record<RamaDeVentas, string>> = {
  padre: `SELECT TOP 12 ${COLUMNAS}
FROM pvventas a
INNER JOIN UNITA..RM00101 b ON b.CUSTNMBR = a.id_cte
WHERE b.CPRCSTNM = @cte AND a.tipo_fac NOT IN ('G','I')
  ${VENTANA}`,
  hijo: `SELECT TOP 12 ${COLUMNAS}
FROM UNITA..RM00101 c
INNER JOIN UNITA..RM00101 b ON b.CPRCSTNM = c.CPRCSTNM
INNER JOIN pvventas a ON a.id_cte = b.CUSTNMBR
WHERE c.CUSTNMBR = @cte AND a.tipo_fac NOT IN ('G','I')
  ${VENTANA}`,
  cliente: `SELECT TOP 12 ${COLUMNAS}
FROM pvventas a
INNER JOIN UNITA..RM00101 b ON b.CUSTNMBR = a.id_cte
WHERE a.id_cte = @cte AND a.tipo_fac NOT IN ('G','I')
  ${VENTANA}`,
  rfc: `SELECT TOP 12 ${COLUMNAS}
FROM pvventas a
INNER JOIN UNITA..RM00101 b ON b.CUSTNMBR = a.id_cte
WHERE b.TXRGNNUM = @rfc AND a.tipo_fac NOT IN ('R','G','I')
  ${VENTANA}`,
};

/** De quién es la suma, como lo dice la pantalla. */
export const ALCANCE_DE_LA_RAMA: Readonly<
  Record<RamaDeVentas, VentasAcumuladasDelCliente["alcance"]>
> = { padre: "grupo", hijo: "grupo", cliente: "cliente", rfc: "rfc" };

const t = (v: unknown): string => (v == null ? "" : String(v)).trim();
const num = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const centavos = (x: number): number => Math.round(x * 100) / 100;

export type ClienteParaVentas = {
  rfc: string;
  padre: string;
  hijos: number;
  esSucursal: boolean;
  /** `GETDATE()` del ERP, AAAA-MM-DD. */
  hoy: string;
};

/** La fila de SQL_RAMA_DE_VENTAS. La consulta SIEMPRE trae una (LEFT JOIN): un
 *  cliente que no está en GP llega sin RFC ni padre, cae en la rama `cliente`
 *  y sale con sus meses en 0. `null` sólo si no llegó ninguna fila. */
export function leerClienteParaVentas(filas: Fila[]): ClienteParaVentas | null {
  const f = filas[0];
  if (!f) return null;
  return {
    rfc: t(f["rfc"]).toUpperCase(),
    padre: t(f["padre"]),
    hijos: num(f["hijos"]),
    esSucursal: num(f["esSucursal"]) > 0,
    hoy: t(f["hoy"]).slice(0, 10),
  };
}

/** La rama de `spu_VentasRFC` que le toca al cliente. */
export function ramaDeVentas(
  c: Pick<ClienteParaVentas, "rfc" | "padre" | "hijos" | "esSucursal">,
): RamaDeVentas {
  const rfc = c.rfc.trim().toUpperCase();
  /* Sin RFC no se suma «a todos los que no tienen RFC» (diferencia declarada). */
  if (c.esSucursal) return rfc ? "rfc" : "cliente";
  if (c.hijos > 0) return "padre";
  if (c.padre.trim() !== "") return "hijo";
  if (!rfc || RFC_GENERICOS.includes(rfc)) return "cliente";
  return "rfc";
}

const FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `CONVERT(DATE, DATEADD(MM, -6, hoy))`: seis meses atrás; si ese mes no tiene
 *  el día (31 → 30, 28 o 29), SQL Server toma su último día. */
export function inicioDeLaVentana(hoy: string): { anio: number; mes: number; dia: number } | null {
  const m = FECHA.exec(hoy.trim());
  if (!m) return null;
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  const indice = anio * 12 + (mes - 1) - 6;
  const a = Math.floor(indice / 12);
  const me = (indice % 12) + 1;
  const ultimo = new Date(Date.UTC(a, me, 0)).getUTCDate();
  return { anio: a, mes: me, dia: Math.min(dia, ultimo) };
}

const dos = (n: number) => String(n).padStart(2, "0");

/** Filas (anio, mes, monto, ventas) → los meses de la ventana, TODOS (el que no
 *  tuvo venta va en 0), del más reciente al más viejo, con el acumulado corrido
 *  en orden cronológico. El mes más viejo va `parcial` cuando la ventana no
 *  empieza en día 1. Una fila fuera de la ventana no cuenta. Sin una fecha del
 *  ERP legible no hay ventana: se lanza (nunca se supone la fecha). */
export function armarVentasAcumuladas(
  filas: Fila[],
  hoy: string,
  alcance: VentasAcumuladasDelCliente["alcance"],
): VentasAcumuladasDelCliente {
  const desde = inicioDeLaVentana(hoy);
  const fin = FECHA.exec(hoy.trim());
  if (!desde || !fin) throw new Error("ventas acumuladas: la fecha del ERP no se pudo leer");
  const primero = desde.anio * 12 + (desde.mes - 1);
  const ultimo = Number(fin[1]) * 12 + (Number(fin[2]) - 1);
  const porMes = new Map<number, { monto: number; ventas: number }>();
  for (const f of filas) {
    const i = Math.trunc(num(f["anio"])) * 12 + (Math.trunc(num(f["mes"])) - 1);
    if (i < primero || i > ultimo) continue;
    const g = porMes.get(i) ?? { monto: 0, ventas: 0 };
    g.monto += num(f["monto"]);
    g.ventas += Math.trunc(num(f["ventas"]));
    porMes.set(i, g);
  }
  const meses: VentasAcumuladasDelCliente["meses"] = [];
  let acumulado = 0;
  for (let i = primero; i <= ultimo; i++) {
    const g = porMes.get(i) ?? { monto: 0, ventas: 0 };
    acumulado += g.monto;
    meses.push({
      anio: Math.floor(i / 12),
      mes: (i % 12) + 1,
      monto: centavos(g.monto),
      ventas: g.ventas,
      acumulado: centavos(acumulado),
      parcial: i === primero && desde.dia > 1,
    });
  }
  return {
    alcance,
    meses: meses.reverse(),
    total: centavos(acumulado),
    desde: `${desde.anio}-${dos(desde.mes)}-${dos(desde.dia)}`,
    al: hoy.trim(),
  };
}
