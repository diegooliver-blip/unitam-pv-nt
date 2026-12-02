/* UN DEPLOY A MEDIA SESIÓN NO DEJA LA PANTALLA ROTA (bitácora 27-oct).
 *
 * Tras un deploy, los chunks de la versión vieja ya no existen: el siguiente
 * `import()` de la pestaña abierta da 404 y la pantalla queda en «La pantalla
 * no cargó». Aquí se recarga UNA vez para traer la versión nueva. El pedido no
 * se pierde: a medio capturar lo guarda el borrador (`borrador.ts`) y, ya
 * levantado, `pedido-levantado.ts`.
 *
 * UNA sola vez: si en menos de un minuto vuelve a fallar tras recargar, el
 * problema no es un chunk viejo y otra recarga sería un bucle. Entonces no se
 * recarga y se deja el error a la vista (consola y pantalla de error), sin
 * culpar a quien atiende. */

const MARCA = "unitam:recarga-por-chunk";
export const VENTANA_SIN_SEGUNDA_RECARGA_MS = 60_000;

/** ¿Es la falla de un import dinámico (chunk que ya no existe)? Los textos
 *  son los de Chrome, Firefox y Safari. */
export function esFallaDeChunk(motivo: unknown): boolean {
  const texto =
    motivo instanceof Error
      ? `${motivo.name} ${motivo.message}`
      : typeof motivo === "string"
        ? motivo
        : "";
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|ChunkLoadError/i.test(
    texto,
  );
}

/** Recargar sólo si no se recargó por lo mismo hace menos de un minuto. */
export function debeRecargar(ultimaRecarga: number | null, ahora: number): boolean {
  return ultimaRecarga === null || ahora - ultimaRecarga > VENTANA_SIN_SEGUNDA_RECARGA_MS;
}

function leerMarca(): number | null {
  try {
    const t = sessionStorage.getItem(MARCA);
    const n = t ? Number(t) : NaN;
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/** Intenta la recarga. Devuelve true si recargó. */
function recargarUnaVez(motivo: unknown): boolean {
  const ahora = Date.now();
  if (!debeRecargar(leerMarca(), ahora)) {
    console.error(
      "[recarga-por-chunk] la versión nueva tampoco cargó tras recargar; no se recarga otra vez.",
      motivo,
    );
    return false;
  }
  try {
    sessionStorage.setItem(MARCA, String(ahora));
  } catch {
    /* Sin sessionStorage no hay cómo saber si ya se recargó: no se arriesga
     * un bucle. El error queda a la vista. */
    console.error("[recarga-por-chunk] sin sessionStorage; no se recarga.", motivo);
    return false;
  }
  console.warn("[recarga-por-chunk] chunk de una versión anterior; se recarga una vez.", motivo);
  void recargarConBorradorGuardado();
  return true;
}

/* v50 (Diego, 2026-12-02: «le doy en cargar y me regresa a la primera
 * pantalla»). El borrador se guarda 400 ms después del último cambio y sus
 * imágenes van a IndexedDB (asíncrono): recargar en ese hueco perdía lo
 * último o dejaba el logotipo a medio escribir. Antes de recargar se vacía lo
 * pendiente y se esperan las imágenes, con tope para no colgar la pantalla. */
type Vaciado = () => Promise<void>;
let vaciado: Vaciado | null = null;
const TOPE_DEL_VACIADO_MS = 3_000;

/** El proveedor del pedido registra cómo vaciar su borrador pendiente. */
export function registrarVaciadoDelBorrador(f: Vaciado): () => void {
  vaciado = f;
  return () => {
    if (vaciado === f) vaciado = null;
  };
}

/** ¿Es una recarga de la plataforma misma (versión nueva tras un deploy)?
 *  La caja del navegador «¿Volver a cargar el sitio? Es posible que los cambios
 *  no se guarden» (beforeunload del estudio, Paso3Bordado) NO debe salir en ese
 *  caso: el borrador ya quedó guardado y la recarga regresa al mismo paso
 *  (Diego, 2026-12-03: «me vuelve a decir lo de deseas volver a cargar el
 *  sitio» al subir un logotipo). */
let recargandoAProposito = false;
export function esRecargaDeLaPlataforma(): boolean {
  return recargandoAProposito;
}

/** Guarda el borrador pendiente (y sus imágenes) y recarga. */
export async function recargarConBorradorGuardado(): Promise<void> {
  recargandoAProposito = true;
  try {
    if (vaciado)
      await Promise.race([vaciado(), new Promise((r) => setTimeout(r, TOPE_DEL_VACIADO_MS))]);
  } catch {
    /* recargar de todos modos: lo síncrono del borrador ya quedó escrito */
  }
  window.location.reload();
}

let instalado = false;

/** Una vez por pestaña, desde el componente raíz. */
export function instalarRecargaPorChunk(): void {
  if (instalado || typeof window === "undefined") return;
  instalado = true;
  /* Vite lo emite cuando falla la precarga de un chunk; preventDefault evita
   * que además se lance el error si sí se recarga. */
  window.addEventListener("vite:preloadError", (e) => {
    const ev = e as Event & { payload?: unknown };
    if (recargarUnaVez(ev.payload)) ev.preventDefault();
  });
  window.addEventListener("unhandledrejection", (e) => {
    if (esFallaDeChunk(e.reason) && recargarUnaVez(e.reason)) e.preventDefault();
  });
}

/** Para la pantalla de error del router: si lo que la rompió fue un chunk
 *  viejo, recarga (una vez) en lugar de quedarse rota. */
export function recargarSiEsChunk(error: unknown): boolean {
  return esFallaDeChunk(error) && recargarUnaVez(error);
}
