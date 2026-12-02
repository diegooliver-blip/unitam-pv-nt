/* DESCARGAR NUNCA SACA DE LA APLICACIÓN (v50, Diego 2026-12-02: «cuando le
 * doy a descargar la hoja de pedido me saca del catálogo y me regresa hasta
 * el inicio»).
 *
 * Un `<a href={blob} download>` en iPad Safari (y en algunos visores) abre el
 * PDF EN LA MISMA PESTAÑA: la app se va y al volver arranca desde cero. Toda
 * descarga pasa por aquí:
 *  · con `download` soportado: un ancla programática con `download` y
 *    `rel=noopener`, que no navega la pestaña actual;
 *  · en iOS (donde `download` no se respeta para blobs): PESTAÑA NUEVA. La
 *    ventana se abre de inmediato, dentro del toque, con `prepararDescarga()`
 *    (si se abriera después de un `await`, Safari la bloquea), y se le pone el
 *    archivo cuando está listo.
 * Jamás `location.href`. */

/** iPad/iPhone/iPod, incluido el iPad que se anuncia como Mac. */
export function esIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/** Lo que hay que llamar SÍNCRONO dentro del toque, antes de cualquier
 *  `await`. En iOS abre la pestaña nueva vacía; en lo demás no hace nada. */
export function prepararDescarga(): Window | null {
  if (!esIos()) return null;
  try {
    return window.open("", "_blank");
  } catch {
    return null;
  }
}

/** Descarga `blob` como `nombre` sin navegar la pestaña actual. `ventana` es
 *  la que devolvió `prepararDescarga()` (iOS). */
export function descargarArchivo(blob: Blob, nombre: string, ventana?: Window | null): void {
  const url = URL.createObjectURL(blob);
  /* El navegador necesita el objeto vivo un rato después del click. */
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  if (esIos()) {
    if (ventana && !ventana.closed) ventana.location.href = url;
    else window.open(url, "_blank");
    return;
  }
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** «Abrir»: siempre en una pestaña nueva. */
export function abrirEnPestanaNueva(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  window.open(url, "_blank", "noopener");
}
