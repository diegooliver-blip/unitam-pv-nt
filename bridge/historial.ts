import type { CompraAnterior, PedidoDelErp, PrendaCompradaDelErp } from "@/lib/erp/contrato-bridge";
import type { Fila } from "./adaptadores";

/* HISTORIAL DE COMPRAS (v45 · 2026-10-06) · adaptadores puros.
 *
 * Fuentes (leídas en vivo de sys.sql_modules el 2026-10-06; las tres pasan la
 * guarda de solo lectura):
 *   - Spu_Pedidos_Lkp(@TextoBusqueda, @Cliente, @Usuario): el buscador de
 *     «Consulta pedido» del NT (BuscadorPedidosRepository.cs:17-20). Columnas:
 *     ID (serie+folio), Fecha, Clave, Cliente, Total, Agente, … RFC. El RFC y el
 *     nombre NO se copian.
 *   - spu_pvCatSucursal_Usuario_Lkp(@pCve_Usuario): cve_sucursal + serie
 *     (pvcatsucfolio tipo 'P'). El ID del pedido no trae sucursal y
 *     spu_Pedidos_Sel la exige; la serie la identifica (ConsultaPedido usa la
 *     misma tabla: spu_ConsultaPedido, «pvcatsucfolio … serie = SUBSTRING(@Pedido,1,2)»).
 *   - spu_Pedidos_Sel(@pCve_Sucursal, @pSerie, @pFolio): lo que el NT carga al
 *     abrir un pedido. rs0 encabezado (trae RFC, dirección y correos: NO se
 *     copian), rs1 pvPedNombre, rs2 pvPedMod, rs3 pvPedNomMod, rs4 pvPedKitLog.
 *
 * Los textos (pvPedNombre) cuelgan de pvPedNomMod.num_part (4 dígitos), y
 * pvPedNomMod.kit es el num_part de la partida (3 dígitos): así se amarran.
 */

const t = (v: unknown): string => (v == null ? "" : String(v)).trim();
const n = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
/** Bandera del ERP: bit, 1/0 o 'S'/'N'. */
const si = (v: unknown): boolean => v === true || v === 1 || /^(S|SI|1|TRUE)$/i.test(t(v));
const iso = (v: unknown): string => {
  if (v instanceof Date) return v.toISOString();
  const d = new Date(String(v ?? ""));
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
};

/** ¿La partida es prenda (se cuenta y se puede volver a pedir)? Clase PT_ que
 *  no sea CONCEPT (digitalización, flete, servicios). */
export const esPrendaDelPedido = (clase: string): boolean =>
  /^PT_/.test(clase) && clase !== "PT_CONCEPT";

/** Las filas de Spu_Pedidos_Lkp, ya ordenadas por fecha (desc), en serie/folio. */
export function adaptarListaDePedidos(
  filas: Fila[],
): { serie: string; folio: string; fecha: string; total: number }[] {
  return filas
    .map((f) => {
      const id = t(f["ID"]);
      return {
        serie: id.slice(0, 2),
        folio: id.slice(2),
        fecha: iso(f["Fecha"]),
        total: n(f["Total"]),
      };
    })
    .filter((p) => p.serie.length === 2 && p.folio.length > 0)
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
}

/** serie → cve_sucursal de spu_pvCatSucursal_Usuario_Lkp. */
export function adaptarSeries(filas: Fila[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const f of filas) {
    const serie = t(f["serie"]);
    if (serie && !m.has(serie)) m.set(serie, t(f["cve_sucursal"]));
  }
  return m;
}

/** spu_Pedidos_Sel → el detalle, sólo con lo que «Comprar otra vez» necesita. */
export function adaptarPedido(rs: Fila[][]): PedidoDelErp | null {
  const enc = rs[0]?.[0];
  if (!enc) return null;
  const nombres = rs[1] ?? [];
  const partidas = rs[2] ?? [];
  const nomMod = rs[3] ?? [];
  const kitLog = rs[4] ?? [];
  /* Un mismo consecutivo de nombre puede colgar de varias partidas (el SP
   * agrupa por partida, nombre, SKU y MC: textos-bordados.md N3), así que se
   * guardan TODAS sus filas, no la última. */
  const filasDeKit = new Map<string, Fila[]>();
  for (const f of nomMod) {
    const k = t(f["kit"]);
    filasDeKit.set(k, [...(filasDeKit.get(k) ?? []), f]);
  }
  const nombrePorNum = new Map<string, Fila>();
  for (const x of nombres) nombrePorNum.set(t(x["num_part"]), x);
  const todoMc = si(enc["mc"]);
  return {
    serie: t(enc["serie"]),
    folio: t(enc["folio"]),
    sucursal: t(enc["cve_sucursal"]),
    fecha: iso(enc["fechagen"]),
    total: n(enc["total"]),
    status: t(enc["status"]),
    estatus: t(enc["Estatus"]),
    partidas: partidas.map((p) => {
      const numPart = t(p["num_part"]);
      const clave = t(p["clave"]);
      return {
        numPart,
        clave,
        descripcion: t(p["descripcion"]),
        talla: t(p["talla"]),
        cantidad: n(p["cantidad"]),
        lista: t(p["cve_lp"]),
        clase: t(p["clase"]),
        logos: kitLog
          .filter((l) => t(l["num_part"]) === numPart && t(l["clave"]) === clave)
          .map((l) => ({
            logo: t(l["logo"]),
            descripcion: t(l["DescripcionLogotipo"]),
            posicion: t(l["cve_posic"]),
            linea: t(l["cve_linea"]),
            sublinea: t(l["cve_sublinea"]),
            descripcionPosicion: t(l["DescripcionPosicion"]),
            claveTamano: t(l["cve_logotipo"]).toUpperCase(),
            cantidad: n(l["cantidad"]),
            conNombre: l["ValidarNombres"] === true || l["ValidarNombres"] === 1,
          })),
        piezasMangaCorta: todoMc
          ? n(p["cantidad"])
          : (filasDeKit.get(numPart) ?? [])
              .filter((f) => si(f["mc"]))
              .reduce((a, f) => a + n(f["Cantidad"] ?? f["cantidad"]), 0),
        textos: (filasDeKit.get(numPart) ?? [])
          .map((f) => ({ f, x: nombrePorNum.get(t(f["num_part"])) }))
          .filter((y): y is { f: Fila; x: Fila } => !!y.x)
          .map(({ f, x }) => ({
            ...(f["Cantidad"] != null || f["cantidad"] != null
              ? { cantidad: n(f["Cantidad"] ?? f["cantidad"]) }
              : {}),
            mangaCorta: todoMc || si(f["mc"]),
            renglones: [
              { texto: t(x["nombre"]), letra: t(x["cve_letran"]), color: t(x["cve_colorn"]) },
              { texto: t(x["depto"]), letra: t(x["cve_letrad"]), color: t(x["cve_colord"]) },
              { texto: t(x["texto3"]), letra: t(x["cve_letrat3"]), color: t(x["cve_colort3"]) },
            ].filter((r) => r.texto !== ""),
          }))
          .filter((x) => x.renglones.length > 0),
      };
    }),
  };
}

/** El resumen de una tarjeta a partir del detalle. */
export function resumirPedido(p: PedidoDelErp): CompraAnterior {
  const prendas = p.partidas.filter((x) => esPrendaDelPedido(x.clase));
  return {
    serie: p.serie,
    folio: p.folio,
    sucursal: p.sucursal,
    fecha: p.fecha,
    total: p.total,
    status: p.status,
    estatus: p.estatus,
    piezas: prendas.reduce((a, x) => a + Math.round(x.cantidad), 0),
    modelos: [...new Set(prendas.map((x) => x.clave.slice(0, 13)))],
  };
}

/* v44 · «LO QUE SUELE COMPRAR» (Diego, 2026-11-30) · solo lectura.
 *
 * Una sola consulta en lugar de un spu_Pedidos_Sel por pedido. Columnas
 * tomadas de spu_Pedidos_Sel (sys.sql_modules, leído en vivo el 2026-10-06):
 *  - encabezado: pvPedidos.cve_cte, fechagen, [status] ⋈ Pvcatestatus.clave →
 *    Descripcion (el «Estatus» del historial). Cancelado = la descripción
 *    dice CANCEL, la MISMA regla que `esCancelada` (repetir-ultimo-pedido.ts):
 *    el catálogo de estatus no está en conocimiento/ y no se supone un código.
 *  - partidas: pvPedMod.clave (modelo de 13), talla, cantidad, SKU; la clase
 *    es la del SP: ISNULL(ISNULL(inv.ITMCLSCD, srv.ITMCLSCD), nin.ITMCLSCD)
 *    con inv = iv00101 de SUBSTRING(clave,1,10) ITEMTYPE 1, srv = clave+talla
 *    ITEMTYPE 5, nin = SKU (o clave+'ST' si es PROPCLI). Sólo PT_ menos
 *    PT_CONCEPT, como `esPrendaDelPedido`.
 * Agrupa por modelo, talla y pedido: el agregado por modelo y talla lo arma
 * `adaptarPrendasCompradas` (la afinidad necesita la fecha de CADA pedido).
 * Parámetros: @cte (varchar 15) y @meses (int, 1-60). TOP 5000 renglones. */
export const SQL_PRENDAS_DEL_CLIENTE = `SELECT TOP 5000
  LEFT(RTRIM(m.clave), 13) AS modelo, RTRIM(m.talla) AS talla,
  RTRIM(p.serie) + RTRIM(p.folio) AS pedido, p.fechagen AS fecha,
  SUM(m.cantidad) AS piezas
FROM pvPedidos p
INNER JOIN pvPedMod m ON m.cve_sucursal = p.cve_sucursal AND m.serie = p.serie AND m.folio = p.folio
LEFT JOIN Pvcatestatus e ON p.[status] = e.clave
LEFT JOIN unita..iv00101 inv ON inv.ITEMNMBR = SUBSTRING(m.clave, 1, 10) AND inv.ITEMTYPE = 1
LEFT JOIN unita..iv00101 srv ON srv.ITEMNMBR = (m.clave + m.talla) AND srv.ITEMTYPE = 5
LEFT JOIN unita..iv00101 nin ON nin.ITEMNMBR = CASE WHEN m.SKU LIKE '%PROPCLI%' THEN m.clave + 'ST' ELSE m.SKU END
WHERE p.cve_cte = @cte
  AND p.fechagen >= DATEADD(month, -@meses, GETDATE())
  AND ISNULL(e.Descripcion, '') NOT LIKE '%CANCEL%'
  AND RTRIM(ISNULL(ISNULL(inv.ITMCLSCD, srv.ITMCLSCD), nin.ITMCLSCD)) LIKE 'PT[_]%'
  AND RTRIM(ISNULL(ISNULL(inv.ITMCLSCD, srv.ITMCLSCD), nin.ITMCLSCD)) <> 'PT_CONCEPT'
GROUP BY LEFT(RTRIM(m.clave), 13), RTRIM(m.talla), p.cve_sucursal, p.serie, p.folio, p.fechagen
ORDER BY p.fechagen DESC`;

/** Renglones (modelo, talla, pedido, fecha, piezas) → el agregado por modelo
 *  de 13 y talla. Un modelo de menos de 13 o sin pedido no entra; las fechas
 *  ilegibles tampoco (no se inventa cuándo se compró). */
export function adaptarPrendasCompradas(filas: Fila[]): PrendaCompradaDelErp[] {
  const grupos = new Map<string, PrendaCompradaDelErp>();
  for (const f of filas) {
    const modelo = t(f["modelo"]).toUpperCase().slice(0, 13);
    const talla = t(f["talla"]).toUpperCase();
    const pedido = t(f["pedido"]).toUpperCase();
    const fecha = iso(f["fecha"]);
    const piezas = n(f["piezas"]);
    if (modelo.length !== 13 || !pedido || !fecha) continue;
    const k = `${modelo}|${talla}`;
    const g = grupos.get(k) ?? {
      modelo,
      talla,
      piezas: 0,
      pedidos: 0,
      ultimaFecha: "",
      compras: [],
    };
    const ya = g.compras.find((c) => c.pedido === pedido);
    if (ya) ya.piezas += piezas;
    else g.compras.push({ pedido, fecha, piezas });
    g.piezas += piezas;
    g.pedidos = g.compras.length;
    if (fecha > g.ultimaFecha) g.ultimaFecha = fecha;
    grupos.set(k, g);
  }
  return [...grupos.values()]
    .map((g) => ({ ...g, compras: g.compras.sort((a, b) => b.fecha.localeCompare(a.fecha)) }))
    .sort((a, b) => b.ultimaFecha.localeCompare(a.ultimaFecha) || a.modelo.localeCompare(b.modelo));
}
