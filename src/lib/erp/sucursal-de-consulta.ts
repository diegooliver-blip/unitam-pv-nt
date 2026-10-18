import { SUCURSAL_DE_CONSULTA, SUCURSAL_DEL_ENVIO } from "@/lib/erp/hardcodes";

/* LA SUCURSAL CON QUE EL SERVIDOR CONSULTA EL ERP · hardcodeada por orden de
 * Diego (2026-10-07): «No creo que sea necesario integrar el inicio de sesión,
 * quítalo. Por el momento sólo está hardcodeado el agente JBARRIOS en sucursal
 * PRUEBAS, alimentándose internamente de los datos de existencia de prendas de
 * la sucursal NORTE.» Sin login, no hay sucursal de sesión: la pone SIEMPRE el
 * servidor, nunca el navegador, y sale de `hardcodes.ts`:
 *
 *   · Listas (`spu_ListaPrecio_Lkp('PRUEBAS')` y los candados del guardado):
 *     la sucursal del PEDIDO, `SUCURSAL_DEL_ENVIO` = PRUEBAS.
 *   · Todo lo demás (existencias, artículo, catálogo, clientes, precios,
 *     posiciones, logotipos, historial): `SUCURSAL_DE_CONSULTA` = NORTE.
 *
 * El usuario que captura es `USUARIO_DEL_ERP` = JBARRIOS (también hardcodes).
 * La llave de Vercel (`vercel-prod`) se emite con `sucursales: []` (= todas):
 * el bridge acepta `?sucursal=` y la usa (`bridge/api-v1.ts`, `sucursalDe`).
 * Una llave con sucursal fija sigue mandando: si se le pide otra, 403. */

/** Recursos que consultan con la sucursal del PEDIDO (PRUEBAS). */
export const RECURSOS_CON_SUCURSAL_DEL_PEDIDO: readonly string[] = [
  "listas",
  "listasDelCliente",
  /* La recodificación nace en la sucursal que pide (Diego, 2026-10-06). */
  "fichaRecodificacion",
  "logotiposEnSucursales",
];

/** La sucursal fija de cada recurso (ver cabecera). */
export function sucursalDelRecurso(fn: string): string {
  return RECURSOS_CON_SUCURSAL_DEL_PEDIDO.includes(fn) ? SUCURSAL_DEL_ENVIO : SUCURSAL_DE_CONSULTA;
}

/** La `query` que agregan las server fns del ERP: `{ sucursal }`. */
export function consultaConSucursal(fn: string): { sucursal: string } {
  return { sucursal: sucursalDelRecurso(fn) };
}
