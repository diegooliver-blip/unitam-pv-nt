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
 *  3. Centrar el chip que se toca (`centrar`).
 *  4. ARRASTRAR CON EL MOUSE (Diego, 2026-11-23: «las categorías no caben y no
 *     se alcanzan a leer»). El dedo ya desliza nativo (`touch-action: pan-x`);
 *     el mouse arrastra por pointer events. Pasado un umbral de 6 px es un
 *     arrastre y el clic que sigue se traga, para que soltar sobre un chip no
 *     lo elija. La rueda vertical también desplaza la tira. */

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
    /* Los chips llegan después del montaje: crece el contenido, no la tira, y
     * la flecha de «más» no salía hasta que alguien deslizaba (2026-12-15). */
    const mo = typeof MutationObserver !== "undefined" ? new MutationObserver(marcar) : null;
    mo?.observe(el, { childList: true, subtree: true });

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

    /* El arrastre con mouse. El dedo y la pluma se quedan con el scroll nativo. */
    const UMBRAL = 6;
    let inicioX = 0;
    let inicioScroll = 0;
    let puntero: number | null = null;
    let arrastrando = false;
    let tragarClic = false;
    const alBajar = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      if (el.scrollWidth <= el.clientWidth) return;
      puntero = e.pointerId;
      inicioX = e.clientX;
      inicioScroll = el.scrollLeft;
      arrastrando = false;
      tragarClic = false;
    };
    const alMover = (e: PointerEvent) => {
      if (puntero !== e.pointerId) return;
      const dx = e.clientX - inicioX;
      if (!arrastrando) {
        if (Math.abs(dx) < UMBRAL) return;
        arrastrando = true;
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          /* Sin captura el arrastre sigue mientras el mouse no salga. */
        }
        el.style.scrollSnapType = "none";
        el.setAttribute("data-arrastrando", "");
      }
      el.scrollLeft = inicioScroll - dx;
    };
    const alSoltar = (e: PointerEvent) => {
      if (puntero !== e.pointerId) return;
      puntero = null;
      if (!arrastrando) return;
      arrastrando = false;
      tragarClic = true;
      el.removeAttribute("data-arrastrando");
      /* Al volver el imán, el navegador asienta la tira en el chip más cercano. */
      el.style.scrollSnapType = "";
      /* Si el clic no llega (soltó fuera de un chip), no se traga el siguiente. */
      window.setTimeout(() => (tragarClic = false), 0);
    };
    const alClic = (e: MouseEvent) => {
      if (!tragarClic) return;
      tragarClic = false;
      e.preventDefault();
      e.stopPropagation();
    };
    /* Rueda vertical → horizontal, solo si la tira de verdad se desborda y el
     * gesto no es ya horizontal (trackpad). */
    const alRueda = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0) return;
      const antes = el.scrollLeft;
      if ((e.deltaY < 0 && antes <= 0) || (e.deltaY > 0 && antes >= max)) return;
      e.preventDefault();
      el.scrollLeft = antes + e.deltaY;
    };
    el.addEventListener("pointerdown", alBajar);
    el.addEventListener("pointermove", alMover);
    el.addEventListener("pointerup", alSoltar);
    el.addEventListener("pointercancel", alSoltar);
    el.addEventListener("click", alClic, true);
    el.addEventListener("wheel", alRueda, { passive: false });

    return () => {
      el.removeEventListener("pointerdown", alBajar);
      el.removeEventListener("pointermove", alMover);
      el.removeEventListener("pointerup", alSoltar);
      el.removeEventListener("pointercancel", alSoltar);
      el.removeEventListener("click", alClic, true);
      el.removeEventListener("wheel", alRueda);
      el.removeEventListener("scroll", marcar);
      ro?.disconnect();
      mo?.disconnect();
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
