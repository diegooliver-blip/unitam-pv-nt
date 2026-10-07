import { createServerFn } from "@tanstack/react-start";

import { contextoDePlataforma } from "@/server/plataforma/contexto";

import { DATOS_PENDIENTES } from "./entradas";

/* SALUD DEL ERP · `GET /api/v1/salud` (SELECT @@VERSION en el bridge).
 * Dice si el túnel, la key y el SQL contestan; no devuelve la URL ni la key. */
export const salud = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async () => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await import("./cliente-api.server");
    return llamarApi("/salud", {
      esquema: sobre(DATOS_PENDIENTES),
      timeoutMs: TIMEOUTS_MS.busqueda,
    });
  });
