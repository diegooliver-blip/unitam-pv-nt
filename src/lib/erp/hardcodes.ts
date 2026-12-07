/* VALORES FIJOS DEL PILOTO (v41) · decididos por Diego, en un solo lugar.
 *
 * Existen porque el piloto corre en UNA sucursal con UN par de usuarios, y
 * porque hay una regla de negocio que contradice al ERP. Todo lo que aquí está
 * fijo se tiene que poder quitar cuando el piloto termine sin buscarlo por el
 * código: por eso vive aquí y en ningún otro archivo.
 *
 * Fuente de cada uno: prompt v41 §4 (Diego, 2026-10-04). Lo que el ERP dice de
 * cada uno está en docs/erp/mapa-erp.md.
 */

/** Sucursal con que se consulta el ERP (existencias, precios, catálogo).
 *  Orden de Diego (2026-10-06): TODA consulta de existencias va a NORTE
 *  (`bridge/servicio.ts` → `spu_ConsultaArticulo @Sucursal`,
 *  `spu_PedidoPartida_Sel @pCve_Sucursal`, `spu_pvuClientes_Lkp @pSucursal`).
 *  OJO: el parámetro real de `spu_ConsultaArticulo` se llama `@Sucursal`, no
 *  `@pSucursal` (mapa-erp.md, R6). */
export const SUCURSAL_DE_CONSULTA = "NORTE";

/** La sucursal con que se deciden las LISTAS de precios de un cliente (Diego,
 *  2026-10-14: «no todos deben tener PLATINO y FL DISTRIBUIDOR»). PRUEBAS está
 *  en `pvListaPrecioPla` y se las daba a todos; NORTE, la del piloto, no. El
 *  pedido se sigue mandando a `SUCURSAL_DEL_ENVIO`. */
export const SUCURSAL_DE_LISTAS = SUCURSAL_DE_CONSULTA;

/** Las únicas sucursales que el piloto ofrece, de las que devuelva
 *  `spu_pvCatSucursal_Lkp`. */
export const SUCURSALES_DEL_PILOTO: readonly string[] = ["NORTE", "PRUEBAS"];

/** DESDE EL 2026-12-07 QUIEN ATIENDE ES QUIEN INICIÓ SESIÓN
 *  (`src/lib/erp/identidad.ts`, DEFINIDO-POR-DIEGO «Inicio de sesión»). Este
 *  valor queda sólo como respaldo donde no hay sesión: el bridge, las funciones
 *  de servidor y la batería de reglas.
 *  Antes — Quién atiende: SIEMPRE JBARRIOS. Orden de Diego (2026-10-05): «hardcodea
 *  siempre el perfil de JBARRIOS en quien atiende» — bloqueado en
 *  docs/DEFINIDO-POR-DIEGO.md. Va como AGENTE (`@pAgente`, `agente` de la
 *  solicitud de logotipo). No se elige ni se escribe en pantalla. */
export const AGENTE_FIJO = "JBARRIOS";
export const QUIEN_ATIENDE: readonly string[] = [AGENTE_FIJO];

/** Usuario que CAPTURA en el ERP: JBARRIOS. Orden de Diego (2026-10-06,
 *  «qgenera = agente JBARRIOS»): va como `@pCve_Usuario` (spu_Pedidos_Ins_Upd),
 *  `qgenera` (Spu_SolLogInsertaNvoLog) y `Usuario` del xmlContorno. Antes era
 *  el perfil PRUEBAS; PRUEBAS ahora es la SUCURSAL a la que se escribe
 *  (SUCURSAL_DEL_ENVIO). */
export const USUARIO_DEL_ERP = AGENTE_FIJO;

/** Sucursal/cuenta a la que se ESCRIBE en el NT: PRUEBAS. Orden de Diego
 *  (2026-10-06): «PRUEBAS es la cuenta donde estaremos viendo que realmente se
 *  manda el OUTPUT de esta plataforma hacia el punto de venta». Va en TODO lo
 *  que se manda: `cve_sucursal` del alta de logotipo y de sus hilos,
 *  `Sucursal` del formulario de la imagen, `@pCve_Sucursal` del pedido
 *  (partidas, pvPedKitLog, nombres, observaciones, digitalizaciones) y la
 *  `Sucursal` del cobro. NUNCA la sucursal de la tablet. Las consultas
 *  (existencias, precios) siguen en SUCURSAL_DE_CONSULTA. */
export const SUCURSAL_DEL_ENVIO = "PRUEBAS";

/* IVA: ya NO es un valor fijo. La orden de Diego del 2026-10-06 («16 % fijo
 * para todas las sucursales», la constante `IVA_FIJO` que vivía aquí) fue
 * SUSTITUIDA por él mismo el 2026-12-07: cada sucursal cobra la tasa que el
 * ERP le tiene (8 % en las 11 de SUCURSALES_IVA_8, 16 % en las demás). La
 * única puerta es `tasaIvaDeSucursal(sucursalDelPedido)` en
 * sucursales-del-erp.ts; no queda ningún uso de `IVA_FIJO`. */

/** Nombre de la cadena de conexión del ERP en su `framework.config`. El valor
 *  real se arma con las variables `UNITAM_SQL_*` de `.env.local`; aquí solo el
 *  nombre, para poder rastrearlo. */
export const CONEXION_DEL_ERP = "UNITAM";

/* ── PARÁMETROS DE VISTAS Y POSICIONES DEL BORDADO (v42) ──────────────────────
 *
 * PROVISIONAL — confirmar con Matías. Son los valores con que Diego probó los
 * SP en vivo (2026-10-05); qué significa cada uno y cuándo cambia está
 * pendiente. Los endpoints /erp/vistas y /erp/posiciones los usan solo si la
 * query no los trae. */

/** PROVISIONAL — confirmar con Matías. `Spu_VistasClase_Lkp @pGirado` (int). */
export const VISTAS_GIRADO_POR_OMISION = 0;
/** PROVISIONAL — confirmar con Matías. `Spu_VistasClase_Lkp @pBordado3D` (int). */
export const VISTAS_BORDADO3D_POR_OMISION = 0;
/** PROVISIONAL — confirmar con Matías. `Spu_RegionesPrendaPosic_Sel @pTipoMediano` (int). */
export const POSICIONES_TIPO_MEDIANO_POR_OMISION = 0;
/** `Spu_RegionesPrendaPosic_Sel @pIdTipoLogo`: 1 = Bordado (pvuCatTipoLogotipo).
 *  Antes era 6, que es «Pin». La pantalla ya no depende de este default: manda
 *  el del logo del pedido (`restricciones-posiciones.ts`). */
export const POSICIONES_ID_TIPO_LOGO_POR_OMISION = 1;
/** PROVISIONAL — confirmar con Matías. `Spu_RegionesPrendaPosic_Sel @pGirado`:
 *  OJO, aquí es VARCHAR(1), no int. */
export const POSICIONES_GIRADO_POR_OMISION = "2";
/** PROVISIONAL — confirmar con Matías. `Spu_RegionesPrendaPosic_Sel @pBordado3D` (int). */
export const POSICIONES_BORDADO3D_POR_OMISION = 2;

/* ── OVEROL NO ADMITE CORTE DE MANGA ──────────────────────────────────────────
 *
 * Regla dura de Diego. EL ERP DICE LO CONTRARIO: `PT_OVEROL` no está en las
 * exclusiones del `CASE` de `PermiteMC` (`spu_Productos_Pedidos_Grd.sql:24-30`)
 * y sí está entre las clases que aceptan manga corta (`PedidoItem.cs:618-624`).
 * La plataforma aplica la regla de Diego como excepción deliberada.
 *
 * La llave robusta es la CLASE `PT_OVEROL` (en el ERP se escribe con V); el
 * prefijo de modelo `OV` coincide 1:1 en los datos exportados (186 modelos) y
 * queda como respaldo. La descripción no se usa: varía. */
export const CLASE_OVEROL = "PT_OVEROL";
export const PREFIJO_OVEROL = "OV";

export function esOverol(p: { clase?: string | null; sku?: string | null }): boolean {
  const clase = (p.clase ?? "").trim().toUpperCase();
  if (clase) return clase === CLASE_OVEROL;
  return (p.sku ?? "").trim().toUpperCase().startsWith(PREFIJO_OVEROL);
}

export const MOTIVO_OVEROL_SIN_CORTE =
  "Los overoles no admiten corte de manga (regla de UNITAM para el piloto).";

/** `pvcatlogotipos.codigo_digit` de todo logotipo que da de alta la plataforma
 *  (Diego, 2026-10-13: «hardcodea codigo_digit como N»). `Usp_InsPedidoPv` lo
 *  lee como CHAR(1): las claves de digitalización del ERP (LG012A, LG013A…) no
 *  caben ahí. */
export const CODIGO_DIGIT_FIJO = "N";

/** pvpedidos.Id_Origen de todo pedido levantado en la plataforma: 6 = «PvIA»
 *  en pv_cat_origenes (1 NT, 2 Shopify, 3 Magento, 4 Mercado Libre, 5 Aplicación
 *  B2B). Lo pidió Diego el 30-nov-2026 (dato del ingeniero de base de datos) para
 *  identificar en el ERP los pedidos de la tablet. Lo escribe Usp_InsPedidoPv v4.6. */
export const ID_ORIGEN_PLATAFORMA = 6 as const;
