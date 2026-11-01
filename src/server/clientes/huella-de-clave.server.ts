import { createHash } from "node:crypto";

/* LA HUELLA DE UNA CLAVE DE CLIENTE · sólo servidor.
 *
 * Muchas claves del ERP (`RM00101.CUSTNMBR`) SON el RFC del cliente, y el RFC no
 * vive en el repo. Por eso la copia de la prioridad (`prioridad.server.ts`) no
 * guarda claves sino su huella: SHA-256 de la clave tal cual (UTF-8), los primeros
 * 16 hex (64 bits; con ~12 mil claves la colisión es despreciable y el generador
 * la rechaza). La consulta recorta la clave y busca su huella.
 *
 * `scripts/generar-prioridad-clientes.mjs` calcula la misma huella; si cambia
 * aquí, cambia allá y se regenera la copia. */
export function huellaDeClave(clave: string): string {
  return createHash("sha256").update(clave, "utf8").digest("hex").slice(0, 16);
}
