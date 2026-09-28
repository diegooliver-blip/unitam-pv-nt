/* EL VECTOR DEL CAMINO AUTOMÁTICO · lo que el sistema decide solo, y cómo lo
 * dice.
 *
 * El cliente sólo sube su logotipo. Fondo, vector y elección del arte salen de
 * la propuesta del sistema y se ANOTAN COMO TALES —«propuesta aceptada por
 * omisión»—, nunca como si una persona las hubiera revisado. «Corregir algo»
 * abre el ajuste de siempre y cualquiera se cambia ahí.
 *
 * POR QUÉ VIVE AQUÍ Y NO EN `Paso3Bordado`. Vivía allá, y el vector que
 * producía se guardaba sólo en memoria (`ficha-del-pedido.ts`). Una recarga,
 * un borrador retomado o una copia a otro tamaño lo perdían, y el cierre decía
 * «no pasó por el camino automático» de un logotipo que sí pasó. El cierre
 * necesita poder volver a trazarlo con LA MISMA cuenta, y para eso la cuenta
 * tiene que ser de los dos: se movió, no se copió.
 *
 * NADA PESADO SE CARGA AL IMPORTAR ESTO. El pipeline y el ensamblador entran
 * con `import()` cuando de verdad se traza. */

import { arteALaMedida, type ArteVectorial, type DecisionDeFondo } from "@/lib/arte-vectorial";
import { declaracionDelArte, type EleccionDelArte } from "@/lib/eleccion-del-arte";
import { sha256DeDataUrl } from "@/lib/evidencia-preview";
import type { CajaNormalizada } from "@/lib/vector/pipeline-logotipo";
import type { AvisoDeEtapa, LogotipoPreparado } from "@/lib/vector/preparar-logotipo";

/** Versión de quien produjo el arte vectorial del camino automático. */
export const VERSION_DEL_ARTE_AUTOMATICO = "preparar-logotipo/1";

/** El fondo: se aplica lo que propuso el pipeline y se dice que fue así. */
export function fondoPorOmision(l: LogotipoPreparado): DecisionDeFondo {
  const e = l.etapas.find((x) => x.id === "quitar-fondo");
  const quitado = e?.estado === "hecha";
  const que = e?.que || (quitado ? "Se quitó el fondo." : "No había fondo que quitar.");
  return {
    decision: quitado ? "quitado" : "conservado",
    propuesta: quitado ? "quitar" : "dejar",
    razon: `Propuesta del sistema aceptada por omisión: ${que}`,
    siguioPropuesta: true,
  };
}

/** El vector que pasó la compuerta, como `ArteVectorial` para Diseño. `null`
 *  si no pasó: entonces viaja «sin vectorizar» y Diseño lo traza. */
export async function arteVectorialPorOmision(
  l: LogotipoPreparado,
  fondo: DecisionDeFondo,
  caja: CajaNormalizada | undefined,
  medida: { anchoCm?: number | null; altoCm?: number | null } | null,
): Promise<ArteVectorial | null> {
  if (!l.vectorOfrecible || !l.compilado) return null;
  const { arteDesdeCompilado } = await import("@/lib/paquete-arte/desde-compilado");
  const huella = await sha256DeDataUrl(l.imagenes.original);
  const arte = arteDesdeCompilado(l.compilado, {
    sha256Original: huella.hex,
    codigoLogotipo: null,
    deteccion: {
      caja: caja ?? { x: 0, y: 0, w: 1, h: 1 },
      confianza: l.deteccion.score ?? l.preAnalisis.confianza,
      /* NADIE LA CONFIRMÓ: la encontró el sistema y se aceptó por omisión. */
      confirmadaPorPersona: false,
      texto: null,
      etiqueta: caja
        ? `Caja encontrada por el sistema (${l.deteccion.detector === "red" ? "detector de red" : "localizador clásico"}) y aceptada por omisión, sin confirmación en pantalla.`
        : "El sistema no reportó caja: se declara la foto completa, sin confirmación en pantalla.",
      marcaTerceros: false,
    },
    fondo,
    ...(l.fidelidad ? { fidelidad: l.fidelidad } : {}),
    costoUsd: 0,
    msTotal: Math.round(l.medicion.msTotal),
    version: VERSION_DEL_ARTE_AUTOMATICO,
  });
  const ancho = medida?.anchoCm;
  const alto = medida?.altoCm;
  if (!arte || ancho == null || alto == null) return arte;
  /* La medida del vector es la del bordado, igual que en el portal. */
  return arteALaMedida(arte, ancho, alto);
}

/** La elección del arte que corresponde al vector (o a su falta). */
export function eleccionPorOmision(l: LogotipoPreparado, conVector: boolean): EleccionDelArte {
  const en = new Date().toISOString();
  return conVector
    ? {
        /* Aprobado POR OMISIÓN: pasó la compuerta de fidelidad y nadie lo
         * rechazó. «Corregir algo» lo revisa en el portal. */
        arte: "vector-aprobado",
        confianzaDelVector: null,
        veredictoDelVector: null,
        vectorRechazado: false,
        png: null,
        declaracion: null,
        en,
      }
    : {
        arte: "trazo-fallido",
        confianzaDelVector: null,
        veredictoDelVector: null,
        vectorRechazado: false,
        png: l.imagenes.final,
        declaracion: declaracionDelArte("trazo-fallido", null),
        en,
      };
}

/** Lo que sale de trazar un arte por el camino automático, completo. */
export type VectorAutomatico = {
  /** `null` cuando la compuerta no dejó pasar el trazo o la foto no alcanzó. */
  vector: ArteVectorial | null;
  /** `null` sólo cuando la foto no alcanzó: no hay recorte que ofrecer. */
  eleccion: EleccionDelArte | null;
  /** Qué volver a tomar, cuando la foto no alcanzó. Vacío si alcanzó. */
  volverATomar: readonly string[];
};

/** EL CAMINO AUTOMÁTICO DE PUNTA A PUNTA, sin pantalla: foto → logotipo
 *  preparado → fondo por omisión → vector a la medida del bordado. Es lo que
 *  corre el cierre cuando un logotipo llega sin vector anotado —una recarga,
 *  un borrador retomado— y la foto sigue en el pedido. La estación del
 *  bordado usa las MISMAS piezas, con su pantalla en medio. */
export async function vectorAutomatico(
  src: string,
  posicion: string,
  medida: { anchoCm?: number | null; altoCm?: number | null } | null,
): Promise<VectorAutomatico> {
  const { prepararLogotipo } = await import("@/lib/vector/preparar-logotipo");
  let caja: CajaNormalizada | undefined;
  const l = await prepararLogotipo(src, {
    posicion: posicion || null,
    onEtapa: (a: AvisoDeEtapa) => {
      if (a.caja) caja = a.caja;
    },
  });
  if (l.estado === "volver-a-tomar") {
    return { vector: null, eleccion: null, volverATomar: l.volverATomar };
  }
  const vector = await arteVectorialPorOmision(l, fondoPorOmision(l), caja, medida);
  return { vector, eleccion: eleccionPorOmision(l, vector != null), volverATomar: [] };
}
