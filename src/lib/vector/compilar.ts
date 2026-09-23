/* El compilador de una sola llamada: entra el recorte, sale `logo.svg`.
 *
 * Es la costura de las cuatro piezas, y nada más: no decide nada por su cuenta.
 * Existe para que quien llame no tenga que acordarse del orden —separar fondo,
 * trazar, medir, post-procesar— ni pueda equivocarse en él.
 *
 * MÓDULO PURO: recibe los bytes ya leídos (`ImageData`), así que corre igual en
 * el navegador y en las pruebas. La compuerta de fidelidad NO se corre aquí
 * porque necesita rasterizar el SVG, y eso sí necesita navegador
 * (`rasterizar.ts`); quien tenga canvas la corre después con
 * `medirFidelidad`. */

import { separarDelFondo, type Mascara } from "@/lib/mascara";
import { trazar, type Trazo } from "@/lib/vector/trazar";
import { medidaDelVector, type Encaje } from "@/lib/vector/medida";
import {
  limpiarRuido,
  postProcesar,
  type OpcionesDePostProceso,
  type ResultadoDePostProceso,
} from "@/lib/vector/post-proceso";

export type OpcionesDeCompilacion = OpcionesDePostProceso & {
  /** Clave de posición del catálogo, para saber en qué lienzo cabe. `null` usa
   *  el lienzo por omisión y marca la medida como no validada. */
  posicion?: string | null;
  /** `true` separa el fondo con `mascara.ts` antes de trazar. Es la decisión de
   *  la persona (`DecisionDeFondo`), no del compilador: por eso entra como
   *  parámetro y no se adivina aquí. */
  quitarFondo?: boolean;
  k?: number;
};

export type Compilado = {
  trazo: Trazo;
  encaje: Encaje | null;
  /** `null` cuando el trazo salió vacío: sin geometría no hay SVG, y se dice. */
  resultado: ResultadoDePostProceso | null;
  mascara: Mascara | undefined;
  motivo: string;
};

export function compilarVector(
  imagen: { data: Uint8ClampedArray; width: number; height: number },
  opciones: OpcionesDeCompilacion = {},
): Compilado {
  const mascara = opciones.quitarFondo ? separarDelFondo(imagen).mascara : undefined;

  const trazo = trazar(imagen.data, imagen.width, imagen.height, {
    ...(mascara ? { mascara } : {}),
    ...(opciones.k === undefined ? {} : { k: opciones.k }),
  });

  /* SE LIMPIA ANTES DE MEDIR, Y ÉSE ES EL ORDEN QUE IMPORTA. La caja del vector
   * es la medida que se declara; una salpicadura de polvo en una esquina de la
   * foto la inflaría y el logotipo saldría más chico de lo que le toca. Así que
   * primero se estima la escala con la caja cruda, con ella se decide qué es
   * ruido, y la medida definitiva se toma sobre lo que quedó. El acta de la
   * primera pasada viaja al reporte: nada se quita en silencio. */
  const encajeCrudo = medidaDelVector(trazo, opciones.posicion ?? null);
  if (!encajeCrudo) {
    return {
      trazo,
      encaje: null,
      resultado: null,
      mascara,
      motivo:
        "No se pudo vectorizar: el trazo no encontró una sola forma. El pedido sigue, pero el arte viaja marcado como sin vectorizar.",
    };
  }

  const limpio = limpiarRuido(trazo, encajeCrudo.escalaMmPorPx);
  const encaje = medidaDelVector(limpio.trazo, opciones.posicion ?? null) ?? encajeCrudo;

  const resultado = postProcesar(limpio.trazo, encaje, {
    ...opciones,
    retiradasPrevias: limpio.retiradas,
  });
  return {
    trazo: limpio.trazo,
    encaje,
    resultado,
    mascara,
    motivo: `${resultado.capas.length} color(es), ${resultado.nodos} nodos, ${resultado.anchoMm.toFixed(1)} × ${resultado.altoMm.toFixed(1)} mm. ${encaje.motivo}`,
  };
}
