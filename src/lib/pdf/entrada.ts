/* Lo que el generador del PDF necesita, y de dónde sale cada cosa.
 *
 * ESTE ARCHIVO NO INVENTA UN SEGUNDO DOCUMENTO. Cada campo es un tipo que ya
 * existe en otro lado y que ya tiene dueño: el encabezado, las partidas y la
 * entrega salen del mismo estado que imprime `DocumentoPedido.tsx`; los montos
 * salen de lo que devolvió `cotizar` en el SERVIDOR; el logotipo sale de la
 * `FichaLogotipo` y del `ArteVectorial` del compilador; la firma sale de la
 * `Evidencia`. Aquí no se re-declara ninguno: se referencian.
 *
 * POR QUÉ LOS MONTOS ENTRAN COMO `Cotizacion` Y NO COMO `Totales` SUELTOS.
 * Porque `Cotizacion` es literalmente lo que contestó el servidor, con sus
 * fallas y su bandera de precios corregidos. Si el PDF recibiera los totales
 * sueltos, nada impediría que alguien le pasara los del navegador. Recibiendo
 * la cotización completa, el documento puede imprimir además si hubo precios
 * corregidos, que es información que el cliente tiene derecho a ver.
 *
 * LOS CAMPOS QUE HOY NO EXISTEN ENTRAN COMO `null`, NO SE OMITEN. `trazoSvg`
 * es `null` mientras `FirmaCliente` siga guardando solo un PNG, y la sección
 * de firma lo imprime como PENDIENTE. Un campo opcional se olvida; un `null`
 * obligatorio hay que contestarlo.
 */
import type { AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";
import type { Encabezado, Entrega, Opciones, Partida } from "@/lib/calculo";
import type { ArteVectorial } from "@/lib/arte-vectorial";
import type { FichaLogotipo } from "@/lib/ficha-logotipo";
import type { Consentimiento, SimulacionTela } from "@/lib/evidencia-firma";
import type { EvidenciaArmada, ParamsDeFirma } from "@/lib/evidencia-preview";
import type { Cotizacion } from "@/lib/reno/cotizar";
import type { Digitalizacion } from "@/lib/digitalizacion";

/** Dónde quedó publicado el archivo. Lo llena quien lo sube; el generador NO
 *  lo inventa. Sin esto el PDF se descarga directo del navegador y la portada
 *  dice que el enlace con caducidad está pendiente. */
export type Publicacion = {
  ruta: string;
  urlFirmada: string;
  caducaEn: string;
};

/** El valor que va en `ruta`/`urlFirmada` cuando todavía no hay almacenamiento
 *  que publique el archivo. Se imprime tal cual, como `sin-simulador`. */
export const SIN_PUBLICAR = "sin-publicar";

/* ── UN LOGOTIPO DEL PEDIDO ────────────────────────────────────────────────
 *
 * POR QUÉ ES UNA LISTA Y NO UN CAMPO. Un pedido puede llevar dos emblemas
 * distintos —el de la empresa en el pecho y el de una obra en la manga— y son
 * dos trabajos distintos para Diseño: dos artes, dos vectores, dos fichas.
 * Mientras esto fue `ficha: FichaLogotipo | null`, quien cerraba el pedido
 * mandaba la primera y **las demás se perdían en silencio**: el cliente se
 * llevaba un documento que describía uno de los dos logotipos que pidió, sin
 * una sola marca que lo dijera. Un hueco callado es exactamente lo que este
 * documento no puede tener.
 *
 * POR QUÉ LA FICHA Y EL ARTE VIAJAN JUNTOS. Son las dos mitades del MISMO
 * logotipo: el arte es lo que le pasó al archivo (recorte, fondo, vector) y la
 * ficha es lo que se decidió con él (posiciones, medidas, aro, hilos). Si
 * fueran dos listas paralelas, un día tendrían largos distintos y el documento
 * imprimiría el fondo de un emblema debajo de las medidas de otro.
 *
 * LAS DOS MITADES PUEDEN FALTAR POR SEPARADO, y por eso las dos son `null`
 * y ninguna es opcional. Hoy el cierre en mostrador arma la ficha y NO tiene
 * el `ArteVectorial` —se queda en el portal del logotipo—, así que manda
 * `arte: null` y el documento lo imprime como PENDIENTE. */
export type LogotipoDelPdf = {
  /** Lo que se decidió con este logotipo. `null` si el arte pasó por el
   *  compilador pero nadie armó su ficha. */
  ficha: FichaLogotipo | null;
  /** Lo que le pasó al archivo. `null` mientras el compilador no llegue al
   *  pedido: la sección lo imprime como pendiente, no lo omite. */
  arte: ArteVectorial | null;
  /** Lo que el sistema hizo con la imagen del cliente: lo que llegó, cómo
   *  quedó, cómo se va a bordar y la lista de etapas. Ver `ProcesoDelArte`.
   *
   *  OPCIONAL A PROPÓSITO, y ausente = `null`: un pedido retomado de un
   *  borrador llega sin él (no cabe en localStorage) y un logotipo del
   *  catálogo nunca lo tuvo. En los dos casos la sección lo DICE con una
   *  línea; nunca pone una imagen de relleno. */
  proceso?: ProcesoDelArte | null;
  /** EL ALTA PARA EL NT de este logotipo (`alta-nt/armar.ts`): lista para
   *  mandarse cuando el endpoint exista. Ausente = `null`: un logotipo del
   *  catálogo ya está en el NT, o el cierre todavía la está preparando. */
  altaNT?: AltaDeLogotipoNT | null;
};

/* CÓMO SE TRABAJÓ LA IMAGEN DEL CLIENTE.
 *
 * Es la forma exacta de `ArteAjustado.proceso` que llena Paso 3 al preparar el
 * arte (`calculo.ts`). Se declara aquí, estructuralmente idéntica, porque el
 * generador tiene que poder compilarse solo; el cauce hasta el PDF es
 * `Eleccion.arte.proceso` → `fichasConArte` → `LogotipoDelPdf.proceso`. */
export type ProcesoDelArte = {
  /** Data URL PNG: la imagen tal como la subió el cliente. */
  recibida: string;
  /** Data URL PNG: el logotipo recortado y limpio. */
  recortada: string;
  /** Data URL PNG: el recorte enderezado CON su fondo, a resolución nativa.
   *  Es EL ARTE que Diseño traza en Wilcom (Diego, 2026-10-04: el vector
   *  automático no les sirve). Ausente en pedidos anteriores. */
  recorte?: string | null;
  /** Data URL PNG: cómo se va a ver bordado. `null` si no se generó. */
  conPuntada: string | null;
  /** Lo que hizo el sistema, en orden y en palabras de mostrador. */
  etapas: string[];
  /** 0 a 1, cuando el proceso la reporta. */
  confianza?: number;
  /** Data URL PNG: la versión que reconstruyó un modelo de imagen, cuando la
   *  foto no alcanzó y el cliente la aceptó. `recortada` sale de ella. */
  reconstruida?: string | null;
  /** La nota declarada de esa reconstrucción (`notaDeReconstruccion`). */
  notaReconstruccion?: string;
  /** CUÁL VIAJA AL NT (Diego, 2026-10-07), ya resuelta por `arteAlNtDe`:
   *  «dejamos» = `recortada`/el arte del pedido; «bordar» = `conPuntada`.
   *  Ausente en pedidos anteriores = «dejamos». No se guarda en Paso 3: la
   *  pone `fichasConArte` desde `ArteAjustado.imagenAlNt`. */
  imagenAlNt?: "dejamos" | "bordar";
  /** Se eligió «bordar» y no se pudo: por qué se manda «dejamos». */
  motivoImagenAlNt?: string;
  /** EL PNG EXACTO del que sale el JPG del alta (`arteAlNtDe(...).png`): la
   *  misma fuente que «Así se envía al NT». El `pedido.json` lo cambia por su
   *  huella. */
  pngAlNt?: string | null;
};

/** Cómo se llama el adjunto del vector de ESTE logotipo.
 *
 *  Con un solo logotipo sigue siendo `logo.svg`, que es el nombre que la
 *  pantalla de descarga le promete al cliente. Con varios se numeran en el
 *  MISMO orden en que salen impresas las secciones, para que quien abra el
 *  panel de adjuntos sepa cuál vector es de cuál transformación. Lo usan el
 *  generador (al adjuntar), la plantilla (al nombrarlo en el pie) y el
 *  `pedido.json` (al apuntarle): un solo lugar decide el nombre. */
export const nombreDelVector = (indice: number, total: number): string =>
  total <= 1 ? "logo.svg" : `logo-${indice + 1}.svg`;

/* LA PRENDA CON SUS LOGOTIPOS, YA RASTERIZADA (punto 1 de MEJORAS-2026-10-14).
 *
 * La compone el navegador con la MISMA cuenta que `BordadoCompuesto` —foto y
 * cada logotipo en sus % de la vista— (`render-prenda.ts`) y la pasa ya hecha
 * PNG, porque el generador corre también en Node y ahí no hay lienzo. Ausente
 * = no se pudo componer (o se generó fuera del navegador): el documento lo dice
 * con una marca PENDIENTE, nunca con una foto de relleno. */
export type VistaRasterizada = {
  vista: string;
  /** Data URL PNG. `null` cuando no se pudo componer, y entonces `motivo`. */
  png: string | null;
  motivo?: string;
};

export type RenderDePrenda = {
  /** Índice de la partida en `partidas`. */
  partida: number;
  /** Las tallas que llevan ESTA combinación de bordados. */
  tallas: readonly string[];
  vistas: readonly VistaRasterizada[];
  /** «1 logotipo · 2 textos» (`cuentaDeBordados`): un texto no es logotipo. */
  cuenta?: string | undefined;
};

export type EntradaDelPdf = {
  folio: string;
  /** Momento de emisión, en ISO. Entra por parámetro para que el mismo pedido
   *  produzca el mismo documento en una prueba. */
  emitidoEn: string;
  encabezado: Encabezado;
  partidas: readonly Partida[];
  opciones: Opciones;
  entrega: Entrega;
  observaciones: string;
  /** La única fuente de montos del documento. Ver arriba. */
  cotizacion: Cotizacion;
  /** v40 · Los cargos de digitalización del motor (`cargosDeDigitalizacion`),
   *  también los que no suman. Ausente = el generador los recalcula de
   *  `partidas` con la misma función: nunca se inventan. */
  digitalizaciones?: Digitalizacion[];
  /** Los parámetros tal como se firmaron. De aquí sale la marca de origen del
   *  total (D8 de `docs/decisiones-producto.md`). */
  params: ParamsDeFirma | null;
  /** TODOS los logotipos del pedido, uno por emblema, en el orden en que se
   *  imprimen. Vacío cuando el pedido no lleva arte del cliente: eso no es un
   *  error, es que no hay logotipo que describir. */
  logotipos: readonly LogotipoDelPdf[];
  /** Comentario 8 (2026-12-21): la tabla de combinaciones de hilo, para que
   *  la orden nombre la de cada grupo de piezas. Ausente = sin combinaciones. */
  combinaciones?: import("@/lib/personalizacion/combinaciones-de-hilo").CombinacionesDelPedido;
  evidencia: EvidenciaArmada | null;
  consentimiento: Consentimiento | null;
  /** El PNG del trazo, que es lo que hoy guarda `FirmaCliente`. */
  firmaPng: string | null;
  /** El trazo en vectores. `null` mientras no exista: se imprime el hueco. */
  trazoSvg: string | null;
  simulacion: SimulacionTela | null;
  publicacion?: Publicacion;
  /** La prenda con sus logotipos, por partida. Ver `RenderDePrenda`. */
  rendersDePrenda?: readonly RenderDePrenda[] | null;
};
