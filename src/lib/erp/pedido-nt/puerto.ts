import { cabeceraDeAutorizacion } from "@/lib/alta-nt/puerto";
import type { RegistroDePedido } from "@/server/pedidos/repositorio";
import { armarPedidoNT, type ClavesDeLogo } from "./armar";
import {
  esPendiente,
  validarPedidoNT,
  type PedidoNT,
  type ValidacionDelPedido,
  type ValorSql,
} from "./contrato";

/* LA PUERTA DEL PEDIDO AL NT · una interfaz, dos implementaciones, igual que
 * `alta-nt/puerto.ts`.
 *
 * `PuertoPedidoSimulado` es lo de hoy: valida, enseña el cuerpo tal como se
 * mandaría y dice que no hay endpoint. NUNCA devuelve serie ni folio del NT:
 * esos los asigna el SP de pvCatSucFolio (spu_Pedidos_Ins_Upd.sql:876-885).
 *
 * `PuertoPedidoHttp` es el esqueleto de `POST /pedidos/alta`: JSON (no hay
 * binarios; el arte ya subió con el alta del logo), token de servicio, llave
 * de idempotencia, tiempo límite y errores con nombre. La URL y el token salen
 * de NT_PEDIDO_URL / NT_PEDIDO_TOKEN (y opcional NT_PEDIDO_ESQUEMA) en el
 * servidor: ver `configDePedidoDesde`. */

export type ErrorDelPuertoPedido =
  | { tipo: "sin-configuracion"; mensaje: string }
  | { tipo: "pendientes"; mensaje: string; campos: string[] }
  | { tipo: "tiempo-agotado"; mensaje: string; ms: number }
  | { tipo: "red"; mensaje: string }
  | { tipo: "http"; mensaje: string; status: number }
  | { tipo: "respuesta-invalida"; mensaje: string };

/** El cuerpo de `POST /pedidos/alta`. Un pendiente va en `null`: no se rellena. */
export type CuerpoDelPedido = {
  version: 1;
  folioPvNt: string;
  parametros: Record<string, ValorSql>;
};

export type ResultadoPedidoNT =
  /** Lo que devuelve el SP (spu_Pedidos_Ins_Upd.sql:1582-1593). */
  | { estado: "levantado-en-nt"; serie: string; folio: string; estatus: string }
  | {
      estado: "no-conectado";
      mensaje: string;
      cuerpo: CuerpoDelPedido;
      validacion: ValidacionDelPedido;
    }
  | { estado: "rechazado"; validacion: ValidacionDelPedido }
  | { estado: "error"; error: ErrorDelPuertoPedido };

export interface PuertoPedidoNT {
  alta(p: PedidoNT): Promise<ResultadoPedidoNT>;
}

export function cuerpoDelPedido(p: PedidoNT): CuerpoDelPedido {
  const parametros: Record<string, ValorSql> = {};
  for (const [k, c] of Object.entries(p.parametros))
    parametros[k] = esPendiente(c) ? null : c.valor;
  return { version: 1, folioPvNt: p.contexto.folioPvNt, parametros };
}

export const MENSAJE_PEDIDO_NO_CONECTADO =
  "Endpoint de pedidos del NT no conectado: el pedido se armó y validó, pero no se mandó a ningún sistema.";

/** Hoy. Nunca inventa folio. */
export class PuertoPedidoSimulado implements PuertoPedidoNT {
  alta(p: PedidoNT): Promise<ResultadoPedidoNT> {
    const validacion = validarPedidoNT(p);
    if (validacion.errores.length > 0) return Promise.resolve({ estado: "rechazado", validacion });
    return Promise.resolve({
      estado: "no-conectado",
      mensaje: MENSAJE_PEDIDO_NO_CONECTADO,
      cuerpo: cuerpoDelPedido(p),
      validacion,
    });
  }
}

export type ConfigPedidoHttp = {
  url: string;
  token: string;
  /** «Bearer», … Vacío: el token solo, como el alta de logotipo. */
  esquema?: string;
  /** 20 s por omisión, como el alta. */
  timeoutMs?: number;
  fetch?: typeof fetch;
};

export const TIEMPO_LIMITE_PEDIDO_MS = 20_000;

/** Mañana. Esqueleto: no está enganchado a ninguna URL real. */
export class PuertoPedidoHttp implements PuertoPedidoNT {
  constructor(private readonly config: ConfigPedidoHttp) {}

  async alta(p: PedidoNT): Promise<ResultadoPedidoNT> {
    const { url, token } = this.config;
    if (!url || !token) {
      return {
        estado: "error",
        error: { tipo: "sin-configuracion", mensaje: "Falta NT_PEDIDO_URL o NT_PEDIDO_TOKEN." },
      };
    }
    const validacion = validarPedidoNT(p);
    if (validacion.errores.length > 0) return { estado: "rechazado", validacion };
    if (validacion.pendientes.length > 0) {
      return {
        estado: "error",
        error: {
          tipo: "pendientes",
          mensaje: "Un pedido con datos pendientes no se manda: el NT los guardaría vacíos o mal.",
          campos: validacion.pendientes.map((x) => x.campo),
        },
      };
    }

    const ms = this.config.timeoutMs ?? TIEMPO_LIMITE_PEDIDO_MS;
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), ms);
    let res: Response;
    try {
      res = await (this.config.fetch ?? fetch)(url, {
        method: "POST",
        headers: {
          Authorization: cabeceraDeAutorizacion(token, this.config.esquema),
          "Content-Type": "application/json",
          "Idempotency-Key": p.contexto.idempotencia,
        },
        body: JSON.stringify(cuerpoDelPedido(p)),
        signal: control.signal,
      });
    } catch (err: unknown) {
      return control.signal.aborted
        ? {
            estado: "error",
            error: { tipo: "tiempo-agotado", mensaje: `El NT no contestó en ${ms} ms.`, ms },
          }
        : {
            estado: "error",
            error: { tipo: "red", mensaje: err instanceof Error ? err.message : String(err) },
          };
    } finally {
      clearTimeout(reloj);
    }

    let cuerpo: unknown = null;
    try {
      cuerpo = await res.json();
    } catch {
      cuerpo = null;
    }
    if (!res.ok) {
      /* Los raiserror del SP («Existen partidas con SKU incorrectos», …)
       * llegan aquí: se enseñan tal cual, son palabras de mostrador. */
      const mensaje =
        cuerpo && typeof cuerpo === "object" && "mensaje" in cuerpo
          ? String((cuerpo as { mensaje: unknown }).mensaje)
          : `El NT contestó ${res.status}.`;
      return { estado: "error", error: { tipo: "http", mensaje, status: res.status } };
    }
    const r = cuerpo as { serie?: unknown; folio?: unknown; status?: unknown } | null;
    if (
      !r ||
      typeof r.serie !== "string" ||
      typeof r.folio !== "string" ||
      r.serie.trim() === "" ||
      r.serie.trim().length > 2 ||
      r.folio.trim() === "" ||
      r.folio.trim().length > 15
    ) {
      return {
        estado: "error",
        error: {
          tipo: "respuesta-invalida",
          mensaje: "La respuesta no trae { serie (≤2), folio (≤15) }.",
        },
      };
    }
    return {
      estado: "levantado-en-nt",
      serie: r.serie.trim(),
      folio: r.folio.trim(),
      estatus: typeof r.status === "string" ? r.status : "",
    };
  }
}

/** Lee NT_PEDIDO_URL / NT_PEDIDO_TOKEN / NT_PEDIDO_ESQUEMA de un entorno
 *  dado. Los dos o ninguno: un par a medias es configuración rota. Pura. */
export function configDePedidoDesde(
  env: Record<string, string | undefined>,
): { url: string; token: string; esquema: string } | null {
  const url = env["NT_PEDIDO_URL"]?.trim();
  const token = env["NT_PEDIDO_TOKEN"]?.trim();
  if (!url && !token) return null;
  if (!url || !token) {
    throw new Error(
      `Configuración incompleta: falta ${url ? "NT_PEDIDO_TOKEN" : "NT_PEDIDO_URL"}. Van en pareja: las dos o ninguna.`,
    );
  }
  const u = new URL(url);
  if (u.protocol !== "https:" && u.protocol !== "http:")
    throw new Error("NT_PEDIDO_URL no es http(s).");
  return { url, token, esquema: env["NT_PEDIDO_ESQUEMA"]?.trim() ?? "" };
}

export const puertoDePedido = (
  cfg: { url: string; token: string; esquema: string } | null,
): PuertoPedidoNT => (cfg ? new PuertoPedidoHttp(cfg) : new PuertoPedidoSimulado());

/** El enganche: después de `levantarCon` con `ok: true`, arma y manda. */
export function mandarPedidoAlNT(
  registro: RegistroDePedido,
  claves: ClavesDeLogo,
  puerto: PuertoPedidoNT,
): Promise<ResultadoPedidoNT> {
  return puerto.alta(armarPedidoNT(registro, claves));
}
