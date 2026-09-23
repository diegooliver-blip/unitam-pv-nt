/* El `pedido.json` que viaja adjunto dentro del PDF.
 *
 * PARA QUÉ. El PDF es para leerlo; este archivo es para volver a procesarlo.
 * Alguien que dentro de cinco años abra el documento en cualquier visor tiene
 * que poder sacar dos adjuntos —`logo.svg` y `pedido.json`— y reconstruir el
 * pedido completo sin nuestro servidor, sin nuestra base y sin nosotros.
 *
 * POR QUÉ ES CANÓNICO. Las claves salen ordenadas siempre igual. Sin eso, el
 * SHA-256 que va impreso en la portada cambiaría según el orden en que el
 * motor de JavaScript recorrió un objeto, y un hash que cambia solo no prueba
 * nada. Es la misma razón por la que `evidencia-preview.ts` ordena los params
 * antes de hashearlos.
 *
 * QUÉ NO LLEVA, Y POR QUÉ. Las imágenes en base64 —el original del logotipo,
 * el recorte, la captura del simulador— no se duplican aquí: viajan dentro del
 * PDF, que es donde se ven, y aquí queda su SHA-256 y su peso. Duplicarlas
 * reventaría el tope de 2 MB, que es el que decide si el documento se puede
 * mandar por WhatsApp. El vector tampoco se duplica: es el otro adjunto.
 */
import { bytesDeDataUrl, sha256Hex } from "@/lib/evidencia-preview";
import { SIN_VECTORIZAR } from "@/lib/arte-vectorial";
import type { EntradaDelPdf } from "@/lib/pdf/entrada";
import type { Seccion } from "@/lib/pdf/secciones";

export const FORMATO_PEDIDO_JSON = "pedido-unitam-1";

/** Marca que sustituye a un binario que vive en otra parte del documento. */
export type Referencia = {
  en: string;
  sha256: string;
  bytes: number;
};

type Valor = string | number | boolean | null | Valor[] | { [k: string]: Valor };

/** Mismo criterio que `ordenar()` de `evidencia-preview.ts`: las claves de los
 *  objetos se ordenan; el orden de los arreglos NO se toca, porque ahí el
 *  orden es dato (las partidas van en el orden en que se capturaron). */
function canonico(v: unknown): Valor {
  if (v === null || v === undefined) return null;
  if (Array.isArray(v)) return v.map(canonico);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    const salida: { [k: string]: Valor } = {};
    for (const k of Object.keys(o).sort()) salida[k] = canonico(o[k]);
    return salida;
  }
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" || typeof v === "boolean") return v;
  return null;
}

/** Referencia a un binario que se quedó en el PDF y no se copia aquí. */
export async function referenciaDe(dataUrl: string | null, en: string): Promise<Referencia | null> {
  if (!dataUrl) return null;
  const bytes = bytesDeDataUrl(dataUrl);
  if (!bytes) return null;
  const huella = await sha256Hex(bytes);
  return { en, sha256: huella.hex, bytes: bytes.length };
}

export type PedidoJson = {
  texto: string;
  bytes: Uint8Array;
  sha256: string;
  /** `false` cuando el navegador no dio `crypto.subtle`. Se imprime. */
  hashCalculado: boolean;
};

/** Arma el adjunto y su huella. La huella es la que va impresa en la portada:
 *  el documento NO puede contener su propio hash, pero sí el de su adjunto. */
export async function armarPedidoJson(
  e: EntradaDelPdf,
  secciones: readonly Seccion[],
): Promise<PedidoJson> {
  const cuerpo = {
    formato: FORMATO_PEDIDO_JSON,
    folio: e.folio,
    emitidoEn: e.emitidoEn,
    encabezado: e.encabezado,
    opciones: e.opciones,
    entrega: e.entrega,
    observaciones: e.observaciones,
    partidas: e.partidas,
    /* Los montos, tal cual contestó el servidor. No se recalculan al escribir
     * el JSON igual que no se recalculan al imprimir la hoja. */
    cotizacion: e.cotizacion,
    params: e.params,
    ficha: e.ficha
      ? {
          ...e.ficha,
          imagen: {
            tolerancia: e.ficha.imagen.tolerancia,
            original: await referenciaDe(
              e.ficha.imagen.original,
              "PDF, transformación, 00-original",
            ),
            recortada: await referenciaDe(
              e.ficha.imagen.recortada,
              "PDF, transformación, 01-recorte",
            ),
          },
        }
      : null,
    arte: e.arte
      ? {
          ...e.arte,
          vector: {
            ...e.arte.vector,
            /* El vector completo es el otro adjunto: aquí solo se le apunta. */
            svg: e.arte.vector.svg ? "adjunto:logo.svg" : SIN_VECTORIZAR,
          },
        }
      : null,
    evidencia: e.evidencia,
    consentimiento: e.consentimiento,
    firma: {
      png: await referenciaDe(e.firmaPng, "PDF, firma y evidencia"),
      trazoSvg: e.trazoSvg,
    },
    simulacion: e.simulacion
      ? {
          ...e.simulacion,
          capturaPng: await referenciaDe(e.simulacion.capturaPng, "PDF, simulación en tela"),
        }
      : null,
    /* Lo que de verdad salió impreso, renglón por renglón y con sus marcas.
     * Sin esto, comparar el papel contra el JSON sería a ojo. */
    impreso: secciones,
  };

  const texto = `${JSON.stringify(canonico(cuerpo), null, 2)}\n`;
  const bytes = new TextEncoder().encode(texto);
  const huella = await sha256Hex(bytes);
  return { texto, bytes, sha256: huella.hex, hashCalculado: huella.calculada };
}
