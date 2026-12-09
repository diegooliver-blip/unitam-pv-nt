import { SUCURSAL_DE_CONSULTA, SUCURSAL_DEL_ENVIO } from "@/lib/erp/hardcodes";

/* LA SUCURSAL CON QUE EL SERVIDOR CONSULTA EL ERP.
 *
 * DESDE EL 2026-12-07 HAY INICIO DE SESIÓN y desde el 2026-12-09 el ERP guarda
 * el pedido en la sucursal de la cuenta (`Usp_InsPedidoPv` v4.8). La sucursal
 * de consulta es la de quien inició sesión (`identidad.ts`,
 * `sucursalDeConsulta()`); una cuenta en PRUEBAS consulta en NORTE porque
 * PRUEBAS no tiene existencias ni precios. Producción consulta en modo
 * `directo` (`bridge-cliente.ts` agrega `?sucursal=` de la sesión).
 *
 * Lo que decide el pedido ya NO usa la sucursal fija de abajo: la existencia
 * de tienda (`server/pedidos/existencia-almpt.ts`) y la entrega
 * (`server/entrega/revisar-entrega.ts`) reciben la sucursal de la sesión,
 * validada con `sucursalEnForma`, y sin ella no suponen NORTE.
 *
 * LÍMITE DECLARADO DEL MODO `servidor`: las demás funciones de servidor
 * (`server/erp/catalogo.ts`, `clientes.ts`, `alias.ts`, `salud.ts`,
 * `server/reno/`) siguen consultando con `consultaConSucursal`, la sucursal
 * fija del piloto: el servidor no conoce la sesión. Sólo sirven para el piloto
 * sin sesión; con cuentas reales se usa el modo directo.
 *
 * LA HISTORIA · hardcodeada por orden de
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

/** Una clave de sucursal con la forma de `pvcatsucursal.cve_sucursal`
 *  (mayúsculas, ≤ 15, letras, números, espacio, guion): la clave limpia, o
 *  `null`. Sólo FORMA: si existe lo dice el ERP (el bridge, en `autorizar`). */
export function sucursalEnForma(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().toUpperCase();
  return s.length >= 1 && s.length <= 15 && /^[A-Z0-9 _-]+$/.test(s) ? s : null;
}

/** La sucursal donde se CONSULTA lo de un pedido que queda en `delPedido`: la
 *  misma, salvo PRUEBAS, que no tiene existencias ni precios y consulta en la
 *  del piloto (la misma regla que `identidad.ts`, `sucursalDeConsulta`). */
export function consultaDeLaSucursal(delPedido: string): string {
  const s = delPedido.trim().toUpperCase();
  return !s || s === SUCURSAL_DEL_ENVIO ? SUCURSAL_DE_CONSULTA : s;
}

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
