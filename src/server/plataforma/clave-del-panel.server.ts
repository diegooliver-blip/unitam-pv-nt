import { createHash, timingSafeEqual } from "node:crypto";

import { MENSAJE_PANEL_BLOQUEADO } from "@/lib/erp/sesion-firmada";

import { anotarFalloDelPanel, panelBloqueado } from "./sesion-del-bridge.server";

/* LA CLAVE DE LOS PANELES INTERNOS, EN UN SOLO LUGAR (seguridad, 2026-12-14).
 *
 * Cinco funciones comparaban `PANEL_INTERNO_CLAVE` cada una con su tope por
 * función y por IP en memoria: adivinar iba cinco veces más rápido de lo
 * previsto (y más, con varias instancias). Ahora hay UN contador de fallos
 * para todas (Redis si lo hay): 8 fallos en 15 minutos y nadie entra hasta
 * que pase la ventana, ni con la clave buena. */
export type ClaveDelPanel = { ok: true } | { ok: false; error: string; sinClave?: true };

export async function claveDelPanel(dada: string): Promise<ClaveDelPanel> {
  const esperada = process.env["PANEL_INTERNO_CLAVE"]?.trim() ?? "";
  if (!esperada) return { ok: false, error: "sin-clave", sinClave: true };
  if (await panelBloqueado()) return { ok: false, error: MENSAJE_PANEL_BLOQUEADO };
  const h = (s: string) => createHash("sha256").update(s).digest();
  if (timingSafeEqual(h(dada.trim()), h(esperada))) return { ok: true };
  await anotarFalloDelPanel();
  return { ok: false, error: "Clave incorrecta" };
}
