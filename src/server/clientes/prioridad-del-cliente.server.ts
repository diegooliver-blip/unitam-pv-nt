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

/* LA PRIORIDAD CON QUE SE LEVANTA · el ERP vivo manda, la copia es respaldo
 * (Diego, 2026-12-14: «sólo me dejas levantar pedidos con menudeo»).
 *
 * La copia de arriba es de CUSTPRIORITY a secas y de una fecha fija; el ERP juzga
 * con `fncClasifCli(cliente, subtotal, CUSTPRIORITY)` (`spu_Pedidos_Ins_Upd.sql:180-182`),
 * que sube a 19 o 20 por las ventas de 6 meses. La tablet ya enseña las listas con
 * esa prioridad viva (`GET /clientes/:clave/listas`), así que el servidor rechazaba
 * con la copia lo que la pantalla ofrecía. Ahora pregunta lo mismo que la pantalla;
 * sólo si el ERP no contesta decide la copia. El bridge vuelve a juzgar al escribir,
 * ya con el subtotal del pedido (`bridge/pedido-pv.ts`, `clasificacion`). */
/** `sucursal` = la del PEDIDO (2026-12-14): `fncClasifCli` y las listas se
 *  juzgan donde queda el pedido, no en la sucursal fija del piloto. */
export type ConsultaDePrioridadViva = (
  clave: string,
  sucursal?: string | null,
  /** Subtotal del pedido (2026-12-28): cuenta con sus compras de 6 meses. */
  monto?: number,
) => Promise<number | null>;

export async function prioridadParaLevantar(
  clave: string | null | undefined,
  consultarVivo: ConsultaDePrioridadViva,
  sucursal?: string | null,
  monto?: number,
): Promise<{
  prioridad: PrioridadDeCliente;
  distribuidorAutorizado: boolean;
  origen: "erp" | "copia";
}> {
  const copia = await prioridadDelCliente(clave);
  const c = (clave ?? "").trim();
  if (!c) return { ...copia, origen: "copia" };
  let viva: number | null = null;
  try {
    viva = await consultarVivo(c, sucursal, monto);
  } catch {
    viva = null;
  }
  if (viva == null || !Number.isFinite(viva)) return { ...copia, origen: "copia" };
  /* La prioridad viva YA trae el candado de Torreón aplicado con `pvDistRFCs`
   * en vivo (`bridge/consultas-clientes.ts`, `decidirListas`): un 20 vivo es un
   * distribuidor con RFC autorizado en esa sucursal. Juzgarlo otra vez con el
   * `RFC_AUTORIZADO` de la copia rechazaba DISTRIBUIDOR a quien el bridge se la
   * acababa de habilitar (comentario 13, 2026-12-21). */
  return {
    prioridad: viva,
    distribuidorAutorizado: viva === 20 ? true : copia.distribuidorAutorizado,
    origen: "erp",
  };
}

/** El adaptador real: la misma ruta que usa la pantalla. `null` = no contestó.
 *
 *  Con `ERP_API_URL`/`ERP_API_KEY` va por la API v1 con llave. SIN ellas (el
 *  servidor de IIS, modo directo) le pregunta al bridge local con la sesión de
 *  la tablet (`bridge-interno.server.ts`): antes lanzaba y decidía la copia del
 *  27-oct, que bloqueaba DISTRIBUIDOR a quien el ERP vivo se la habilita. */
export function consultorDePrioridadViva(
  firma?: string | null,
  dep: import("@/server/erp/bridge-interno.server").DependenciasDelBridgeInterno = {},
): ConsultaDePrioridadViva {
  return async (clave, sucursal, monto) => {
    const [{ sobre, seg, TIMEOUTS_MS }, { listasDelCliente }, { sucursalEnForma }, B] =
      await Promise.all([
        import("@/server/erp/cliente-api.server"),
        import("@/lib/erp/api-v1/clientes"),
        import("@/lib/erp/sucursal-de-consulta"),
        import("@/server/erp/bridge-interno.server"),
      ]);
    /* Sin sucursal del pedido en forma no se supone ninguna: no se pregunta. */
    const suc = sucursalEnForma(sucursal);
    if (!suc) return null;
    const ruta = `/clientes/${seg(clave)}/listas`;
    const op = {
      query: {
        sucursal: suc,
        ...(monto && Number.isFinite(monto) && monto > 0
          ? { monto: String(Math.floor(monto)) }
          : {}),
      },
      esquema: sobre(listasDelCliente),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    };
    if (!B.hayApiConLlave(dep.env ?? process.env)) {
      const r = await B.leerDelBridgeInterno(ruta, { ...op, firma }, dep);
      return r ? r.datos.prioridad : null;
    }
    const { llamarApi } = await import("@/server/erp/cliente-api.server");
    const r = await llamarApi(ruta, op);
    return r ? r.datos.prioridad : null;
  };
}

/** Sin sesión que reenviar: sólo sirve donde hay API con llave. */
export const consultarPrioridadViva: ConsultaDePrioridadViva = consultorDePrioridadViva(null);
