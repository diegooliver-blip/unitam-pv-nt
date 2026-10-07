import { createServerFn } from "@tanstack/react-start";

import { SaludDelErp } from "@/lib/erp/contrato-bridge";
import { consultaConSucursal } from "@/lib/erp/sucursal-de-consulta";
import { contextoDePlataforma } from "@/server/plataforma/contexto";

/* SALUD DEL ERP · `GET /api/v1/salud` (alias de `/erp/health` en el bridge).
 * Dice si el túnel, la key y el SQL contestan; no devuelve la URL ni la key.
 * Su forma es la de `/erp/health` (`SaludDelErp`): el cliente del navegador la
 * valida con el mismo esquema.
 * HARDCODEADO POR ORDEN DE DIEGO 2026-10-07: sin login; sucursal NORTE
 * (`hardcodes.ts`, vía `sucursal-de-consulta.ts`). */
export const salud = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async () => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await import("./cliente-api.server");
    return llamarApi("/salud", {
      query: consultaConSucursal("salud"),
      esquema: sobre(SaludDelErp),
      timeoutMs: TIMEOUTS_MS.busqueda,
    });
  });
