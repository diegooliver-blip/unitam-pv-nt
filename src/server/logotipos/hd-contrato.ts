import { z } from "zod";

/* EL CONTRATO DE `procesarLogotipoHD` · lo que entra y lo que sale.
 *
 * Orden de Diego (2026-10-07), v2: sube a HD el ARTE LIMPIO del pipeline
 * (PNG RGBA enderezado y sin fondo), nunca el recorte crudo, en cascada —
 *   NIVEL 1  Replicate: ×4 SÓLO del color (aplanado con sangrado), variante
 *            `REPLICATE_MODELO_ESCALA` (general v3 por omisión); el alfa del
 *            arte se escala aparte. Sin rembg (sólo con LOGO_HD_FONDO_IA=1).
 *            Tope global de 60 s; si vence, se cancela la predicción.
 *   NIVEL 2  si el nivel 1 falla o vence: `estado: "delegar-local"` y la
 *            pantalla corre el modelo abierto en el navegador (hd-local).
 *   NIVEL 3  si el cliente lo pide (`opciones.forzarServidor`): sharp ×4
 *            lanczos3, `tipoProcesamiento: "version_rapida_sin_ia"`.
 * Aparte del servicio a propósito: la pantalla importa este esquema sin
 * arrastrar el SDK ni sharp al paquete del navegador. */

/** Tope del recorte decodificado (el cuerpo de Vercel admite 4.5 MB). */
export const MAX_BYTES_DE_RECORTE = 4 * 1024 * 1024;
/** Largo máximo del texto base64 (con o sin cabecera dataURL). */
export const MAX_LARGO_BASE64_DE_RECORTE =
  "data:image/jpeg;base64,".length + 4 * Math.ceil(MAX_BYTES_DE_RECORTE / 3);
/** Lado mayor máximo de lo que sale. */
export const LADO_MAXIMO_HD = 4096;
/** Lado mayor con el que se manda al modelo de fondo (la máscara se reescala). */
export const LADO_MAXIMO_PARA_FONDO = 2048;
/** Si el PNG final pasa de esto, viaja como URL privada de Vercel Blob. */
export const MAX_BYTES_EN_LINEA = 3.5 * 1024 * 1024;
/** Tope global del nivel 1. */
export const TIMEOUT_NIVEL_1_MS = 60_000;

export const MENSAJE_IA = "Optimizando detalles con IA…";
export const MENSAJE_RAPIDA = "Usando la versión rápida";
export const MENSAJE_DELEGAR = "La IA en la nube no respondió";

const BASE64 = /^(data:image\/(png|jpeg);base64,)?[A-Za-z0-9+/]+={0,2}$/;

export const EntradaDeLogotipoHD = z
  .strictObject({
    /** El recorte en base64 (dataURL PNG/JPEG o base64 crudo), ≤ 4 MB decodificado. */
    imagenBase64: z.string().max(MAX_LARGO_BASE64_DE_RECORTE).regex(BASE64).optional(),
    /** O la URL de NUESTRO Vercel Blob privado si el recorte pesaba más. */
    blobUrl: z
      .url({ protocol: /^https$/ })
      .max(1024)
      .optional(),
    opciones: z
      .strictObject({
        /** Nivel 3 directo: la vía local no está disponible. */
        forzarServidor: z.boolean().optional(),
      })
      .optional(),
  })
  .refine((e) => (e.imagenBase64 ? 1 : 0) + (e.blobUrl ? 1 : 0) === 1, {
    message: "exactamente una de imagenBase64 o blobUrl",
  });
export type EntradaDeLogotipoHD = z.input<typeof EntradaDeLogotipoHD>;

export type PasoHD = {
  paso: "escala" | "alfa" | "fondo" | "sharp-lanczos3";
  proveedor: "replicate" | "sharp";
  /** `owner/name:version` o `sharp-lanczos3`. */
  modelo: string;
  ms: number;
  estado: "ok" | "fallo" | "cancelado";
};

export type CodigoDeFalloHD =
  /** Sin `REPLICATE_API_TOKEN` o `LOGO_HD_PROVEEDOR` ≠ replicate. */
  | "SIN_PROVEEDOR"
  | "ENTRADA_INVALIDA"
  | "IMAGEN_DEMASIADO_GRANDE"
  | "BLOB_NO_PERMITIDO"
  | "MODELO_SIN_VARIANTE"
  | "SIN_ALFA"
  | "PREDICCION_FALLIDA"
  | "TIEMPO_AGOTADO"
  | "DESCARGA_NO_PERMITIDA"
  | "SALIDA_INVALIDA"
  | "PROVEEDOR_CAIDO"
  | "SIN_SHARP"
  /** Se llenó REPLICATE_MAX_DIARIO o REPLICATE_MAX_MENSUAL (`hd-control.ts`). */
  | "TOPE_DE_USO"
  /** Ya hay 2 corridas de Replicate en la instancia y la espera pasó de 10 s. */
  | "OCUPADO";

/** Cuánto blanco interno (no conectado al borde) quitó el modelo de fondo.
 *  La compuerta de la pantalla decide si lo acepta. */
export type BlancoInterno = { pxBlancoInterno: number; pxEliminados: number; fraccion: number };

export type ImagenHD = {
  /** dataURL `image/png` (RGBA) si `entrega` es "data-url"; URL de Blob privado si no. */
  png: string;
  entrega: "data-url" | "blob-privado";
  ancho: number;
  alto: number;
};

export type RespuestaDeLogotipoHD =
  | {
      estado: "listo";
      tipoProcesamiento: "ia_premium" | "version_rapida_sin_ia";
      mensaje: typeof MENSAJE_IA | typeof MENSAJE_RAPIDA;
      imagen: ImagenHD;
      pasos: PasoHD[];
      /** Sólo en ia_premium. */
      blancoInterno: BlancoInterno | null;
      avisos: string[];
    }
  | {
      estado: "delegar-local";
      motivo: CodigoDeFalloHD;
      /** MENSAJE_DELEGAR, o el del tope (`hd-control.ts`) si motivo es TOPE_DE_USO. */
      mensaje: string;
      detalle: string;
      pasos: PasoHD[];
    }
  | { estado: "error"; codigo: CodigoDeFalloHD; paso: string; mensaje: string; pasos: PasoHD[] };

/** Sello de la HD que no pasó la compuerta. Vive aquí (módulo puro) para que
 *  la pantalla del resultado no arrastre la server fn al bundle de la demostración. */
export const ETIQUETA_REVISAR = "Versión HD (revisar)";
