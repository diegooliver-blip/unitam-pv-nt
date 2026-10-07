/* EL CONTRATO DEL CAMINO AUTOMÁTICO · lo que la pantalla recibe del pipeline.
 *
 * Son tipos de PRESENTACIÓN: no hay estado de pedido aquí. Quien conecta
 * (`prepararLogotipo` → estos componentes) traduce `Etapa["estado"]` de
 * `pipeline-logotipo.ts` a estos estados: `no-corrio` llega como `pendiente`
 * y, con `terminado`, la estación la salta sin animarla. */

export type IdEtapaAutomatica =
  | "pre-analisis"
  | "identificar"
  | "recortar"
  | "quitar-fondo"
  | "centrar"
  | "vectorizar"
  | "bordar";

export type EstadoDeEtapa = "pendiente" | "empieza" | "hecha" | "sin-cambios" | "fallo";

/** Caja normalizada 0..1 sobre la foto original. */
export type CajaNormalizada = { x: number; y: number; w: number; h: number };

export type EtapaAutomatica = {
  id: IdEtapaAutomatica;
  estado: EstadoDeEtapa;
  /** Qué pasó, en palabras de mostrador (viene del pipeline). */
  que: string;
  /** La imagen que dejó la etapa: recorte, PNG sin fondo, SVG o vista con puntada. */
  imagen?: string;
  /** Sólo `identificar`: dónde está el logotipo en la foto. */
  caja?: CajaNormalizada;
  /** Sólo `quitar-fondo`, si la limpieza fue sólo en la zona de la tinta:
   *  dónde cae esa zona, en px del recorte con fondo. */
  desde?: { x: number; y: number; ancho: number; alto: number };
};

/** El orden en que se enseñan. El pipeline las entrega en este mismo orden. */
export const ORDEN_DE_ETAPAS: readonly IdEtapaAutomatica[] = [
  "pre-analisis",
  "identificar",
  "recortar",
  "quitar-fondo",
  "centrar",
  "vectorizar",
  "bordar",
];

/** El título grande mientras la etapa se ve, y la palabra corta de la tira. */
export const TEXTO_DE_ETAPA: Record<IdEtapaAutomatica, { titulo: string; corto: string }> = {
  "pre-analisis": { titulo: "Analizando tu imagen", corto: "Revisar" },
  identificar: { titulo: "Encontramos tu logotipo", corto: "Encontrar" },
  recortar: { titulo: "Recortando tu logotipo", corto: "Recortar" },
  "quitar-fondo": { titulo: "Quitando el fondo", corto: "Quitar fondo" },
  centrar: { titulo: "Centrando", corto: "Centrar" },
  vectorizar: { titulo: "Dibujando el contorno", corto: "Dibujar" },
  bordar: { titulo: "Bordando", corto: "Bordar" },
};

export const esTerminal = (e: EstadoDeEtapa) =>
  e === "hecha" || e === "sin-cambios" || e === "fallo";
