/* UNA SOLA REPRESENTACIÓN DE LA MEDIDA DEL LOGOTIPO (C45/C46, sucursal
 * 2026-12-21: «Ancho × Largo siempre, y la medida que escribes se respeta»).
 *
 * - La medida vive en centímetros con UN decimal (décimas): es lo que la persona
 *   escribe, lo que se guarda y lo que viaja al NT (`pedido-pv/logotipos.ts`).
 * - Siempre se lee ANCHO primero y LARGO después, en pantalla, resumen, PDF,
 *   solicitudes y paquete de Diseño. «Largo» es el rótulo; hacia el ERP sigue
 *   viajando en su campo `alto` (no se renombran datos ni columnas del NT).
 * - Las posiciones circulares se leen con «Diámetro».
 *
 * Funciones puras; ningún texto de medida se arma fuera de este módulo. */

export type MedidaCm = { ancho: number; largo: number };

/** A décimas de cm (lo que se escribe, se guarda y se manda). */
export function redondearMedida(v: number): number {
  if (!Number.isFinite(v)) return v;
  return Math.round(v * 10 + 1e-9) / 10;
}

/** «10.5» — siempre un decimal. */
export const cmEnTexto = (v: number): string => redondearMedida(v).toFixed(1);

/** «10.5 × 4.0 cm» — siempre ancho primero, siempre un decimal. */
export function medidaEnTexto(m: MedidaCm): string {
  return `${cmEnTexto(m.ancho)} × ${cmEnTexto(m.largo)} cm`;
}

/** «Ancho 10.5 cm · Largo 4.0 cm». */
export function medidaConRotulos(m: MedidaCm): string {
  return `Ancho ${cmEnTexto(m.ancho)} cm · Largo ${cmEnTexto(m.largo)} cm`;
}

/** «13.0 cm de diámetro» (posiciones circulares). */
export function diametroEnTexto(d: number): string {
  return `${cmEnTexto(d)} cm de diámetro`;
}

/** Del objeto de datos (`anchoCm`/`altoCm`, campo `alto` del ERP) a la medida
 *  que se lee. */
export const deAnchoAlto = (m: { anchoCm: number; altoCm: number }): MedidaCm => ({
  ancho: m.anchoCm,
  largo: m.altoCm,
});

/** C46: la medida la escribió la persona (marca `arte.medidaEscrita`). Con
 *  ella, ningún ajuste automático la baja: se marca fuera de límite. */
export function esMedidaEscrita(
  arte: { medidaEscrita?: boolean; anchoCm?: number | null; altoCm?: number | null } | null | undefined,
): boolean {
  return !!arte?.medidaEscrita && (arte.anchoCm ?? 0) > 0 && (arte.altoCm ?? 0) > 0;
}

/** El aviso visible (estudio y cierre) de una medida escrita que no cabe. */
export function avisoDeMedidaEscritaFuera(m: MedidaCm, maximo: MedidaCm | null): string {
  return maximo
    ? `La medida escrita (${medidaEnTexto(m)}) rebasa la máxima de esta posición (${medidaEnTexto(maximo)}). No se cambió: ajústala, cambia de posición o déjala para revisarla.`
    : `La medida escrita (${medidaEnTexto(m)}) rebasa la máxima de esta posición. No se cambió: ajústala, cambia de posición o déjala para revisarla.`;
}

/** Rótulos de los campos, en el orden en que se piden. */
export const ROTULO_ANCHO = "Ancho (cm)";
export const ROTULO_LARGO = "Largo (cm)";
