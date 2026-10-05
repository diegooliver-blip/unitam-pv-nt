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
import {
  ARCHIVO_PNG_VECTOR,
  encuadrarSvg,
  pngDesdeVector,
  type PngEntregado,
  type SvgEncuadrado,
} from "@/lib/paquete-arte/entregable";
import { DocumentoPdf } from "@/lib/paquete-arte/pdf";
import { codificarPng, comoDataUrl } from "@/lib/paquete-arte/png";
import { leerSvg, rasterizarFiguras } from "@/lib/paquete-arte/raster";

export const MOTIVO_SIN_EPS =
  "El EPS no se generó: escribirlo requiere Ghostscript o Inkscape y en esta máquina no hay ninguno, " +
  "y no se entrega un archivo que nadie pudo abrir para comprobar. En su lugar va logo.pdf, que Wilcom " +
  "e Illustrator importan igual. Aclaración para Diseño: un .ai moderno ES un PDF por dentro, así que " +
  "no se finge uno cambiándole la extensión al PDF.";

export const ANCHO_DE_PREVISUALIZACION_PX = 640;

export type DerivadoFaltante = { archivo: string; motivo: string };

export type ResultadoDeDerivados = {
  derivados: Vector["derivados"];
  faltantes: readonly DerivadoFaltante[];
  /** El SVG que va en la carpeta: el canónico con el marco ceñido a la tinta.
   *  `null` si no traía tinta. */
  encuadrado: SvgEncuadrado | null;
  /** El PNG grande, en bytes: no se pasa por base64 porque pesa megas. */
  png: { bytes: Uint8Array; info: PngEntregado } | null;
};

/** Genera los derivados que faltan y deja constancia de los que no.
 *
 *  TODOS SALEN DEL MISMO SVG ENCUADRADO: el PDF mide lo mismo que el SVG, el
 *  PNG tiene el mismo marco y el mismo margen. Un derivado con otro encuadre
 *  que el SVG obliga a Diseño a alinear dos archivos a mano.
 *
 *  Nunca pisa uno que ya venía: si el compilador o el navegador ya produjeron
 *  un derivado, ése es el que vale. Dos versiones del mismo archivo es el mismo
 *  error que dos medidas del mismo logotipo. */
export async function generarDerivados(
  vector: Vector,
  /** `conPng: false` = sin el PNG grande del vector. El paquete de Diseño ya
   *  no lo lleva: el arte para trazar es el recorte de la foto. */
  o: { conPng?: boolean } = {},
): Promise<ResultadoDeDerivados> {
  const conPng = o.conPng ?? true;
  const faltantes: DerivadoFaltante[] = [];
  const encuadrado = encuadrarSvg(vector.svg, { anchoMm: vector.anchoMm, altoMm: vector.altoMm });
  const lectura = leerSvg(encuadrado?.svg ?? vector.svg);

  if (!encuadrado || lectura.figuras.length === 0) {
    const motivo = "El SVG canónico no trae una sola figura que dibujar.";
    return {
      derivados: { ...vector.derivados, eps: vector.derivados.eps ?? null },
      faltantes: [
        { archivo: "logo.pdf", motivo },
        ...(conPng ? [{ archivo: ARCHIVO_PNG_VECTOR, motivo }] : []),
        { archivo: "logo.eps", motivo: MOTIVO_SIN_EPS },
      ],
      encuadrado: null,
      png: null,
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
      asunto: `${encuadrado.arteAnchoMm} × ${encuadrado.arteAltoMm} mm de arte, margen ${encuadrado.margenMm} mm · a tamaño real`,
    });
    /* La página mide EXACTAMENTE lo que el SVG: el arte más el mismo margen.
     * Quien lo imprima al 100 % puede medirlo con una regla. */
    doc.pagina(lectura.anchoMm, lectura.altoMm).figuras(lectura, 0, 0, 1);
    pdf = comoDataUrl(await doc.bytes(), "application/pdf");
  }

  let planosPng = vector.derivados.planosPng;
  let png: ResultadoDeDerivados["png"] = null;
  if (!planosPng && conPng) {
    try {
      png = await pngDesdeVector(encuadrado.svg);
      planosPng = ARCHIVO_PNG_VECTOR;
    } catch (e: unknown) {
      faltantes.push({
        archivo: ARCHIVO_PNG_VECTOR,
        motivo: `El PNG no se pudo renderizar desde el vector (${e instanceof Error ? e.message : "sin motivo"}). Abrir logo.svg o logo.pdf.`,
      });
    }
  }

  let previewPng = vector.derivados.previewPng;
  if (!previewPng) {
    const pxPorMm = Math.max(2, ANCHO_DE_PREVISUALIZACION_PX / Math.max(1, lectura.anchoMm));
    const img = rasterizarFiguras(lectura, { pxPorMm, fondo: [255, 255, 255, 255] });
    previewPng = comoDataUrl(await codificarPng(img, { pxPorMm }), "image/png");
  }

  const eps = vector.derivados.eps;
  if (!eps) faltantes.push({ archivo: "logo.eps", motivo: MOTIVO_SIN_EPS });

  return { derivados: { pdf, eps, planosPng, previewPng }, faltantes, encuadrado, png };
}
