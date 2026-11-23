/* Los bloques del PDF con la prenda y sus logotipos (`RenderDePrenda`).
 *
 * Los usan la cotización (`secciones.ts`, sección «Prendas») y la orden de
 * producción (`orden-de-produccion.ts`): el mismo render en los dos papeles.
 * Lo que no se pudo componer sale como nota PENDIENTE con su motivo. */
import type { Bloque } from "@/lib/pdf/secciones";
import type { EntradaDelPdf } from "@/lib/pdf/entrada";

/** Ancho impreso de cada vista, en mm. Dos caben lado a lado en carta. */
export const ANCHO_DEL_RENDER_MM = 62;

export function bloquesDelRender(e: EntradaDelPdf, partida: number): Bloque[] {
  const renders = (e.rendersDePrenda ?? []).filter((r) => r.partida === partida);
  const bloques: Bloque[] = [];
  for (const r of renders) {
    const tallas = r.tallas.join(", ");
    const listas = r.vistas.filter((v) => v.png);
    if (listas.length > 0) {
      bloques.push({
        tipo: "fila-de-imagenes",
        titulo: r.cuenta
          ? `Cómo queda bordada · ${r.cuenta} · tallas ${tallas}`
          : `Cómo queda con sus logotipos · tallas ${tallas}`,
        anchoMm: ANCHO_DEL_RENDER_MM,
        imagenes: listas.map((v) => ({
          dataUrl: v.png ?? "",
          pie: v.motivo ? `${v.vista} · ${v.motivo}` : v.vista,
        })),
      });
    }
    for (const v of r.vistas) {
      if (v.png) continue;
      bloques.push({
        tipo: "nota",
        texto: `${v.vista} (tallas ${tallas}): no se pudo componer. ${v.motivo ?? ""}`.trim(),
        marca: "PENDIENTE",
      });
    }
  }
  return bloques;
}
