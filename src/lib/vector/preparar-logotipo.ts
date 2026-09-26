/* EL PUNTO DE ENTRADA ÚNICO de la foto del logotipo, del lado del navegador.
 *
 * Toda foto que sube el cliente —desde la tablet o por QR desde el celular—
 * entra por aquí, venga de la pantalla que venga:
 *
 *   recibir → pre-análisis → identificar (detector de red + localizador
 *   clásico) → recortar → quitar el fondo → centrar → vectorizar SIEMPRE →
 *   recortar al contorno con margen parejo → exportar PNG transparente + SVG
 *
 * La lógica vive en piezas puras y probadas en Node (`pre-analisis.ts`,
 * `localizar-logotipo.ts`, `pipeline-logotipo.ts`, `ajuste-al-contorno.ts`,
 * `compilar.ts`); aquí sólo se lee la foto, se habla con el detector y se
 * escriben los PNG. Devuelve TODAS las etapas en imagen para que la pantalla
 * enseñe la foto original contra lo recortado, sin fondo y centrado.
 *
 * LA COMPUERTA. El SVG se rasteriza y se compara contra el recorte con
 * `medirFidelidad` antes de ofrecerse (regla 1). Si no pasa, `vectorOfrecible`
 * es `false` y se dice por qué; el PNG recortado sigue, marcado.
 *
 * INSTRUMENTACIÓN (regla 5): pre-análisis y detector por separado, carga y
 * inferencia de la red aparte. Todo corre en el dispositivo: cero dólares. */

import { MOTIVO_PDF, prepararFoto, type FotoPreparada } from "@/lib/vector/pre-analisis-navegador";
import { precargarDetector, estadoDelDetector } from "@/lib/vector/detector-logotipo-navegador";
import {
  prepararDesdeLaLocalizacion,
  type LogotipoEnPixeles,
  type OpcionesDelPipeline,
} from "@/lib/vector/pipeline-logotipo";
import type { ImagenRgba } from "@/lib/vector/ajuste-al-contorno";
import { rasterizarSvg } from "@/lib/vector/rasterizar";
import { prepararTrazador } from "@/lib/vector/compilar";
import { medirFidelidad } from "@/lib/compuerta-fidelidad";
import type { Fidelidad } from "@/lib/arte-vectorial";

export { precargarDetector, estadoDelDetector, MOTIVO_PDF };

export type LogotipoPreparado = LogotipoEnPixeles & {
  /** Las etapas EN IMAGEN, para enseñarlas: data URLs PNG. */
  imagenes: {
    /** La foto tal como llegó. */
    original: string;
    /** Enderezada y recortada por el pre-análisis, con fondo. */
    recorte: string;
    /** El logotipo solo: fondo transparente, ceñido, margen parejo. Es el PNG
     *  que se exporta. `null` si la foto no alcanzó. */
    final: string | null;
  };
  /** El SVG en data URL, para `<img>` o descarga. `null` si no hubo vector. */
  svgUrl: string | null;
  fidelidad: Fidelidad | null;
  /** El vector pasó la compuerta y se puede ofrecer. */
  vectorOfrecible: boolean;
  medicion: {
    preAnalisis: FotoPreparada["medicion"];
    detector: FotoPreparada["medicionDelDetector"];
    msTotal: number;
    dolares: 0;
  };
};

function aPng(img: ImagenRgba): string {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const cx = c.getContext("2d");
  if (!cx) throw new Error("El navegador no dio un lienzo 2D para escribir el PNG.");
  cx.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  return c.toDataURL("image/png");
}

const svgADataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export async function prepararLogotipo(
  src: string,
  opciones: OpcionesDelPipeline = {},
): Promise<LogotipoPreparado> {
  precargarDetector();
  const t0 = performance.now();
  /* El trazador (vtracer, WASM) se carga junto con la foto: sin él,
   * `compilarVector` traza con el respaldo y lo declara. */
  const [foto] = await Promise.all([prepararFoto(src), prepararTrazador()]);
  const px = prepararDesdeLaLocalizacion(
    { preAnalisis: foto.preAnalisis, deteccion: foto.deteccion },
    opciones,
  );

  let fidelidad: Fidelidad | null = null;
  let vectorOfrecible = false;
  if (px.svg && px.alContorno && px.compilado) {
    try {
      const { width, height } = px.alContorno.imagen;
      const salida = await rasterizarSvg(px.svg, width, height);
      fidelidad = medirFidelidad({
        original: px.alContorno.imagen,
        salida,
        paleta: px.compilado.trazo.paleta,
        ...(px.compilado.mascara ? { mascara: px.compilado.mascara } : {}),
      }).fidelidad;
      vectorOfrecible = fidelidad.veredicto !== "descartado";
    } catch (e) {
      fidelidad = null;
      px.motivoSinVector = `No se pudo comparar el vector contra el recorte (${
        e instanceof Error ? e.message : String(e)
      }): hay que verlo antes de ofrecerlo.`;
    }
  }

  return {
    ...px,
    imagenes: {
      original: src,
      recorte: foto.src,
      final: px.alContorno ? aPng(px.alContorno.imagen) : null,
    },
    svgUrl: px.svg ? svgADataUrl(px.svg) : null,
    fidelidad,
    vectorOfrecible,
    medicion: {
      preAnalisis: foto.medicion,
      detector: foto.medicionDelDetector,
      msTotal: performance.now() - t0,
      dolares: 0,
    },
  };
}
