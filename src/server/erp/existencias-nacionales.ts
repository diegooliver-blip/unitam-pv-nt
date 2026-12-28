import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { ExistenciaEnSucursal, Sku13 } from "@/lib/erp/api-v1/catalogo";
import type { ContactoNacional, UbicacionNacional } from "@/lib/erp/existencias-nacionales";
import { sucursalEnForma } from "@/lib/erp/sucursal-de-consulta";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";

/* EXISTENCIAS A NIVEL NACIONAL (2026-12-28) · la función de servidor. Sólo LEE:
 * las tres rutas del bridge en paralelo; la tabla se arma en la tablet con
 * `tablaNacional` (src/lib/erp/existencias-nacionales.ts). Cada pieza que no
 * contesta viaja `null` con su motivo: la pantalla lo dice, no lo rellena. */

const Contactos = z.array(
  z.object({
    clave: z.string(),
    nombre: z.string(),
    telefono1: z.string().nullable(),
    telefono2: z.string().nullable(),
  }),
);
const Ubicaciones = z.array(z.object({ clave: z.string(), ciudad: z.string().nullable() }));

export type RespuestaNacional = {
  /** `null` = el ERP no contestó las existencias. `[]` = no hay en ninguna parte. */
  existencias: ExistenciaEnSucursal[] | null;
  contactos: ContactoNacional[] | null;
  ubicaciones: UbicacionNacional[] | null;
  motivos: string[];
  al: string;
};

const motivo = (que: string, e: unknown) =>
  `${que}: ${String(e instanceof Error ? e.message : e).slice(0, 160)}`;

export const existenciasNacionales = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(
    validarCon(z.strictObject({ sku13: Sku13, sucursal: z.string().max(40).optional() })),
  )
  .handler(async ({ data }): Promise<RespuestaNacional> => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await import("./cliente-api.server");
    const sucursal = sucursalEnForma(data.sucursal);
    const query = sucursal ? { sucursal } : undefined;
    const motivos: string[] = [];
    const [ex, con, ubi] = await Promise.all([
      llamarApi(`/existencias/${seg(data.sku13)}`, {
        ...(query ? { query } : {}),
        esquema: sobre(z.array(ExistenciaEnSucursal)),
        timeoutMs: TIMEOUTS_MS.catalogo,
        nullSi404: true,
      })
        .then((r) => (r ? r.datos : []))
        .catch((e: unknown) => (motivos.push(motivo("existencias", e)), null)),
      llamarApi("/sucursales/contacto", {
        ...(query ? { query } : {}),
        esquema: sobre(Contactos),
        timeoutMs: TIMEOUTS_MS.detalle,
      })
        .then((r) => r?.datos ?? null)
        .catch((e: unknown) => (motivos.push(motivo("teléfonos", e)), null)),
      llamarApi("/sucursales/ubicacion", {
        ...(query ? { query } : {}),
        esquema: sobre(Ubicaciones),
        timeoutMs: TIMEOUTS_MS.detalle,
        nullSi404: true,
      })
        .then((r) => (r ? r.datos : null))
        .catch((e: unknown) => (motivos.push(motivo("ciudades", e)), null)),
    ]);
    return {
      existencias: ex,
      contactos: con,
      ubicaciones: ubi,
      motivos,
      al: new Date().toISOString(),
    };
  });
