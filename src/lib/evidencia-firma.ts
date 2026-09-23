/* Lo que el cliente vio es lo que firma.
 *
 * EL PROBLEMA QUE RESUELVE. Hoy la firma es un PNG del trazo
 * (`FirmaCliente.tsx` guarda `canvas.toDataURL`) y nada más. Con eso se puede
 * demostrar que alguien firmó; no se puede demostrar QUÉ firmó. Si mañana el
 * cliente dice que el logotipo iba más grande, o en otro lugar, o con otro
 * hilo, el trazo no contesta nada.
 *
 * LO QUE CAMBIA. La firma sigue siendo UN SOLO TRAZO —no se agrega una segunda
 * firma, no se fusiona con el botón de confirmar, no se preselecciona nada—.
 * Lo que cambia es la evidencia que lleva atada: el hash de la imagen exacta
 * que estaba en pantalla en el instante en que empezó a firmar, más el hash de
 * los parámetros del pedido. Eso convierte "firmó" en "aprobó esto".
 *
 * POR QUÉ SE GUARDA EL PNG Y NO SE VUELVE A DIBUJAR. Dos GPUs distintos
 * producen bytes distintos del mismo render. Si el hash se recalcula después,
 * no coincide nunca. Se captura una vez, a tamaño fijo e independiente del
 * DPR, y ese archivo es la prueba.
 *
 * ALCANCE LEGAL, DICHO SIN ADORNOS. Esto es una firma electrónica simple con
 * evidencia (Código de Comercio, arts. 89, 89 bis, 90, 93 y 97). Sirve para
 * "aprobó esta previsualización y estas cantidades". No es la e.firma del SAT
 * y no pretende serlo. El texto de consentimiento y la política del trazo
 * biométrico (LFPDPPP) **los tiene que revisar un abogado**: aquí viven como
 * dato en `datos-reales/negocio/textos-legales.json`, con su procedencia, no
 * como cadenas sueltas en un componente.
 */

/* ── La simulación sobre tela ──────────────────────────────────────────────
 *
 * El color de la tela y el tipo de tela son DATOS DE PRODUCTO, no paleta de
 * interfaz: se pintan tal cual vengan del catálogo. El contenedor que los
 * enmarca sí obedece los tokens de marca.
 *
 * Y un aviso que no se negocia: el catálogo de telas por color del ERP no lo
 * tenemos. `telas-muestra.json` es la tela física de muestra del bordado, que
 * es otra cosa. Llenar un catálogo de 200 colores "razonables" para que el
 * simulador se vea completo es exactamente lo que la regla de procedencia
 * prohíbe. */
export type SimulacionTela = {
  telaTipo: string;
  telaColorClave: string;
  telaColorHex: string;
  /** De dónde salió la textura. Mientras no haya escaneos de las telas reales
   *  de UNITAM, esto dice DEMO y la pantalla lo enseña. */
  texturaProcedencia: "REAL" | "PENDIENTE" | "DEMO";
  /** Escala fija del lienzo. El logotipo se dibuja a su medida real en mm:
   *  cambiar de tela NUNCA cambia la medida del bordado. */
  pxPorMm: number;
  hilos: readonly { capa: string; hex: string; hiloClave: string | null }[];
  versionMotor: string;
  versionCatalogo: string;
  /** El PNG capturado, tal cual. No se regenera. */
  capturaPng: string;
  sha256Preview: string;
  /** La tela del simulador NO cambia la tela de muestra del bordado por sí
   *  sola: es una herramienta de ver. Solo un toque explícito la promueve. */
  usadaComoTelaMuestra: boolean;
};

/* ── El trazo ──────────────────────────────────────────────────────────────
 *
 * `puntos` es la biometría: cada punto con su tiempo y su presión. Es lo que
 * distingue una firma de un garabato copiado, y es también un dato personal
 * sensible: no sale del pedido, no se indexa, no se usa para nada más. */
export type Trazo = {
  /** Puntos con tiempo y presión, tal como los entregó el lienzo. */
  puntos: unknown;
  /** El trazo en vectores, para que el PDF no lo imprima pixelado. */
  svg: string;
  /** El PNG de respaldo. Es lo que hoy guarda `FirmaCliente`. */
  png: string;
  trazos: number;
  duracionMs: number;
};

export type Consentimiento = {
  /** El texto EXACTO que se mostró. No una referencia a él: el texto. Si
   *  mañana cambia la redacción, lo firmado sigue siendo lo que se leyó. */
  texto: string;
  version: string;
  aceptadoEn: string;
};

/** Dónde y con qué se firmó. La sucursal viene de su ficha, con coordenadas
 *  fijas: NO se pide geolocalización al navegador, que además en una tablet de
 *  mostrador solo produciría un permiso denegado. */
export type ContextoDeFirma = {
  sucursal: { clave: string; lat: number | null; lng: number | null };
  dispositivo: string;
  userAgent: string;
  /** Quién atendió. Hoy no hay sesión de colaboradora en la tablet, así que
   *  esto es PENDIENTE declarado, no un campo vacío que parezca dato. */
  colaboradora: string | null;
  versionApp: string;
};

export type Evidencia = {
  folioProvisional: string;
  /** Hash del PNG del simulador de tela. Mientras el simulador no exista, dice
   *  `"sin-simulador"` y así se imprime: el hueco se declara, no se calla. */
  sha256Preview: string | "sin-simulador";
  /** Hash de la previsualización del logotipo sobre la prenda, en su posición.
   *  Este NO depende del simulador: se amarra desde el primer día. */
  sha256Posicion: string;
  /** Hash de los parámetros: medida, posiciones, hilos, cantidades por talla y
   *  el total que devolvió el servidor. */
  sha256Params: string;
  params: string;
  /** Lo que de verdad se firma: los tres hashes, la hora y el folio. */
  payload: string;
  timestampCliente: string;
  trazo: Trazo;
  consentimiento: Consentimiento;
  contexto: ContextoDeFirma;
  /** Sello del servidor sobre el payload. El cliente no se sella a sí mismo. */
  servidor: {
    timestamp: string;
    hmac: string;
    /** Constancia de conservación NOM-151 de un Prestador de Servicios de
     *  Certificación. Sin PSC contratado no se sella y el documento lo dice:
     *  "sin constancia de conservación". */
    constanciaNom151: { psc: string; id: string; ruta: string } | "sin-constancia";
  };
  /** Cuándo dejó de valer, y por qué. Cambiar la tela, el hilo, la medida o
   *  las cantidades DESPUÉS de firmar invalida el trazo y se vuelve a pedir:
   *  una firma sobre una previsualización distinta no es una firma. */
  invalidadaEn: string | null;
  motivoDeInvalidacion: string | null;
};

/** El payload es texto plano y ordenado a propósito: alguien tiene que poder
 *  reconstruirlo a mano dentro de cinco años, sin este código. */
export function armarPayload(e: {
  sha256Preview: string;
  sha256Posicion: string;
  sha256Params: string;
  timestampCliente: string;
  folioProvisional: string;
}): string {
  return [
    `preview:${e.sha256Preview}`,
    `posicion:${e.sha256Posicion}`,
    `params:${e.sha256Params}`,
    `hora:${e.timestampCliente}`,
    `folio:${e.folioProvisional}`,
  ].join("\n");
}

/** Lo que obliga a volver a firmar. No es una lista de cortesía: si algo de
 *  esto cambia, lo que el cliente aprobó dejó de existir. */
export const CAMBIOS_QUE_INVALIDAN = [
  "medida",
  "posicion",
  "hilo",
  "tela",
  "cantidades",
  "total",
] as const;

export type CambioQueInvalida = (typeof CAMBIOS_QUE_INVALIDAN)[number];
