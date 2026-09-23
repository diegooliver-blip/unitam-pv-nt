/* Los derivados del vector: los que se pueden, y el acta de los que no.
 *
 * ESTO NO RECALCULA NADA. Un derivado es el MISMO vector escrito en otro
 * formato —el mismo contorno, la misma medida, los mismos colores—, nunca una
 * segunda medición. La medida sale de `medida.ts` y viaja en el SVG; aquí sólo
 * se copia.
 *
 * QUÉ HAY EN ESTA MÁQUINA. Node y el navegador. No hay Inkscape, ni
 * Ghostscript, ni ImageMagick, ni pdftoppm; se comprobó antes de escribir esto.
 * Por eso el PDF se escribe a mano y los PNG se rasterizan a mano, y por eso
 * **el EPS nace en null**. Un derivado que no se pudo generar se declara con su
 * motivo y la hoja de arte lo imprime; no se omite en silencio, y no se le pone
 * extensión `.ai` a un PDF para que parezca lo que no es. */

import type { Vector } from "@/lib/arte-vectorial";
import { DocumentoPdf } from "@/lib/paquete-arte/pdf";
import { codificarPng, comoDataUrl } from "@/lib/paquete-arte/png";
import { leerSvg, rasterizarFiguras } from "@/lib/paquete-arte/raster";

export const MOTIVO_SIN_EPS =
  "El EPS no se generó: escribirlo requiere Ghostscript o Inkscape y en esta máquina no hay ninguno, " +
  "y no se entrega un archivo que nadie pudo abrir para comprobar. En su lugar va logo.pdf, que Wilcom " +
  "e Illustrator importan igual. Aclaración para Diseño: un .ai moderno ES un PDF por dentro, así que " +
  "no se finge uno cambiándole la extensión al PDF.";

export const PX_POR_MM_PLANOS = 8;
export const ANCHO_DE_PREVISUALIZACION_PX = 640;

export type DerivadoFaltante = { archivo: string; motivo: string };

export type ResultadoDeDerivados = {
  derivados: Vector["derivados"];
  faltantes: readonly DerivadoFaltante[];
};

/** Genera los derivados que faltan y deja constancia de los que no.
 *
 *  Nunca pisa uno que ya venía: si el compilador o el navegador ya produjeron
 *  un derivado, ése es el que vale. Dos versiones del mismo archivo es el mismo
 *  error que dos medidas del mismo logotipo. */
export async function generarDerivados(vector: Vector): Promise<ResultadoDeDerivados> {
  const faltantes: DerivadoFaltante[] = [];
  const lectura = leerSvg(vector.svg);

  if (lectura.figuras.length === 0) {
    return {
      derivados: { ...vector.derivados, eps: vector.derivados.eps ?? null },
      faltantes: [
        { archivo: "logo.pdf", motivo: "El SVG canónico no trae una sola figura que dibujar." },
        {
          archivo: "logo-planos.png",
          motivo: "El SVG canónico no trae una sola figura que dibujar.",
        },
        { archivo: "logo.eps", motivo: MOTIVO_SIN_EPS },
      ],
    };
  }

  if (lectura.noEntendido.length > 0) {
    faltantes.push({
      archivo: "logo.pdf",
      motivo:
        `El SVG trae comandos de trazado que este convertidor no cubre (${lectura.noEntendido.join(", ")}): ` +
        "el PDF saldría incompleto, así que no se entrega. Abrir logo.svg.",
    });
  }

  let pdf = vector.derivados.pdf;
  if (!pdf && lectura.noEntendido.length === 0) {
    const doc = new DocumentoPdf({
      titulo: "Logotipo vectorial",
      asunto: `${lectura.anchoMm} × ${lectura.altoMm} mm · a tamaño real`,
    });
    /* La página mide EXACTAMENTE lo que el bordado: quien lo imprima al 100 %
     * puede medirlo con una regla y comprobar la medida declarada. */
    doc.pagina(lectura.anchoMm, lectura.altoMm).figuras(lectura, 0, 0, 1);
    pdf = comoDataUrl(await doc.bytes(), "application/pdf");
  }

  let planosPng = vector.derivados.planosPng;
  if (!planosPng) {
    const img = rasterizarFiguras(lectura, { pxPorMm: PX_POR_MM_PLANOS, fondo: null });
    planosPng = comoDataUrl(await codificarPng(img), "image/png");
  }

  let previewPng = vector.derivados.previewPng;
  if (!previewPng) {
    const pxPorMm = Math.max(2, ANCHO_DE_PREVISUALIZACION_PX / Math.max(1, lectura.anchoMm));
    const img = rasterizarFiguras(lectura, {
      pxPorMm,
      fondo: [255, 255, 255, 255],
      margenMm: Math.max(1, lectura.anchoMm * 0.04),
    });
    previewPng = comoDataUrl(await codificarPng(img), "image/png");
  }

  const eps = vector.derivados.eps;
  if (!eps) faltantes.push({ archivo: "logo.eps", motivo: MOTIVO_SIN_EPS });

  return { derivados: { pdf, eps, planosPng, previewPng }, faltantes };
}
