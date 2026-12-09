import { SUCURSALES } from "@/lib/datos-reales";
import { calculadoDelRegistro, calcularPedido, coincideConLoFirmado } from "./calcular";
import {
  QUE_HACER,
  type ErrorLevantar,
  type PedidoLevantado,
  type RespuestaLevantarPedido,
  type SolicitudLevantarPedido,
} from "./contrato";
import type { TablaDePreciosVivos } from "./precio-vivo";
import type { EventoDeBitacora, RegistroDePedido, Repositorios } from "./repositorio";

/** Una sucursal del ERP de la que la plataforma no conoce la serie de pedidos. */
export const motivoSinSerie = (sucursal: string) =>
  `La plataforma no tiene la serie de pedidos de la sucursal ${sucursal} y la sesión no la mandó: no se le inventa un folio. Avisa a Sistemas.`;

/* LEVANTAR UN PEDIDO · el caso de uso, sin transporte.
 *
 * Recibe una solicitud YA VALIDADA por el contrato (zod, en `levantar.ts`) y
 * los repositorios por parámetro. No sabe de HTTP, de TanStack ni de Supabase:
 * por eso la misma función la prueba `evals/datos/reglas-levantar-pedido.ts`
 * con el adaptador en memoria y la sirve `levantar.ts` con el de la base.
 *
 * EL ORDEN, Y POR QUÉ LA IDEMPOTENCIA VA ANTES QUE LAS REGLAS.
 *
 *   1. recalcular        todo el dinero, del lado del servidor (calcular.ts)
 *   2. idempotencia      ¿esta llave ya levantó algo?
 *                          · mismo pedido → el MISMO folio, sin volver a juzgar
 *                          · otro pedido  → DUPLICADO
 *   3. lo firmado        totalMostrado contra el total del servidor
 *   4. bloqueos          los mismos de la tablet (cierre.ts), corridos aquí
 *   5. folio             atómico, por serie de la sucursal
 *   6. guardar           pedido + bitácora en una transacción
 *
 * La idempotencia va ANTES de (3) y (4) a propósito: un reintento de un pedido
 * que YA SE LEVANTÓ tiene que devolver su folio aunque entre el primer envío y
 * el reintento haya cambiado algo que hoy lo rechazaría (una lista de precios
 * que se actualizó, una regla nueva). Rechazar ese reintento le diría a la
 * cajera «no se levantó» de un pedido que sí existe, y es así como se cobra
 * dos veces.
 *
 * DE DÓNDE SALE EL FOLIO, Y POR QUÉ SIN SERVIDOR NO HAY PEDIDO. En el ERP el
 * folio lo pone la base: `EditorPedido.Save` lo adopta de lo que devuelve el
 * procedimiento (`EditorPedido.cs:2283-2289`, leído en
 * `PedidosCRUDRepository.cs:114` — pedido.Folio = dr.GetValue("folio")), y
 * `UscPedidosEdit.Guardar()` corre dentro de una transacción que, si falla,
 * hace Rollback y enseña el error sin folio (`UscPedidosEdit.cs:1348-1363`).
 * La pantalla de pedidos no tiene modo sin conexión. Aquí tampoco: sin
 * respuesta del servidor, la tablet no inventa folio (ver `confirmar`).
 */

export type ContextoDeLlamada = {
  requestId: string | null;
  usuarioId: string | null;
  ahora: Date;
  /** Precios vivos del ERP ya leídos (`cargarPreciosVivos`). Sin ellos, el
   *  cálculo usa la copia del 2026-09-10 y lo declara. */
  precios?: TablaDePreciosVivos | null;
};

const falla = (error: ErrorLevantar): RespuestaLevantarPedido => ({ ok: false, error });

/** JSON con las llaves ordenadas: misma solicitud, mismo texto, misma huella. */
function canonico(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonico).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v as Record<string, unknown>)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonico((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(v) ?? "null";
}

/** sha-256 de la solicitud sin su llave: lo que se pidió, no con qué llave.
 *  Tampoco el cronómetro: es control interno, no parte de lo pedido. */
export async function huellaDeSolicitud(sol: SolicitudLevantarPedido): Promise<string> {
  const { llaveIdempotencia: _llave, cronometro: _cronometro, ...resto } = sol;
  const bytes = new TextEncoder().encode(canonico(resto));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function respuestaDe(r: RegistroDePedido, repetido: boolean, repos: Repositorios): PedidoLevantado {
  return {
    ok: true,
    folio: r.folio,
    serie: r.serie,
    repetido,
    montos: r.calculado.montos,
    avisos: [...r.avisos, ...(repos.pedidos.almacen.motivo ? [repos.pedidos.almacen.motivo] : [])],
    almacen: repos.pedidos.almacen,
    levantadoEn: r.levantadoEn,
  };
}

export async function levantarCon(
  sol: SolicitudLevantarPedido,
  repos: Repositorios,
  ctx: ContextoDeLlamada,
): Promise<RespuestaLevantarPedido> {
  const en = ctx.ahora.toISOString();
  const evento = (
    tipo: EventoDeBitacora["tipo"],
    folio: string | null,
    detalle: Record<string, unknown>,
  ): EventoDeBitacora => ({
    tipo,
    en,
    requestId: ctx.requestId,
    llaveIdempotencia: sol.llaveIdempotencia,
    sucursal: sol.sucursal,
    folio,
    detalle,
  });

  /* 1 · Todo el dinero, de este lado. */
  const calc = calcularPedido(sol, ctx.precios);
  const huella = await huellaDeSolicitud(sol);

  /* 2 · Idempotencia. */
  const previo = await repos.pedidos.porLlave(sol.llaveIdempotencia);
  if (previo) {
    if (previo.huellaSolicitud === huella) {
      await repos.bitacora.anotar(evento("reintento-idempotente", previo.folio, {}));
      return respuestaDe(previo, true, repos);
    }
    await repos.bitacora.anotar(evento("llave-reusada", previo.folio, {}));
    return falla({ codigo: "DUPLICADO", mensaje: QUE_HACER.DUPLICADO, folio: previo.folio });
  }

  /* 3 · Lo que el cliente firmó es lo que se cobra. */
  if (!coincideConLoFirmado(sol.totalMostrado, calc.montos.total)) {
    await repos.bitacora.anotar(
      evento("rechazado-monto", null, { firmado: sol.totalMostrado, calculado: calc.montos.total }),
    );
    return falla({
      codigo: "MONTO_DISTINTO_AL_FIRMADO",
      mensaje: QUE_HACER.MONTO_DISTINTO_AL_FIRMADO,
      firmado: sol.totalMostrado,
      calculado: calc.montos.total,
    });
  }

  /* 4 · Las mismas reglas que apagan el botón en la tablet. */
  if (calc.bloqueos.length > 0) {
    await repos.bitacora.anotar(evento("rechazado-bloqueos", null, { motivos: calc.bloqueos }));
    return falla({ codigo: "BLOQUEADO", mensaje: QUE_HACER.BLOQUEADO, motivos: calc.bloqueos });
  }

  /* 5 · El folio, con la serie real de la sucursal. */
  /* La sucursal ya no se valida contra la lista de la plataforma (el ERP
   * tiene sucursales que la lista no trae, `contrato.ts`): si no está, vale la
   * serie que la sesión leyó del ERP; sin ninguna, se dice — no se inventa. */
  const serie =
    SUCURSALES.find((s) => s.clave === sol.sucursal)?.serie ?? sol.serieDeLaSucursal ?? null;
  if (!serie) {
    const motivo = motivoSinSerie(sol.sucursal);
    await repos.bitacora.anotar(evento("rechazado-bloqueos", null, { motivos: [motivo] }));
    return falla({ codigo: "BLOQUEADO", mensaje: QUE_HACER.BLOQUEADO, motivos: [motivo] });
  }
  const folio = await repos.pedidos.siguienteFolio(serie);

  /* 6 · Pedido y bitácora, juntos. */
  const registro: RegistroDePedido = {
    folio,
    serie,
    llaveIdempotencia: sol.llaveIdempotencia,
    huellaSolicitud: huella,
    levantadoEn: en,
    requestId: ctx.requestId,
    usuarioId: ctx.usuarioId,
    solicitud: sol,
    calculado: calculadoDelRegistro(calc),
    avisos: calc.avisos,
  };
  const r = await repos.pedidos.guardar(
    registro,
    evento("pedido-levantado", folio, { total: calc.montos.total, apartado: calc.montos.apartado }),
  );
  if (!r.guardado) {
    /* Otra petición con la misma llave ganó la carrera entre (2) y (6). El
     * folio que se tomó aquí queda sin usar —como un folio cancelado del
     * ERP— y se contesta con el pedido que sí quedó. */
    if (r.existente.huellaSolicitud === huella) return respuestaDe(r.existente, true, repos);
    return falla({ codigo: "DUPLICADO", mensaje: QUE_HACER.DUPLICADO, folio: r.existente.folio });
  }
  return respuestaDe(registro, false, repos);
}
