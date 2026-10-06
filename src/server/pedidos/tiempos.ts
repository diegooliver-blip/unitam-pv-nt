import { USUARIO_DEL_ERP } from "@/lib/erp/hardcodes";
import type { SolicitudLevantarPedido } from "./contrato";

/* TIEMPO DE LEVANTAMIENTO · herramienta de control previa al lanzamiento.
 *
 * Orden de Diego (2026-10-06): «registra SIEMPRE que un pedido se levante
 * cuánto tiempo tardó en levantarse». Bloqueado en docs/DEFINIDO-POR-DIEGO.md.
 *
 *   inicio   lo manda la tablet (`cronometro.inicio`): el momento en que el
 *            pedido empezó a capturarse (`pedido-erp.tsx`, criterio ahí).
 *   fin      lo sella ESTE servidor con su reloj al levantar. Nunca el cliente.
 *   origen   «levantado» si el pedido quedó en almacén durable (Supabase);
 *            «simulado» si vive en la memoria de la instancia, que es lo que
 *            pasa hoy en producción sin SUPABASE_SERVICE_ROLE_KEY.
 *
 * Sin datos personales: ni nombre, ni RFC, ni teléfono, ni correo del cliente.
 *
 * DÓNDE QUEDA. Un objeto JSON privado por pedido en Vercel Blob bajo
 * `tiempos/` (si hay BLOB_READ_WRITE_TOKEN), más una línea `[tiempos]` en la
 * bitácora del servidor SIEMPRE, y una copia en la memoria de la instancia para
 * el panel cuando no hay Blob. Si Blob falla, el pedido se levanta igual:
 * `console.warn` y sigue.
 *
 * `@vercel/blob` se importa dentro de cada función: este archivo lo alcanza la
 * función de servidor y nunca debe arrastrar el SDK al paquete del navegador. */

export const PREFIJO_TIEMPOS = "tiempos/";

export type RegistroDeTiempo = {
  folio: string;
  /** ISO. Lo declaró la tablet; `null` si no lo mandó. */
  inicio: string | null;
  /** ISO. Reloj del servidor al levantar. */
  fin: string;
  /** fin − inicio en segundos enteros; `null` sin inicio o con inicio inválido. */
  duracionSegundos: number | null;
  piezas: number;
  partidas: number;
  sucursal: string;
  agente: string;
  usuario: string;
  origen: "levantado" | "simulado";
};

/** Arma el registro. Pura: la prueba la llama sin Blob. */
export function armarRegistroDeTiempo(
  sol: SolicitudLevantarPedido,
  folio: string,
  fin: Date,
  durable: boolean,
): RegistroDeTiempo {
  const inicioMs = sol.cronometro ? Date.parse(sol.cronometro.inicio) : NaN;
  const valido = Number.isFinite(inicioMs) && inicioMs <= fin.getTime();
  return {
    folio,
    inicio: valido ? new Date(inicioMs).toISOString() : null,
    fin: fin.toISOString(),
    duracionSegundos: valido ? Math.round((fin.getTime() - inicioMs) / 1000) : null,
    piezas: sol.partidas.reduce((s, p) => s + p.renglones.reduce((t, r) => t + r.cantidad, 0), 0),
    partidas: sol.partidas.length,
    sucursal: sol.sucursal,
    agente: sol.agente,
    usuario: USUARIO_DEL_ERP,
    origen: durable ? "levantado" : "simulado",
  };
}

const enMemoria: RegistroDeTiempo[] = [];

function hayBlob(): boolean {
  return typeof process !== "undefined" && Boolean(process.env?.["BLOB_READ_WRITE_TOKEN"]?.trim());
}

function rutaDe(r: RegistroDeTiempo): string {
  const sello = r.fin.replace(/[:.]/g, "-");
  return `${PREFIJO_TIEMPOS}${sello}_${r.folio.replace(/[^A-Za-z0-9-]/g, "")}.json`;
}

/** Guarda el registro. Nunca lanza: el pedido ya está levantado. */
export async function registrarTiempo(r: RegistroDeTiempo): Promise<void> {
  console.info(`[tiempos] ${JSON.stringify(r)}`);
  enMemoria.push(r);
  if (enMemoria.length > 500) enMemoria.splice(0, enMemoria.length - 500);
  if (!hayBlob()) return;
  try {
    const { put } = await import("@vercel/blob");
    await put(rutaDe(r), JSON.stringify(r), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
  } catch (e) {
    console.warn("[tiempos] no se pudo guardar en Blob; el pedido se levantó igual:", e);
  }
}

/** Los registros, del más reciente al más viejo (máx. `limite`). */
export async function leerTiempos(
  limite = 200,
): Promise<{ registros: RegistroDeTiempo[]; fuente: "blob" | "memoria" }> {
  if (!hayBlob())
    return { registros: [...enMemoria].reverse().slice(0, limite), fuente: "memoria" };
  const { list, get } = await import("@vercel/blob");
  const blobs: { pathname: string; uploadedAt: Date }[] = [];
  let cursor: string | undefined;
  do {
    const r = await list({ prefix: PREFIJO_TIEMPOS, limit: 1000, ...(cursor ? { cursor } : {}) });
    blobs.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor && blobs.length < 5000);
  blobs.sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime());
  const registros = await Promise.all(
    blobs.slice(0, limite).map(async (b) => {
      try {
        const g = await get(b.pathname, { access: "private", useCache: false });
        if (!g || g.statusCode !== 200) return null;
        return JSON.parse(await new Response(g.stream).text()) as RegistroDeTiempo;
      } catch {
        return null;
      }
    }),
  );
  return { registros: registros.filter((x): x is RegistroDeTiempo => x !== null), fuente: "blob" };
}
