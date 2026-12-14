import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { RegistroDeTiempo } from "./tiempos";

/* PANEL INTERNO · tiempos de levantamiento (sólo lectura).
 *
 * Protegida con la clave de `PANEL_INTERNO_CLAVE`. Sin esa variable no hay
 * panel: responde vacío y lo dice. Clave equivocada → `ok: false`, sin datos.
 * Los registros no traen datos personales (`tiempos.ts`). */

export type RespuestaPanelTiempos =
  | {
      ok: true;
      registros: RegistroDeTiempo[];
      fuente: "blob" | "memoria" | null;
      aviso: string | null;
    }
  | { ok: false; error: string };

export const listarTiemposDePedidos = createServerFn({ method: "POST" })
  .inputValidator(z.strictObject({ clave: z.string().max(200) }))
  .handler(async ({ data }): Promise<RespuestaPanelTiempos> => {
    /* Un solo contador de fallos para todos los paneles (2026-12-14). */
    const { claveDelPanel } = await import("@/server/plataforma/clave-del-panel.server");
    const acceso = await claveDelPanel(data.clave);
    if (!acceso.ok && acceso.sinClave)
      return {
        ok: true,
        registros: [],
        fuente: null,
        aviso:
          "PANEL_INTERNO_CLAVE no está definida en el servidor: el panel no entrega registros.",
      };
    if (!acceso.ok) return { ok: false, error: acceso.error };
    const { leerTiempos } = await import("./tiempos");
    try {
      const { registros, fuente } = await leerTiempos();
      return {
        ok: true,
        registros,
        fuente,
        aviso:
          fuente === "memoria"
            ? "Sin BLOB_READ_WRITE_TOKEN: sólo los registros de esta instancia, se pierden al reciclarla."
            : null,
      };
    } catch (e) {
      return {
        ok: false,
        error: `No se pudo leer Blob: ${e instanceof Error ? e.message : "error"}`,
      };
    }
  });
