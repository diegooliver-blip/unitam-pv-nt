import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { DetalleDelModelo, Sku13 } from "@/lib/erp/api-v1/catalogo";
import { sucursalEnForma } from "@/lib/erp/sucursal-de-consulta";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";

/* EXISTENCIA DE TIENDA Y ALM PT POR SKU · para `cant_tienda` / `cant_almpt` de
 * `PedidoPartidas` (Usp_InsPedidoPv, Diego 2026-10-09).
 *
 * Sale del ERP por la API v1 (`GET /catalogo/modelos/:sku13`, la consulta
 * equivalente a `spu_ConsultaArticulo`): `existencia.tienda` = QTYONHND −
 * ATYALLOC del almacén de la sucursal (0 si está en conteo físico) y
 * `existencia.almacen` = lo mismo en `ALM PT`. Sólo LEE. Si el ERP no
 * responde, `porSku` es null con su motivo y el armado lo deja Pendiente:
 * nunca se supone un 0.
 *
 * LA SUCURSAL ES LA DE LA SESIÓN (2026-12-09, `Usp_InsPedidoPv` v4.8: el pedido
 * queda en la sucursal de la cuenta). Hasta ese día se consultaba SIEMPRE en
 * NORTE y un pedido de REYNOSA salía «surtido de tienda» con piezas de NORTE.
 * La tablet manda su sucursal de consulta (`identidad.ts`); aquí se valida la
 * forma y se contesta con qué sucursal se consultó. Sin sucursal válida NO se
 * supone NORTE: `porSku` null con su motivo (y todo va a ALM PT). */

const Entrada = z.strictObject({
  modelos: z.array(Sku13).min(1).max(40),
  /** La sucursal de consulta de la sesión. La forma se revisa en el handler
   *  para contestar el motivo en vez de un error de entrada. */
  sucursal: z.string().max(40).optional(),
});

export type ExistenciasAlmPt =
  | {
      porSku: Record<string, { tienda: number; almacen: number }>;
      motivo: null;
      /** La sucursal en la que se consultó la existencia de tienda. */
      sucursal: string;
    }
  | { porSku: null; motivo: string };

export const MOTIVO_SIN_SUCURSAL_DE_CONSULTA =
  "no se sabe en qué sucursal consultar la existencia de tienda (la sesión no la mandó o no tiene forma de sucursal): cant_tienda queda en 0 y todo se pide a ALM PT";

export const existenciasAlmPt = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(Entrada))
  .handler(async ({ data }): Promise<ExistenciasAlmPt> => {
    const sucursal = sucursalEnForma(data.sucursal);
    if (!sucursal) return { porSku: null, motivo: MOTIVO_SIN_SUCURSAL_DE_CONSULTA };
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await import("@/server/erp/cliente-api.server");
    const porSku: Record<string, { tienda: number; almacen: number }> = {};
    try {
      for (const sku13 of [...new Set(data.modelos)]) {
        const r = await llamarApi(`/catalogo/modelos/${seg(sku13)}`, {
          query: { sucursal },
          esquema: sobre(DetalleDelModelo),
          timeoutMs: TIMEOUTS_MS.articulo,
          nullSi404: true,
        });
        for (const t of r?.datos.tallas ?? [])
          porSku[t.sku] = { tienda: t.existencia.tienda, almacen: t.existencia.almacen };
      }
      return { porSku, motivo: null, sucursal };
    } catch (e) {
      return {
        porSku: null,
        motivo: `el ERP no respondió la existencia de tienda y ALM PT (${e instanceof Error ? e.message.slice(0, 120) : "sin detalle"}): cant_tienda / cant_almpt quedan sin dato`,
      };
    }
  });
