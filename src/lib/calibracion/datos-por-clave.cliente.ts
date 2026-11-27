/* LOS PUNTOS POR CLAVE EN EL NAVEGADOR (rendimiento, 2026-11-27).
 *
 * La tabla modelo × vista × clave (10 MB, 40 000 puntos) viajaba en el pedazo
 * de la portada: 9.7 MB de JS y un JSON.parse de 9 MB en cada arranque de la
 * tablet, antes del primer toque. Aquí se baja aparte. `index.tsx` no muestra
 * Armar ni Cerrar —lo único que coloca bordados— hasta que `cargarPuntosPorClave`
 * resolvió, así que ningún punto se calcula sin la tabla. */
import type { PuntoClaveGenerado } from "@/lib/calibracion-por-clave.generado";

let puntos: readonly PuntoClaveGenerado[] | null = null;
let promesa: Promise<void> | null = null;

export const puntosCargados = (): readonly PuntoClaveGenerado[] | null => puntos;

export function cargarPuntosPorClave(): Promise<void> {
  promesa ??= import("@/lib/calibracion-por-clave.generado").then(
    (m) => {
      puntos = m.PUNTOS_POR_CLAVE;
    },
    (e: unknown) => {
      /* Red caída: el siguiente intento vuelve a pedirlo. */
      promesa = null;
      throw e;
    },
  );
  return promesa;
}
