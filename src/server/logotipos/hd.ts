import { createServerFn } from "@tanstack/react-start";

import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";
import { EntradaDeLogotipoHD, type RespuestaDeLogotipoHD } from "./hd-contrato";

/* procesarLogotipoHD · el recorte del usuario → Real-ESRGAN anime6B ×4 →
 * fondo fuera → PNG RGBA HD, en cascada de 3 niveles (ver `hd-contrato.ts`).
 * Orden de Diego del 2026-10-07.
 *
 * La lógica vive en `hd-servicio.ts`; aquí sólo se enchufa a la plataforma:
 *  · `contextoDePlataforma`: request id, autenticación y el tope de
 *    `limites.ts` (`procesarLogotipoHD`: 6/min; cada llamada son dos
 *    predicciones pagadas).
 *  · `validarCon`: zod estricto, recorte PNG/JPEG ≤ 4 MB.
 *  · `REPLICATE_API_TOKEN` se lee del entorno del servidor y no sale de aquí.
 *    Sin token, o si el nivel 1 falla o pasa de 60 s, la respuesta es
 *    `{ estado: "delegar-local" }` y la pantalla corre la vía local. */

type ContextoLeido = { requestId?: string };

export const procesarLogotipoHD = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDeLogotipoHD))
  .handler(async ({ data, context }): Promise<RespuestaDeLogotipoHD> => {
    const s = await import("./hd-servicio");
    const config = s.configHDDelEntorno();
    const ctx = (context ?? {}) as ContextoLeido;
    const nube = config.proveedor === "replicate" && config.token;
    return s.atenderLogotipoHD(data, {
      config,
      requestId: ctx.requestId ?? crypto.randomUUID(),
      deps: {
        cliente: nube ? await s.clienteReplicate(config.token!) : null,
        fetch: globalThis.fetch.bind(globalThis),
        ahora: () => Date.now(),
        dormir: (ms) => new Promise((r) => setTimeout(r, ms)),
        sharp: await s.cargarSharp(),
        leerBlob: config.hayBlob ? s.leerDeBlobPrivado : undefined,
        guardarBlob: config.hayBlob ? s.guardarEnBlobPrivado : undefined,
        control: (await import("./hd-control")).controlDelEntorno(),
      },
    });
  });

/* usoDeLaIaHD · cuánto se ha gastado de Replicate hoy y en el mes (zona
 * America/Mexico_City): corridas, reutilizadas por caché, segundos de
 * predicción, costo estimado y los topes. Sin imágenes ni PII. */
export const usoDeLaIaHD = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async () => {
    const c = await import("./hd-control");
    const control = c.controlDelEntorno();
    return c.resumenDeUso(control.almacen, Date.now(), control.topes);
  });
