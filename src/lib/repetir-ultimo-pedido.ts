import type { CompraAnterior } from "@/lib/erp/contrato-bridge";
import type { AvisoDeCopia } from "@/lib/comprar-otra-vez";

/* «REPETIR ÚLTIMO PEDIDO» (Diego, 2026-11-12). La copia fiel la hace
 * `comprar-otra-vez.ts`; aquí sólo vive lo que decide el ACCESO:
 *  · cuál es la última compra que se puede repetir (la más reciente que no
 *    esté cancelada),
 *  · qué dice la confirmación (cuántos renglones entran y cuáles no),
 *  · qué quita «Deshacer» (exactamente lo que agregó esa copia),
 *  · el mensaje cuando el ERP no contesta.
 * Lógica pura: la prueba `evals/datos/reglas-repetir-ultimo-pedido.ts`. */

/** El catálogo de estatus del ERP (`Pvcatestatus`) no está en `conocimiento/`:
 *  se reconoce la cancelada por su descripción, no por un código supuesto. */
export const esCancelada = (c: Pick<CompraAnterior, "estatus">) => /cancel/i.test(c.estatus ?? "");

/** La compra más reciente del cliente que no esté cancelada; `null` si no hay. */
export function ultimaCompraVigente(compras: readonly CompraAnterior[]): CompraAnterior | null {
  let mejor: CompraAnterior | null = null;
  let t = -Infinity;
  for (const c of compras) {
    if (esCancelada(c)) continue;
    const f = Date.parse(c.fecha);
    const tc = Number.isNaN(f) ? -Infinity : f;
    if (mejor === null || tc > t) {
      mejor = c;
      t = tc;
    }
  }
  return mejor;
}

/** El folio como lo ve la colaboradora: serie + folio sin ceros a la izquierda. */
export const folioVisible = (c: Pick<CompraAnterior, "serie" | "folio">) =>
  `${c.serie}${String(Number(c.folio) || c.folio)}`;

export type ResumenDeCopia = {
  /** Prendas (partidas) que entran al carrito. */
  entran: number;
  /** Renglones que NO entran, con su porqué. */
  noEntran: AvisoDeCopia[];
  /** Entran, pero hay que revisarlos (bordado sin generar, texto, etc.). */
  revisar: AvisoDeCopia[];
};

export function resumenDeCopia(entran: number, avisos: readonly AvisoDeCopia[]): ResumenDeCopia {
  return {
    entran,
    noEntran: avisos.filter((a) => a.nivel !== "info"),
    revisar: avisos.filter((a) => a.nivel === "info"),
  };
}

/** NV-2 (bitácora 2026-12-04) · Lo que entra, dicho una sola vez: cuando hay
 *  una pieza por prenda no se repite «1 prenda (1 pieza)». */
export function textoDeLoQueEntra(prendas: number, piezas: number): string {
  const n = (x: number, uno: string, varios: string) => `${x} ${x === 1 ? uno : varios}`;
  const verbo = prendas === 1 ? "Entra" : "Entran";
  return prendas === piezas
    ? `${verbo} ${n(prendas, "prenda", "prendas")}`
    : `${verbo} ${n(prendas, "prenda", "prendas")} (${n(piezas, "pieza", "piezas")})`;
}

/** Lo que se pierde al «Reemplazar»: las prendas y piezas que hay hoy. */
export function loQueSePierde(partidas: readonly { renglones: readonly { cantidad: number }[] }[]) {
  const piezas = partidas.reduce(
    (s, p) => s + p.renglones.reduce((t, r) => t + (Number(r.cantidad) || 0), 0),
    0,
  );
  return { prendas: partidas.length, piezas };
}

/** «Deshacer» de la copia: si reemplazó, vuelve lo que había; si agregó,
 *  quita SÓLO lo que agregó esa copia (lo que la colaboradora agregó después
 *  se queda). */
export function deshacerCopia<P extends { id: string }>(
  actuales: readonly P[],
  copia: { ids: readonly string[]; antes: readonly P[] | null },
): P[] {
  const suyas = new Set(copia.ids);
  const despues = actuales.filter((p) => !suyas.has(p.id));
  return copia.antes ? [...copia.antes, ...despues] : despues;
}

/** El mensaje para mostrador cuando la compra no se pudo leer. */
export function mensajeDeFalla(tipo: "sin-respuesta" | "no-existe" | "error"): string {
  if (tipo === "no-existe")
    return "El ERP no encontró esta compra. Puede que la hayan cancelado o movido. Elige otra o captúrala a mano.";
  if (tipo === "sin-respuesta")
    return "El ERP no contestó a tiempo. Revisa la conexión y toca «Reintentar».";
  return "No se pudo copiar esta compra. Toca «Reintentar» o captúrala a mano.";
}

/** Texto de la franja: «Copiado de PB123 · 3 cosas por revisar». */
export function textoDeFranja(folio: string, avisos: number): string {
  return avisos === 0
    ? `Copiado de ${folio} · todo entró`
    : `Copiado de ${folio} · ${avisos} ${avisos === 1 ? "cosa" : "cosas"} por revisar`;
}
