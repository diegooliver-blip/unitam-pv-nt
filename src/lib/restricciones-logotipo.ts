/* RESTRICCIONES DEL LOGOTIPO · leídas de la base viva (sys.sql_modules, 2026-10-05).
 * Matriz y fuentes: conocimiento/negocio/restricciones-logotipos.md.
 * Puro: sin React, sin red. */
import type { LogotipoDelCliente } from "@/lib/erp/contrato-bridge";

/** spu_pvCatLogotipos_Grd sólo excluye `status = 'C'` (cancelado). Un logotipo
 *  solicitado (`S`, 104 213 en la base) sale igual que uno autorizado (`A`):
 *  el grid del NT NO impide usar un logo sin autorizar. */
export const ESTATUS_QUE_EXCLUYE_EL_GRID = ["C"] as const;

/** Orden para ofrecer los logos del cliente: con imagen primero, luego por clave. */
export function ordenarLogosDelCliente(l: readonly LogotipoDelCliente[]): LogotipoDelCliente[] {
  return [...l].sort(
    (a, b) => Number(b.conImagen) - Number(a.conImagen) || a.clave.localeCompare(b.clave),
  );
}

/** Lo que la colaboradora ve junto al logo existente, en una línea. `null` = nada que decir. */
export function avisoDeLogoExistente(l: LogotipoDelCliente): string | null {
  if (!l.conImagen) return "Sin imagen en el servidor";
  if (l.idTamano === 0) return "Tamaño fuera de catálogo";
  return null;
}

/** El `IdTamano` que el grid reporta sale de pvcatborimp sólo si la clave está
 *  activa, no es LG020A (gorra 3D) y no es Extra Grande (IdTamano 1)
 *  (spu_pvCatLogotipos_Grd, columna IdTamano). Fuera de eso, 0. */
export function idTamanoSegunGrid(claveTamano: string, idTamano: number | null): number {
  if (!idTamano || idTamano === 1) return 0;
  if (claveTamano.trim().toUpperCase() === "LG020A") return 0;
  return idTamano;
}

/** Ancho disponible para TEXTO en una posición y talla, en cm
 *  (Usp_ObtieneCaracteresTextosPrendas): Ancho; si no hay, Diametro; si
 *  tampoco, 13 cm. */
export function anchoParaTextoCm(m: { ancho: number | null; diametro: number | null }): number {
  if (m.ancho == null && m.diametro == null) return 13;
  return m.ancho ?? (m.diametro as number);
}

/** ¿Cabe el texto? El SP vivo NO cuenta caracteres (esa versión está
 *  comentada): compara `(tamanio + espaciosImaginario) / 10` contra el ancho.
 *  `tamanioMm` = largo del texto renderizado en mm. */
export function textoCabe(
  tamanioMm: number,
  espaciosImaginarios: number,
  medida: { ancho: number | null; diametro: number | null },
): boolean {
  return (tamanioMm + espaciosImaginarios) / 10 <= anchoParaTextoCm(medida);
}

/** Letras cursivas/especiales/script: sólo Mayúscula Inicial por palabra
 *  (Usp_ObtieneCaracteresTextosPrendas, `cve_letra in (...)` con status 'S'). */
export const LETRAS_SOLO_INICIAL_MAYUSCULA = new Set([
  "02",
  "03",
  "15",
  "16",
  "18",
  "19",
  "26",
  "34",
  "35",
]);

export function aInicialMayuscula(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/(^|\s)(\S)/g, (_, s: string, c: string) => s + c.toUpperCase());
}
