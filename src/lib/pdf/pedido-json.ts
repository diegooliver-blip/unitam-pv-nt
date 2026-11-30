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
import { nombreDelVector, type EntradaDelPdf, type ProcesoDelArte } from "@/lib/pdf/entrada";
import type { Partida } from "@/lib/calculo";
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

/** El proceso de la imagen con sus tres PNG cambiados por su referencia. */
async function procesoSinBinarios(p: ProcesoDelArte | null | undefined, en: string) {
  if (!p) return null;
  return {
    ...p,
    recibida: await referenciaDe(p.recibida, `${en}, Así llegó`),
    recortada: await referenciaDe(p.recortada, `${en}, Así lo dejamos`),
    conPuntada: await referenciaDe(p.conPuntada, `${en}, Así se va a bordar`),
    /* LA QUE VIAJA AL NT (Diego, 2026-10-07): la misma huella que su imagen,
     * para que el JSON diga cuál de las dos se mandó. Sólo si ya se resolvió
     * (`fichasConArte`); en las partidas la elección va en `arte.imagenAlNt`. */
    ...(p.imagenAlNt
      ? {
          pngAlNt: await referenciaDe(
            p.pngAlNt ?? null,
            `${en}, Se envía al NT (${p.imagenAlNt === "bordar" ? "Así se va a bordar" : "Así lo dejamos"})`,
          ),
        }
      : {}),
    ...(p.reconstruida !== undefined
      ? { reconstruida: await referenciaDe(p.reconstruida, `${en}, Reconstruido por IA`) }
      : {}),
  };
}

/* LAS PARTIDAS, SIN LAS IMÁGENES DEL PROCESO. `Eleccion.arte.proceso` trae tres
 * data URLs por bordado: copiadas aquí, un pedido de veinte tallas con el
 * mismo logotipo metería sesenta imágenes al JSON. Se cambian por referencia;
 * las imágenes viajan una vez, en la sección del logotipo. */
async function partidasSinBinarios(partidas: readonly Partida[]): Promise<unknown[]> {
  return Promise.all(
    partidas.map(async (p) => ({
      ...p,
      renglones: await Promise.all(
        p.renglones.map(async (r) => ({
          ...r,
          elecciones: Object.fromEntries(
            await Promise.all(
              Object.entries(r.elecciones).map(async ([pos, el]) => {
                const conRespaldo = el.arte as
                  (typeof el.arte & { proceso?: ProcesoDelArte }) | undefined;
                /* El respaldo del recorte (la imagen SIN recortar) nunca viaja:
                 * aguas abajo sólo existe el recorte (Diego, 2026-11-30). */
                if (!conRespaldo) return [pos, el] as const;
                const { sinRecortar: _respaldo, ...arte } = conRespaldo;
                if (!arte.proceso) return [pos, { ...el, arte }] as const;
                return [
                  pos,
                  {
                    ...el,
                    arte: {
                      ...arte,
                      proceso: await procesoSinBinarios(arte.proceso, `partida ${p.id}, ${pos}`),
                    },
                  },
                ] as const;
              }),
            ),
          ),
        })),
      ),
    })),
  );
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
    partidas: await partidasSinBinarios(e.partidas),
    /* Los montos, tal cual contestó el servidor. No se recalculan al escribir
     * el JSON igual que no se recalculan al imprimir la hoja. */
    cotizacion: e.cotizacion,
    params: e.params,
    /* UNO POR LOGOTIPO, en el mismo orden en que salen impresos. Es una lista
     * y no un campo porque un pedido puede llevar dos emblemas distintos, y
     * cuando esto era `ficha` + `arte` sueltos el segundo no llegaba al JSON:
     * quien reconstruyera el pedido dentro de cinco años reconstruiría medio
     * pedido sin enterarse. Cada entrada apunta a SU adjunto por nombre. */
    logotipos: await Promise.all(
      e.logotipos.map(async (l, i) => ({
        orden: i + 1,
        proceso: await procesoSinBinarios(l.proceso, `PDF, transformación ${i + 1}`),
        /* El alta para el NT, con el JPG cambiado por su huella: los bytes
         * se vuelven a sacar del arte cuando haya endpoint. */
        altaNT: l.altaNT
          ? {
              ...l.altaNT,
              imagen:
                "valor" in l.altaNT.imagen
                  ? {
                      valor: {
                        ...l.altaNT.imagen.valor,
                        base64: await referenciaDe(
                          `data:${l.altaNT.imagen.valor.mime};base64,${l.altaNT.imagen.valor.base64}`,
                          `alta para el NT ${i + 1}, JPG`,
                        ),
                      },
                    }
                  : l.altaNT.imagen,
            }
          : null,
        ficha: l.ficha
          ? {
              ...l.ficha,
              imagen: {
                tolerancia: l.ficha.imagen.tolerancia,
                original: await referenciaDe(
                  l.ficha.imagen.original,
                  `PDF, transformación ${i + 1}, 00-original`,
                ),
                recortada: await referenciaDe(
                  l.ficha.imagen.recortada,
                  `PDF, transformación ${i + 1}, 01-recorte`,
                ),
              },
            }
          : null,
        arte: l.arte
          ? {
              ...l.arte,
              vector: {
                ...l.arte.vector,
                /* El vector completo es el otro adjunto: aquí solo se le
                 * apunta, y con el nombre que de verdad tiene en el panel. */
                svg: l.arte.vector.svg
                  ? `adjunto:${nombreDelVector(i, e.logotipos.length)}`
                  : SIN_VECTORIZAR,
              },
            }
          : null,
      })),
    ),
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
