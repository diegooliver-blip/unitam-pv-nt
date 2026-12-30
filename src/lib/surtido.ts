import { cuentaComoBordado, type Opciones, type Partida, type RenglonTalla } from "@/lib/calculo";
import type { TallaDelErp } from "@/lib/erp/contrato-bridge";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";

/* DE DÓNDE SE TOMA CADA PIEZA: TIENDA O ALMACÉN (Diego, 2026-12-30: «que puedan
 * decidir cuántas de esas prendas de CADA modelo se van a tomar de tienda y
 * cuántas de almacén»). Contesta REV-1 de la bitácora de ingenieros.
 *
 * Lo que se elige vive en `RenglonTalla.deTienda`; el resto de la cantidad sale
 * de ALM PT. Sin elección vale la propuesta de siempre: de tienda lo que
 * alcance. Límites, los del ERP:
 *   · nunca más de tienda que lo disponible (UscSelectorProducto.cs:373-378,
 *     spu_Pedidos_Ins_Upd:585);
 *   · un descontinuado no se pide al almacén más allá de lo que hay (:320-326);
 *   · con logotipo, texto bordado o cinta, todo sale de almacén (:1381-1405).
 *
 * Puro: la ficha, el resumen y el JSON al ERP usan estas mismas funciones. */

/** Lo que hay de una talla. `null` = el ERP no contestó: no se sabe. */
export type HayDeLaTalla = { tienda: number; almacen: number; descontinuada: boolean };

export type Reparto = { tienda: number; almacen: number };

const entero = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

/** Entre cuántas y cuántas piezas se pueden tomar de tienda. */
export function limitesDeTienda(
  cantidad: number,
  hay: HayDeLaTalla | null,
): { min: number; max: number } {
  const c = entero(cantidad);
  if (!hay) return { min: 0, max: c };
  const max = Math.min(c, entero(hay.tienda));
  const min = hay.descontinuada ? Math.min(max, Math.max(0, c - entero(hay.almacen))) : 0;
  return { min, max };
}

/** El reparto de `cantidad`. Sin elección: lo que alcance de tienda; y si no se
 *  sabe qué hay, todo a almacén (nadie contó esas piezas). */
export function repartir(
  cantidad: number,
  deTienda: number | undefined,
  hay: HayDeLaTalla | null,
): Reparto {
  const c = entero(cantidad);
  const { min, max } = limitesDeTienda(c, hay);
  const pedida = deTienda ?? (hay ? max : 0);
  const tienda = Math.min(max, Math.max(min, entero(pedida)));
  return { tienda, almacen: c - tienda };
}

export function hayDeLaTalla(
  tallas: readonly TallaDelErp[] | null | undefined,
  talla: string,
): HayDeLaTalla | null {
  const t = tallas?.find((x) => x.talla.trim().toUpperCase() === talla.trim().toUpperCase());
  if (!t) return null;
  return {
    tienda: entero(t.tienda ?? 0),
    almacen: entero(t.almacen ?? 0),
    descontinuada: t.descontinuada,
  };
}

/** Las piezas de la talla que llevan logotipo o texto: ésas salen de almacén.
 *  Con cinta (es del pedido completo), todas. */
function piezasConBordado(
  r: RenglonTalla,
  opciones: Pick<Opciones, "incluirLogo" | "incluirCinta">,
): number {
  if (opciones.incluirCinta) return entero(r.cantidad);
  if (!opciones.incluirLogo) return 0;
  return renglonesPorGrupo([r])
    .filter((x) => Object.values(x.elecciones).some(cuentaComoBordado))
    .reduce((a, x) => a + entero(x.cantidad), 0);
}

export type SurtidoDeTalla = Reparto & {
  sku: string;
  /** Lo que hay para ESTA talla, ya sin lo que tomaron prendas anteriores. */
  hay: HayDeLaTalla | null;
  /** Piezas que salen de almacén a fuerza, por ir bordadas. */
  porBordado: number;
  /** Lo que alguien eligió; `undefined` = va la propuesta. */
  elegido: number | undefined;
  min: number;
  max: number;
};

/** El surtido de cada talla de UNA partida. Si el mismo modelo está en otra
 *  partida anterior, sus piezas de tienda ya no están disponibles aquí: es el
 *  mismo orden en que se arma el JSON (`pedido-pv/partidas.ts`). */
export function surtidoDeLaPartida(
  partidas: readonly Partida[],
  id: string,
  opciones: Pick<Opciones, "incluirLogo" | "incluirCinta">,
  hayDe: (talla: string) => HayDeLaTalla | null,
): SurtidoDeTalla[] {
  const p = partidas.find((x) => x.id === id);
  if (!p) return [];
  const usada = new Map<string, number>();
  for (const q of partidas) {
    if (q.modelo !== p.modelo) continue;
    const filas = q.renglones.map((r): SurtidoDeTalla => {
      const total = hayDe(r.talla);
      const ya = usada.get(r.talla) ?? 0;
      const hay = total && { ...total, tienda: Math.max(0, total.tienda - ya) };
      const porBordado = piezasConBordado(r, opciones);
      const libres = entero(r.cantidad) - porBordado;
      const reparto = repartir(libres, r.deTienda, hay);
      usada.set(r.talla, ya + reparto.tienda);
      return {
        sku: r.sku,
        tienda: reparto.tienda,
        almacen: entero(r.cantidad) - reparto.tienda,
        hay,
        porBordado,
        elegido: r.deTienda,
        ...limitesDeTienda(libres, hay),
      };
    });
    if (q.id === id) return filas;
  }
  return [];
}

/** Piezas de tienda que el pedido ya toma de este modelo, por talla. */
export function tiendaYaTomada(
  partidas: readonly Partida[],
  modelo: string,
  opciones: Pick<Opciones, "incluirLogo" | "incluirCinta">,
  hayDe: (talla: string) => HayDeLaTalla | null,
): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of partidas) {
    if (p.modelo !== modelo) continue;
    const filas = surtidoDeLaPartida(partidas, p.id, opciones, hayDe);
    p.renglones.forEach((r, i) => m.set(r.talla, (m.get(r.talla) ?? 0) + (filas[i]?.tienda ?? 0)));
  }
  return m;
}

/** Lo elegido para la talla, repartido entre sus grupos de piezas (cada grupo
 *  viaja como un renglón de la misma SKU): primero los que van sin bordado. */
export function deTiendaPorGrupo(
  renglones: readonly RenglonTalla[],
): (RenglonTalla & { deTienda?: number })[] {
  const quedan = new Map<string, number>();
  for (const r of renglones) if (r.deTienda != null) quedan.set(r.sku, entero(r.deTienda));
  const conBordado = (r: RenglonTalla) => Object.values(r.elecciones).some(cuentaComoBordado);
  const toma = new Map<RenglonTalla, number>();
  for (const r of [...renglones].sort((a, b) => Number(conBordado(a)) - Number(conBordado(b)))) {
    const q = quedan.get(r.sku);
    if (q == null) continue;
    const n = Math.min(q, entero(r.cantidad));
    toma.set(r, n);
    quedan.set(r.sku, q - n);
  }
  return renglones.map((r) => (toma.has(r) ? { ...r, deTienda: toma.get(r)! } : r));
}
