import { z } from "zod";

/* LA HOJA DEL PEDIDO COMO LA ARMA EL NT · «Vista previa» (2026-11-25).
 *
 * En el NT, «Vista previa» de un pedido (UscPedidosEdit.cs:2114) llama
 * RptPedido.ObtieneReportePDF (RptPedido.cs:101-110), que toma los datos de
 * ReportePedidoRepository.ObtenerDatosReporte (ReportePedidoRepository.cs:16-190)
 * a partir de los 8 result sets de spu_Pedidos_Rpt.
 *
 * El SP NO se ejecuta: al final INSERTA en HistCotPedImp (spu_Pedidos_Rpt.sql:419,
 * registro de impresión; decisión de Diego). El bridge corre sus SELECT en solo
 * lectura y aquí se reproduce, en código puro, lo que el SP hace con tablas
 * temporales:
 *   - el ciclo que agrupa las partidas en «personalizaciones» (#Partidas /
 *     #Personalizacion, spu_Pedidos_Rpt.sql:132-245),
 *   - la cantidad de cada personalización (:303-315),
 *   - las cantidades pedida/surtida/por surtir de cada partida (:288-291),
 *   - el precio, la observación de la posición y «Autorizado» del detalle (:346-369),
 *   - qué partidas llevan nombre bordado (#PartidasBordadoNombre, :317-341),
 * y lo que el repositorio C# hace después (texto del cliente, nombres en
 * renglones, correos, «SI/NO» de surtir parcial, teléfonos).
 *
 * DATOS PERSONALES (decisión de Diego 2026-11-25): la hoja lleva RFC, teléfono,
 * domicilio y correos como el NT, sólo en tiempo de ejecución (pantalla y PDF
 * descargado). El bridge los sirve sin snapshot ni copia local. */

type Fila = Record<string, unknown>;
const t = (v: unknown): string => (v == null ? "" : String(v)).trim();
const tn = (v: unknown): string | null => (v == null ? null : String(v));
const n = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const iso = (v: unknown): string | null => {
  if (v == null) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
const CRLF = "\r\n";

/** Comparación de SQL Server con la intercalación del ERP (CI, sin espacios al
 *  final). NULL nunca es igual a nada. */
const igualSql = (a: string | null, b: string | null): boolean =>
  a != null && b != null && a.trimEnd().toUpperCase() === b.trimEnd().toUpperCase();

/** Un renglón de #Partidas (spu_Pedidos_Rpt.sql:132-161): un logotipo
 *  (pvPedKitLog, esLogo) o una cinta (pvpedcintas) de una partida. */
export type FilaDePersonalizacion = {
  numPart: string;
  logo: string | null;
  cveLogotipo: string | null;
  precio: number | null;
  posicion: string | null;
  esLogo: boolean;
  clase: string | null;
  lin: string | null;
  sublin: string | null;
  pos: string | null;
  texto: string | null;
};

export function filaDePersonalizacion(f: Fila): FilaDePersonalizacion {
  return {
    numPart: t(f["num_part"]),
    logo: tn(f["logo"]),
    cveLogotipo: tn(f["cve_logotipo"]),
    precio: f["preciou"] == null ? null : n(f["preciou"]),
    posicion: tn(f["posicion"]),
    esLogo: f["EsLogo"] === true || n(f["EsLogo"]) === 1,
    clase: tn(f["Clase"]),
    lin: tn(f["lin"]),
    sublin: tn(f["sublin"]),
    pos: tn(f["pos"]),
    texto: tn(f["texto"]),
  };
}

export type Agrupacion = {
  /** Las personalizaciones en el orden en que el SP las crea (1, 2, …). */
  personalizaciones: { num: number; filas: FilaDePersonalizacion[] }[];
  /** num_part (como viene, «001») → NumPersonalizacion. */
  porPartida: Map<string, number>;
};

const entero = (s: string): number => {
  const x = Number.parseInt(s, 10);
  return Number.isFinite(x) ? x : NaN;
};

/** El ciclo de spu_Pedidos_Rpt.sql:176-245, renglón por renglón. Una partida
 *  entra a una personalización existente si tiene EXACTAMENTE tantos renglones
 *  como ella y cada renglón de la personalización tiene uno igual en la partida
 *  (cve_logotipo, logo, posición y precio); si no, abre una nueva. */
export function agruparComoElSp(filas: readonly FilaDePersonalizacion[]): Agrupacion {
  const nums = filas.map((f) => entero(f.numPart)).filter((x) => Number.isFinite(x));
  const pers: { num: number; fila: FilaDePersonalizacion }[] = [];
  const porPartida = new Map<string, number>();
  if (!nums.length) return { personalizaciones: [], porPartida };
  const maxPartida = Math.max(...nums);
  const minPartida = Math.min(...nums);
  const deLaPartida = (p: number) => filas.filter((f) => entero(f.numPart) === p);

  // :184-188 · el primer registro de personalización: la partida mínima.
  for (const f of deLaPartida(minPartida)) pers.push({ num: 1, fila: f });

  for (let partida = 1; partida <= maxPartida; partida++) {
    const suyas = deLaPartida(partida);
    if (!suyas.length) continue;
    const maxPers = Math.max(...pers.map((p) => p.num));
    let asignada: number | null = null;
    for (let curr = 1; curr <= maxPers; curr++) {
      const dePers = pers.filter((p) => p.num === curr);
      if (suyas.length !== dePers.length) continue;
      const todasCasan = dePers.every(({ fila: per }) =>
        suyas.some(
          (p) =>
            igualSql(p.cveLogotipo, per.cveLogotipo) &&
            igualSql(p.logo, per.logo) &&
            igualSql(p.posicion, per.posicion) &&
            p.precio != null &&
            per.precio != null &&
            Math.round(p.precio * 10000) === Math.round(per.precio * 10000),
        ),
      );
      if (todasCasan) {
        asignada = curr;
        break; // :218 · `select @currPers = @maxPers`
      }
    }
    if (asignada == null) {
      asignada = maxPers + 1;
      for (const f of suyas) pers.push({ num: asignada, fila: f });
    }
    for (const f of suyas) porPartida.set(f.numPart, asignada);
  }
  const lista: Agrupacion["personalizaciones"] = [];
  for (const p of pers) {
    const g = lista.find((x) => x.num === p.num);
    if (g) g.filas.push(p.fila);
    else lista.push({ num: p.num, filas: [p.fila] });
  }
  return { personalizaciones: lista.sort((a, b) => a.num - b.num), porPartida };
}

/** Cantidades de la partida (spu_Pedidos_Rpt.sql:288-290): la personalizada
 *  deja «pedida» en blanco, surtida 0 y por surtir = cantidad. */
export function cantidadesDeLaPartida(
  cantidad: number,
  cantTienda: number,
  csurtida: number | null,
  personalizada: boolean,
): { pedida: number | null; surtida: number; porSurtir: number } {
  if (personalizada) return { pedida: null, surtida: 0, porSurtir: cantidad };
  const cs = csurtida ?? 0;
  if (cantTienda > 0) {
    if (cs > cantTienda)
      return { pedida: cantidad, surtida: cantTienda, porSurtir: cantidad - cantTienda };
    if (cs === 0)
      return { pedida: cantidad, surtida: cantTienda, porSurtir: cantidad - cantTienda };
    return { pedida: cantidad, surtida: cs, porSurtir: cantidad - cs };
  }
  return { pedida: cantidad, surtida: 0, porSurtir: cantidad };
}

/** El bloque «Cliente» como lo escribe ReportePedidoRepository.cs:123-180. */
export function textoDelCliente(enc: Fila): string {
  const rfc = t(enc["txrgnnum"]);
  const tel = t(enc["PHONE1"]);
  const d1 = t(enc["Address1"]);
  const d2 = t(enc["Address2"]);
  const d3 = t(enc["Address3"]);
  const edo = t(enc["state"]);
  const cp = t(enc["zip"]);
  const pais = t(enc["COUNTRY"]);
  let s = t(enc["cliente"]) + CRLF;
  if (rfc && tel) s += `RFC: ${rfc} Tel. ${tel}${CRLF}`;
  else if (rfc) s += `RFC: ${rfc}${CRLF}`;
  else s += `Tel. ${tel}${CRLF}`;
  if (d1) s += d1 + CRLF;
  if (d2 || edo || cp) {
    if (d2) s += `${d2} `;
    if (edo) s += `${edo} `;
    if (cp) s += cp;
    s += CRLF;
  }
  if (pais || d3) {
    if (pais) s += `${pais} `;
    if (d3) s += `${d3} `;
    s += CRLF;
  }
  return s;
}

/* ---------------------------------------------------------------- forma */

export const DetalleDePersonalizacionRpt = z.object({
  logo: z.string(),
  esLogo: z.boolean(),
  /** Posición completa (lin+sublin+posic) o la de la cinta (zviCintas.Posic). */
  posicion: z.string(),
  descripcion: z.string(),
  precio: z.number(),
  cantidad: z.number(),
  importe: z.number(),
  observaciones: z.string(),
  obsPosicion: z.string(),
  autorizado: z.string(),
  texto: z.string(),
});
export type DetalleDePersonalizacionRpt = z.infer<typeof DetalleDePersonalizacionRpt>;

export const NombreRpt = z.object({
  nombre: z.string(),
  color: z.string(),
  letra: z.string(),
  cantidad: z.string(),
  mangaCorta: z.string(),
});
export type NombreRpt = z.infer<typeof NombreRpt>;

export const PartidaRpt = z.object({
  numPart: z.string(),
  modelo: z.string(),
  descripcion: z.string(),
  talla: z.string(),
  cantidad: z.number(),
  pedida: z.number().nullable(),
  surtida: z.number(),
  porSurtir: z.number(),
  precio: z.number(),
  importe: z.number(),
  idPersonalizacion: z.number(),
  nombres: z.array(NombreRpt),
});
export type PartidaRpt = z.infer<typeof PartidaRpt>;

export const HojaDelPedidoRpt = z.object({
  sucursal: z.string(),
  nombreSucursal: z.string(),
  telefonos: z.string(),
  folioPedido: z.string(),
  fechaCaptura: z.string().nullable(),
  fechaEntrega: z.string().nullable(),
  fechaVigencia: z.string().nullable(),
  ordenCompra: z.string(),
  surtirParcial: z.string(),
  vendedor: z.string(),
  /** Bloque «Cliente» (nombre, RFC, teléfono, domicilio). Dato personal. */
  cliente: z.string(),
  /** Correos del cliente unidos con «, ». Dato personal. */
  correos: z.string(),
  apartado: z.number(),
  subtotal: z.number(),
  iva: z.number(),
  total: z.number(),
  pctIva: z.number(),
  ivaIncluido: z.boolean(),
  observaciones: z.string(),
  comentarios: z.string(),
  paqueteria: z.string(),
  sucursalEnvio: z.string(),
  direccionEntrega: z.string(),
  prendasDaniadas: z.string(),
  produccion: z.string(),
  superFast: z.boolean(),
  rastreo: z.string(),
  complementos: z.string(),
  personalizaciones: z.array(
    z.object({ id: z.number(), detalle: z.array(DetalleDePersonalizacionRpt) }),
  ),
  partidas: z.array(PartidaRpt),
});
export type HojaDelPedidoRpt = z.infer<typeof HojaDelPedidoRpt>;

/** Lo que el bridge lee (SELECT copiados del SP, sin el INSERT). */
export type LecturaDelRpt = {
  /** rs0 de spu_Pedidos_Rpt + `logoinc` y `cintainc` (:180). */
  encabezado: Fila;
  /** #Partidas sin las columnas de trabajo (:132-161). */
  personalizacion: Fila[];
  /** Los mismos renglones con sus LEFT JOIN del detalle (:362-368). */
  catalogos: Fila[];
  /** pvPedMod ⋈ iv00101 (:273-301), sin NumPersonalizacion. */
  partidas: Fila[];
  /** num_part de #PartidasBordadoNombre (:317-341). */
  conNombre: Fila[];
  /** pvPedNomMod ⋈ pvPedNombre ⋈ letras/colores (:375-404), sin el CASE de TieneNombre. */
  nombres: Fila[];
  /** RM00106 (:409-416). */
  correos: Fila[];
};

const llaveCat = (f: FilaDePersonalizacion) =>
  [f.numPart, f.logo, f.cveLogotipo, f.posicion, f.esLogo ? 1 : 0, f.clase, f.lin, f.sublin, f.pos]
    .map((x) =>
      String(x ?? "")
        .trimEnd()
        .toUpperCase(),
    )
    .join("|");

/** Arma la hoja completa como la recibe RptPedido. */
export function armarHojaRpt(l: LecturaDelRpt): HojaDelPedidoRpt {
  const e = l.encabezado;
  const filas = l.personalizacion.map(filaDePersonalizacion);
  const ag = agruparComoElSp(filas);
  const maxPers = ag.personalizaciones.length
    ? Math.max(...ag.personalizaciones.map((p) => p.num))
    : null;
  /* :267 · las partidas sin personalización van a max+1; sin ninguna
   * personalización el SP deja NULL y el repositorio lee 0. */
  const sinPers = maxPers == null ? 0 : maxPers + 1;
  const persDe = (numPart: string) => {
    for (const [k, v] of ag.porPartida) if (igualSql(k, numPart)) return v;
    return null;
  };

  /* :303-315 · cantidad de cada personalización. */
  const cantidadPorPers = new Map<number, number>();
  for (const m of l.partidas) {
    const p = persDe(t(m["num_part"]));
    if (p != null) cantidadPorPers.set(p, (cantidadPorPers.get(p) ?? 0) + n(m["cantidad"]));
  }

  /* :346-369 · el detalle con sus catálogos. Cada renglón de la
   * personalización toma los renglones de catálogo de su misma fila de
   * #Partidas (un LEFT JOIN con varias coincidencias repite el renglón). */
  const catPorFila = new Map<string, Fila[]>();
  for (const c of l.catalogos) {
    const k = llaveCat(filaDePersonalizacion(c));
    catPorFila.set(k, [...(catPorFila.get(k) ?? []), c]);
  }
  const logoinc = t(e["logoinc"]).toUpperCase() === "S";
  const cintainc = t(e["cintainc"]).toUpperCase() === "S";
  const personalizaciones = ag.personalizaciones.map((p) => ({
    id: p.num,
    detalle: p.filas.flatMap((f) => {
      const cats = catPorFila.get(llaveCat(f)) ?? [{}];
      return cats.map((c) => {
        const zvPosic = c["zvPosic"] == null ? null : String(c["zvPosic"]);
        const precio = logoinc && zvPosic == null ? 0 : cintainc ? 0 : (f.precio ?? 0);
        const cantidad = cantidadPorPers.get(p.num) ?? 0;
        const status = c["status"] == null ? null : t(c["status"]);
        const sinBorImp = c["borimp"] == null;
        const autorizado =
          sinBorImp && status === "A"
            ? "LOGOTIPO AUTORIZADO: SI"
            : sinBorImp && status != null && status !== "A"
              ? "LOGOTIPO AUTORIZADO: NO"
              : "";
        return {
          logo: t(f.logo),
          esLogo: f.esLogo,
          posicion: t(f.posicion),
          descripcion: t(c["descripcion"]),
          precio,
          cantidad,
          importe: precio * cantidad,
          observaciones: t(c["Observaciones"]),
          obsPosicion: t(f.esLogo ? c["linObs"] : c["zvDesc"]),
          autorizado,
          texto: t(f.texto) ? `Texto${t(f.texto)}` : "",
        };
      });
    }),
  }));

  /* :317-341 y :375-404 · nombres; depto, texto3, colores y letras sólo si
   * la partida (kit) está en #PartidasBordadoNombre. */
  const conNombre = new Set(l.conNombre.map((f) => entero(t(f["num_part"]))));
  const nombresDe = (numPart: string, talla: string, modelo: string): NombreRpt[] =>
    l.nombres
      .filter(
        (f) =>
          entero(t(f["kit"])) === entero(numPart) &&
          igualSql(t(f["talla"]), talla) &&
          igualSql(t(f["clave"]), modelo),
      )
      .map((f) => {
        const tiene = conNombre.has(entero(t(f["kit"])));
        const par = (cve: string, nombre: string) =>
          tiene && f[cve] != null && f[nombre] != null
            ? `${String(f[cve])} ${String(f[nombre])}`
            : "";
        const cant = String(Math.trunc(n(f["cantidad"])));
        const mc = t(f["mc"]).toUpperCase() === "S";
        // ReportePedidoRepository.cs:336-410, renglón por renglón.
        let nombre = t(f["nombre"]);
        let color = par("cve_colorn", "colorn");
        let letra = par("cve_letran", "letran");
        let cantidad = cant;
        let mangaCorta = mc ? "MC" : " ";
        const depto = tiene ? t(f["depto"]) : "";
        if (depto) {
          nombre += CRLF + depto;
          color += CRLF + par("cve_colord", "colord");
          letra += CRLF + par("cve_letrad", "letrad");
          cantidad += CRLF + cant;
          mangaCorta += CRLF + (mc ? "MC" : " ");
        }
        const texto3 = tiene ? t(f["texto3"]) : "";
        if (texto3) {
          nombre += CRLF + texto3;
          color += CRLF + par("cve_colort3", "colort3");
          letra += CRLF + par("cve_letrat3", "letrat3");
          cantidad += CRLF + cant;
          mangaCorta += CRLF;
        }
        return { nombre, color, letra, cantidad, mangaCorta };
      });

  const partidas: PartidaRpt[] = l.partidas.map((m) => {
    const numPart = t(m["num_part"]);
    const p = persDe(numPart);
    const cantidad = n(m["cantidad"]);
    const c = cantidadesDeLaPartida(
      cantidad,
      n(m["cant_tienda"]),
      m["csurtida"] == null ? null : n(m["csurtida"]),
      p != null,
    );
    const rel = m["SkuRelacionado"] == null ? "" : String(m["SkuRelacionado"]);
    const modelo = t(m["clave"]);
    const talla = t(m["talla"]);
    return {
      numPart,
      modelo,
      // ReportePedidoRepository.cs:299-302: con SKU relacionado se describe con él.
      descripcion: rel.length > 10 ? rel : String(m["descripcion"] ?? ""),
      talla,
      cantidad,
      pedida: c.pedida,
      surtida: c.surtida,
      porSurtir: c.porSurtir,
      precio: n(m["preciou"]),
      importe: n(m["total"]),
      idPersonalizacion: p ?? sinPers,
      nombres: nombresDe(numPart, talla, modelo),
    };
  });
  /* RptPedido.cs:19 · GroupField("IdPersonalizacion"), ascendente; dentro del
   * grupo, el orden de la partida. */
  partidas.sort(
    (a, b) => a.idPersonalizacion - b.idPersonalizacion || entero(a.numPart) - entero(b.numPart),
  );

  const tel1 = t(e["telefono1"]);
  const tel2 = t(e["telefono2"]);
  const sp = t(e["surtir_parcial"]);
  const ivaIncluido = e["IVAIncluido"] === true || n(e["IVAIncluido"]) === 1;
  return {
    sucursal: t(e["cve_sucursal"]),
    nombreSucursal: t(e["sucursal"]),
    telefonos: tel1 && tel2 ? `${tel1} y ${tel2}` : tel1 || tel2,
    folioPedido: t(e["FolioPedido"]),
    fechaCaptura: iso(e["fechagen"]),
    fechaEntrega: iso(e["fechaent"]),
    fechaVigencia: iso(e["fechavigencia"]),
    ordenCompra: t(e["ord_compra"]),
    surtirParcial: sp.toUpperCase() === "S" ? "SI" : sp.toUpperCase() === "N" ? "NO" : sp,
    vendedor: String(e["vendedor"] ?? "").trim(),
    cliente: textoDelCliente(e),
    correos: l.correos.map((c) => String(c["Email_Recipient"] ?? "")).join(", "),
    apartado: n(e["monto_apartado"]),
    subtotal: n(e["subtotal"]),
    iva: n(e["iva"]),
    total: n(e["total"]),
    pctIva: Math.trunc(n(e["cve_iva"])),
    ivaIncluido,
    observaciones: String(e["observaciones"] ?? ""),
    comentarios: String(e["Comentarios"] ?? ""),
    paqueteria: t(e["Paqueteria"]).toUpperCase(),
    sucursalEnvio: t(e["SucursalEnvio"]),
    direccionEntrega: String(e["dir_entrega"] ?? ""),
    prendasDaniadas: t(e["PrendasD"]),
    produccion: t(e["Produccion"]),
    superFast: t(e["SuperFast"]) === "S",
    rastreo: t(e["ID"]),
    complementos: t(e["ComplementosPadre"]) + t(e["ComplementosHijo"]),
    personalizaciones,
    partidas,
  };
}

/** La URL del QR de rastreo (Pedido.cs:66-72). */
export const urlDeRastreo = (folioPedido: string, id: string): string =>
  `https://unitamapp.azurewebsites.net/rastreo/detalle?pedido=${folioPedido}&rastreo=${id}`;
