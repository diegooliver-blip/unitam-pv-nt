/* BÚSQUEDA Y FICHA DE CLIENTE RÁPIDAS (2026-11-30, Diego: «¿por qué está tan
 * lenta la app?»). Medido en el servidor de IIS: `spu_pvuClientes_Lkp` tardaba
 * p50 1.5 s y p95 12 s.
 *
 * Por qué: el SP hace `LIKE '%texto%'` SIN TOP sobre RM00101 (~830 000
 * clientes) y, POR CADA renglón, cuatro subconsultas (dos correos de RM00106 y
 * dos de distribuidores). «garcia» devuelve 22 576 renglones; la tablet pinta 8.
 * Y la ficha del cliente volvía a correrlo con la CLAVE como texto: otra vez
 * los 830 000.
 *
 * Aquí, sólo SELECT con TOP (la guarda `revisarConsulta` lo exige):
 *  - Buscar: clave exacta + nombre que EMPIEZA con el texto (índice AK2RM00101);
 *    si no llegan al tope, «contiene» como respaldo, también con TOP. Sin
 *    subconsultas por renglón: lo que la lista necesita (clave, nombre, RFC,
 *    lista, distribuidor/mayoreo) sale de RM00101 + pvcatclientes.
 *  - Ficha: la MISMA lista de columnas del SP (`spu_pvuClientes_Lkp.sql`), pero
 *    `WHERE CUSTNMBR = @clave` (llave primaria): un renglón.
 * Diferencia declarada: el SP sólo exige RFC autorizado de distribuidor en
 * CTORREON2/TORREON; la consulta del kiosko es de NORTE, donde Distribuidor =
 * CUSTPRIORITY 20, igual que el SP. */

const BASE_LISTA = `r1.CUSTNMBR, CASE WHEN d.Nombre IS NULL THEN r1.CUSTNAME ELSE d.Nombre END AS CUSTNAME,
  r1.txrgnnum, d.ListaPrecio,
  Distribuidor = CONVERT(bit, CASE WHEN r1.CUSTPRIORITY = 20 THEN 1 ELSE 0 END),
  Mayoreo = CONVERT(bit, CASE WHEN r1.CUSTPRIORITY IN (19, 20) THEN 1 ELSE 0 END),
  CASE WHEN r1.SALSTERR = @suc THEN 1 ELSE 0 END AS propia,
  r1.SALSTERR AS SucursalAlta, sa.sucursal AS SucursalAltaNombre`;

/* 2026-12-28 (Diego: «que se agregue dónde fue registrado el cliente, el nombre
 * de la sucursal»). `RM00101.SALSTERR` es la sucursal del alta: `spu_GuardaCliente`
 * la escribe con `@sucursal` de quien registra (también en CUSTCLAS) y su rama
 * de edición NO la vuelve a tocar en RM00101 (definición viva leída el
 * 2026-12-28). `pvcatclientes.Sucursal` existe pero viene vacía (50 000 de los
 * 50 000 clientes más recientes): no sirve. El nombre, de `pvcatsucursal` (PK). */
const JOIN_SUCURSAL_ALTA = `LEFT OUTER JOIN pvcatsucursal sa ON sa.cve_sucursal = r1.SALSTERR`;

export const SQL_CLIENTES_PREFIJO = `SELECT TOP 50 ${BASE_LISTA},
  CASE WHEN r1.CUSTNMBR = @q THEN 0 ELSE 1 END AS rango
FROM UNITA..RM00101 r1 LEFT OUTER JOIN pvcatclientes d ON d.id_cte = r1.CUSTNMBR
${JOIN_SUCURSAL_ALTA}
WHERE r1.HOLD = 0 AND (r1.CUSTNMBR = @q OR r1.CUSTNAME LIKE @prefijo)
ORDER BY rango, propia DESC, r1.CUSTNAME`;

export const SQL_CLIENTES_CONTIENE = `SELECT TOP 50 ${BASE_LISTA}
FROM UNITA..RM00101 r1 LEFT OUTER JOIN pvcatclientes d ON d.id_cte = r1.CUSTNMBR
${JOIN_SUCURSAL_ALTA}
WHERE r1.HOLD = 0 AND (r1.CUSTNAME LIKE @contiene OR r1.CUSTNMBR LIKE @contiene)
  AND r1.CUSTNAME NOT LIKE @prefijo AND r1.CUSTNMBR <> @q
ORDER BY propia DESC, r1.CUSTNAME`;

/** La fila del `_Lkp` de UN cliente, con sus mismas columnas (spu_pvuClientes_Lkp.sql:15-46). */
export const SQL_CLIENTE_LKP_POR_CLAVE = `SELECT TOP 1
  CASE WHEN d.Nombre IS NULL THEN r1.CUSTNAME ELSE d.Nombre END CUSTNAME,
  r1.CUSTNMBR, r1.txrgnnum,
  CASE WHEN @suc = r1.SALSTERR OR @suc = '' THEN r1.slprsnid ELSE '' END AS slprsnid,
  r1.pymtrmid, r1.hold, r1.cntcprsn,
  Sucursal = CASE WHEN @suc = r1.SALSTERR OR @suc = '' THEN r1.SALSTERR ELSE '' END,
  Usuario = CASE WHEN @suc = r1.SALSTERR OR @suc = '' THEN r1.USERDEF1 ELSE '' END,
  r1.ADDRESS1, r1.ADDRESS2, r1.ADDRESS3, r1.COUNTRY, r1.CITY, r1.[STATE], r1.ZIP,
  d.pagina C_USOCFDI, r1.RMARACC,
  (SELECT MAX(EMAIL_RECIPIENT) FROM UNITA..RM00106 x WHERE x.CUSTNMBR = r1.CUSTNMBR AND EMAIL_TYPE = 1) Correo1,
  (SELECT MAX(EMAIL_RECIPIENT) FROM UNITA..RM00106 x WHERE x.CUSTNMBR = r1.CUSTNMBR AND EMAIL_TYPE = 2) Correo2,
  d.ListaPrecio, Nomina = r1.COMMENT1, SUBSTRING(r1.PHONE1, 1, 10) PHONE1,
  Distribuidor = CONVERT(bit, CASE WHEN r1.CUSTPRIORITY = 20 THEN 1 ELSE 0 END),
  Mayoreo = CONVERT(bit, CASE WHEN r1.CUSTPRIORITY = 19 OR r1.CUSTPRIORITY = 20 THEN 1 ELSE 0 END),
  ISNULL(d.regimen, 0) regimen,
  DistribuidorED = CONVERT(bit, CASE WHEN (SELECT COUNT(y.idCliente) FROM pvDistribuidor y WHERE y.idCliente = r1.CUSTNMBR) > 0 THEN 1 ELSE 0 END),
  r1.SALSTERR AS SucursalAlta, sa.sucursal AS SucursalAltaNombre,
  CONVERT(varchar(10), r1.CREATDDT, 23) AS FechaAlta
FROM UNITA..RM00101 r1 LEFT OUTER JOIN pvcatclientes d ON d.id_cte = r1.CUSTNMBR
${JOIN_SUCURSAL_ALTA}
WHERE r1.HOLD = 0 AND r1.CUSTNMBR = @clave`;

/** 2026-12-28 · Las direcciones registradas del cliente, PRINCIPAL primero.
 *  `RM00102` por su PK (`PKRM00102`, CUSTNMBR primero). TOP 21 para saber si
 *  hay más de las 20 que se enseñan (el que más tiene, 58; casi todos, una). */
export const SQL_DOMICILIOS_DEL_CLIENTE = `SELECT TOP 21 a.ADRSCODE, a.ADDRESS1, a.ADDRESS2, a.ADDRESS3,
  a.CITY, a.[STATE], a.ZIP, a.SALSTERR, s.sucursal AS SucursalNombre
FROM UNITA..RM00102 a LEFT OUTER JOIN pvcatsucursal s ON s.cve_sucursal = a.SALSTERR
WHERE a.CUSTNMBR = @clave
ORDER BY CASE WHEN a.ADRSCODE = 'PRINCIPAL' THEN 0 ELSE 1 END, a.ADRSCODE`;

export const escaparLikeCliente = (s: string): string => s.replace(/[[%_]/g, (m) => `[${m}]`);
