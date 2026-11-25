import type { Consultor, ParametroSql } from "./consultar-catalogo";
import { revisarSoloLectura } from "./guarda";
import type { LecturaDelRpt } from "@/lib/erp/hoja-rpt";

/* LA HOJA DEL PEDIDO DEL NT EN SOLO LECTURA · `GET /erp/pedido/:serie/:folio/hoja`
 * (2026-11-25, Diego: «Ver hoja de pedido» = «Vista previa» del NT).
 *
 * Los SELECT de spu_Pedidos_Rpt copiados uno por uno, con TOP y parámetros. El
 * SP no se llama: al final INSERTA en HistCotPedImp (spu_Pedidos_Rpt.sql:419).
 * Lo que el SP hace con #Partidas / #Personalizacion / #PartidasBordadoNombre
 * se reproduce en `src/lib/erp/hoja-rpt.ts` (código puro). Aquí no hay tablas
 * temporales: el consultor rechaza `#` e `INTO`.
 *
 * Datos personales (RFC, teléfono, domicilio y correos del cliente): sólo en
 * tránsito, como el NT los imprime. Nunca a snapshot (servicio.ts los sirve con
 * `conSnapshot = false`) ni a la copia de la tablet (`/erp/pedido/` está en
 * `esDeClientes`). */

const PARAMS = `p.cve_sucursal = @suc AND p.serie = @serie AND p.folio = @folio`;

/** rs0 · encabezado (spu_Pedidos_Rpt.sql:24-95) + @logoinc/@cintainc (:180). */
export const SQL_RPT_ENCABEZADO = `SELECT TOP 1
  p.cve_sucursal, s.sucursal, s.telefono1, s.telefono2, p.serie, p.folio,
  FolioPedido = p.serie + p.folio, p.fechagen, p.fechaent, p.fechavigencia, p.ord_compra,
  p.surtir_parcial, vendedor = u.nombre + '    ' + CHAR(13) + CHAR(10) + u.correo,
  cliente = cl.custname, cl.txrgnnum,
  CASE WHEN p.cve_sucursal = cl.SALSTERR THEN cl.PHONE1 ELSE '' END AS PHONE1,
  cl.Address1, cl.Address2, cl.Address3, cl.[state], cl.zip, cl.COUNTRY,
  p.monto_apartado,
  subtotal = CASE WHEN p.ivaincluido = 'S' THEN p.total ELSE p.subtotal END,
  iva = CASE WHEN p.ivaincluido = 'S' THEN 0 ELSE p.iva END,
  p.total, p.cve_iva,
  IVAIncluido = CAST(CASE WHEN p.ivaincluido = 's' THEN 1 ELSE 0 END AS bit),
  CAST(o.observaciones AS varchar(max)) AS observaciones, paq.Paqueteria,
  CAST(o.dir_entrega AS varchar(max)) AS dir_entrega,
  PrendasD = CASE WHEN p.PrendasD = 'S' THEN 'PRENDAS DAÑADAS' END,
  Produccion = CASE WHEN p.cve_entrega = '04' THEN 'PRODUCCION' END,
  ISNULL(a.sucursal, '') AS SucursalEnvio, p.ID,
  Comentarios = (SELECT STUFF((SELECT '. ' + c.Comentario FROM pvComentarios c
     WHERE c.Pedido = 'S' AND GETDATE() BETWEEN c.FInicio AND c.FFin
     FOR XML PATH(''), TYPE).value('.', 'varchar(max)'), 1, 2, '')),
  SuperFast = p.paquete, RefBanco = p.RefBanco, RefBanco2 = p.RefBanco2,
  ComplementosHijo = ISNULL((SELECT STUFF((SELECT ', ' + serieh + CONVERT(varchar(15), CAST(folioh AS int))
     FROM pvpedcomplemguia WHERE seriep = p.serie AND foliop = p.folio FOR XML PATH('')), 1, 2, '')), ''),
  ComplementosPadre = ISNULL((SELECT STUFF((SELECT ', ' + seriep + CONVERT(varchar(15), CAST(foliop AS int))
     FROM pvpedcomplemguia WHERE serieh = p.serie AND folioh = p.folio FOR XML PATH('')), 1, 2, '')), ''),
  logoinc = (SELECT MAX(ISNULL(x.concostologo, 'N')) FROM pvpedmod x WHERE x.cve_sucursal = p.cve_sucursal AND x.serie = p.serie AND x.folio = p.folio),
  cintainc = (SELECT MAX(ISNULL(x.concostocinta, 'N')) FROM pvpedmod x WHERE x.cve_sucursal = p.cve_sucursal AND x.serie = p.serie AND x.folio = p.folio)
FROM pvPedidos p
INNER JOIN pvCatSucursal s ON p.cve_sucursal = s.cve_sucursal
LEFT JOIN pvCatUsuarios u ON p.agente = u.cve_usuario
INNER JOIN unita..rm00101 cl ON p.cve_cte = cl.CUSTNMBR
LEFT JOIN pvPedObserv o ON p.cve_sucursal = o.cve_sucursal AND p.serie = o.serie AND p.folio = o.folio
LEFT JOIN pvuPaqueterias paq ON o.Id_Paqueteria = paq.Id_Paqueteria
LEFT OUTER JOIN pvcatsucursal a ON a.cve_sucursal = o.Sucursal
WHERE ${PARAMS}`;

/** #Partidas (spu_Pedidos_Rpt.sql:132-161) como tabla derivada. */
const BASE_PERSONALIZACION = `SELECT k.num_part, k.logo, k.cve_logotipo,
    CASE WHEN p.ivaincluido = 's' THEN k.preciociva ELSE k.preciou END AS preciou,
    k.cve_linea + k.cve_sublinea + k.cve_posic AS posicion, CAST(1 AS bit) AS EsLogo,
    k.cve_gpo_gp AS Clase, k.cve_linea AS lin, k.cve_sublinea AS sublin, k.cve_posic AS pos,
    ISNULL(k.ruta, '') AS texto
  FROM pvPedKitLog k
  JOIN pvPedidos p ON p.cve_sucursal = k.cve_sucursal AND p.serie = k.serie AND p.folio = k.folio
  WHERE ${PARAMS}
  UNION ALL
  SELECT c.num_part, c.cinta, c.cinta,
    CASE WHEN p.ivaincluido = 'S' THEN c.preciociva ELSE c.preciou END,
    zv.Posic, CAST(0 AS bit), zv.ITMCLSCD, '', '', '', ''
  FROM pvpedcintas c
  JOIN pvPedidos p ON p.cve_sucursal = c.cve_sucursal AND p.serie = c.serie AND p.folio = c.folio
  INNER JOIN UNITA..iv00101 inv ON inv.ITEMNMBR = SUBSTRING(c.clave, 1, 10)
  INNER JOIN UNITA..zviCintas zv ON c.cinta = zv.ITEMNMBR AND zv.ITMCLSCD = inv.ITMCLSCD
  WHERE ${PARAMS}`;

export const SQL_RPT_PERSONALIZACION = `SELECT TOP 2000 b.* FROM (${BASE_PERSONALIZACION}) b ORDER BY b.num_part, b.logo`;

/** Los LEFT JOIN del detalle (spu_Pedidos_Rpt.sql:362-368) sobre cada renglón. */
export const SQL_RPT_CATALOGOS = `SELECT TOP 4000 b.*,
  CAST(obs.Observaciones AS varchar(max)) AS Observaciones, l.descripcion, l.[status] AS status,
  zv.Posic AS zvPosic, zv.ITEMDESC AS zvDesc, lin.obs AS linObs, ln.cve_logotipo AS borimp
FROM (${BASE_PERSONALIZACION}) b
LEFT JOIN pvLogoObserV2 obs ON b.logo = obs.cve_logotipo AND obs.cve_sucursal = @suc
LEFT JOIN pvCatLogotipos l ON b.logo = l.cve_logo AND l.cve_sucursal = @suc
LEFT JOIN UNITA..zviCintas zv ON b.logo = zv.ITEMNMBR AND zv.ITMCLSCD = b.Clase
LEFT JOIN pvcatloxlin lin ON b.lin = lin.lin AND b.sublin = lin.sblin AND b.pos = lin.posc AND b.Clase = lin.cve_gpo_gp
LEFT JOIN pvcatborimp ln ON l.cve_logo = ln.cve_logotipo AND ln.nombre_depto = 'S'`;

/** rs4 · partidas (spu_Pedidos_Rpt.sql:273-301), sin NumPersonalizacion ni
 *  las cantidades (las arma `cantidadesDeLaPartida`). */
export const SQL_RPT_PARTIDAS = `SELECT TOP 1000 m.num_part, m.clave,
  descripcion = SUBSTRING(iv.itemdesc, 1, LEN(LTRIM(RTRIM(iv.itemdesc))) - (LEN(m.talla) + 1)) +
    CASE WHEN m.clave LIKE 'DIGIT%' THEN ' (' + STUFF((SELECT ', ' + RTRIM(fp.logo) FROM pvpeddigit fp
      WHERE fp.cve_sucursal = m.cve_sucursal AND fp.folio = m.folio FOR XML PATH('')), 1, 2, '') + ')' ELSE '' END,
  m.talla, m.cantidad,
  preciou = CASE WHEN p.ivaincluido = 's' THEN m.preciociva ELSE m.preciou END,
  total = m.cantidad * CASE WHEN p.ivaincluido = 's' THEN m.preciociva ELSE m.preciou END,
  m.cant_tienda, m.csurtida,
  m.SkuRelacionado + '-' + ivv.ITEMDESC AS SkuRelacionado
FROM pvPedMod m
JOIN pvPedidos p ON p.cve_sucursal = m.cve_sucursal AND p.serie = m.serie AND p.folio = m.folio
INNER JOIN unita..iv00101 iv ON CASE WHEN m.clave LIKE '%PROPCLI%' THEN (m.clave + 'ST') ELSE (m.clave + m.talla) END = iv.itemnmbr
LEFT JOIN unita..iv00101 ivv ON m.SkuRelacionado + m.talla = ivv.itemnmbr
WHERE ${PARAMS}`;

/** #PartidasBordadoNombre (spu_Pedidos_Rpt.sql:317-341). */
export const SQL_RPT_CON_NOMBRE = `SELECT TOP 1000 x.num_part FROM (
  SELECT m.num_part FROM pvPedMod m
  INNER JOIN pvPedKitLog k ON m.cve_sucursal = k.cve_sucursal AND m.serie = k.serie AND m.folio = k.folio AND k.num_part = m.num_part
  INNER JOIN pvLogosNombre ln ON k.cve_logotipo = ln.Logo
  WHERE m.cve_sucursal = @suc AND m.serie = @serie AND m.folio = @folio AND k.cve_logotipo NOT LIKE 'LGF%'
  GROUP BY m.num_part
  UNION ALL
  SELECT m.num_part FROM pvPedMod m
  INNER JOIN pvPedKitLog k ON m.cve_sucursal = k.cve_sucursal AND m.serie = k.serie AND m.folio = k.folio AND k.num_part = m.num_part
  INNER JOIN pvpednommod ln ON k.serie = ln.serie AND k.folio = ln.folio AND k.num_part = ln.KIT
  WHERE m.cve_sucursal = @suc AND m.serie = @serie AND m.folio = @folio AND k.cve_logotipo LIKE 'LGF%'
  GROUP BY m.num_part) x`;

/** rs6 · nombres (spu_Pedidos_Rpt.sql:375-404), sin el CASE de TieneNombre. */
export const SQL_RPT_NOMBRES = `SELECT TOP 3000 n.num_part, n.talla, n.cantidad, n.mc, n.kit, n.clave,
  p.nombre, p.depto, p.texto3,
  p.cve_colorn, col.color AS colorn, p.cve_letran, let.letra AS letran,
  p.cve_colord, cold.color AS colord, p.cve_letrad, letd.letra AS letrad,
  p.cve_colort3, colt3.color AS colort3, p.cve_letrat3, lett3.letra AS letrat3
FROM pvPedNomMod n
LEFT JOIN pvPedNombre p ON n.serie = p.serie AND n.folio = p.folio AND p.num_part = n.num_part
LEFT JOIN pvcatletras let ON p.cve_letran = let.cve_letra
LEFT JOIN pvcatcolor col ON p.cve_colorn = col.cve_color
LEFT JOIN pvcatletras letd ON p.cve_letrad = letd.cve_letra
LEFT JOIN pvcatcolor cold ON p.cve_colord = cold.cve_color
LEFT JOIN pvcatletras lett3 ON p.cve_letrat3 = lett3.cve_letra
LEFT JOIN pvcatcolor colt3 ON p.cve_colort3 = colt3.cve_color
WHERE n.cve_sucursal = @suc AND n.serie = @serie AND n.folio = @folio
ORDER BY n.kit, n.num_part`;

/** rs7 · correos del cliente (spu_Pedidos_Rpt.sql:409-416). */
export const SQL_RPT_CORREOS = `SELECT TOP 50
  CASE WHEN p.cve_sucursal = a.SALSTERR THEN c.Email_Recipient ELSE '' END AS Email_Recipient
FROM unita..RM00106 c
INNER JOIN pvPedidos p ON c.CUSTNMBR = p.cve_cte
INNER JOIN UNITA..RM00101 a ON a.CUSTNMBR = p.cve_cte
WHERE ${PARAMS}
ORDER BY c.Email_Type`;

for (const [nombre, sql] of Object.entries({
  SQL_RPT_ENCABEZADO,
  SQL_RPT_PERSONALIZACION,
  SQL_RPT_CATALOGOS,
  SQL_RPT_PARTIDAS,
  SQL_RPT_CON_NOMBRE,
  SQL_RPT_NOMBRES,
  SQL_RPT_CORREOS,
})) {
  const v = revisarSoloLectura(sql);
  if (!v.ok) throw new Error(`${nombre} no pasa la guarda: ${v.motivo}`);
}

/** Las 7 lecturas en paralelo; null si el pedido no existe. */
export async function leerHojaRpt(
  consultar: Consultor,
  suc: string,
  serie: string,
  folio: string,
): Promise<LecturaDelRpt | null> {
  const parametros: ParametroSql[] = [
    { nombre: "suc", tipo: "varchar", largo: 15, valor: suc },
    { nombre: "serie", tipo: "varchar", largo: 2, valor: serie },
    { nombre: "folio", tipo: "varchar", largo: 15, valor: folio },
  ];
  const q = (nombre: string, texto: string) =>
    consultar({ nombre, texto, parametros, timeoutMs: 20_000 });
  const [enc, personalizacion, catalogos, partidas, conNombre, nombres, correos] =
    await Promise.all([
      q("rpt_encabezado", SQL_RPT_ENCABEZADO),
      q("rpt_personalizacion", SQL_RPT_PERSONALIZACION),
      q("rpt_catalogos", SQL_RPT_CATALOGOS),
      q("rpt_partidas", SQL_RPT_PARTIDAS),
      q("rpt_con_nombre", SQL_RPT_CON_NOMBRE),
      q("rpt_nombres", SQL_RPT_NOMBRES),
      q("rpt_correos", SQL_RPT_CORREOS),
    ]);
  const encabezado = enc[0];
  if (!encabezado) return null;
  return { encabezado, personalizacion, catalogos, partidas, conNombre, nombres, correos };
}
