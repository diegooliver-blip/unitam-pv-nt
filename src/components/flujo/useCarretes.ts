import { useCallback, useEffect, useRef } from "react";

/* LA TIRA DE FAMILIAS DEL CATÁLOGO (v41 · 7-H).
 *
 * Tres cosas que el CSS solo no sabe hacer:
 *  1. Marcar en qué borde queda contenido escondido (`data-izq` / `data-der`):
 *     el CSS pinta el desvanecido con una máscara, sin mover nada.
 *  2. Invitar a deslizar UNA vez por sesión: un desplazamiento suave a la
 *     derecha y de regreso. Con reduced motion no se hace. sessionStorage va en
 *     try/catch: en ventana privada o con almacenamiento bloqueado, la
 *     invitación simplemente vuelve a salir.
 *  3. Centrar el chip que se toca (`centrar`). */

const CLAVE_SESION = "unitam.carretes.invitacion";

const sinMovimiento = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

export function useCarretes() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const marcar = () => {
      const max = el.scrollWidth - el.clientWidth;
      el.toggleAttribute("data-izq", el.scrollLeft > 2);
      el.toggleAttribute("data-der", el.scrollLeft < max - 2);
    };
    marcar();
    el.addEventListener("scroll", marcar, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(marcar) : null;
    ro?.observe(el);

    /* La invitación: solo si de verdad hay algo escondido a la derecha. */
    let yaSalio = false;
    try {
      yaSalio = window.sessionStorage.getItem(CLAVE_SESION) === "1";
    } catch {
      yaSalio = false;
    }
    const timers: number[] = [];
    if (!yaSalio && !sinMovimiento() && el.scrollWidth > el.clientWidth + 8) {
      try {
        window.sessionStorage.setItem(CLAVE_SESION, "1");
      } catch {
        /* Sin almacenamiento: la invitación no se recuerda; nada más. */
      }
      timers.push(
        window.setTimeout(() => {
          /* El imán del scroll-snap regresaría el empujón a medias: se apaga
           * mientras dura la invitación. */
          el.style.scrollSnapType = "none";
          el.scrollTo({ left: 64, behavior: "smooth" });
          timers.push(
            window.setTimeout(() => {
              el.scrollTo({ left: 0, behavior: "smooth" });
              timers.push(window.setTimeout(() => (el.style.scrollSnapType = ""), 500));
            }, 650),
          );
        }, 700),
      );
    }

    return () => {
      el.removeEventListener("scroll", marcar);
      ro?.disconnect();
      timers.forEach((t) => window.clearTimeout(t));
      el.style.scrollSnapType = "";
    };
  }, []);

  const centrar = useCallback((chip: HTMLElement) => {
    chip.scrollIntoView({
      inline: "center",
      block: "nearest",
      behavior: sinMovimiento() ? "auto" : "smooth",
    });
  }, []);

  return { ref, centrar };
}
