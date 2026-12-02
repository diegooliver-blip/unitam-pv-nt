import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { ResultadoLectura } from "@/lib/pedido-desde-archivo/tipos";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";

/* v49 · LEER UN PEDIDO DE UN ARCHIVO (foto, PDF, Word, Excel/CSV).
 *
 * Mismo middleware que el resto (sesión, límite por actor:
 * `leerPedidoDeArchivo` en `limites.ts`). El archivo no se guarda ni se
 * registra: sólo la forma (fuente, bytes, conteos). Necesita
 * `OPENAI_API_KEY` (la de RENO; `RENO_MODEL` opcional) para leer fotos; sin
 * ella los documentos se leen con el lector determinista. */

/** 8 MB del archivo ya decodificado ≈ 11 184 812 caracteres de base64. */
const MAX_BASE64 = Math.ceil((8 * 1024 * 1024) / 3) * 4;

const MIMES_PERMITIDOS = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  "text/csv",
  "text/plain",
] as const;

const EntradaDeLeer = z.object({
  nombre: z.string().trim().max(200),
  mime: z.enum(MIMES_PERMITIDOS),
  base64: z
    .string()
    .min(4)
    .max(MAX_BASE64)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
});

export const leerPedidoDeArchivo = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDeLeer))
  .handler(async ({ data }): Promise<ResultadoLectura> => {
    const { leerArchivo } = await import("@/server/pedido-desde-archivo/leer.server");
    return leerArchivo(data);
  });
