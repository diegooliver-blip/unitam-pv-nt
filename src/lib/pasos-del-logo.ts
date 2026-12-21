/* LA BARRA DE PASOS DEL LOGOTIPO NUEVO (comentario 16, P16-R7 · 2026-12-21).
 *
 * «Subir · Tu logo · Hilos · Bordado · Listo» (comentario 22, P22-R1: el
 * «Recortar» de antes vive DENTRO de «Tu logo», que además pide el nombre y la
 * medida antes de los hilos): dónde va quien trabaja un
 * logotipo nuevo, qué ya quedó y a dónde puede saltar. Aquí vive sólo la
 * LÓGICA (pura, la prueba `reglas-lo-capturado-no-se-pierde`); la pantalla es
 * `paso3/PasosDelLogo.tsx`.
 *
 * NO ES UN TOQUE MÁS: la barra orienta y deja saltar; ningún paso suyo
 * sustituye ni fusiona los seis toques de la evidencia (consentimiento →
 * activar bordado → elegir logo/texto → generar → firmar → confirmar).
 * «Listo» lleva a donde está «Generar»; no lo presiona. */

export const PASOS_DEL_LOGO = ["subir", "tu-logo", "hilos", "bordado", "listo"] as const;
export type PasoDelLogo = (typeof PASOS_DEL_LOGO)[number];
export type EstadoDelPaso = "hecho" | "actual" | "pendiente";

export const ROTULO_DEL_PASO: Record<PasoDelLogo, string> = {
  subir: "Subir",
  "tu-logo": "Tu logo",
  hilos: "Hilos",
  bordado: "Bordado",
  listo: "Listo",
};

/** Lo que el pedido ya tiene de este logotipo. */
export type AvanceDelLogo = {
  /** Hay un arte del cliente en la prenda (ya vive en el pedido). */
  arte: boolean;
  /** El arte tiene un recorte aplicado. */
  recorte: boolean;
  /** «Tu logo» ya se guardó: el logotipo tiene nombre (`Eleccion.descripcion`). */
  nombre?: boolean;
  /** Los hilos del arte ya se leyeron o eligieron. */
  hilos: boolean;
  /** El logotipo ya tiene posición en la prenda. */
  colocado: boolean;
  /** El bordado ya se generó. */
  generado: boolean;
};

/** En qué paso de la barra está la pantalla. */
export function pasoActualDelLogo(p: {
  subpaso: "logotipo" | "donde" | "tamano";
  vista: "editor" | "modelado";
  enHilos: boolean;
  /** «Tu logo» (o su recorte) está abierto. */
  recortando: boolean;
  hayArte: boolean;
}): PasoDelLogo {
  if (p.vista === "modelado") return "listo";
  if (p.recortando) return "tu-logo";
  if (p.enHilos) return "hilos";
  if (p.subpaso !== "logotipo") return "bordado";
  return p.hayArte ? "tu-logo" : "subir";
}

export type PasoDeLaBarra = {
  paso: PasoDelLogo;
  rotulo: string;
  estado: EstadoDelPaso;
  /** Se puede saltar a él: sin arte en el pedido no hay qué recortar, de qué
   *  leer hilos ni qué colocar. */
  tocable: boolean;
};

/** La barra completa: un paso «actual», lo que ya quedó «hecho» y lo demás
 *  «pendiente». «Hecho» sale del PEDIDO, no de haber pasado por la pantalla. */
export function estadoDeLosPasos(actual: PasoDelLogo, a: AvanceDelLogo): PasoDeLaBarra[] {
  const hecho: Record<PasoDelLogo, boolean> = {
    subir: a.arte,
    "tu-logo": a.arte && (a.recorte || !!a.nombre),
    hilos: a.arte && a.hilos,
    bordado: a.arte && a.colocado,
    listo: a.arte && a.generado,
  };
  return PASOS_DEL_LOGO.map((paso) => ({
    paso,
    rotulo: ROTULO_DEL_PASO[paso],
    estado: paso === actual ? "actual" : hecho[paso] ? "hecho" : "pendiente",
    tocable: paso === "subir" || a.arte,
  }));
}

/** El paso que sigue; en el último no hay siguiente. */
export function siguientePaso(actual: PasoDelLogo): PasoDelLogo | null {
  return PASOS_DEL_LOGO[PASOS_DEL_LOGO.indexOf(actual) + 1] ?? null;
}

/* ── SALIR CON ALGO A MEDIAS ───────────────────────────────────────────────
 * Lo que un estudio tiene sin confirmar vive en el borrador de estudio con su
 * clave: `recorte:<huella>` (rectángulo sin aplicar) y `medida:<huella>`
 * (medida escrita sin guardar). Si hay alguna, salir PREGUNTA «Guardar /
 * Descartar / Seguir aquí»; con todo guardado, no pregunta. */
const A_MEDIAS = ["recorte:", "medida:"] as const;
export const clavesAMedias = (claves: readonly string[]): string[] =>
  claves.filter((c) => A_MEDIAS.some((p) => c.startsWith(p)));
export const preguntaAlSalir = (claves: readonly string[]): boolean =>
  clavesAMedias(claves).length > 0;
/** Lo que se dice en la hoja, según qué quedó a medias. */
export function detalleDeLoAMedias(claves: readonly string[]): string {
  const m = clavesAMedias(claves);
  const recorte = m.some((c) => c.startsWith("recorte:"));
  const medida = m.some((c) => c.startsWith("medida:"));
  const que =
    recorte && medida
      ? "un recorte sin aplicar y una medida sin confirmar"
      : recorte
        ? "un recorte sin aplicar"
        : "una medida escrita sin confirmar";
  return `Dejaste ${que}. «Guardar» lo conserva para retomarlo; «Descartar» lo deja como estaba.`;
}

/* ── LO QUE LA BARRA LE PIDE A LOS ESTUDIOS ────────────────────────────────
 * El recorte y los hilos viven muy adentro (`ArregloDelLogotipo`, `Logo`). La
 * barra no les pasa props a través del `Editor`: pide el paso y el estudio que
 * lo atiende lo abre. Y el recorte avisa si está abierto, para que la barra
 * diga «Recortar» como actual. */
/** Contesta `true` quien atendió el paso. */
type Oyente = (paso: PasoDelLogo) => boolean;
const oyentesDePaso = new Set<Oyente>();
/* Lo pedido que nadie atendió todavía (el estudio se está volviendo a montar
 * en «Logotipo»): lo recibe el primero que llegue, una vez y sólo si llega
 * pronto. */
let enEspera: { paso: PasoDelLogo; en: number } | null = null;
const VIGENCIA_MS = 3000;
export function alPedirPaso(f: Oyente, ahora = Date.now()): () => void {
  oyentesDePaso.add(f);
  if (enEspera && ahora - enEspera.en <= VIGENCIA_MS && f(enEspera.paso)) enEspera = null;
  return () => {
    oyentesDePaso.delete(f);
  };
}
export function pedirPaso(paso: PasoDelLogo, ahora = Date.now()): void {
  let atendido = false;
  for (const o of [...oyentesDePaso]) atendido = o(paso) || atendido;
  enEspera = atendido ? null : { paso, en: ahora };
}

let recortesAbiertos = 0;
const oyentesDeRecorte = new Set<() => void>();
export function marcarRecorteAbierto(abierto: boolean): void {
  recortesAbiertos = Math.max(0, recortesAbiertos + (abierto ? 1 : -1));
  for (const o of oyentesDeRecorte) o();
}
export const hayRecorteAbierto = (): boolean => recortesAbiertos > 0;
export function oirRecorteAbierto(f: () => void): () => void {
  oyentesDeRecorte.add(f);
  return () => {
    oyentesDeRecorte.delete(f);
  };
}
