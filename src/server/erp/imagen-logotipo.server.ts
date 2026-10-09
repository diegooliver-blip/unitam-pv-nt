import { z } from "zod";

import {
  asignarClaves,
  subirImagenes,
  type ClavesDelSp,
  type LogoConImagen,
  type SubirUna,
} from "@/lib/alta-nt/imagen-al-servicio";
import type { Pendiente } from "@/lib/erp/pedido-pv/tipos";
import { crearClienteApi, sobre, type DependenciasDelCliente } from "./cliente-api.server";

/* LA IMAGEN DEL LOGOTIPO, DEL SERVIDOR AL BRIDGE (Diego 2026-10-08).
 *
 * Vercel no alcanza 172.16.0.17: la imagen va al bridge por el túnel
 * (`POST /api/v1/logotipos/imagen`, llave con scope `logotipos:imagen`) y el
 * bridge la reenvía al PHP. El bridge está SIMULADO por omisión
 * (`ERP_LOGOTIPOS_SIMULAR`): mientras Diego no lo apague, nada llega al ERP.
 *
 * Se llama DESPUÉS de que `Usp_InsPedidoPv` conteste con las claves. */

const RespuestaImagen = sobre(
  z.object({
    simulado: z.boolean(),
    archivo: z.string(),
    rutaEnElErp: z.string(),
    bytes: z.number(),
    status: z.number().nullable(),
  }),
);

/** 25 s: el bridge espera hasta 20 s al PHP. */
const TIEMPO_MS = 25_000;

export function subidorPorElBridge(dep: Partial<DependenciasDelCliente> = {}): SubirUna {
  const llamar = crearClienteApi(dep);
  return async (e) => {
    await llamar("/logotipos/imagen", {
      esquema: RespuestaImagen,
      timeoutMs: TIEMPO_MS,
      cuerpo: { cve_sucursal: e.cve_sucursal, cve_logo: e.cve_logo, jpg: e.jpg },
    });
  };
}

/** SP → claves → imágenes. Devuelve lo que entró, los avisos para la
 *  colaboradora y el pendiente de Sistemas si faltó el mapa. */
export async function imagenesDespuesDelSp(
  logos: readonly LogoConImagen[],
  sp: ClavesDelSp,
  cve_sucursal: string,
  subir: SubirUna = subidorPorElBridge(),
): Promise<{ subidas: string[]; avisos: string[]; pendientes: Pendiente[] }> {
  const { asignadas, pendientes } = asignarClaves(logos, sp);
  const { subidas, avisos } = await subirImagenes(asignadas, cve_sucursal, subir);
  return { subidas, avisos, pendientes };
}
