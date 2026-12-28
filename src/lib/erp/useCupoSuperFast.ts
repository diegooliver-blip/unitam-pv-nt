import { useCallback, useEffect, useSyncExternalStore } from "react";

import type { CupoSuperFast } from "@/lib/erp/cupo-super-fast";
import { consultarCupoSuperFast } from "@/server/entrega/cupo-super-fast";

/* UNA SOLA COPIA EN LA TABLET del cupo Super Fast de hoy (Diego, 2026-12-28):
 * el botón del catálogo, el de la hoja y el bloqueo de «Levantar» leen lo
 * mismo. Cada toque de «Super Fast de hoy» vuelve a preguntar (el cupo cambia
 * durante el día); el bloqueo reusa lo leído si tiene menos de un minuto. */

type Estado = { cupo: CupoSuperFast | null; cargando: boolean; error: boolean; en: number };

let estado: Estado = { cupo: null, cargando: false, error: false, en: 0 };
const oyentes = new Set<() => void>();
const poner = (c: Partial<Estado>) => {
  estado = { ...estado, ...c };
  oyentes.forEach((o) => o());
};
let vuelo: Promise<void> | null = null;

export function refrescarCupoSuperFast(): Promise<void> {
  if (vuelo) return vuelo;
  poner({ cargando: true });
  vuelo = consultarCupoSuperFast()
    .then((cupo) => poner({ cupo, cargando: false, error: false, en: Date.now() }))
    .catch(() => poner({ cargando: false, error: true, en: Date.now() }))
    .finally(() => {
      vuelo = null;
    });
  return vuelo;
}

/** `auto`: pregunta solo al montar si lo leído tiene más de un minuto. */
export function useCupoSuperFast(auto = false) {
  const e = useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => estado,
    () => estado,
  );
  useEffect(() => {
    if (auto && Date.now() - estado.en > 60_000) void refrescarCupoSuperFast();
  }, [auto]);
  const refrescar = useCallback(() => refrescarCupoSuperFast(), []);
  return { ...e, refrescar };
}
