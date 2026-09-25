import type { ArteVectorial } from "@/lib/arte-vectorial";
import type { FichaLogotipo } from "@/lib/ficha-logotipo";
import type { EntregablesDelPaquete } from "@/lib/paquete-arte/entregable";

/* Lo que recibe el equipo de Diseño.
 *
 * HOY RECIBEN UNA IMAGEN. Un JPEG opaco de 350 px de lado, que es el archivo
 * que el ERP guarda. Con eso abren Wilcom EmbroideryStudio, se van a 2000 % o
 * 3000 % de zoom para marcar los límites del logotipo, y en la práctica lo
 * redibujan. Las primeras dos horas de su trabajo son recuperar información
 * que el mostrador ya tenía y tiró.
 *
 * LO QUE VAN A RECIBIR. Una carpeta: el vector a tamaño real con una capa por
 * color y el hilo ya asignado dentro del propio SVG, sus derivados, el
 * original intacto, la tira de la transformación, la ficha completa y una hoja
 * de una página que un digitalizador puede leer sin abrir nada más.
 *
 * LO QUE ESTO NO PROMETE, Y HAY QUE DECIRLO. No automatiza el bordado. El
 * underlay, la compensación de tirón, la secuencia y los trims, el texto chico
 * y la lógica de gorra siguen siendo trabajo de un digitalizador, y ninguna
 * herramienta de 2026 los resuelve con calidad de producción. Lo que se les
 * quita es la parte mecánica; el oficio se queda donde está.
 */

/** Un borrador de puntadas, cuando hay motor que lo produzca. Sirve para tres
 *  cosas y ninguna es "ya está listo": contar puntadas (para cotizar por
 *  puntada algún día), enseñar una vista alterna, y darle a Diseño un punto de
 *  partida en vez de una hoja en blanco. */
export type BorradorDePuntadas = {
  proveedor: string;
  emb: string | null;
  dst: string | null;
  vistaPng: string | null;
  puntadas: number | null;
  colores: number | null;
  usd: number | null;
};

/** Sin motor de puntadas contratado ni instalado, el paquete sale sin borrador
 *  y lo dice. No se finge uno. */
export const SIN_BORRADOR = null;

export type EntregaDelPaquete = {
  /** Cómo salió. El canal real hacia Diseño —carpeta compartida, correo, un
   *  campo del ERP— todavía no está decidido; mientras tanto el paquete se
   *  deja en disco y se lista. */
  por: "zip" | "carpeta" | "correo" | "erp";
  en: string;
  /** Dónde va en el circuito de Diseño. */
  estado: "nuevo" | "tomado" | "digitalizado";
};

export type PaqueteArte = {
  codigoLogotipo: string;
  /** `<codigo>_<cliente>_<tecnica>_<ancho>x<alto>mm`. La convención importa:
   *  es lo que permite encontrar un arte seis meses después sin base de datos. */
  carpeta: string;
  archivos: readonly string[];
  /** La ficha es la ÚNICA fuente. El paquete se arma de ella y del vector;
   *  nada se recalcula al empaquetar, porque recalcular es como se producen
   *  dos verdades del mismo pedido. */
  ficha: FichaLogotipo;
  arte: ArteVectorial;
  borradorPuntadas: BorradorDePuntadas | null;
  /** Lo que va en rojo hasta arriba de la hoja de arte. Si los hilos salieron
   *  de un catálogo de prueba o la medida no se validó, quien borda tiene
   *  derecho a saberlo ANTES de mirar el logotipo. */
  pendientes: readonly string[];
  entrega: EntregaDelPaquete | null;
  /** Lo que el digitalizador necesita saber de los archivos ANTES de abrirlos:
   *  marco, margen, píxeles y ppp. Opcional porque un paquete armado sin
   *  escribir archivos (sólo el nombre y la lista) todavía no los tiene. */
  entregables?: EntregablesDelPaquete;
};

/** El PNG de la carpeta SIN vector: el ráster elegido en el portal, escalado.
 *  No es parte de `ARCHIVOS_DEL_PAQUETE` a propósito —esa es la carpeta del
 *  vector— y su nombre dice lo que es para que no se confunda con uno. */
export const ARCHIVO_PNG_NO_VECTORIAL = "logo-escalado-NO-VECTORIAL.png";

/** Los archivos de la carpeta, en el orden en que le sirven a un digitalizador.
 *  Un `null` en `derivados` no se omite en silencio: se escribe en
 *  `pendientes` y la hoja lo dice. */
export const ARCHIVOS_DEL_PAQUETE = [
  "logo.svg",
  "logo.pdf",
  "logo.eps",
  "logo-planos.png",
  "original",
  "transformacion.png",
  "ficha-logotipo.json",
  "hoja-de-arte.pdf",
] as const;

/** El nombre de la carpeta. Se arma de datos, no de la hora: dos veces el
 *  mismo arte produce el mismo nombre. */
export function carpetaDelPaquete(p: {
  codigoLogotipo: string;
  cliente: string;
  tecnica: string;
  anchoMm: number;
  altoMm: number;
}): string {
  const limpio = (s: string) =>
    s
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toUpperCase();
  const mm = (n: number) => String(Math.round(n));
  return [
    limpio(p.codigoLogotipo),
    limpio(p.cliente).slice(0, 40),
    limpio(p.tecnica),
    `${mm(p.anchoMm)}x${mm(p.altoMm)}mm`,
  ].join("_");
}
