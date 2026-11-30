/* LAS ACCIONES DE UN LOGOTIPO APLICADO (MEJORAS-2026-10-14 §2): Editar ·
 * Reemplazar archivo · Cambiar posición · Cambiar tamaño · Eliminar. Las cinco
 * reusan lo que ya hay en el estudio (`Editor.tsx`, `Logo.tsx`); aquí sólo vive
 * lo que se le pregunta a quien atiende antes de quitar uno: QUÉ logotipo y en
 * QUÉ prenda y posición. Apagar una posición desde la rejilla sigue sin
 * confirmarse (v39, con «Deshacer»); quitar desde la lista de logotipos sí. */

import type { Eleccion } from "@/lib/calculo";

/** Cómo se nombra un logotipo ante quien atiende: la descripción del alta
 *  (prellenada con el cliente), la clave del catálogo o «del cliente». */
export function nombreDelLogotipo(
  e: Pick<Eleccion, "arteDelCliente" | "logo"> & { descripcion?: string },
): string {
  const d = e.descripcion?.trim();
  if (d) return d;
  if (e.arteDelCliente) return "del cliente";
  return e.logo || "sin nombre";
}

/** «¿Quitar el logo IMSS GOBIERNO del pecho izquierdo de la prenda POLO … · talla M?» */
export function textoParaQuitarLogotipo(args: {
  logo: string;
  posiciones: readonly string[];
  prenda: string;
  talla?: string;
  generado?: boolean;
}): string {
  const donde = args.posiciones.map((x) => x.toLowerCase()).join(", ");
  const prenda = args.prenda.trim() || "esta prenda";
  const talla = args.talla?.trim() ? ` · talla ${args.talla.trim()}` : "";
  const aviso = args.generado ? " Ya se generó: habrá que generar y firmar otra vez." : "";
  return `¿Quitar el logotipo ${args.logo} de ${donde} de la prenda ${prenda}${talla}?${aviso}`;
}
