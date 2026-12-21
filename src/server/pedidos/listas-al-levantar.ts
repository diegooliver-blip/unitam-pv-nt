import { listasFueraDelPedido, type PrioridadDeCliente } from "@/lib/erp/listas-del-cliente";
import { MENSAJE_ERP_SIN_CONFIRMAR_LISTA, prioridadQueJuzga } from "@/lib/erp/sesion-firmada";

/* LAS LISTAS AL LEVANTAR · puro (comentario 13 de sucursal, 2026-12-21).
 *
 * Orden del dueño: la ÚNICA restricción de listas es que la lista esté
 * habilitada para ese cliente y que exista el precio. Cualquier combinación
 * entre prendas, bordado y servicios vale.
 *
 * Quién sabe si está habilitada es el ERP VIVO (`fncClasifCli`), no la copia de
 * `CUSTPRIORITY` del 27-oct. Por eso:
 *   · origen "erp"   → se rechaza sólo lo que el cliente no tiene habilitado;
 *   · origen "copia" → NO se bloquea por la prioridad del cliente: no se sabe,
 *     y el bridge la juzga en vivo antes de escribir (`bridge/pedido-pv.ts`,
 *     `listasNoPermitidas`). Se anota en la bitácora (`conCopia`). Lo que NO
 *     depende del cliente se sigue juzgando: el candado por sucursal (OUTLET,
 *     PLATINO, FL DISTRIBUIDOR) y el bordado sin precio en esa lista;
 *   · origen "copia" con el respaldo CERRADO (`respaldoCierra`: hay API con
 *     llave y no contestó, o `RESPALDO_ERP=cerrado`) → como desde el
 *     2026-12-14: sólo las listas para todos, y el motivo lo dice. */

export type ListasDelPedidoALevantar = {
  lista: string;
  sucursal?: string | null;
  partidas: ReadonlyArray<{
    lista: string;
    listaBordado?: string | undefined;
    renglones: ReadonlyArray<{ bordados: ReadonlyArray<unknown> }>;
  }>;
};

export type VeredictoDeListas = {
  /** Motivos de bloqueo, ya redactados. Vacío = las listas pasan. */
  motivos: string[];
  /** Se juzgó sin respuesta viva: la prioridad del cliente no se usó. */
  conCopia: boolean;
};

export function juzgarListasAlLevantar(
  data: ListasDelPedidoALevantar,
  viva: {
    prioridad: PrioridadDeCliente;
    distribuidorAutorizado: boolean;
    origen: "erp" | "copia";
  },
  cierra: boolean,
): VeredictoDeListas {
  const conCopia = viva.origen === "copia" && !cierra;
  const p = conCopia
    ? /* Lo más que un cliente puede tener: sólo quedan sucursal y precio. */
      { prioridad: 20 as PrioridadDeCliente, distribuidorAutorizado: true, degradada: false }
    : prioridadQueJuzga(viva, cierra);
  const conBordado = data.partidas.filter((x) => x.renglones.some((r) => r.bordados.length > 0));
  const fuera = listasFueraDelPedido(
    {
      prenda: [data.lista, ...data.partidas.map((x) => x.lista)],
      bordado: conBordado.map((x) => x.listaBordado ?? x.lista),
    },
    p.prioridad,
    p.distribuidorAutorizado,
    data.sucursal,
  );
  if (fuera.length === 0) return { motivos: [], conCopia };
  return {
    conCopia,
    motivos: [...(p.degradada ? [MENSAJE_ERP_SIN_CONFIRMAR_LISTA] : [])].concat(
      fuera.map(
        (f) =>
          `Lista ${f.lista} en ${f.elemento === "bordado" ? "el bordado" : "la prenda"}: ${f.motivo}. Cambia la lista ${f.elemento === "bordado" ? "del bordado" : "de la prenda"}.`,
      ),
    ),
  };
}
