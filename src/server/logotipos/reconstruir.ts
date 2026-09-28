import { createServerFn } from "@tanstack/react-start";

import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";
import { EntradaDeReconstruccion, type RespuestaDeReconstruccion } from "./reconstruir-contrato";

/* reconstruirLogotipo · la foto no alcanzó; se pide una versión limpia del
 * MISMO logotipo a un modelo de imagen.
 *
 * La lógica, los adaptadores (Gemini, OpenAI, simulado) y las instrucciones
 * viven en `reconstruir-servicio.ts`. Aquí sólo se enchufa a la plataforma:
 *
 *  · `contextoDePlataforma`: request id, autenticación (AUTH_MODO) y el tope de
 *    `limites.ts` (`reconstruirLogotipo`: 6/min, cada llamada es una imagen
 *    pagada). NO está en `SIN_CUENTA`: la llama la tablet, nunca el celular
 *    del cliente —la foto del QR aterriza en la tablet y corre ahí—.
 *  · `validarCon`: zod estricto, con el tope del relevo para la imagen.
 *
 * La llave del proveedor vive en el entorno del servidor
 * (`entorno-servidor.ts`, `imagenIA`) y no sale de aquí: la respuesta trae la
 * imagen, el proveedor, el modelo y los milisegundos. */

type ContextoLeido = { requestId?: string };

export const reconstruirLogotipo = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDeReconstruccion))
  .handler(async ({ data, context }): Promise<RespuestaDeReconstruccion> => {
    const { entornoServidor } = await import("@/lib/entorno-servidor");
    const { atenderReconstruccion } = await import("./reconstruir-servicio");
    const ctx = (context ?? {}) as ContextoLeido;
    return atenderReconstruccion(data, {
      config: entornoServidor().imagenIA,
      requestId: ctx.requestId ?? crypto.randomUUID(),
    });
  });
