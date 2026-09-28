import type { Partida } from "@/lib/calculo";
import { precioPrenda } from "@/lib/catalogo-oficial";
import { listaValida } from "@/lib/precios";

/* EL PRECIO DE UN RENGLÓN SE BUSCA, NO SE CREE · lista × SKU × talla.
 *
 * Un solo lugar para las tres orillas que necesitan el precio oficial:
 *  · la tablet, cuando cambia la lista del pedido (`setEncabezado` en
 *    `pedido-erp.tsx`) y hay que volver a cotizar lo ya capturado;
 *  · la cotización del servidor (`reno/cotizar.ts`, vía `reno/validacion.ts`);
 *  · el levantamiento del pedido (`server/pedidos/calcular.ts`), que ni
 *    siquiera recibe precios: los busca aquí.
 *
 * `null` de `precioPrenda` es «ese modelo no se vende en esa lista», NO «vale
 * cero». Se escribe 0 y el cierre lo frena con su motivo («Sin precio en la
 * lista …: así saldría regalado», `cierre.ts`). Lo que NO se hace es dejar el
 * precio de la lista anterior con la etiqueta de la nueva, que es lo que hacía
 * `cambiarListaGlobal`: el renglón decía MAYOREO y cobraba MENUDEO. */

export function precioOficialDe(modelo: string, talla: string, lista: string): number {
  return precioPrenda(modelo, talla, listaValida(lista)) ?? 0;
}

/** Precios corregidos contra la lista oficial de CADA partida. */
export function conPreciosOficiales(partidas: readonly Partida[]): Partida[] {
  return partidas.map((p) => ({
    ...p,
    renglones: p.renglones.map((r) => ({
      ...r,
      precio: precioOficialDe(p.modelo, r.talla, p.lista),
    })),
  }));
}

/** Todas las partidas pasan a `lista` y se vuelven a cotizar con ella. */
export function conLista(partidas: readonly Partida[], lista: string): Partida[] {
  return conPreciosOficiales(partidas.map((p) => ({ ...p, lista })));
}
