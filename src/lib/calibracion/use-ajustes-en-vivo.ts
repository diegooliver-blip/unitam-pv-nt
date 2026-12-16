import { useSyncExternalStore } from "react";
import { suscribirAjustes, versionDeAjustes } from "@/lib/calibracion/ajustes-en-vivo";

/** Cambia cada vez que se mueve, guarda, cancela o restablece un ajuste de calibración de este
 *  equipo (`ajustes-en-vivo.ts`). Quien dibuja bordados lo lee para volver a calcular sus puntos:
 *  el ajuste no vive en el pedido, así que el pedido no avisa. */
export function useVersionDeAjustes(): number {
  return useSyncExternalStore(suscribirAjustes, versionDeAjustes, () => 0);
}
