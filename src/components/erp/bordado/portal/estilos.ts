/* Lo del portal que NO es un componente: dos constantes de estilo y dos
 * funciones sobre el texto del SVG.
 *
 * Viven aparte por una razón práctica —una hoja que exporta componentes y
 * constantes a la vez rompe el refresco en caliente— y por una de fondo: el
 * damero y el piso de 44 px son ACUERDOS del portal, no detalles de una
 * tarjeta. Quien los cambie está cambiando la regla, y conviene que se note.
 */

import type { CSSProperties } from "react";

/** El damero de "esto es transparencia", igual que en `PasosDelAjuste.tsx`.
 *  Significa una sola cosa en todo el sistema y aquí no significa otra. */
export const DAMERO: CSSProperties = {
  backgroundColor: "var(--card)",
  backgroundImage:
    "linear-gradient(45deg, var(--border) 25%, transparent 25%), " +
    "linear-gradient(-45deg, var(--border) 25%, transparent 25%), " +
    "linear-gradient(45deg, transparent 75%, var(--border) 75%), " +
    "linear-gradient(-45deg, transparent 75%, var(--border) 75%)",
  backgroundSize: "16px 16px",
  backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
};

/** 44 px. El piso de todo lo que se toca en este portal, sin excepción: es un
 *  iPad de mostrador y quien lo usa tiene las manos ocupadas. */
export const BLANCO_DE_TOQUE = "min-h-11 min-w-11";

/** Apaga las capas que no son la resaltada, sin tocar la geometría. Se hace
 *  sobre el texto del SVG y no sobre el DOM a propósito: el SVG que se enseña
 *  es EL MISMO que se entrega, y así no hay forma de que la pantalla dibuje
 *  algo que el archivo no tenga. */
export function resaltar(svg: string, id: string | null): string {
  if (!id) return svg;
  return svg.replace(/<g id="(color-\d+)"/g, (todo, capa: string) =>
    capa === id ? todo : `${todo} opacity="0.12"`,
  );
}

export const aDataUrl = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
