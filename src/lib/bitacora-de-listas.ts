/* BITÁCORA DEL CAMBIO DE LISTA (MEJORAS-2026-10-14 §2, D1 contestada: no hay
 * login ni roles; cada cliente sólo ve las listas que el ERP le habilita
 * —`listas-del-cliente.ts`— y el cambio queda REGISTRADO, no frenado).
 *
 * Cuando el pedido ya tiene prendas y alguien cambia la lista —la del pedido
 * (chips del paso 1) o la de una prenda o su bordado (`EditorDePartida`)— se
 * enseña «Total anterior $X → nuevo $Y» y se anota quién, cuándo, de qué lista
 * a cuál y el motivo (opcional). Los dos totales salen de `calcularTotales`, la
 * MISMA cuenta del carrito, sobre las partidas recotizadas con `conLista`
 * (la misma del setter del encabezado): aquí no se inventa ningún monto. */

import { agenteDeLaSesion } from "@/lib/erp/identidad";
import { calcularTotales, type Opciones, type Partida } from "@/lib/calculo";
import { conLista } from "@/lib/precio-de-partida";
import { formatoMXN } from "@/lib/precios";

/** Qué lista cambió: la de todo el pedido, la de una prenda o la de su bordado. */
export type AlcanceDeLista = "pedido" | "prenda" | "bordado";

export type CambioDeLista = {
  quien: string;
  /** ISO 8601. */
  cuando: string;
  anterior: string;
  nueva: string;
  alcance: AlcanceDeLista;
  /** Partida afectada cuando el alcance es «prenda» o «bordado». */
  partidaId?: string;
  totalAnterior: number;
  totalNuevo: number;
  motivo?: string;
};

/** Las partidas como quedan tras el cambio; misma regla que el pedido aplica. */
export function partidasConLista(
  partidas: readonly Partida[],
  alcance: AlcanceDeLista,
  lista: string,
  partidaId?: string,
): Partida[] {
  if (alcance === "pedido") return conLista(partidas, lista);
  return partidas.map((p) => {
    if (p.id !== partidaId) return p;
    return alcance === "prenda" ? conLista([p], lista)[0]! : { ...p, listaBordado: lista };
  });
}

/** Arma la entrada de bitácora con los dos totales del carrito. `null` si no
 *  hay nada que registrar (pedido sin prendas o la lista no cambia). */
export function registrarCambioDeLista(args: {
  partidas: readonly Partida[];
  opciones: Opciones;
  sucursal: string;
  alcance: AlcanceDeLista;
  anterior: string;
  nueva: string;
  partidaId?: string;
  ahora?: Date;
}): CambioDeLista | null {
  const { partidas, opciones, sucursal, alcance, anterior, nueva, partidaId } = args;
  if (partidas.length === 0 || anterior === nueva) return null;
  const totalAnterior = calcularTotales([...partidas], opciones, sucursal).total;
  const totalNuevo = calcularTotales(
    partidasConLista(partidas, alcance, nueva, partidaId),
    opciones,
    sucursal,
  ).total;
  return {
    quien: agenteDeLaSesion(),
    cuando: (args.ahora ?? new Date()).toISOString(),
    anterior,
    nueva,
    alcance,
    ...(partidaId ? { partidaId } : {}),
    totalAnterior,
    totalNuevo,
  };
}

/** «Total anterior $1,234.00 → nuevo $1,100.00». */
export function textoDeTotales(c: Pick<CambioDeLista, "totalAnterior" | "totalNuevo">): string {
  return `Total anterior ${formatoMXN(c.totalAnterior)} → nuevo ${formatoMXN(c.totalNuevo)}`;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «14 oct 12:40», en la hora local de la tablet. */
export function fechaCorta(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.getDate()} ${MESES[d.getMonth()]} ${hh}:${mm}`;
}

/** «Cambió de MENUDEO a MAYOREO · 14 oct 12:40» (+ «· bordado» y el motivo). */
export function textoDelCambio(c: CambioDeLista): string {
  const donde = c.alcance === "pedido" ? "" : ` · ${c.alcance}`;
  const motivo = c.motivo?.trim() ? ` · ${c.motivo.trim()}` : "";
  return `Cambió de ${c.anterior} a ${c.nueva}${donde} · ${fechaCorta(c.cuando)}${motivo}`;
}
