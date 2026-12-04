/* COPIAR AL PORTAPAPELES, TAMBIÉN POR http:// (V8, 2026-12-03).
 *
 * `navigator.clipboard` sólo existe en contexto seguro (https o localhost). El
 * sitio del servidor de UNITAM se abre por `http://<IP>:<puerto>`: ahí el botón
 * «copiar» no hacía nada y no avisaba. Se intenta la API moderna y, si no está o
 * falla, el camino viejo (`execCommand`) con un área de texto fuera de la vista.
 * Devuelve si de verdad se copió, para que el botón lo diga. */
export async function copiarAlPortapapeles(texto: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    /* sin permiso o sin contexto seguro: se intenta el otro camino */
  }
  if (typeof document === "undefined") return false;
  const area = document.createElement("textarea");
  area.value = texto;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "0";
  area.style.left = "-9999px";
  area.style.opacity = "0";
  document.body.appendChild(area);
  const foco = document.activeElement as HTMLElement | null;
  try {
    area.select();
    area.setSelectionRange(0, texto.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
    foco?.focus?.();
  }
}
