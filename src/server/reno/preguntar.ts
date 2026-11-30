import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { Partida } from "@/lib/calculo";
import { contestarConRag } from "@/lib/reno/agente-rag";
import { AlarmasParaReno } from "@/lib/reno/entrada-rag";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";

/* «PREGÚNTALE A RENO» SIN MODELO DE LENGUAJE (v45 · RAG agéntico).
 *
 * El agente determinista (`agente-rag.ts`): elige la herramienta, la ejecuta
 * contra el conocimiento citado, el ERP en vivo (sólo lectura) o las alarmas,
 * y contesta con la fuente. Es lo que contesta cuando `pensar` cae a modo
 * local, y no gasta tokens. Mismo middleware que el resto (sesión, límites por
 * actor: `preguntarAReno` en `limites.ts`), mismos topes de entrada que
 * `pensar`. No registra la pregunta ni la clave del cliente. */

const esObjeto = (v: unknown) => typeof v === "object" && v !== null && !Array.isArray(v);

const EntradaDePreguntar = z.object({
  pregunta: z.string().trim().min(1).max(400),
  contexto: z.object({
    partidas: z.array(z.custom<Partida>(esObjeto)).max(50),
    clienteClave: z.string().trim().max(40).optional(),
    alarmas: AlarmasParaReno.optional(),
  }),
});

export const preguntarAReno = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDePreguntar))
  .handler(async ({ data }) => {
    const { dependenciasRag } = await import("@/server/reno/dependencias.server");
    return contestarConRag(data.pregunta, data.contexto, dependenciasRag());
  });
