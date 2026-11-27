/* LOS PUNTOS POR CLAVE, A LA MANO (servidor, scripts y evals).
 *
 * `calibracion-por-clave.generado.ts` pesa 10 MB. En Node se lee tal cual y
 * está listo desde el arranque. En el navegador, `vite.config.ts`
 * (`puntosPorClaveDiferidos`) cambia este módulo por `datos-por-clave.cliente.ts`,
 * que lo baja aparte en reposo: no entra a la carga de la portada. */
import { PUNTOS_POR_CLAVE, type PuntoClaveGenerado } from "@/lib/calibracion-por-clave.generado";

export const puntosCargados = (): readonly PuntoClaveGenerado[] | null => PUNTOS_POR_CLAVE;
export const cargarPuntosPorClave = (): Promise<void> => Promise.resolve();
