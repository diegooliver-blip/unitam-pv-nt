import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { ErrorDePlataforma, validarCon } from "@/server/plataforma/errores";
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
  const e = process.env;
  const url = (e["KV_REST_API_URL"] ?? e["UPSTASH_REDIS_REST_URL"])?.trim();
  const token = (e["KV_REST_API_TOKEN"] ?? e["UPSTASH_REDIS_REST_TOKEN"])?.trim();
  if (!url || !token) {
    console.warn("[buzon] sin KV_REST_API_URL/KV_REST_API_TOKEN: el buzón no está disponible");
    throw new ErrorDePlataforma("SERVICIO_NO_CONFIGURADO");
  }
  const { Redis } = await import("@upstash/redis");
  return new Redis({ url, token, automaticDeserialization: false });
}

const EntradaDeEncolar = z.object({
  /* La forma fina la valida el bridge con `CuerpoPedidoPvZ`; aquí sólo la
   * llave y el tamaño. */
  cuerpo: z
    .object({ idempotencia: z.string(), json: z.unknown(), imagenes: z.array(z.unknown()) })
    .passthrough(),
});

export type RespuestaDeEncolar = { ok: true; id: string; estado: EstadoDelEnvio };

export const encolarPedidoPv = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDeEncolar))
  .handler(async ({ data }): Promise<RespuestaDeEncolar> => {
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
    const previo = leerRegistro(await r.get<string>(llave));
    /* Un reintento de la misma llave no crea otro envío. */
    if (!puedeEncolar(previo)) return { ok: true, id, estado: previo!.estado };
    const reg = nuevoRegistro(id, data.cuerpo, new Date());
    await r.set(llave, JSON.stringify(reg), { ex: TTL_ENVIO_S });
    const p = r.pipeline();
    p.lpush(LLAVE_COLA, id);
    p.lrem(LLAVE_RECIENTES, 0, id);
    p.lpush(LLAVE_RECIENTES, id);
    p.ltrim(LLAVE_RECIENTES, 0, MAX_RECIENTES - 1);
    await p.exec();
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
    const reg = leerRegistro(await r.get<string>(llaveDeEnvio(data.id)));
    /* Sólo estado y resultado: el cuerpo (con datos del cliente) no regresa. */
    return {
      id: data.id,
      estado: reg?.estado ?? "desconocido",
      resultado: reg?.resultado ?? null,
    };
  });
