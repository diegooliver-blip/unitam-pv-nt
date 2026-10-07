/* MODO DE CONEXIÓN DEL ERP · lo leen el cliente del navegador
 * (`bridge-cliente.ts`) y la CSP (`cabeceras-seguridad.ts`); vive aparte para
 * que la CSP no arrastre React ni las server fns.
 *
 *   · `servidor` — el navegador pide a las server fns (`src/server/erp/*.ts`);
 *     no conoce la URL del bridge y la CSP no la permite.
 *   · `directo`  — el navegador le habla al bridge (`VITE_ERP_BRIDGE_URL`).
 *     Respaldo durante la migración a la api v1.
 *   · `sin-erp`  — todo `null`, como antes del bridge.
 *
 * Regla: `VITE_ERP_MODO` manda si es uno de los tres; si no, `directo` cuando
 * hay `VITE_ERP_BRIDGE_URL` y `servidor` cuando no.
 */
export type ModoDeConexion = "servidor" | "directo" | "sin-erp";

export function modoDeConexion(env: {
  VITE_ERP_MODO?: string | undefined;
  VITE_ERP_BRIDGE_URL?: string | undefined;
}): ModoDeConexion {
  const m = (env.VITE_ERP_MODO ?? "").trim().toLowerCase();
  if (m === "servidor" || m === "directo" || m === "sin-erp") return m;
  return (env.VITE_ERP_BRIDGE_URL ?? "").trim() ? "directo" : "servidor";
}
