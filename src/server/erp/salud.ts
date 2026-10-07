import { createServerFn } from "@tanstack/react-start";

import { SaludDelErp } from "@/lib/erp/contrato-bridge";
import { consultaConSucursal } from "@/lib/erp/sucursal-de-consulta";
import { contextoDePlataforma } from "@/server/plataforma/contexto";

import { usuarioDelContexto } from "./entradas";

/* SALUD DEL ERP · `GET /api/v1/salud` (alias de `/erp/health` en el bridge).
 * Dice si el túnel, la key y el SQL contestan; no devuelve la URL ni la key.
 * Su forma es la de `/erp/health` (`SaludDelErp`): el cliente del navegador la
 * valida con el mismo esquema. */
export const salud = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async ({ context }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await import("./cliente-api.server");
    return llamarApi("/salud", {
      query: consultaConSucursal(usuarioDelContexto(context), "salud"),
      esquema: sobre(SaludDelErp),
      timeoutMs: TIMEOUTS_MS.busqueda,
    });
  });
