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
  sesion?: import("@/lib/erp/sesion-firmada").SesionValidada | null;
};

const bloqueado = (motivo: string): RespuestaLevantarPedido => ({
  ok: false,
  error: { codigo: "BLOQUEADO", mensaje: QUE_HACER.BLOQUEADO, motivos: [motivo] },
});

export const levantarPedido = createServerFn({ method: "POST" })
  .inputValidator(validarCon(SolicitudLevantarPedido))
  .handler(async ({ data, context }): Promise<RespuestaLevantarPedido> => {
    const [
      { abrirRepositorios },
      { levantarCon },
      tiempos,
      vivo,
      adaptador,
      { prioridadParaLevantar, consultorDePrioridadViva },
      { juzgarListasAlLevantar },
      S,
      { calcularPedido },
    ] = await Promise.all([
      import("./repositorio"),
      import("./servicio"),
      import("./tiempos"),
      import("./precio-vivo"),
      import("./precio-vivo.server"),
      import("@/server/clientes/prioridad-del-cliente.server"),
      import("./listas-al-levantar"),
      import("@/lib/erp/sesion-firmada"),
      import("./calcular"),
    ]);
    const ctx = (context ?? {}) as ContextoLeido;
    /* LA CUENTA MANDA (seguridad, 2026-12-14). Sin sesión validada no se
     * levanta (el middleware ya lo frenó; esto es el cinturón por si alguien
     * lo desmonta), quien captura es el usuario de la SESIÓN —nunca el del
     * cuerpo— y la sucursal del pedido tiene que ser de esa cuenta. El
     * vendedor (`agente`) lo vuelve a juzgar el bridge contra el ERP al
     * escribir (`autorizar`): aquí no hay con qué. */
    const sesion = ctx.sesion ?? null;
    if (!sesion) {
      const { ErrorDePlataforma } = await import("@/server/plataforma/errores");
      throw new ErrorDePlataforma("NO_AUTENTICADO");
    }
    if (!S.sucursalDelPedidoPermitida(sesion, data.sucursal))
      return bloqueado(S.MENSAJE_SUCURSAL_AJENA);
    const cierra = S.respaldoCierra(process.env);
    /* LAS LISTAS DEL CLIENTE (2026-10-14). Sólo las que su prioridad del ERP
     * habilita (`RM00101.CUSTPRIORITY`, copia en `prioridad.server.ts`): el
     * guardado del ERP rechazaría DISTRIBUIDOR o MAYOREO a un cliente de
     * prioridad 0 (`spu_Pedidos_Ins_Upd:432-444`). Se frena antes de levantar.
     * 2026-12-14 · la prioridad es la VIVA del ERP (`fncClasifCli`, la misma que
     * arma el selector de la pantalla); la copia sólo decide si el ERP no contesta. */
    /* 2026-12-21 (comentario 13) · sin API con llave —el servidor de IIS— se le
     * pregunta al bridge local con la sesión de la tablet. Y si nadie contesta,
     * la copia YA NO bloquea por la prioridad del cliente: el bridge la juzga en
     * vivo antes de escribir. Ver `listas-al-levantar.ts`. */
    const { getRequest } = await import("@tanstack/react-start/server");
    let firma: string | null = null;
    try {
      firma = getRequest().headers.get(S.CABECERA_DE_SESION);
    } catch {
      firma = null;
    }
    /* EL PRECIO VIVO DEL ERP (IV00108), leído aquí y nunca del navegador.
     * Si el ERP no contesta: con camino al ERP en este servidor el pedido se
     * FRENA (2026-12-14); sin camino (la tablet le habla directo al bridge) la
     * copia del 2026-09-10 entra DECLARADA y el bridge recalcula al escribir. */
    const precios = await vivo.cargarPreciosVivos(
      data.partidas,
      adaptador.consultorDePreciosDelErp(firma),
    );
    /* Con camino al ERP y sin respuesta, no se cobra con la lista del 10-sep. */
    if (cierra && S.hayPrecioSinConfirmar(precios))
      return bloqueado(S.MENSAJE_ERP_SIN_CONFIRMAR_PRECIO);
    /* 2026-12-28 · el subtotal del pedido cuenta con sus compras de 6 meses
     * (`fncClasifCli(cliente, subtotal, …)` y `prioridadPorCompras`): un cliente
     * con $40,000 comprados y un pedido de $12,000 ya es distribuidor. */
    let subtotal = 0;
    try {
      subtotal = calcularPedido(data, precios).totales.subtotal;
    } catch {
      subtotal = 0;
    }
    const viva = await prioridadParaLevantar(
      data.cliente.clave,
      consultorDePrioridadViva(firma),
      data.sucursal,
      subtotal,
    );
    const listas = juzgarListasAlLevantar(data, viva, cierra);
    if (listas.conCopia)
      console.log(
        JSON.stringify({
          nivel: "aviso",
          evento: "listas-juzgadas-con-copia",
          requestId: ctx.requestId ?? null,
          sucursal: data.sucursal,
          bloqueo: listas.motivos.length > 0,
        }),
      );
    if (listas.motivos.length > 0) {
      return {
        ok: false,
        error: { codigo: "BLOQUEADO", mensaje: QUE_HACER.BLOQUEADO, motivos: listas.motivos },
      };
    }
    const repos = await abrirRepositorios();
    const r = await levantarCon(data, repos, {
      requestId: ctx.requestId ?? null,
      usuarioId: sesion.usuario,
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
