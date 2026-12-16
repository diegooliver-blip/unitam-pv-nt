import { reducido } from "@/lib/motion";
import type { AlarmaDelPedido, DestinoDeAlarmaUnica } from "./modelo";

/* IR AL LUGAR DE LA ALARMA (v45). La pantalla no decide a dónde ir: avisa.
 * La ruta (`routes/index.tsx`) escucha `IR_A_ALARMA`, abre la pantalla con los
 * caminos de siempre (`resolver`, barra «Resolviendo» con su regreso, el
 * carrito, el cierre) y luego `resaltarControl` espera al control exacto, lo
 * trae a la vista, lo ENFOCA y lo resalta un momento. Nada se queda moviendo:
 * una sola entrada de 240 ms (`styles-acabado.css`, `alarma-llega`). */

export const IR_A_ALARMA = "unitam:ir-a-alarma";

export function irAAlarma(alarma: AlarmaDelPedido): void {
  window.dispatchEvent(new CustomEvent<AlarmaDelPedido>(IR_A_ALARMA, { detail: alarma }));
}

/** Lo que dura el anillo sobre el control. */
export const DURACION_DEL_RESALTE_MS = 2400;
/** Lo más que se espera a que la pantalla pinte el control. */
const ESPERA_MAXIMA_MS = 8000;

const ENFOCABLE =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

const visible = (e: Element) => {
  const r = e.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

/** Si el control no está a la vista, el que ocupa su lugar en esa pantalla. */
const RELEVO_DEL_CONTROL: Readonly<Record<string, string>> = {
  "subpasos-del-estudio": "pestanas-del-estudio",
};

/** El control del destino: con prenda, el de ESA prenda si lo marca. */
export function buscarControl(d: DestinoDeAlarmaUnica): HTMLElement | null {
  if (!d.control) return null;
  const visibles = (control: string) =>
    Array.from(
      document.querySelectorAll<HTMLElement>(`[data-testid="${CSS.escape(control)}"]`),
    ).filter(visible);
  let todos = visibles(d.control);
  /* La tira de sub-pasos no se pinta dentro de «Tamaño y ajustes» (2026-12-02):
   * ahí la alarma llega a la fila visible que dice dónde tocar, en vez de
   * quedarse sin resaltar nada (2026-12-15). */
  const relevo = RELEVO_DEL_CONTROL[d.control];
  if (todos.length === 0 && relevo) todos = visibles(relevo);
  if (todos.length === 0) return null;
  if (d.partidaId) {
    const deLaPrenda = todos.find((e) => e.dataset["partida"] === d.partidaId);
    if (deLaPrenda) return deLaPrenda;
  }
  return todos[0]!;
}

let anterior: { el: HTMLElement; t: number } | null = null;
let busqueda = 0;

/** Espera el control, lo trae a la vista, lo enfoca y lo resalta. */
export function resaltarControl(d: DestinoDeAlarmaUnica): void {
  const mia = ++busqueda;
  const inicio = performance.now();
  const intentar = () => {
    if (mia !== busqueda) return;
    const el = buscarControl(d);
    if (!el) {
      if (performance.now() - inicio < ESPERA_MAXIMA_MS) window.setTimeout(intentar, 120);
      return;
    }
    if (anterior) {
      window.clearTimeout(anterior.t);
      anterior.el.removeAttribute("data-alarma-resaltada");
      anterior.el.removeAttribute("data-alarma-llego");
    }
    el.scrollIntoView({ block: "center", behavior: reducido() ? "auto" : "smooth" });
    /* El primero que SE VE (2026-12-16): un botón oculto no recibe el foco y
     * la alarma llegaba sin dejarlo en ningún lado. */
    const foco = el.matches(ENFOCABLE)
      ? el
      : (Array.from(el.querySelectorAll<HTMLElement>(ENFOCABLE)).find(visible) ?? null);
    if (foco) foco.focus({ preventScroll: true });
    else {
      if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
      el.focus({ preventScroll: true });
    }
    el.setAttribute("data-alarma-resaltada", "si");
    /* Para las pruebas y para depurar: el último lugar al que llevó una alarma. */
    el.setAttribute("data-alarma-llego", "si");
    const t = window.setTimeout(
      () => el.removeAttribute("data-alarma-resaltada"),
      DURACION_DEL_RESALTE_MS,
    );
    anterior = { el, t };
  };
  /* Un cuadro después: deja que la navegación pinte primero. */
  window.requestAnimationFrame(intentar);
}
