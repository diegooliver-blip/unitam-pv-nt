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

/* ¿HAY ERP CONFIGURADO EN ESTE SERVIDOR? · `true` si hay `ERP_API_URL` y
 * `ERP_API_KEY` válidas. No llama al ERP ni lanza: sin configuración contesta
 * `false` (200) y el cliente del navegador se queda en `sin-erp` sin pedir
 * nada más —sin «ERP sin conexión» y sin 503 en la consola—. Una tablet que
 * nunca tuvo ERP no extraña nada (e2e/v41-sin-erp.spec.ts). */
export const erpConfigurado = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async () => {
    const { leerEntornoApiErp } = await import("./cliente-api.server");
    try {
      leerEntornoApiErp();
      return true;
    } catch {
      return false;
    }
  });
