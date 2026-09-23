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
import type { Encabezado, Entrega, Opciones, Partida } from "@/lib/calculo";
import type { ArteVectorial } from "@/lib/arte-vectorial";
import type { FichaLogotipo } from "@/lib/ficha-logotipo";
import type { Consentimiento, SimulacionTela } from "@/lib/evidencia-firma";
import type { EvidenciaArmada, ParamsDeFirma } from "@/lib/evidencia-preview";
import type { Cotizacion } from "@/lib/reno/cotizar";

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
  /** Los parámetros tal como se firmaron. De aquí sale la marca de origen del
   *  total (D8 de `docs/decisiones-producto.md`). */
  params: ParamsDeFirma | null;
  ficha: FichaLogotipo | null;
  arte: ArteVectorial | null;
  evidencia: EvidenciaArmada | null;
  consentimiento: Consentimiento | null;
  /** El PNG del trazo, que es lo que hoy guarda `FirmaCliente`. */
  firmaPng: string | null;
  /** El trazo en vectores. `null` mientras no exista: se imprime el hueco. */
  trazoSvg: string | null;
  simulacion: SimulacionTela | null;
  publicacion?: Publicacion;
};
