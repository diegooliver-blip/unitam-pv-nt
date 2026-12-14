import { createServerFn } from "@tanstack/react-start";

import { validarCon } from "@/server/plataforma/errores";
import { QUE_HACER, SolicitudLevantarPedido, type RespuestaLevantarPedido } from "./contrato";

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
    const [
      { abrirRepositorios },
      { levantarCon },
      tiempos,
      vivo,
      adaptador,
      { prioridadParaLevantar, consultarPrioridadViva },
      { listasFueraDelPedido },
    ] = await Promise.all([
      import("./repositorio"),
      import("./servicio"),
      import("./tiempos"),
      import("./precio-vivo"),
      import("./precio-vivo.server"),
      import("@/server/clientes/prioridad-del-cliente.server"),
      import("@/lib/erp/listas-del-cliente"),
    ]);
    const ctx = (context ?? {}) as ContextoLeido;
    /* LAS LISTAS DEL CLIENTE (2026-10-14). Sólo las que su prioridad del ERP
     * habilita (`RM00101.CUSTPRIORITY`, copia en `prioridad.server.ts`): el
     * guardado del ERP rechazaría DISTRIBUIDOR o MAYOREO a un cliente de
     * prioridad 0 (`spu_Pedidos_Ins_Upd:432-444`). Se frena antes de levantar.
     * 2026-12-14 · la prioridad es la VIVA del ERP (`fncClasifCli`, la misma que
     * arma el selector de la pantalla); la copia sólo decide si el ERP no contesta. */
    const p = await prioridadParaLevantar(data.cliente.clave, consultarPrioridadViva);
    const conBordado = data.partidas.filter((x) => x.renglones.some((r) => r.bordados.length > 0));
    const fuera = listasFueraDelPedido(
      {
        prenda: [data.lista, ...data.partidas.map((x) => x.lista)],
        bordado: conBordado.map((x) => x.listaBordado ?? x.lista),
      },
      p.prioridad,
      p.distribuidorAutorizado,
    );
    if (fuera.length > 0) {
      return {
        ok: false,
        error: {
          codigo: "BLOQUEADO",
          mensaje: QUE_HACER.BLOQUEADO,
          motivos: fuera.map(
            (f) =>
              `Lista ${f.lista} en ${f.elemento === "bordado" ? "el bordado" : "la prenda"}: ${f.motivo}. Cambia la lista ${f.elemento === "bordado" ? "del bordado" : "de la prenda"}.`,
          ),
        },
      };
    }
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
