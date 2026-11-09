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

export async function ventasPorModelo(mesesTexto: string | null) {
  const meses = Math.min(MAX_MESES, Math.max(1, Math.trunc(Number(mesesTexto ?? 12)) || 12));
  const c: ConsultaSql = {
    nombre: "ventas-por-modelo",
    texto: SQL_VENTAS_POR_MODELO,
    parametros: [{ nombre: "meses", tipo: "int", valor: meses }],
    timeoutMs: 180_000,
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
