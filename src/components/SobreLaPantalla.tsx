import { createPortal } from "react-dom";
import type { ReactNode } from "react";

/* Saca una capa del árbol y la cuelga del `<body>`.
 *
 * POR QUÉ EXISTE, porque no es un capricho de arquitectura. `position: fixed`
 * NO se ancla al viewport si algún ancestro tiene un `transform`: el navegador
 * convierte a ese ancestro en el bloque contenedor y el `inset-0` se mide
 * contra él.
 *
 * En el paso 3 eso pasa sin que nadie lo pidiera. La utilidad `stagger`
 * (`src/styles.css`) anima cada `<section>` con `animation: rise … both`, y
 * `fill-mode: both` deja el `transform` del keyframe PEGADO cuando la animación
 * termina. Resultado medido: un panel declarado `fixed inset-0` abría de
 * 410 × 430 px dentro de la tarjeta, en vez de los 1080 × 810 de la pantalla.
 * Lo mismo le pasaba al modal de ajustar el logotipo, y nadie lo había notado
 * porque ese sí cabía.
 *
 * Quitar la animación habría arreglado el síntoma y roto el movimiento de toda
 * la pantalla. Colgar la capa del `body` la saca del ancestro transformado y
 * deja las dos cosas en pie.
 */
export function SobreLaPantalla({ children }: { children: ReactNode }) {
  /* En el render del servidor no hay `document`. La capa es interacción pura:
   * no aparece hasta que alguien la abre, así que no perderse el SSR no cuesta
   * nada. */
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}
