import { z } from "zod";

import { Sku13 } from "@/lib/erp/api-v1/catalogo";
import { bordadosDeRenglon, type Partida } from "@/lib/calculo";
import { idTipoLogoDeTecnica } from "@/lib/erp/restricciones-posiciones";
import { TIPOS_DE_BORDADO, TIPOS_DE_IMPRESION } from "@/lib/erp/super-fast";
import type { PartidaParaEntrega } from "./en-vivo";

/* LA ENTRADA DE «REVISAR ENTREGA» (v44 · P8B): la misma forma viaja de la
 * tablet al servidor y el servidor la vuelve a validar. Sin datos del cliente:
 * sólo prendas, tallas, cantidades y cuántas piezas llevan bordado. La
 * sucursal NO viaja: la pone el servidor (`hardcodes.ts`). */

export const EntradaRevisarEntrega = z.strictObject({
  modalidad: z.enum(["super-fast", "normal"]),
  cveEntrega: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{1,4}$/)
    .nullish(),
  partidas: z
    .array(
      z.strictObject({
        sku13: Sku13,
        descripcion: z.string().max(120),
        color: z.string().max(60),
        tallas: z
          .array(
            z.strictObject({
              sku: z
                .string()
                .trim()
                .toUpperCase()
                .regex(/^[A-Z0-9 ]{15}$/),
              talla: z.string().trim().max(4),
              cantidad: z.number().int().min(1).max(99_999),
            }),
          )
          .min(1)
          .max(40),
        bordados: z.number().int().min(0).max(999_999),
        impresiones: z.number().int().min(0).max(999_999),
      }),
    )
    .min(1)
    .max(40),
  /** La fecha que dio el rayito del NT, capturada a mano (ERP caído). */
  fechaCapturada: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish(),
});
export type EntradaRevisarEntrega = z.infer<typeof EntradaRevisarEntrega>;

/** Las partidas del pedido en la forma de la revisión. Las piezas para el
 *  tope Super Fast se cuentan como el NT: cada personalización × su cantidad,
 *  bordado si IdTipoLogotipo ∈ {1,2,5,7}, impresión si ∈ {3,8}
 *  (EditorPedido.cs:3113-3114). Un texto cuenta como bordado. */
export function partidasParaEntrega(partidas: readonly Partida[]): PartidaParaEntrega[] {
  const por = new Map<string, PartidaParaEntrega>();
  for (const p of partidas) {
    const sku13 = p.modelo.trim().toUpperCase();
    if (sku13.length !== 13) continue;
    const llave = `${sku13}|${p.color}`;
    const destino = por.get(llave) ?? {
      sku13,
      descripcion: p.descripcion.slice(0, 120),
      color: p.color.slice(0, 60),
      tallas: [],
      bordados: 0,
      impresiones: 0,
    };
    for (const r of p.renglones) {
      if (!(r.cantidad > 0) || r.sku.trim().length !== 15) continue;
      destino.tallas.push({
        sku: r.sku.trim().toUpperCase(),
        talla: r.talla,
        cantidad: r.cantidad,
      });
      for (const e of bordadosDeRenglon(r)) {
        const id = idTipoLogoDeTecnica(e.modo === "texto" ? "" : e.tipo);
        if (TIPOS_DE_BORDADO.includes(id)) destino.bordados += r.cantidad;
        else if (TIPOS_DE_IMPRESION.includes(id)) destino.impresiones += r.cantidad;
      }
    }
    if (destino.tallas.length > 0) por.set(llave, destino);
  }
  return [...por.values()];
}
