/* Medir el vector QUE SE ENTREGA · las métricas del vector para el banco.
 *
 * El laboratorio medía caja, máscara y número de colores, pero nunca el SVG que
 * sale. Esto lo mide con la MISMA vara que la compuerta (`medirFidelidad`, sobre
 * la caja de la tinta, como `preparar-logotipo.ts`) y le pone nombre a cada
 * número para que el banco y el juez lo lean:
 *  - iouSilueta: máscara del vector rasterizado vs la del raster limpio;
 *  - iouPeorColor: la misma, por color, manda la capa peor;
 *  - orillaMedia / orillaP95: px entre orillas (escalones, bordes movidos);
 *  - huecos: conservación de contraformas por color (1 = todas, ninguna extra);
 *  - nodos: contra META_DE_NODOS.
 * El rasterizador se inyecta: en el navegador es canvas, en Node es sharp. */

import { medirFidelidad, type GeometriaDelVector } from "@/lib/compuerta-fidelidad";
import type { Veredicto } from "@/lib/arte-vectorial";
import type { LogotipoEnPixeles } from "@/lib/vector/pipeline-logotipo";
import { alaTinta } from "@/lib/vector/preparar-logotipo";
import { META_DE_NODOS } from "@/lib/vector/post-proceso";
import type { ImagenRasterizada } from "@/lib/vector/rasterizar";

export type MetricasDelVector = {
  iouSilueta: number | null;
  iouPeorColor: number | null;
  perceptual: number | null;
  orillaMedia: number | null;
  orillaP95: number | null;
  orillaP95Max: number;
  huecos: number;
  huecosOriginal: number;
  huecosVector: number;
  nodos: number | null;
  nodosEnMeta: boolean | null;
  veredicto: Veredicto;
};

export type Rasterizador = (svg: string, ancho: number, alto: number) => Promise<ImagenRasterizada>;

/** `null` si no hubo vector que medir (el banco lo cuenta como fallo). */
export async function medirVectorEntregado(
  px: Pick<LogotipoEnPixeles, "svg" | "alContorno" | "compilado">,
  rasterizar: Rasterizador,
): Promise<MetricasDelVector | null> {
  if (!px.svg || !px.alContorno || !px.compilado?.resultado) return null;
  const { original, mascara } = alaTinta(px.alContorno, px.compilado.mascara);
  const salida = await rasterizar(px.svg, original.width, original.height);
  const m = medirFidelidad({
    original,
    salida,
    paleta: px.compilado.trazo.paleta,
    ...(mascara ? { mascara } : {}),
  });
  const g: GeometriaDelVector = m.geometria;
  const nodos = px.compilado.resultado.nodos ?? null;
  return {
    iouSilueta: g.iouSilueta,
    iouPeorColor: m.fidelidad.iouPorColor,
    perceptual: m.fidelidad.perceptual,
    orillaMedia: g.orillaMedia,
    orillaP95: g.orillaP95,
    orillaP95Max: g.orillaP95Max,
    huecos: g.huecos,
    huecosOriginal: g.huecosOriginal,
    huecosVector: g.huecosVector,
    nodos,
    nodosEnMeta: nodos === null ? null : nodos <= META_DE_NODOS,
    veredicto: m.fidelidad.veredicto,
  };
}
