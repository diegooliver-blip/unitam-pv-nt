import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { ErrorDePlataforma, validarCon } from "@/server/plataforma/errores";
import { clienteRedis, conTope, credencialesRedis } from "@/server/plataforma/redis";
import {
  idDeEnvioValido,
  leerRegistro,
  LLAVE_COLA,
  LLAVE_RECIENTES,
  llaveDeEnvio,
  MAX_CUERPO_DEL_BUZON,
  MAX_RECIENTES,
  nuevoRegistro,
  puedeEncolar,
  TTL_ENVIO_S,
  type EstadoDelEnvio,
  type ResultadoDelEnvio,
} from "@/lib/erp/pedido-pv/buzon";

/* EL BUZÓN DEL PEDIDO AL PUNTO DE VENTA · funciones de servidor (Diego,
 * 2026-10-24). La tablet que no alcanza el bridge deja aquí el MISMO cuerpo
 * de `POST /erp/pedido-pv`; el bridge lo recoge por sondeo (`bridge/buzon.ts`).
 * Lógica pura y llaves: `lib/erp/pedido-pv/buzon.ts`. Doc: docs/erp/buzon-pedido-pv.md.
 *
 * AQUÍ NO SE CONFÍA EN NINGÚN MONTO: sólo se guarda. El bridge revalida la
 * forma (Zod), la sucursal (sólo PRUEBAS) y recalcula contra IV00108. El tope
 * de tamaño y el límite por IP (`limites.ts`) cierran el grifo. */

type ClienteRedis = import("@upstash/redis").Redis;

async function abrirRedis(): Promise<ClienteRedis> {
  const cred = credencialesRedis();
  if (!cred) {
    console.warn("[buzon] sin KV_REST_API_URL/KV_REST_API_TOKEN: el buzón no está disponible");
    throw new ErrorDePlataforma("SERVICIO_NO_CONFIGURADO");
  }
  return clienteRedis(cred);
}

/* FORMA ESTRICTA (seguridad, 2026-12-14): las MISMAS llaves de
 * `CuerpoPedidoPvZ` (bridge/pedido-pv.ts) y ninguna más. Antes era
 * `passthrough` y sin sesión: cualquiera dejaba 4 MB de lo que fuera, 7 días,
 * en el Redis compartido. El detalle de `json` y `clienteNuevo` lo sigue
 * validando el bridge; aquí tienen que ser objetos. */
export const EntradaDeEncolar = z.strictObject({
  cuerpo: z.strictObject({
    idempotencia: z.string().max(100),
    json: z.record(z.string(), z.unknown()),
    imagenes: z
      .array(z.strictObject({ ref_logo: z.string().max(10), jpg: z.string().min(1) }))
      .max(40)
      .default([]),
    clienteNuevo: z.record(z.string(), z.unknown()).optional(),
    sesion: z.string().max(600).optional(),
  }),
});

/** Envíos NUEVOS por cuenta y hora (contador en Redis: vale para todas las
 *  instancias). Un mostrador levanta unos cuantos por hora. */
export const MAX_ENVIOS_POR_HORA = 120;

export type RespuestaDeEncolar = { ok: true; id: string; estado: EstadoDelEnvio };

export const encolarPedidoPv = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDeEncolar))
  .handler(async ({ data, context }): Promise<RespuestaDeEncolar> => {
    /* Sólo con sesión validada, y la sesión que viaja DENTRO del cuerpo (la
     * que el bridge comprueba al escribir) tiene que ser de la misma persona. */
    const sesion = context.sesion;
    if (!sesion) throw new ErrorDePlataforma("NO_AUTENTICADO");
    const { leerSesionFirmada, FIRMA_DE_PRUEBA } = await import("@/lib/erp/sesion-firmada");
    const delCuerpo = (data.cuerpo.sesion ?? "").trim();
    if (delCuerpo && !(sesion.dePrueba && delCuerpo === FIRMA_DE_PRUEBA)) {
      const l = leerSesionFirmada(delCuerpo, Date.now());
      if (!l.ok || l.sesion.usuario.toUpperCase() !== sesion.usuario.toUpperCase())
        throw new ErrorDePlataforma("NO_AUTENTICADO");
    }
    const id = data.cuerpo.idempotencia;
    if (!idDeEnvioValido(id))
      throw new ErrorDePlataforma("ENTRADA_INVALIDA", "La llave del pedido no es válida.");
    const texto = JSON.stringify(data.cuerpo);
    if (texto.length > MAX_CUERPO_DEL_BUZON)
      throw new ErrorDePlataforma(
        "ENTRADA_INVALIDA",
        "El pedido con sus imágenes pesa demasiado para el buzón.",
      );
    const r = await abrirRedis();
    const llave = llaveDeEnvio(id);
    const previo = leerRegistro(await conTope(r.get<string>(llave), "get"));
    /* Un reintento de la misma llave no crea otro envío; sí vuelve a meter a
     * la cola uno que lleva >10 min «en cola»/«tomado» (pudo perderse). */
    const ahora = new Date();
    if (!puedeEncolar(previo, ahora.getTime())) return { ok: true, id, estado: previo!.estado };
    const { sumarCompartido } = await import("@/server/plataforma/sesion-del-bridge.server");
    if ((await sumarCompartido(`buzon:tope:${sesion.usuario}`, 3600)) > MAX_ENVIOS_POR_HORA)
      throw new ErrorDePlataforma(
        "DEMASIADAS_PETICIONES",
        "Esta cuenta dejó demasiados pedidos en el buzón en la última hora. Espera y vuelve a intentar.",
      );
    const reg = nuevoRegistro(id, data.cuerpo, ahora);
    /* SET y LPUSH en UNA transacción (MULTI/EXEC): nunca queda un registro
     * «en-cola» sin su id en la cola. */
    const p = r.multi();
    p.set(llave, JSON.stringify(reg), { ex: TTL_ENVIO_S });
    p.lpush(LLAVE_COLA, id);
    p.lrem(LLAVE_RECIENTES, 0, id);
    p.lpush(LLAVE_RECIENTES, id);
    p.ltrim(LLAVE_RECIENTES, 0, MAX_RECIENTES - 1);
    await conTope(p.exec(), "multi");
    return { ok: true, id, estado: "en-cola" };
  });

export type RespuestaDeEstado = {
  id: string;
  estado: EstadoDelEnvio | "desconocido";
  resultado: ResultadoDelEnvio | null;
};

export const estadoPedidoPv = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(z.object({ id: z.string().max(100) })))
  .handler(async ({ data }): Promise<RespuestaDeEstado> => {
    if (!idDeEnvioValido(data.id))
      throw new ErrorDePlataforma("ENTRADA_INVALIDA", "La llave del pedido no es válida.");
    const r = await abrirRedis();
    const reg = leerRegistro(await conTope(r.get<string>(llaveDeEnvio(data.id)), "get"));
    /* Sólo estado y resultado: el cuerpo (con datos del cliente) no regresa. */
    return {
      id: data.id,
      estado: reg?.estado ?? "desconocido",
      resultado: reg?.resultado ?? null,
    };
  });
