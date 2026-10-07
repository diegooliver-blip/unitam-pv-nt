import { createServerFn } from "@tanstack/react-start";

import { validarCon } from "@/server/plataforma/errores";
import { SolicitudLevantarPedido, type RespuestaLevantarPedido } from "./contrato";

/* LEVANTAR EL PEDIDO · la función de servidor. Solo transporte.
 *
 *   entrada   `validarCon(SolicitudLevantarPedido)` — zod, estricto. Lo que no
 *             cumple el contrato sale como ENTRADA_INVALIDA con la ruta de cada
 *             campo (sin sus valores), en la forma común de la plataforma
 *             (`server/plataforma/errores.ts`).
 *   contexto  `requestId` y usuario verificado los pone el middleware global
 *             (`server/plataforma/contexto.ts`); aquí solo se leen para la
 *             bitácora. Si el middleware no está montado, van en `null`.
 *   negocio   `servicio.ts` — recalcular, idempotencia, firmado, bloqueos,
 *             folio, guardar. Todo lo demás de este archivo es cableado.
 *
 * Los repositorios y el servicio se importan DENTRO del handler: el compilador
 * de Start quita el handler del paquete del navegador, y con él la llave de
 * servicio de Supabase que `repositorio.ts` alcanza. La tablet solo ve la
 * firma de la función y el contrato.
 */

type ContextoLeido = {
  requestId?: string;
  usuario?: { id: string } | null;
};

export const levantarPedido = createServerFn({ method: "POST" })
  .inputValidator(validarCon(SolicitudLevantarPedido))
  .handler(async ({ data, context }): Promise<RespuestaLevantarPedido> => {
    const [{ abrirRepositorios }, { levantarCon }, tiempos, vivo, adaptador] = await Promise.all([
      import("./repositorio"),
      import("./servicio"),
      import("./tiempos"),
      import("./precio-vivo"),
      import("./precio-vivo.server"),
    ]);
    const ctx = (context ?? {}) as ContextoLeido;
    const repos = await abrirRepositorios();
    /* EL PRECIO VIVO DEL ERP (IV00108), leído aquí y nunca del navegador.
     * Si el ERP no contesta, la copia del 2026-09-10 entra DECLARADA. */
    const precios = await vivo.cargarPreciosVivos(data.partidas, adaptador.consultarPreciosDelErp);
    const r = await levantarCon(data, repos, {
      requestId: ctx.requestId ?? null,
      usuarioId: ctx.usuario?.id ?? null,
      ahora: new Date(),
      precios,
    });
    /* REGISTRO DE TIEMPO, SIEMPRE que se levanta (Diego, 2026-10-06). Un
     * reintento idempotente no es otro pedido: no se registra dos veces. El
     * fin lo sella este reloj. Si falla, el pedido ya está levantado. */
    if (r.ok && !r.repetido) {
      try {
        await tiempos.registrarTiempo(
          tiempos.armarRegistroDeTiempo(data, r.folio, new Date(), r.almacen.durable),
        );
      } catch (e) {
        console.warn("[tiempos] no se registró el tiempo del pedido:", e);
      }
    }
    return r;
  });
