import type { PrioridadDeCliente } from "@/lib/erp/listas-del-cliente";
import { huellaDeClave } from "./huella-de-clave.server";

/* LA PRIORIDAD DEL CLIENTE QUE DECIDE SUS LISTAS · sólo servidor.
 *
 * Lee la copia de `UNITA..RM00101.CUSTPRIORITY` (`prioridad.server.ts`, generada
 * por `scripts/generar-prioridad-clientes.mjs`). Producción no alcanza el ERP, así
 * que esta copia es lo que impide que un cliente de prioridad 0 cotice o levante con
 * DISTRIBUIDOR (`spu_Pedidos_Ins_Upd:432-444`). Una clave que no está en la copia es
 * desconocida (`null`): se juzga como prioridad 0, sólo las listas para todos.
 *
 * La copia no guarda claves sino su huella (muchas claves son el RFC del cliente):
 * se recorta la clave, se calcula `huellaDeClave` y se busca esa huella. */
export async function prioridadDelCliente(
  clave: string | null | undefined,
): Promise<{ prioridad: PrioridadDeCliente; distribuidorAutorizado: boolean }> {
  const c = (clave ?? "").trim();
  if (!c) return { prioridad: null, distribuidorAutorizado: false };
  const { PRIORIDAD, CLAVES_EN_EL_ERP, RFC_AUTORIZADO } = await import("./prioridad.server");
  const h = huellaDeClave(c);
  return {
    prioridad: PRIORIDAD[h] ?? (CLAVES_EN_EL_ERP.has(h) ? 0 : null),
    distribuidorAutorizado: RFC_AUTORIZADO.has(h),
  };
}
