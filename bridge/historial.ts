import type { CompraAnterior, PedidoDelErp } from "@/lib/erp/contrato-bridge";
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
