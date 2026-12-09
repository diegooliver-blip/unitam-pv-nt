import type { HiloDeTextoDelCliente } from "@/lib/erp/contrato-bridge";
import type { Fila } from "./adaptadores";

/* LOS HILOS DE TEXTO QUE MÁS USA EL CLIENTE (orden de Diego, 2026-12-09).
 *
 * Una sola consulta de SOLO LECTURA: los renglones de texto bordado
 * (`pvPedNombre`: nombre / depto / texto3, cada uno con su color
 * cve_colorn / cve_colord / cve_colort3 de `pvcatcolor`) de los pedidos del
 * cliente en los últimos `@meses`, sin cancelados. El SQL NO devuelve el texto
 * (nombres de personas): sólo cuenta cuántos renglones llevan cada color. La
 * serie identifica la sucursal (pvcatsucfolio), igual que en `historial.ts`.
 * Mismos filtros que SQL_PRENDAS_DEL_CLIENTE (cliente, ventana, cancelados). */
export const SQL_HILOS_DE_TEXTO_DEL_CLIENTE = `SELECT TOP 5000
  RTRIM(p.serie) + RTRIM(p.folio) AS pedido, p.fechagen AS fecha,
  RTRIM(ISNULL(n.cve_colorn, '')) AS colorn,
  RTRIM(ISNULL(n.cve_colord, '')) AS colord,
  RTRIM(ISNULL(n.cve_colort3, '')) AS colort3,
  SUM(CASE WHEN RTRIM(ISNULL(n.nombre, '')) <> '' THEN 1 ELSE 0 END) AS conNombre,
  SUM(CASE WHEN RTRIM(ISNULL(n.depto, '')) <> '' THEN 1 ELSE 0 END) AS conDepto,
  SUM(CASE WHEN RTRIM(ISNULL(n.texto3, '')) <> '' THEN 1 ELSE 0 END) AS conTexto3
FROM pvPedidos p
INNER JOIN pvPedNombre n ON n.serie = p.serie AND n.folio = p.folio
LEFT JOIN Pvcatestatus e ON p.[status] = e.clave
WHERE p.cve_cte = @cte
  AND p.fechagen >= DATEADD(month, -@meses, GETDATE())
  AND ISNULL(e.Descripcion, '') NOT LIKE '%CANCEL%'
GROUP BY p.serie, p.folio, p.fechagen, n.cve_colorn, n.cve_colord, n.cve_colort3
ORDER BY p.fechagen DESC`;

const t = (v: unknown): string => (v == null ? "" : String(v)).trim();
const n = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) && x > 0 ? x : 0;
};
const iso = (v: unknown): string => {
  if (v instanceof Date) return v.toISOString();
  const d = new Date(String(v ?? ""));
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
};

/** Filas (pedido, fecha, los tres colores y cuántos renglones con texto) → un
 *  renglón por `cve_color`: renglones bordados, pedidos distintos y la fecha
 *  más reciente. Un color vacío o un renglón sin texto no cuentan. Orden: el
 *  más usado primero. */
export function adaptarHilosDeTexto(filas: Fila[]): HiloDeTextoDelCliente[] {
  const grupos = new Map<
    string,
    { cveColor: string; renglones: number; pedidos: Set<string>; ultimaFecha: string }
  >();
  for (const f of filas) {
    const pedido = t(f["pedido"]).toUpperCase();
    if (!pedido) continue;
    const fecha = iso(f["fecha"]);
    for (const [color, cuantos] of [
      [t(f["colorn"]), n(f["conNombre"])],
      [t(f["colord"]), n(f["conDepto"])],
      [t(f["colort3"]), n(f["conTexto3"])],
    ] as const) {
      const cve = color.toUpperCase();
      if (!cve || cuantos === 0) continue;
      const g = grupos.get(cve) ?? {
        cveColor: cve,
        renglones: 0,
        pedidos: new Set<string>(),
        ultimaFecha: "",
      };
      g.renglones += cuantos;
      g.pedidos.add(pedido);
      if (fecha > g.ultimaFecha) g.ultimaFecha = fecha;
      grupos.set(cve, g);
    }
  }
  return [...grupos.values()]
    .map((g) => ({
      cveColor: g.cveColor,
      renglones: g.renglones,
      pedidos: g.pedidos.size,
      ultimaFecha: g.ultimaFecha,
    }))
    .sort(
      (a, b) =>
        b.renglones - a.renglones ||
        b.pedidos - a.pedidos ||
        b.ultimaFecha.localeCompare(a.ultimaFecha) ||
        a.cveColor.localeCompare(b.cveColor),
    );
}
