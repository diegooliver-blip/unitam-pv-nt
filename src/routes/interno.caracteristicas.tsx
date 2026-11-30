import { createFileRoute } from "@tanstack/react-router";
import { PanelCaracteristicas } from "@/components/interno/PanelCaracteristicas";

/* /interno/caracteristicas · panel interno (v44 P7). Abierto en producción a
 * propósito —Roberto y Diseño lo usan en el iPad—, pero NO publica nada sin la
 * clave de `PANEL_INTERNO_CLAVE`, que se compara en el servidor en cada
 * escritura (`server/caracteristicas/panel.ts`). Sin índice en buscadores. */
export const Route = createFileRoute("/interno/caracteristicas")({
  head: () => ({
    meta: [
      { title: "UNITAM · Características de prenda" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PanelCaracteristicas,
});
