/* LA RECONSTRUCCIÓN, DE PUNTA A PUNTA · cuándo se intenta, qué se exige, y
 * qué queda anotado.
 *
 *   pipeline → `volver-a-tomar` → pedir al modelo de imagen (servidor) →
 *   compuerta de fidelidad contra la foto → normalizarImagen → EL MISMO
 *   pipeline → ¿lo aceptó? → se le enseña al cliente, que dice «Usar este»
 *
 * SÓLO TRAS `volver-a-tomar`. Nunca es la primera opción: si el pipeline sacó
 * el logotipo de la foto del cliente, eso es lo que se usa, y aquí se contesta
 * `no-aplica` sin llamar a nadie.
 *
 * NUNCA DECIDE USARLO. Lo que devuelve `aceptada` es una PROPUESTA: la
 * pantalla la enseña junto a la foto con la leyenda de `ETIQUETA_RECONSTRUIDO`
 * y sólo el «Usar este» del cliente la vuelve el arte del pedido. Eso pasa
 * ANTES de los toques intocables «generar» y «firmar», y no sustituye a
 * ninguno.
 *
 * MÓDULO PURO con todo lo de fuera inyectado (servidor, canvas, pipeline,
 * hash): el eval lo corre en Node con el proveedor simulado y `sharp`. */

import type { RespuestaDeReconstruccion } from "@/server/logotipos/reconstruir-contrato";
import type { ImagenRgba } from "@/lib/vector/ajuste-al-contorno";
import type { EstadoDelLogotipo } from "@/lib/vector/pipeline-logotipo";
import {
  medirReconstruccion,
  type FidelidadDeReconstruccion,
} from "@/lib/vector/reconstruccion-fidelidad";

/** La leyenda obligatoria junto a la reconstrucción (placeholder honesto). */
export const ETIQUETA_RECONSTRUIDO =
  "Reconstruido por IA a partir de tu foto — revisa que sea tu logotipo";

/** La nota de «Necesitamos otra foto» cuando se intentó y no pasó. */
export const NOTA_DE_RECHAZO = "Intentamos reconstruirlo y no salió igual a tu logotipo.";

/** Lo que queda anotado en el arte cuando el cliente aceptó la reconstrucción.
 *  Viaja con la partida (`ArteAjustado.reconstruccion`), la ficha, el PDF y la
 *  `observacion` del alta al NT. Sólo números y textos cortos: sobrevive al
 *  borrador. */
export type ProcedenciaReconstruida = {
  origen: "reconstruido-ia";
  proveedor: string;
  modelo: string;
  /** Marca de agua que el proveedor declara (Gemini: "SynthID"). */
  marcaDeAgua: string | null;
  /** SHA-256 (hex) de la foto que se mandó al modelo y de lo que regresó. */
  sha256Original: string;
  sha256Reconstruida: string;
  fidelidad: Pick<
    FidelidadDeReconstruccion,
    "proporcion" | "iou" | "bordes" | "paletaDeltaE" | "calibracion"
  >;
  /** Por qué la foto no alcanzó (código del pipeline). */
  motivo: string;
  /** Momento de la reconstrucción, ISO. */
  fecha: string;
};

export type DesenlaceDeReconstruccion<T> =
  | { tipo: "no-aplica" }
  /** Apagado o sin configurar: «Necesitamos otra foto», como siempre. */
  | { tipo: "no-disponible"; motivo: string }
  /** El proveedor falló: «Necesitamos otra foto», sin nota. */
  | { tipo: "fallo"; motivo: string }
  /** Regresó algo y no es el mismo logotipo (compuerta) o tampoco alcanzó
   *  (pipeline): «Necesitamos otra foto» con `NOTA_DE_RECHAZO`. */
  | {
      tipo: "rechazada";
      nota: string;
      por: "compuerta" | "pipeline";
      fidelidad: FidelidadDeReconstruccion;
    }
  | {
      tipo: "aceptada";
      /** La reconstrucción ya normalizada: es la que corrió el pipeline. */
      reconstruida: string;
      /** Lo que devolvió el pipeline sobre ella. */
      preparado: T;
      procedencia: ProcedenciaReconstruida;
    };

export type DependenciasDeReconstruccion<T> = {
  /** La función de servidor `reconstruirLogotipo`. */
  pedir: (e: { imagen: string; motivo: string }) => Promise<RespuestaDeReconstruccion>;
  /** La foto lista para mandar (reducida para caber en el tope). */
  aEnviar: (foto: string) => Promise<string>;
  /** `normalizarImagen`: la misma puerta que cualquier foto del cliente. */
  normalizar: (dataUrl: string) => Promise<string>;
  decodificar: (dataUrl: string) => Promise<ImagenRgba>;
  /** EL MISMO pipeline de siempre sobre la reconstrucción. */
  preparar: (src: string) => Promise<{ aceptado: boolean; valor: T }>;
  sha256: (dataUrl: string) => Promise<string>;
  ahora?: () => Date;
};

/** Lo que se necesita del resultado original del pipeline. */
export type OriginalDelPipeline = {
  estado: EstadoDelLogotipo;
  /** El mejor recorte de la foto (el pipeline lo deja aun en `volver-a-tomar`). */
  recorte: ImagenRgba;
  motivoVolverATomar?: string | null;
};

const MOTIVO_SANO = /^[a-z0-9-]{1,48}$/;

export async function reconstruirSiHaceFalta<T>(
  original: OriginalDelPipeline,
  foto: string,
  d: DependenciasDeReconstruccion<T>,
): Promise<DesenlaceDeReconstruccion<T>> {
  if (original.estado !== "volver-a-tomar") return { tipo: "no-aplica" };
  const motivo =
    original.motivoVolverATomar && MOTIVO_SANO.test(original.motivoVolverATomar)
      ? original.motivoVolverATomar
      : "sin-motivo";

  let enviada: string;
  let respuesta: RespuestaDeReconstruccion;
  try {
    enviada = await d.aEnviar(foto);
    respuesta = await d.pedir({ imagen: enviada, motivo });
  } catch (e) {
    /* Red caída, límite de frecuencia, sesión vencida: no hay reconstrucción,
     * y la pantalla sigue como antes. */
    return { tipo: "fallo", motivo: e instanceof Error ? e.message : String(e) };
  }
  if (respuesta.tipo === "no-disponible")
    return { tipo: "no-disponible", motivo: respuesta.motivo };
  if (respuesta.tipo === "fallo") return { tipo: "fallo", motivo: respuesta.codigo };

  let reconstruida: string;
  let pixeles: ImagenRgba;
  try {
    reconstruida = await d.normalizar(respuesta.imagen);
    pixeles = await d.decodificar(reconstruida);
  } catch (e) {
    return { tipo: "fallo", motivo: `la reconstrucción no se pudo abrir: ${String(e)}` };
  }

  /* LA COMPUERTA PRIMERO: un logotipo ajeno no se le enseña a nadie. */
  const fidelidad = medirReconstruccion(original.recorte, pixeles);
  if (fidelidad.veredicto === "rechaza")
    return { tipo: "rechazada", nota: NOTA_DE_RECHAZO, por: "compuerta", fidelidad };

  /* Y EL MISMO PIPELINE: si con la versión limpia tampoco alcanza, tampoco. */
  const corrida = await d.preparar(reconstruida);
  if (!corrida.aceptado)
    return { tipo: "rechazada", nota: NOTA_DE_RECHAZO, por: "pipeline", fidelidad };

  const [sha256Original, sha256Reconstruida] = await Promise.all([
    d.sha256(enviada),
    d.sha256(reconstruida),
  ]);
  return {
    tipo: "aceptada",
    reconstruida,
    preparado: corrida.valor,
    procedencia: {
      origen: "reconstruido-ia",
      proveedor: respuesta.proveedor,
      modelo: respuesta.modelo,
      marcaDeAgua: respuesta.marcaDeAgua,
      sha256Original,
      sha256Reconstruida,
      fidelidad: {
        proporcion: fidelidad.proporcion,
        iou: fidelidad.iou,
        bordes: fidelidad.bordes,
        paletaDeltaE: fidelidad.paletaDeltaE,
        calibracion: fidelidad.calibracion,
      },
      motivo,
      fecha: (d.ahora?.() ?? new Date()).toISOString(),
    },
  };
}

const dos = (n: number | null) => (n == null ? "sin medir" : n.toFixed(2));

/** La nota declarada para Diseño y el NT (ficha, PDF, `observacion` del
 *  alta). Dice quién hizo el arte, con qué, cuánto se parece y que los
 *  umbrales no están calibrados. */
export function notaDeReconstruccion(p: ProcedenciaReconstruida): string {
  const f = p.fidelidad;
  return (
    `ARTE RECONSTRUIDO POR IA a partir de la foto del cliente, que no alcanzaba (${p.motivo}). ` +
    `Proveedor ${p.proveedor}, modelo ${p.modelo}` +
    (p.marcaDeAgua ? `, marca de agua ${p.marcaDeAgua}` : "") +
    `. El cliente lo confirmó con «Usar este». ` +
    `Parecido con la foto: silueta ${dos(f.iou)}, bordes ${dos(f.bordes)}, proporción ${dos(f.proporcion)}, ` +
    `color ΔE ${f.paletaDeltaE == null ? "sin medir" : f.paletaDeltaE.toFixed(1)} ` +
    `(umbrales ${f.calibracion} de calibrar). ` +
    `SHA-256 foto ${p.sha256Original.slice(0, 16)}…, reconstruida ${p.sha256Reconstruida.slice(0, 16)}…. ` +
    `Diseño: compárenlo con la foto original antes de digitalizar.`
  );
}
