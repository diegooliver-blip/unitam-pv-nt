import { consultorCatalogo, type ConsultaSql } from "./consultar-catalogo";

/* VENTAS POR MODELO-COLOR · solo lectura (2026-11-09, pedido de Diego para el
 * reporte de fotos: «de los modelos que se venden en los últimos 12 meses»).
 *
 * Mismas tablas que los reportes de venta del NT: `pvVentaxDia` es la venta
 * válida por día y ticket (la usa spu_ClientesNuevosVSExistentes_Grd para su
 * #VentasHistoricas), `pvventasdet` trae las piezas por artículo (`codigo`,
 * `cantidad`, `preciou`, `descto`, como en spu_CancSAT_Proc) y `pvventas` el
 * cliente (`id_cte`), unidas por sucursal + ticket. Sólo producto terminado
 * (`ITMCLSCD LIKE 'PT_%'` en IV00101).
 *
 *   GET /erp/ventas-por-modelo?meses=12
 *   → [{ sku13, piezas, importe, tickets, clientes, mesesConVenta, piezasPrevias }]
 *   `piezasPrevias` = los `meses` anteriores a la ventana (para la tendencia). */

const MAX_MESES = 36;

/* UNA SOLA CONSULTA DE VENTAS A LA VEZ (auditoría 2026-11-12). Comparten el pool
 * de 3 conexiones con precios, clientes y logotipos de las tablets: con el
 * candado, el informe ocupa como mucho una. El tope es el del pool
 * (`requestTimeout` 60 s en consultar-catalogo.ts): pedir más no lo alarga. */
export const TOPE_VENTAS_MS = 60_000;
let enCurso = false;
const OCUPADO = {
  status: 429,
  cuerpo: { error: "Ya hay una consulta de ventas en curso; espera a que termine" },
  aviso: null,
} as const;

/** Corre `f` si no hay otra consulta de ventas; si la hay, contesta 429. */
export async function unaALaVez<T>(f: () => Promise<T>): Promise<T | typeof OCUPADO> {
  if (enCurso) return OCUPADO;
  enCurso = true;
  try {
    return await f();
  } finally {
    enCurso = false;
  }
}

export const SQL_VENTAS_POR_MODELO = `SELECT TOP 5000 SUBSTRING(d.codigo, 1, 13) AS sku13,
  SUM(CASE WHEN t.fecha >= DATEADD(month, -@meses, GETDATE()) THEN d.cantidad ELSE 0 END) AS piezas,
  SUM(CASE WHEN t.fecha >= DATEADD(month, -@meses, GETDATE())
           THEN ISNULL(d.cantidad, 0) * ISNULL(d.preciou, 0) - ISNULL(d.descto, 0) ELSE 0 END) AS importe,
  COUNT(DISTINCT CASE WHEN t.fecha >= DATEADD(month, -@meses, GETDATE())
           THEN CAST(d.cve_sucursal AS varchar(10)) + '|' + CAST(d.ticket AS varchar(30)) END) AS tickets,
  COUNT(DISTINCT CASE WHEN t.fecha >= DATEADD(month, -@meses, GETDATE()) THEN p.id_cte END) AS clientes,
  COUNT(DISTINCT CASE WHEN t.fecha >= DATEADD(month, -@meses, GETDATE())
           THEN CONVERT(char(7), t.fecha, 120) END) AS mesesConVenta,
  SUM(CASE WHEN t.fecha < DATEADD(month, -@meses, GETDATE()) THEN d.cantidad ELSE 0 END) AS piezasPrevias
FROM UNITAM.dbo.pvventasdet d
INNER JOIN (SELECT x.cve_sucursal, x.ticket, MIN(x.fecha) AS fecha FROM UNITAM.dbo.pvVentaxDia x
            WHERE x.fecha >= DATEADD(month, -2 * @meses, GETDATE())
            GROUP BY x.cve_sucursal, x.ticket) t
  ON t.cve_sucursal = d.cve_sucursal AND t.ticket = d.ticket
LEFT JOIN UNITAM.dbo.pvventas p ON p.cve_sucursal = d.cve_sucursal AND p.ticket = d.ticket
INNER JOIN UNITA.dbo.IV00101 iv ON iv.ITEMNMBR = d.codigo
WHERE iv.ITMCLSCD LIKE 'PT_%' AND LEN(RTRIM(d.codigo)) > 10
GROUP BY SUBSTRING(d.codigo, 1, 13)
ORDER BY 2 DESC`;

export const ventasPorModelo = (mesesTexto: string | null) =>
  unaALaVez(() => ventasPorModeloSinCandado(mesesTexto));

async function ventasPorModeloSinCandado(mesesTexto: string | null) {
  const meses = Math.min(MAX_MESES, Math.max(1, Math.trunc(Number(mesesTexto ?? 12)) || 12));
  const c: ConsultaSql = {
    nombre: "ventas-por-modelo",
    texto: SQL_VENTAS_POR_MODELO,
    parametros: [{ nombre: "meses", tipo: "int", valor: meses }],
    timeoutMs: TOPE_VENTAS_MS,
  };
  const filas = await (await consultorCatalogo())(c);
  const n = (v: unknown) => Number(v ?? 0) || 0;
  return {
    status: 200,
    cuerpo: {
      datos: filas.map((f) => ({
        sku13: String(f["sku13"] ?? "").trim(),
        piezas: n(f["piezas"]),
        importe: Math.round(n(f["importe"]) * 100) / 100,
        tickets: n(f["tickets"]),
        clientes: n(f["clientes"]),
        mesesConVenta: n(f["mesesConVenta"]),
        piezasPrevias: n(f["piezasPrevias"]),
      })),
      meses,
      fuente: "pvVentaxDia ⋈ pvventasdet ⋈ pvventas (UNITAM), IV00101 PT_%",
    },
    aviso: null,
  };
}

/* RESUMEN DE VENTAS DESDE 2024 · sólo lectura (2026-11-09, pedido de Diego: el
 * reporte anual de 3 años). Las mismas tablas que `ventasPorModelo`; importe =
 * cantidad × preciou − descto del ticket. Cada sección es un agregado chico.
 *
 *   GET /erp/ventas-resumen?seccion=mensual|sucursal|clase|modelo|modelo-mes|cliente|dia */

const BASE_VENTAS = `FROM UNITAM.dbo.pvventasdet d
INNER JOIN (SELECT x.cve_sucursal, x.ticket, MIN(x.fecha) AS fecha FROM UNITAM.dbo.pvVentaxDia x
            WHERE x.fecha >= '20240101' GROUP BY x.cve_sucursal, x.ticket) t
  ON t.cve_sucursal = d.cve_sucursal AND t.ticket = d.ticket
LEFT JOIN UNITAM.dbo.pvventas p ON p.cve_sucursal = d.cve_sucursal AND p.ticket = d.ticket
INNER JOIN UNITA.dbo.IV00101 iv ON iv.ITEMNMBR = d.codigo
WHERE iv.ITMCLSCD LIKE 'PT_%' AND LEN(RTRIM(d.codigo)) > 10`;
const IMPORTE = `SUM(ISNULL(d.cantidad, 0) * ISNULL(d.preciou, 0) - ISNULL(d.descto, 0))`;
const TICKETS = `COUNT(DISTINCT CAST(d.cve_sucursal AS varchar(10)) + '|' + CAST(d.ticket AS varchar(30)))`;

const SECCIONES: Record<string, string> = {
  mensual: `SELECT TOP 100 YEAR(t.fecha) AS anio, MONTH(t.fecha) AS mes, SUM(d.cantidad) AS piezas,
  ${IMPORTE} AS importe, ${TICKETS} AS tickets, COUNT(DISTINCT p.id_cte) AS clientes
${BASE_VENTAS} GROUP BY YEAR(t.fecha), MONTH(t.fecha) ORDER BY 1, 2`,
  sucursal: `SELECT TOP 2000 YEAR(t.fecha) AS anio, RTRIM(d.cve_sucursal) AS sucursal, SUM(d.cantidad) AS piezas,
  ${IMPORTE} AS importe, ${TICKETS} AS tickets, COUNT(DISTINCT p.id_cte) AS clientes
${BASE_VENTAS} GROUP BY YEAR(t.fecha), RTRIM(d.cve_sucursal) ORDER BY 1, 4 DESC`,
  clase: `SELECT TOP 500 YEAR(t.fecha) AS anio, MONTH(t.fecha) AS mes, RTRIM(iv.ITMCLSCD) AS clase,
  SUM(d.cantidad) AS piezas, ${IMPORTE} AS importe
${BASE_VENTAS} GROUP BY YEAR(t.fecha), MONTH(t.fecha), RTRIM(iv.ITMCLSCD) ORDER BY 1, 2`,
  modelo: `SELECT TOP 6000 YEAR(t.fecha) AS anio, SUBSTRING(d.codigo, 1, 13) AS sku13, MAX(RTRIM(iv.ITMCLSCD)) AS clase,
  MAX(RTRIM(iv.ITEMDESC)) AS descripcion, SUM(d.cantidad) AS piezas, ${IMPORTE} AS importe, ${TICKETS} AS tickets,
  COUNT(DISTINCT p.id_cte) AS clientes
${BASE_VENTAS} GROUP BY YEAR(t.fecha), SUBSTRING(d.codigo, 1, 13) HAVING SUM(d.cantidad) > 0 ORDER BY 1, 6 DESC`,
  "modelo-mes": `WITH top_ AS (SELECT TOP 40 SUBSTRING(d.codigo, 1, 13) AS sku13
${BASE_VENTAS} GROUP BY SUBSTRING(d.codigo, 1, 13) ORDER BY ${IMPORTE} DESC)
SELECT TOP 3000 YEAR(t.fecha) AS anio, MONTH(t.fecha) AS mes, SUBSTRING(d.codigo, 1, 13) AS sku13,
  SUM(d.cantidad) AS piezas, ${IMPORTE} AS importe
${BASE_VENTAS} AND SUBSTRING(d.codigo, 1, 13) IN (SELECT sku13 FROM top_)
GROUP BY YEAR(t.fecha), MONTH(t.fecha), SUBSTRING(d.codigo, 1, 13) ORDER BY 1, 2`,
  cliente: `WITH c AS (SELECT YEAR(t.fecha) AS anio, RTRIM(p.id_cte) AS cliente, MAX(RTRIM(r.CUSTNAME)) AS nombre,
  MAX(RTRIM(r.CUSTCLAS)) AS clase_cliente, SUM(d.cantidad) AS piezas, ${IMPORTE} AS importe, ${TICKETS} AS tickets,
  ROW_NUMBER() OVER (PARTITION BY YEAR(t.fecha) ORDER BY ${IMPORTE} DESC) AS lugar
${BASE_VENTAS.replace("INNER JOIN UNITA.dbo.IV00101", "LEFT JOIN UNITA.dbo.RM00101 r ON r.CUSTNMBR = p.id_cte INNER JOIN UNITA.dbo.IV00101")}
GROUP BY YEAR(t.fecha), RTRIM(p.id_cte))
SELECT TOP 1500 anio, cliente, nombre, clase_cliente, piezas, importe, tickets FROM c WHERE lugar <= 500 ORDER BY anio, importe DESC`,
  dia: `SELECT TOP 100 YEAR(t.fecha) AS anio, DATEPART(weekday, t.fecha) AS dia, SUM(d.cantidad) AS piezas,
  ${IMPORTE} AS importe, ${TICKETS} AS tickets
${BASE_VENTAS} GROUP BY YEAR(t.fecha), DATEPART(weekday, t.fecha) ORDER BY 1, 2`,
};

export const ventasResumen = (seccion: string | null) =>
  unaALaVez(() => ventasResumenSinCandado(seccion));

async function ventasResumenSinCandado(seccion: string | null) {
  const texto = seccion ? SECCIONES[seccion] : undefined;
  if (!texto)
    return {
      status: 400,
      cuerpo: { error: `seccion: ${Object.keys(SECCIONES).join(" | ")}` },
      aviso: null,
    };
  const c: ConsultaSql = {
    nombre: `ventas-resumen-${seccion}`,
    texto,
    parametros: [],
    timeoutMs: TOPE_VENTAS_MS,
  };
  const filas = await (await consultorCatalogo())(c);
  return { status: 200, cuerpo: { datos: filas, seccion, desde: "2024-01-01" }, aviso: null };
}
