import { bordadosDe, type Partida, type RenglonTalla } from "@/lib/calculo";
import type { Lista, Prenda } from "@/lib/catalogo-oficial";
import { formatoMXN } from "@/lib/datos-reales";
import { estadoDeCapturaDeTalla } from "@/lib/erp/estado-de-talla";
import type { ArticuloDelErp } from "@/lib/erp/contrato-bridge";
import type { FuenteDeExistencias } from "@/lib/personalizacion/personalizar-piezas";
import {
  aplicarPersonalizacionEn,
  ofrecePersonalizaciones,
  personalizacionesDelPedido,
  type Personalizacion,
} from "@/lib/personalizaciones-del-pedido";

/* AGREGAR DESDE EL RESUMEN (comentario 6 de sucursal, 2026-12-21).
 * La lógica pura de «Agregar» en la hoja del pedido: qué partida nace de la
 * ficha del catálogo, qué se le dice a la colaboradora que cambió, y de qué
 * prendas del pedido se le puede copiar el bordado. Nada de aquí toca lo ya
 * capturado: agregar es AÑADIR al final (`agregarPartida`). */

/** La partida que nace de la ficha: la MISMA forma con que agrega el catálogo
 *  (`Paso2Prendas`), para que el cobro y el pedido al punto de venta no distingan
 *  de dónde se agregó. */
export function partidaDesdeLaFicha(
  prenda: Prenda,
  lista: Lista,
  renglones: RenglonTalla[],
): Omit<Partida, "id" | "grupo" | "express"> {
  return {
    modelo: prenda.sku,
    descripcion: prenda.descripcion,
    color: prenda.color,
    genero: prenda.genero || "NA",
    material: prenda.material,
    mangaBase: prenda.manga,
    lista,
    mc: false,
    renglones,
    costoCintas: 0,
  };
}

const pzas = (n: number) => `${n} ${n === 1 ? "pza" : "pzas"}`;

/** «Se agregó Camisa azul · 3 pzas · el total pasó de $X a $Y». */
export function textoDeLoAgregado(x: {
  nombre: string;
  /** `null` = no es una prenda (una digitalización): no lleva piezas. */
  piezas: number | null;
  totalAntes: number;
  totalDespues: number;
}): string {
  const partes = [`Se agregó ${x.nombre.trim()}`];
  if (x.piezas != null) partes.push(pzas(x.piezas));
  partes.push(
    x.totalAntes === x.totalDespues
      ? `el total sigue en ${formatoMXN(x.totalDespues)}`
      : `el total pasó de ${formatoMXN(x.totalAntes)} a ${formatoMXN(x.totalDespues)}`,
  );
  return partes.join(" · ");
}

/** Cómo se nombra la prenda en la franja: descripción y color, sin repetirlo. */
export function nombreDeLoAgregado(p: Pick<Partida, "descripcion" | "color" | "modelo">): string {
  const d = (p.descripcion || p.modelo).trim();
  const c = (p.color ?? "").trim();
  return c && !d.toLowerCase().includes(c.toLowerCase()) ? `${d} ${c.toLowerCase()}` : d;
}

/** De qué personalizaciones del pedido se le puede COPIAR el bordado a la
 *  prenda recién agregada. Compatible = `aplicarPersonalizacionEn` (las reglas
 *  de familia de «aplicar a todas») de verdad le deja algún bordado; la que no
 *  le deja nada no se ofrece. Una prenda ya personalizada a mano, o una gorra,
 *  no recibe copia. */
export function origenesParaCopiarElBordado(
  partidas: readonly Partida[],
  nuevaId: string,
): Personalizacion[] {
  const nueva = partidas.find((p) => p.id === nuevaId);
  if (!nueva || !ofrecePersonalizaciones(nueva)) return [];
  return personalizacionesDelPedido(partidas).filter((x) => {
    if (x.origenId === nuevaId) return false;
    const despues = aplicarPersonalizacionEn(partidas, nuevaId, x.origenId).find(
      (p) => p.id === nuevaId,
    );
    return !!despues && bordadosDe(despues).length > 0;
  });
}

/** La existencia viva de UNA prenda del pedido, como la pide «Personalizar
 *  pieza»: la misma regla del NT que usan la ficha y el editor
 *  (`estadoDeCapturaDeTalla`). Un número = tope de piezas; `Infinity` = el NT no
 *  la topa (vigente que se surte de producción); `0` = no se puede capturar;
 *  `undefined` = sin dato (otro modelo, o sin ERP en vivo): la ventana lo dice. */
export function fuenteDeExistenciasDe(
  modelo: string,
  articulo: ArticuloDelErp | null | undefined,
  lista: Lista,
): FuenteDeExistencias | undefined {
  if (!articulo) return undefined;
  const suyo = modelo.trim().toUpperCase();
  return (m, talla) => {
    if (m.trim().toUpperCase() !== suyo) return undefined;
    const t = articulo.tallas.find((x) => x.talla.trim().toUpperCase() === talla.toUpperCase());
    if (!t) return undefined;
    const e = estadoDeCapturaDeTalla(talla, t, lista);
    if (!e.habilitada) return 0;
    return e.tope ?? Number.POSITIVE_INFINITY;
  };
}
