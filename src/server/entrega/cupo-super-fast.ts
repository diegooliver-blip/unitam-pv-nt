import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { CupoSuperFast } from "@/lib/erp/cupo-super-fast";
import { sucursalDeConsulta } from "@/lib/erp/identidad";
import { sucursalEnForma } from "@/lib/erp/sucursal-de-consulta";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";

/* «SUPER FAST DE HOY» · la función de servidor (Diego, 2026-12-28). Sólo LEE:
 * el bridge contesta `/super-fast/hoy` con `pvTopeSF` y `pvTopeSFDet` de hoy
 * (hora del servidor SQL). Mismo patrón y misma sesión que «Revisar entrega»
 * (`revisar-entrega.ts`): middleware de plataforma + `llamarApi` con sobre. */

const Tipo = z.object({
  limiteDelDia: z.number().nullable(),
  usadosHoy: z.number(),
  quedan: z.number().nullable(),
});

const Cupo = z.object({
  consultadoEn: z.string(),
  fecha: z.string(),
  horaDeCorte: z.number(),
  pasoElCorte: z.boolean(),
  unidad: z.literal("piezas"),
  limiteDelDia: z.number().nullable(),
  usadosHoy: z.number(),
  quedan: z.number().nullable(),
  bordados: Tipo,
  impresiones: Tipo,
  pedidosHoy: z.number(),
  pedidosPorConfirmar: z.number(),
});

const Entrada = z.object({ sucursal: z.string().max(40).optional() });

const consultarEnElServidor = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(Entrada))
  .handler(async ({ data }): Promise<CupoSuperFast> => {
    /* El cupo es nacional; la sucursal sólo viaja como en las demás consultas. */
    const sucursal = sucursalEnForma(data.sucursal);
    if (!sucursal) throw new Error("Falta la sucursal de la sesión: no se supone ninguna.");
    const { llamarApi, sobre, TIMEOUTS_MS } = await import("@/server/erp/cliente-api.server");
    const r = await llamarApi("/super-fast/hoy", {
      query: { sucursal },
      esquema: sobre(Cupo),
      timeoutMs: TIMEOUTS_MS.detalle,
    });
    if (!r) throw new Error("El cupo Super Fast no contestó");
    return r.datos;
  });

/** Lo que llama la tablet: con la sucursal de quien inició sesión. */
export function consultarCupoSuperFast(): Promise<CupoSuperFast> {
  return consultarEnElServidor({ data: { sucursal: sucursalDeConsulta() } });
}
