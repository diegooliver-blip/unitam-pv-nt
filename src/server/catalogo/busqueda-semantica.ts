import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";

/* BUSCAR PRENDAS POR SIGNIFICADO (v45 · `docs/busqueda-semantica.md`).
 *
 * El buscador del catálogo la llama con 150 ms de espera al teclear y sólo
 * espera 300 ms la respuesta; lo que llega tarde se ignora y queda la búsqueda
 * de texto. Devuelve [sku, coseno] de lo parecido; el orden final (texto
 * primero, siempre) se arma en la tablet con `buscarHibrido`.
 *
 * Mismo patrón que `buscarClientesDelERP`: `contextoDePlataforma` (auth según
 * AUTH_MODO y tope de frecuencia en `limites.ts`), entrada con zod y el motor
 * importado DENTRO del handler (no entra al paquete del navegador). */

const Entrada = z.strictObject({ q: z.string().max(80) });

export type RespuestaSemantica = {
  disponible: boolean;
  /** Por qué no, cuando no: «cargando», «apagada en este servidor»… */
  motivo: string;
  puntajes: Array<[string, number]>;
  ms: number;
};

/** Lo que el servidor espera a un modelo que todavía carga: menos que lo que
 *  la tablet espera la respuesta. */
const ESPERA_DE_CARGA_MS = 200;

export const buscarPrendasPorSignificado = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(Entrada))
  .handler(async ({ data }): Promise<RespuestaSemantica> => {
    const q = data.q.trim();
    if (q.length < 3) return { disponible: false, motivo: "consulta corta", puntajes: [], ms: 0 };
    const { puntuarConsulta } = await import("./busqueda-semantica.server");
    const { r, motivo } = await puntuarConsulta(q, ESPERA_DE_CARGA_MS);
    return r
      ? { disponible: true, motivo, ...r }
      : { disponible: false, motivo, puntajes: [], ms: 0 };
  });
