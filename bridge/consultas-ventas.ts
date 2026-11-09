import { consultorCatalogo, type ConsultaSql } from "./consultar-catalogo";

/* VENTAS POR MODELO-COLOR · solo lectura (2026-11-09, pedido de Diego para el
 * reporte de fotos: «de los modelos que se venden en los últimos 12 meses»).
 *
 * Mismas tablas que los reportes de venta del NT: `pvVentaxDia` es la venta
 * válida por día y ticket (la usa spu_ClientesNuevosVSExistentes_Grd para su
 * #VentasHistoricas) y `pvventasdet` trae las piezas por artículo (`codigo`,
 * `cantidad`), unidas por sucursal + ticket. Sólo producto terminado
 * (`ITMCLSCD LIKE 'PT_%'` en IV00101). Piezas netas: las devoluciones del
 * ticket restan si el NT las registra en negativo.
 *
 *   GET /erp/ventas-por-modelo?meses=12  → [{ sku13, piezas, tickets }] */

const MAX_MESES = 36;

export const SQL_VENTAS_POR_MODELO = `SELECT TOP 5000 SUBSTRING(d.codigo, 1, 13) AS sku13,
  SUM(d.cantidad) AS piezas,
  COUNT(DISTINCT CAST(d.cve_sucursal AS varchar(10)) + '|' + CAST(d.ticket AS varchar(30))) AS tickets
FROM UNITAM.dbo.pvventasdet d
INNER JOIN (SELECT DISTINCT x.cve_sucursal, x.ticket FROM UNITAM.dbo.pvVentaxDia x
            WHERE x.fecha >= DATEADD(month, -@meses, GETDATE())) v
  ON v.cve_sucursal = d.cve_sucursal AND v.ticket = d.ticket
INNER JOIN UNITA.dbo.IV00101 iv ON iv.ITEMNMBR = d.codigo
WHERE iv.ITMCLSCD LIKE 'PT_%' AND LEN(RTRIM(d.codigo)) > 10
GROUP BY SUBSTRING(d.codigo, 1, 13)
ORDER BY SUM(d.cantidad) DESC`;

export async function ventasPorModelo(mesesTexto: string | null) {
  const meses = Math.min(MAX_MESES, Math.max(1, Math.trunc(Number(mesesTexto ?? 12)) || 12));
  const c: ConsultaSql = {
    nombre: "ventas-por-modelo",
    texto: SQL_VENTAS_POR_MODELO,
    parametros: [{ nombre: "meses", tipo: "int", valor: meses }],
    timeoutMs: 180_000,
  };
  const filas = await (await consultorCatalogo())(c);
  return {
    status: 200,
    cuerpo: {
      datos: filas.map((f) => ({
        sku13: String(f["sku13"] ?? "").trim(),
        piezas: Number(f["piezas"] ?? 0),
        tickets: Number(f["tickets"] ?? 0),
      })),
      meses,
      fuente: "pvVentaxDia ⋈ pvventasdet (UNITAM), IV00101 PT_%",
    },
    aviso: null,
  };
}
