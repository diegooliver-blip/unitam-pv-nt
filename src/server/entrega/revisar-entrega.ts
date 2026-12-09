import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { EntradaRevisarEntrega } from "@/lib/entrega/contrato";
import type { EntregaEnVivo } from "@/lib/entrega/en-vivo";
import { ExistenciaEnSucursal } from "@/lib/erp/api-v1/catalogo";
import { sucursalDeConsulta, sucursalDelEnvio } from "@/lib/erp/identidad";
import { sucursalEnForma } from "@/lib/erp/sucursal-de-consulta";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";
import { crearServicioDeEntrega, type Recurso } from "./servicio";

/* «REVISAR ENTREGA» · la función de servidor (v44 · P8B). El reloj es el del
 * SERVIDOR (la tablet puede tener la hora mal). Sólo LEE del ERP.
 *
 * LAS SUCURSALES SON LAS DE LA SESIÓN (2026-12-09, `Usp_InsPedidoPv` v4.8: el
 * pedido queda en la sucursal de la cuenta). Hasta ese día la existencia
 * «aquí» era SIEMPRE la de NORTE y los plazos los de PRUEBAS, así que
 * `fechaent` de un pedido de REYNOSA salía con piezas y plazos ajenos. Ahora
 * `revisarEntrega` (el envoltorio de abajo, que corre en la tablet) agrega la
 * sucursal de consulta y la del pedido de `identidad.ts`; el servidor valida
 * su forma y, sin ellas, NO supone NORTE ni PRUEBAS: falla con su motivo y el
 * armado cae a la fecha del plazo (8A), como cuando el servicio no contesta. */

export const MOTIVO_SIN_SUCURSALES_DE_ENTREGA =
  "Revisar entrega: falta la sucursal de consulta o la del pedido (la sesión no las mandó o no tienen forma de sucursal). No se supone ninguna.";

/** La entrada que viaja al servidor: la del contrato + las dos sucursales. */
const EntradaConSucursales = EntradaRevisarEntrega.extend({
  /** Dónde se consulta la existencia «aquí» (la sucursal de consulta). */
  sucursal: z.string().max(40).optional(),
  /** Dónde queda el pedido: de ahí salen sus plazos. */
  sucursalDelPedido: z.string().max(40).optional(),
});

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

/* Un servicio (con su caché de 60 s) por par de sucursales: lo leído para una
 * no se contesta a otra. */
const servicios = new Map<string, ReturnType<typeof crearServicioDeEntrega>>();

export async function servicioDeProduccion(sucursalExistencia: string, sucursalPlazos: string) {
  const llave = `${sucursalExistencia}|${sucursalPlazos}`;
  const hecho = servicios.get(llave);
  if (hecho) return hecho;
  const { llamarApi, sobre, seg, TIMEOUTS_MS } = await import("@/server/erp/cliente-api.server");
  const pedir = async (r: Recurso): Promise<unknown> => {
    const consulta = { sucursal: sucursalExistencia };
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
  const servicio = crearServicioDeEntrega({
    ahora: () => new Date(),
    pedir,
    sucursalExistencia,
    sucursalPlazos,
  });
  if (servicios.size >= 60) servicios.delete(servicios.keys().next().value as string);
  servicios.set(llave, servicio);
  return servicio;
}

/** Las dos sucursales de la entrada, en forma; `null` si falta alguna. */
export function sucursalesDeLaEntrega(d: {
  sucursal?: string | undefined;
  sucursalDelPedido?: string | undefined;
}): { existencia: string; plazos: string } | null {
  const existencia = sucursalEnForma(d.sucursal);
  const plazos = sucursalEnForma(d.sucursalDelPedido);
  return existencia && plazos ? { existencia, plazos } : null;
}

const revisarEntregaEnElServidor = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaConSucursales))
  .handler(async ({ data }): Promise<EntregaEnVivo> => {
    const { sucursal, sucursalDelPedido, ...entrada } = data;
    const suc = sucursalesDeLaEntrega({ sucursal, sucursalDelPedido });
    if (!suc) throw new Error(MOTIVO_SIN_SUCURSALES_DE_ENTREGA);
    return (await servicioDeProduccion(suc.existencia, suc.plazos))(entrada);
  });

/** Lo que llama la tablet (`useEntregaEnVivo`): la misma entrada de siempre,
 *  más las sucursales de quien inició sesión (`identidad.ts`). */
export function revisarEntrega(o: { data: EntradaRevisarEntrega }): Promise<EntregaEnVivo> {
  return revisarEntregaEnElServidor({
    data: { ...o.data, sucursal: sucursalDeConsulta(), sucursalDelPedido: sucursalDelEnvio() },
  });
}
