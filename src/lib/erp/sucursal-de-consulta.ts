import { SUCURSAL_DE_CONSULTA } from "@/lib/erp/hardcodes";

/* LA SUCURSAL CON QUE EL SERVIDOR CONSULTA EL ERP · de la sesión, nunca del
 * navegador.
 *
 * La llave de Vercel (`vercel-prod`) se emite con `sucursales: []` (= todas):
 * el bridge acepta `?sucursal=` y la usa (`bridge/api-v1.ts`, `sucursalDe`).
 * Por eso la sucursal la pone SIEMPRE el servidor, tomada de la sesión de la
 * colaboradora (`contexto.ts` → `usuario.sucursal`, del login de `/entrar`).
 * Una llave con sucursal fija sigue mandando: si se le pide otra, 403.
 *
 * Sin sesión (AUTH_MODO=registrar) o con JWT de Supabase (no trae sucursal)
 * cae a `SUCURSAL_DE_CONSULTA` y se DECLARA: `deSesion: false` y una línea de
 * log `erp-sucursal-de-respaldo` (sin datos personales). */

export type SucursalDeConsulta = { sucursal: string; deSesion: boolean };

export function sucursalDeConsulta(
  usuario: { sucursal: string | null } | null | undefined,
): SucursalDeConsulta {
  const s = usuario?.sucursal?.trim().toUpperCase();
  if (s) return { sucursal: s, deSesion: true };
  return { sucursal: SUCURSAL_DE_CONSULTA, deSesion: false };
}

/** La `query` que agregan las server fns del ERP: `{ sucursal }`. Registra el
 *  respaldo cuando no salió de la sesión. `fn` es sólo para el log. */
export function consultaConSucursal(
  usuario: { sucursal: string | null } | null | undefined,
  fn: string,
  registrar: (l: Record<string, unknown>) => void = (l) =>
    console.warn(JSON.stringify({ nivel: "warn", evento: "erp-sucursal-de-respaldo", ...l })),
): { sucursal: string } {
  const r = sucursalDeConsulta(usuario);
  if (!r.deSesion) registrar({ fn, sucursal: r.sucursal, motivo: "sin sucursal en la sesión" });
  return { sucursal: r.sucursal };
}
