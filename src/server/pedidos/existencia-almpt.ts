import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { DetalleDelModelo, Sku13 } from "@/lib/erp/api-v1/catalogo";
import { consultaConSucursal } from "@/lib/erp/sucursal-de-consulta";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";

/* EXISTENCIA EN ALM PT POR SKU · para `pvpedmod.cant_almpt` de Usp_InsPedidoPv.
 *
 * Sale del ERP por la API v1 (`GET /catalogo/modelos/:sku13`, la consulta
 * equivalente a `spu_ConsultaArticulo`: `existencia.almacen` = QTYONHND −
 * ATYALLOC de `ALM PT`), con la sucursal de consulta NORTE (hardcodes.ts,
 * orden de Diego 2026-10-07). Sólo LEE. Si el ERP no responde, `porSku` es
 * null con su motivo y el armado lo deja Pendiente: nunca se supone un 0. */

const Entrada = z.strictObject({ modelos: z.array(Sku13).min(1).max(40) });

export type ExistenciasAlmPt =
  { porSku: Record<string, number>; motivo: null } | { porSku: null; motivo: string };

export const existenciasAlmPt = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(Entrada))
  .handler(async ({ data }): Promise<ExistenciasAlmPt> => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await import("@/server/erp/cliente-api.server");
    const porSku: Record<string, number> = {};
    try {
      for (const sku13 of [...new Set(data.modelos)]) {
        const r = await llamarApi(`/catalogo/modelos/${seg(sku13)}`, {
          query: consultaConSucursal("modelo"),
          esquema: sobre(DetalleDelModelo),
          timeoutMs: TIMEOUTS_MS.articulo,
          nullSi404: true,
        });
        for (const t of r?.datos.tallas ?? []) porSku[t.sku] = t.existencia.almacen;
      }
      return { porSku, motivo: null };
    } catch (e) {
      return {
        porSku: null,
        motivo: `el ERP no respondió la existencia de ALM PT (${e instanceof Error ? e.message.slice(0, 120) : "sin detalle"}): cant_almpt queda sin dato`,
      };
    }
  });
