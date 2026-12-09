import type { Eleccion } from "@/lib/calculo";
import { huellaDeCambios } from "@/lib/hilo-por-prenda";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import { esArteIncrustado } from "@/lib/logos-norte-url";

/* LA IMAGEN QUE VIAJA AL NT, UNA SOLA FUENTE (Diego, 2026-10-07).
 *
 * El cliente elige con un circulito entre «Así lo dejamos» (el recorte limpio,
 * que es el arte del pedido: `logo`/`logoNombre`) y «Así se va a bordar» (la
 * vista con puntada, `arte.proceso.conPuntada`). La elección se guarda en
 * `arte.imagenAlNt` y de aquí la derivan el JPG del alta (`Paso4Cerrar`), el
 * PDF y el `pedido.json` (`fichasConArte`) y el plan (`plan-json.ts`). Es lo
 * mismo que `arteAlNt` en /logotipo (`routes/logotipo.tsx`).
 *
 * Cambiar la elección NO vuelve a correr la foto: sólo cambia cuál PNG viaja.
 * Sí entra a la huella del bordado (`huellaDeBordado`): después de generar,
 * cambiarla tira la firma, como cualquier cambio de arte. */

export type ImagenAlNt = "dejamos" | "bordar";

export type ArteAlNt = {
  /** Lo que se eligió. */
  elegida: ImagenAlNt;
  /** Lo que de verdad viaja: «bordar» sin vista con puntada cae a «dejamos». */
  imagen: ImagenAlNt;
  png: string | null;
  /** Por qué no viaja la elegida, cuando no viaja. */
  motivo: string | null;
};

export const MOTIVO_SIN_PUNTADA =
  "Se eligió «Así se va a bordar», pero el pedido ya no guarda la vista con puntada (por ejemplo, se retomó de un borrador): se manda «Así lo dejamos».";

/* EL HILO ELEGIDO TAMBIÉN VIAJA EN LA IMAGEN (Diego, 2026-12-09: «sí se generó
 * la imagen con el color de hilo nuevo, pero no lo mandó con ese color hacia el
 * NT»). Desde el 2026-11-16 la pantalla pinta el hilo que una persona eligió
 * (`arteConHilos`), pero el JPG del alta se sacaba del PNG sin recolorear: el
 * NT recibía los hilos nuevos en `pvcatlogohil` y la imagen con los colores de
 * antes. Ahora el PNG del que sale el JPG pasa por el MISMO recoloreado de la
 * pantalla. Sin hilo elegido a mano (o sin RGB en el catálogo) viaja tal cual. */

/** El mapa de hilos del logotipo: el del primer uso que lo traiga, igual que
 *  el plan (`logosNuevosDelPedido`) y la ficha. */
export function mapaAlNtDe(
  usos: readonly { eleccion: Pick<Eleccion, "mapaHilos"> }[],
): MapaDeHilos | null {
  return usos.map((u) => u.eleccion.mapaHilos).find(Boolean) ?? null;
}

/** Lo que distingue un JPG de otro además del arte: cuál imagen se eligió y
 *  con qué hilos se pinta. Cambiar un hilo rehace el JPG. */
export const huellaDelArteAlNt = (
  e: Pick<Eleccion, "logo" | "logoNombre" | "arte">,
  mapa: MapaDeHilos | null | undefined,
): string => `${arteAlNtDe(e).imagen}::${huellaDeCambios(mapa)}`;

/** El recoloreado de la pantalla (`arteConHilosListo`, canvas); se inyecta
 *  para que la regla lo corra en Node. `null` = no se pudo o no cambió nada. */
export type RecolorearArte = (png: string, mapa: MapaDeHilos) => Promise<string | null>;

/** Lo que el cierre dice cuando el JPG sale sin el hilo elegido. */
export const AVISO_IMAGEN_SIN_EL_HILO =
  "La imagen del logotipo va sin el hilo elegido; vuelve a intentarlo.";

export type PngAlNt = {
  png: string | null;
  /** Había un hilo elegido a mano que pintar y NO se pudo pintar: la imagen
   *  viaja con el color de antes. El cierre lo dice (auditoría 2026-12-09);
   *  antes se mandaba en silencio. */
  sinElHilo: boolean;
};

/** EL PNG DEL QUE SALE EL JPG DEL NT: la imagen elegida (`arteAlNtDe`) con los
 *  hilos elegidos a mano ya pintados. Si no se puede recolorear, viaja el arte
 *  como estaba (los hilos van de todos modos en `pvcatlogohil`) Y SE MARCA
 *  `sinElHilo`, para que el cierre lo enseñe como pendiente. */
export async function pngAlNtConHilos(
  e: Pick<Eleccion, "logo" | "logoNombre" | "arte">,
  mapa: MapaDeHilos | null | undefined,
  recolorear: RecolorearArte,
): Promise<PngAlNt> {
  const png = arteAlNtDe(e).png;
  if (!png || !mapa || !huellaDeCambios(mapa)) return { png, sinElHilo: false };
  const pintado = await recolorear(png, mapa).catch(() => null);
  return pintado ? { png: pintado, sinElHilo: false } : { png, sinElHilo: true };
}

export function arteAlNtDe(e: Pick<Eleccion, "logo" | "logoNombre" | "arte">): ArteAlNt {
  const elegida: ImagenAlNt = e.arte?.imagenAlNt === "bordar" ? "bordar" : "dejamos";
  const conPuntada = e.arte?.proceso?.conPuntada ?? null;
  if (elegida === "bordar" && conPuntada)
    return { elegida, imagen: "bordar", png: conPuntada, motivo: null };
  const dejamos = esArteIncrustado(e.logo)
    ? e.logo
    : esArteIncrustado(e.logoNombre)
      ? e.logoNombre
      : null;
  return {
    elegida,
    imagen: "dejamos",
    png: dejamos,
    motivo: elegida === "bordar" ? MOTIVO_SIN_PUNTADA : null,
  };
}
