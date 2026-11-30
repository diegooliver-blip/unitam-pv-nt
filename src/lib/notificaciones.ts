import { useSyncExternalStore } from "react";
import type { DestinoDeAlarmaUnica } from "@/lib/alarmas/modelo";

/* NOTIFICACIONES DEL SITIO (Diego, 2026-10-23).
 *
 * «Cuando el sistema aplique una restricción o ajuste algo solo, que me avise un
 * momento y que quede en la campanita.» Una sola API para todo el sitio:
 *
 *   notificar({ tipo: "restriccion", texto: "Ajustado a 8.5 × 2.6 cm, …" })
 *
 * La campana (`CentroDeAlertas.tsx`) la enseña como aviso breve (1.8 s) y la
 * guarda en su lista con el contador. SIN DUPLICADOS: el mismo aviso (misma
 * `clave`, por omisión el texto) no se repite mientras siga en la lista; los
 * efectos que se re-ejecutan en cada render pueden llamar sin miedo. Vive en
 * memoria de la pestaña: no es un dato del pedido. */

export type TipoDeNotificacion = "restriccion";

export type Notificacion = {
  id: number;
  tipo: TipoDeNotificacion;
  texto: string;
  clave: string;
  /** ms desde epoch. */
  cuando: number;
  leida: boolean;
  /** Dónde se ve o se cambia lo que se ajustó (v45: la alarma lleva ahí). */
  destino?: DestinoDeAlarmaUnica | undefined;
};

/** Lo que dura el aviso emergente de una restricción (Diego: «1 o 2 segundos»). */
export const DURACION_DE_LA_RESTRICCION_MS = 1800;
/** El rótulo fijo con el que abre todo aviso de restricción. */
export const ROTULO_DE_RESTRICCION = "Restricción identificada";

let lista: readonly Notificacion[] = [];
let siguiente = 0;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

/** Lanza una notificación. Devuelve `false` si era un duplicado. */
export function notificar(n: {
  tipo: TipoDeNotificacion;
  texto: string;
  clave?: string;
  destino?: DestinoDeAlarmaUnica;
}): boolean {
  const texto = n.texto.trim();
  if (!texto) return false;
  const clave = `${n.tipo}:${n.clave ?? texto}`;
  if (lista.some((x) => x.clave === clave)) return false;
  lista = [
    {
      id: ++siguiente,
      tipo: n.tipo,
      texto,
      clave,
      cuando: Date.now(),
      leida: false,
      ...(n.destino ? { destino: n.destino } : {}),
    },
    ...lista,
  ].slice(0, 50);
  avisar();
  return true;
}

export function marcarLeidas(): void {
  if (!lista.some((n) => !n.leida)) return;
  lista = lista.map((n) => (n.leida ? n : { ...n, leida: true }));
  avisar();
}

/** Pedido nuevo: la lista empieza de cero. */
export function limpiarNotificaciones(): void {
  if (lista.length === 0) return;
  lista = [];
  avisar();
}

export const leerNotificaciones = (): readonly Notificacion[] => lista;

function suscribir(f: () => void) {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}

export function useNotificaciones(): readonly Notificacion[] {
  return useSyncExternalStore(suscribir, leerNotificaciones, leerNotificaciones);
}

/* Para la prueba y para quien depure desde la consola. */
if (typeof window !== "undefined") {
  (window as unknown as Record<string, unknown>)["__unitamNotificar"] = notificar;
}
