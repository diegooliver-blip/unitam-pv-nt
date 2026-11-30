import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  leerArchivoDeCaracteristicas,
  validarCaracteristica,
  type RegistroDeHistorial,
} from "@/lib/avisos-prenda/publicadas";

/* PANEL INTERNO · características de prenda (v44 P7, /interno/caracteristicas).
 *
 * Mismo mecanismo que el panel de tiempos (`pedidos/panel-tiempos.ts`): la
 * clave de `PANEL_INTERNO_CLAVE`, comparada EN EL SERVIDOR con
 * `timingSafeEqual` sobre su SHA-256. Cada llamada de escritura la vuelve a
 * comparar (no hay sesión que robar). Sin esa variable el panel no escribe:
 * contesta `ok: false` y lo dice. Los topes por IP van en `limites.ts`.
 *
 * La lectura pública (sin clave) es `GET /api/caracteristicas-de-prenda`
 * (`api.ts`). */

const SIN_CLAVE = "PANEL_INTERNO_CLAVE no está definida en el servidor: el panel no publica nada.";

async function claveValida(dada: string): Promise<true | string> {
  const esperada = process.env["PANEL_INTERNO_CLAVE"]?.trim() ?? "";
  if (!esperada) return SIN_CLAVE;
  const { timingSafeEqual, createHash } = await import("node:crypto");
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(dada.trim()), h(esperada)) ? true : "Clave incorrecta";
}

const motivo = (e: unknown) => (e instanceof Error ? e.message : String(e));

const Clave = z.string().max(200);
const Nombre = z.string().trim().min(2).max(80);

export type RespuestaDelPanel =
  | { ok: true; almacen: "redis" | "disco" | "memoria"; aviso: string | null }
  | { ok: false; error: string };

export const entrarAlPanelDeCaracteristicas = createServerFn({ method: "POST" })
  .inputValidator(z.strictObject({ clave: Clave }))
  .handler(async ({ data }): Promise<RespuestaDelPanel> => {
    const v = await claveValida(data.clave);
    if (v !== true) return { ok: false, error: v };
    const { tipoDeAlmacen, avisoDelAlmacen } = await import("./almacen");
    const t = tipoDeAlmacen();
    return { ok: true, almacen: t, aviso: avisoDelAlmacen(t) };
  });

export type RespuestaDePublicar =
  | { ok: true; registros: RegistroDeHistorial[]; aviso: string | null }
  | { ok: false; error: string; errores?: string[] };

export const publicarCaracteristica = createServerFn({ method: "POST" })
  .inputValidator(
    z.strictObject({
      clave: Clave,
      publicadoPor: Nombre,
      accion: z.enum(["publicar", "retirar"]),
      caracteristica: z.unknown(),
    }),
  )
  .handler(async ({ data }): Promise<RespuestaDePublicar> => {
    const v = await claveValida(data.clave);
    if (v !== true) return { ok: false, error: v };
    const r = validarCaracteristica(data.caracteristica);
    if (!r.ok) return { ok: false, error: "La característica no es válida.", errores: r.errores };
    try {
      const { publicar, avisoDelAlmacen } = await import("./almacen");
      const { invalidarMicroCache } = await import("./api");
      const out = await publicar([r.caracteristica], data.publicadoPor, data.accion);
      invalidarMicroCache();
      return { ok: true, registros: out.registros, aviso: avisoDelAlmacen(out.tipo) };
    } catch (e) {
      console.warn(`[caracteristicas] publicar: ${motivo(e)}`);
      return { ok: false, error: `El almacén no guardó la publicación (${motivo(e)}).` };
    }
  });

export const importarCaracteristicas = createServerFn({ method: "POST" })
  .inputValidator(z.strictObject({ clave: Clave, publicadoPor: Nombre, archivo: z.unknown() }))
  .handler(async ({ data }): Promise<RespuestaDePublicar> => {
    const v = await claveValida(data.clave);
    if (v !== true) return { ok: false, error: v };
    const { validas, errores } = leerArchivoDeCaracteristicas(data.archivo);
    /* Todo o nada: un archivo con un renglón malo no se publica a medias. */
    if (errores.length || !validas.length)
      return {
        ok: false,
        error: validas.length
          ? "El archivo trae renglones inválidos."
          : "El archivo no trae características.",
        errores,
      };
    try {
      const { publicar, avisoDelAlmacen } = await import("./almacen");
      const { invalidarMicroCache } = await import("./api");
      const out = await publicar(validas, data.publicadoPor, "importar");
      invalidarMicroCache();
      return { ok: true, registros: out.registros, aviso: avisoDelAlmacen(out.tipo) };
    } catch (e) {
      console.warn(`[caracteristicas] importar: ${motivo(e)}`);
      return { ok: false, error: `El almacén no guardó la importación (${motivo(e)}).` };
    }
  });

export const historialDeCaracteristicas = createServerFn({ method: "POST" })
  .inputValidator(
    z.strictObject({
      clave: Clave,
      modelo: z.string().max(13).nullable().optional(),
      limite: z.number().int().min(1).max(500).optional(),
    }),
  )
  .handler(
    async ({
      data,
    }): Promise<{ ok: true; historial: RegistroDeHistorial[] } | { ok: false; error: string }> => {
      const v = await claveValida(data.clave);
      if (v !== true) return { ok: false, error: v };
      try {
        const { leerHistorial } = await import("./almacen");
        return { ok: true, historial: await leerHistorial(data.limite ?? 100, data.modelo) };
      } catch (e) {
        return { ok: false, error: `El almacén no contestó (${motivo(e)}).` };
      }
    },
  );
