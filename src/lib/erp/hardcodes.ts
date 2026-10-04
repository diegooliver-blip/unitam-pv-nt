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
 *  OJO: el parámetro real de `spu_ConsultaArticulo` se llama `@Sucursal`, no
 *  `@pSucursal` (mapa-erp.md, R6). */
export const SUCURSAL_DE_CONSULTA = "NORTE";

/** Las únicas sucursales que el piloto ofrece, de las que devuelva
 *  `spu_pvCatSucursal_Lkp`. */
export const SUCURSALES_DEL_PILOTO: readonly string[] = ["NORTE", "PRUEBAS"];

/** Quién atiende: el usuario que se asocia al pedido. Pendiente de Diego si es
 *  el agente (`@pAgente`) o quien captura (`@pCve_Usuario`) (mapa-erp.md, R9). */
export const QUIEN_ATIENDE: readonly string[] = ["JBARRIOS", "PRUEBAS"];

/** Nombre de la cadena de conexión del ERP en su `framework.config`. El valor
 *  real se arma con las variables `UNITAM_SQL_*` de `.env.local`; aquí solo el
 *  nombre, para poder rastrearlo. */
export const CONEXION_DEL_ERP = "UNITAM";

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
