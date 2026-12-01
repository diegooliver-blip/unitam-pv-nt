import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { EntradaRevisarEntrega } from "@/lib/entrega/contrato";
import type { EntregaEnVivo } from "@/lib/entrega/en-vivo";
import { SUCURSAL_DE_CONSULTA, SUCURSAL_DEL_ENVIO } from "@/lib/erp/hardcodes";
import { ExistenciaEnSucursal } from "@/lib/erp/api-v1/catalogo";
import { consultaConSucursal } from "@/lib/erp/sucursal-de-consulta";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";
import { crearServicioDeEntrega, type Recurso } from "./servicio";

/* «REVISAR ENTREGA» · la función de servidor (v44 · P8B). El reloj es el del
 * SERVIDOR (la tablet puede tener la hora mal) y la sucursal la pone el
 * servidor: la existencia «aquí» es la de SUCURSAL_DE_CONSULTA (NORTE) y el
 * plazo el de SUCURSAL_DEL_ENVIO (PRUEBAS), igual que el resto del pedido
 * (orden de Diego 2026-10-07, `hardcodes.ts`). Sólo LEE del ERP. */

const Calendario = z.object({
  ahoraServidor: z.string(),
  horaDeCorte: z.number().optional(),
  dias: z.array(
    z.object({
      fecha: z.string(),
      tipo: z.enum(["B", "I"]),
      tope: z.number(),
      acumulado: z.number(),
      resta: z.number(),
    }),
  ),
});
const Festivos = z.array(z.object({ fecha: z.string(), descripcion: z.string() }));
const Contactos = z.array(
  z.object({
    clave: z.string(),
    nombre: z.string(),
    telefono1: z.string().nullable(),
    telefono2: z.string().nullable(),
  }),
);

let servicio: ReturnType<typeof crearServicioDeEntrega> | null = null;

export async function servicioDeProduccion() {
  if (servicio) return servicio;
  const { llamarApi, sobre, seg, TIMEOUTS_MS } = await import("@/server/erp/cliente-api.server");
  const pedir = async (r: Recurso): Promise<unknown> => {
    const consulta = consultaConSucursal("existencias");
    const respuesta =
      r.ruta === "/super-fast/calendario"
        ? await llamarApi(r.ruta, {
            query: consulta,
            esquema: sobre(Calendario),
            timeoutMs: TIMEOUTS_MS.detalle,
          })
        : r.ruta === "/festivos"
          ? await llamarApi(r.ruta, {
              query: { ...consulta, desde: r.desde },
              esquema: sobre(Festivos),
              timeoutMs: TIMEOUTS_MS.detalle,
            })
          : r.ruta === "/sucursales/contacto"
            ? await llamarApi(r.ruta, {
                query: consulta,
                esquema: sobre(Contactos),
                timeoutMs: TIMEOUTS_MS.detalle,
              })
            : await llamarApi(`/existencias/${seg(r.sku13)}`, {
                query: consulta,
                esquema: sobre(z.array(ExistenciaEnSucursal)),
                timeoutMs: TIMEOUTS_MS.catalogo,
                nullSi404: true,
              });
    /* 404 de existencias = el modelo no tiene existencia en ninguna parte. */
    return respuesta ? respuesta.datos : [];
  };
  servicio = crearServicioDeEntrega({
    ahora: () => new Date(),
    pedir,
    sucursalExistencia: SUCURSAL_DE_CONSULTA,
    sucursalPlazos: SUCURSAL_DEL_ENVIO,
  });
  return servicio;
}

export const revisarEntrega = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaRevisarEntrega))
  .handler(async ({ data }): Promise<EntregaEnVivo> => (await servicioDeProduccion())(data));
