/* Fotos SIN FONDO del carrusel del catálogo (comentario 25, tanda 2 de sucursal,
 * 2026-12-21). Las genera `scripts/fotos-sin-fondo.ts` (IS-Net local) en
 * `public/prendas/sin-fondo/`, pero NINGUNA se usa sin la aprobación de Diego:
 * sólo cuentan los modelos de `fotos-sin-fondo-aprobadas.json`, que él llena
 * con la exportación de la galería `docs/revision-sin-fondo/index.html`.
 * Sin aprobar, el carrusel queda idéntico (foto original con `multiply`).
 * No toca `fotoDe` (`fotos.ts` es generado). */
import aprobadasJson from "@/../datos-reales/derivados/fotos-sin-fondo-aprobadas.json";

export type FotoSinFondo = { principal: string; mini: string };

export const FOTOS_SIN_FONDO_APROBADAS: ReadonlySet<string> = new Set(
  (aprobadasJson as { aprobadas: string[] }).aprobadas,
);

/** La versión sin fondo del modelo, sólo si Diego la aprobó; si no, `null`. */
export function fotoSinFondoDe(
  modelo: string | null | undefined,
  aprobadas: ReadonlySet<string> = FOTOS_SIN_FONDO_APROBADAS,
): FotoSinFondo | null {
  if (!modelo || !aprobadas.has(modelo)) return null;
  return {
    principal: `/prendas/sin-fondo/${modelo}-frente.webp`,
    mini: `/prendas/sin-fondo/${modelo}-mini.webp`,
  };
}
