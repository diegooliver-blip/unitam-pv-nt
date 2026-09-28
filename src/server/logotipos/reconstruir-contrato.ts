import { z } from "zod";

import { MAX_DATA_URL_DEL_RELEVO } from "@/lib/relay-logo";

/* EL CONTRATO DE `reconstruirLogotipo` · lo que entra y lo que sale.
 *
 * Aparte del servicio a propósito: la pantalla importa la función de servidor
 * (`reconstruir.ts`) y, con ella, este esquema; los adaptadores de los
 * proveedores (`reconstruir-servicio.ts`) se cargan sólo dentro del handler,
 * así que no viajan al paquete del navegador. */

const DATA_URL_DE_IMAGEN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export const EntradaDeReconstruccion = z.strictObject({
  /** La foto del cliente, ya reducida por la pantalla. Mismo tope que el
   *  relevo del QR: una foto que cabe en el relevo cabe aquí. */
  imagen: z.string().max(MAX_DATA_URL_DEL_RELEVO).regex(DATA_URL_DE_IMAGEN),
  /** Por qué el pipeline pidió otra foto (código del pipeline). Sólo se
   *  registra; no cambia las instrucciones. */
  motivo: z.string().regex(/^[a-z0-9-]{1,48}$/),
  /** Pistas opcionales que ya se conocen del logotipo. */
  pistas: z
    .strictObject({
      /** El texto que dice el logotipo, si quien atiende lo sabe. */
      texto: z.string().max(120).optional(),
      /** Colores leídos del recorte, en hex. */
      colores: z
        .array(z.string().regex(/^#[0-9a-fA-F]{6}$/))
        .max(8)
        .optional(),
    })
    .optional(),
});
export type EntradaDeReconstruccion = z.infer<typeof EntradaDeReconstruccion>;

export type RespuestaDeReconstruccion =
  | {
      tipo: "reconstruida";
      imagen: string;
      proveedor: string;
      modelo: string;
      ms: number;
      /** La que declara el proveedor; `null` si no declara ninguna. */
      marcaDeAgua: string | null;
    }
  /** No está configurado (o el simulado no tiene fixture): la pantalla sigue
   *  con «Necesitamos otra foto», igual que antes de existir esto. */
  | { tipo: "no-disponible"; motivo: string }
  | { tipo: "fallo"; codigo: CodigoDeFalloDeImagen; mensaje: string };

export type CodigoDeFalloDeImagen =
  | "tiempo-agotado"
  | "rechazado-por-el-proveedor"
  | "sin-imagen"
  | "limite-del-proveedor"
  | "proveedor-caido"
  | "peticion-invalida"
  | "red"
  | "respuesta-demasiado-grande"
  /** La cuenta del proveedor se quedó sin crédito (OpenAI `insufficient_quota`). */
  | "sin-saldo";
