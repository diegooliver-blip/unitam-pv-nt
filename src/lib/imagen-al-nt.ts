import type { Eleccion } from "@/lib/calculo";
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
