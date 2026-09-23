/* Del compilado al `ArteVectorial` completo.
 *
 * `compilarVector` devuelve las piezas —el trazo, el encaje, el post-proceso—
 * y a propósito no las ensambla: el compilador no sabe quién confirmó la caja,
 * qué decidió la persona sobre el fondo ni si la compuerta de fidelidad llegó a
 * correr. Ese pegado se hace aquí, con lo que entra por parámetro, y **sin
 * rellenar un solo hueco a ojo**: lo que no se midió sale declarado como no
 * medido, no como cero ni como «fiel».
 *
 * NO RECALCULA NADA: copia el SVG, las capas, los nodos, las advertencias y el
 * lienzo tal como salieron del compilador. */

import {
  FIDELIDAD_ENTRADA_VECTORIAL,
  type ArteVectorial,
  type Correccion,
  type DecisionDeFondo,
  type Fidelidad,
  type HuellaDePaso,
  type PasoArte,
  type Redibujo,
} from "@/lib/arte-vectorial";
import type { Compilado } from "@/lib/vector/compilar";

/** Cuando nadie corrió la compuerta —porque no había navegador para rasterizar
 *  el SVG—, la fidelidad NO se presume. Sale «revisar» y dice por qué. */
export const FIDELIDAD_SIN_MEDIR: Fidelidad = {
  texto: { estado: "no-concluyente", motivo: "No se corrió lectura de texto sobre esta salida." },
  iouPorColor: null,
  perceptual: null,
  veredicto: "revisar",
  motivo:
    "La compuerta de fidelidad no llegó a correr sobre este arte: nadie comparó el vector contra el recorte. " +
    "No se puede afirmar que el vector sea fiel al logotipo del cliente.",
};

export { FIDELIDAD_ENTRADA_VECTORIAL };

export type DatosDelArte = {
  sha256Original: string;
  codigoLogotipo: string | null;
  deteccion: ArteVectorial["deteccion"];
  fondo: DecisionDeFondo;
  fidelidad?: Fidelidad;
  geometria?: "exacta" | "aproximada";
  redibujo?: Redibujo;
  pasos?: Partial<Record<PasoArte, HuellaDePaso>>;
  correcciones?: readonly Correccion[];
  costoUsd?: number;
  msTotal?: number;
  version: string;
};

/** `null` cuando el compilador no entregó vector. El pedido sigue —cerrar el
 *  mostrador por un trazo fallido sería peor— pero no se arma un paquete que
 *  aparente traer arte. */
export function arteDesdeCompilado(c: Compilado, datos: DatosDelArte): ArteVectorial | null {
  const r = c.resultado;
  if (!r || !c.encaje) return null;

  return {
    sha256Original: datos.sha256Original,
    codigoLogotipo: datos.codigoLogotipo,
    pasos: datos.pasos ?? {},
    deteccion: datos.deteccion,
    geometria: datos.geometria ?? "exacta",
    fondo: datos.fondo,
    redibujo: datos.redibujo ?? "no-ofrecido",
    vector: {
      svg: r.svg,
      anchoMm: r.anchoMm,
      altoMm: r.altoMm,
      nodos: r.nodos,
      capas: r.capas,
      derivados: { pdf: null, eps: null, planosPng: null, previewPng: null },
    },
    fidelidad: datos.fidelidad ?? FIDELIDAD_SIN_MEDIR,
    advertencias: r.advertencias,
    lienzo: c.encaje.lienzo,
    correcciones: datos.correcciones ?? [],
    costoUsd: datos.costoUsd ?? 0,
    msTotal: datos.msTotal ?? 0,
    version: datos.version,
  };
}
