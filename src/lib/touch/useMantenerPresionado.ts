import { useEffect, useRef } from "react";

/* MANTENER PRESIONADO = CLIC DERECHO, EN CUALQUIER PANTALLA TÁCTIL (2026-12-16).
 *
 * Por qué existe: cada navegador manda el `contextmenu` del dedo en un momento
 * distinto. iOS no lo manda; Android lo manda mientras el dedo sigue abajo;
 * Chrome en Windows táctil lo manda AL LEVANTAR el dedo, y dirigido a lo que
 * haya debajo en ese instante. Con un temporizador propio que abría el menú a
 * media presión, en Windows el `contextmenu` llegaba después, caía sobre el
 * velo del menú recién abierto y lo cerraba: el menú parpadeaba y se iba.
 *
 * Este gesto es el único dueño de la presión larga con dedo o lápiz:
 *  - a los `ms` (450) sin moverse más de `tolerancia` px (12) llama `alMantener`;
 *  - mientras se mantiene, un anillo se llena alrededor del dedo
 *    (`.presion-anillo`, estudio-de-bordado.css);
 *  - `esEco()` dice si un `contextmenu` o un clic que llega es el eco de esa
 *    misma presión (dedo aún abajo o recién levantado): quien lo recibe lo
 *    descarta, así ni se abre dos veces ni se cierra solo;
 *  - `consumirClick()` dice si el clic que sigue pertenece a la presión.
 * El ratón no pasa por aquí: su clic derecho sigue siendo el `contextmenu`. */

/** Lo que tarda el eco del navegador en llegar después de levantar el dedo. */
const ECO_MS = 700;
/** El anillo no aparece en un toque corto. */
const ANILLO_ESPERA_MS = 120;

type Puntero = { pointerType: string; pointerId: number; clientX: number; clientY: number };

type Presion = {
  pid: number;
  x: number;
  y: number;
  t: number;
  tolerancia: number;
  cumplida: boolean;
};

export function useMantenerPresionado(o: { ms?: number; tolerancia?: number } = {}) {
  const ms = o.ms ?? 450;
  const toleranciaBase = o.tolerancia ?? 12;
  const presion = useRef<Presion | null>(null);
  const anillo = useRef<HTMLElement | null>(null);
  /** Una presión cumplida cuyo dedo sigue abajo. */
  const dedoAbajo = useRef(false);
  const soltadoEn = useRef(0);
  const clickPendiente = useRef(false);
  const alLevantar = useRef<(() => void) | null>(null);

  const quitarAnillo = () => {
    anillo.current?.remove();
    anillo.current = null;
  };
  const ponerAnillo = (x: number, y: number) => {
    quitarAnillo();
    if (typeof document === "undefined") return;
    const el = document.createElement("span");
    el.className = "presion-anillo";
    el.setAttribute("aria-hidden", "true");
    el.dataset["testid"] = "presion-anillo";
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.setProperty("--presion-espera", `${ANILLO_ESPERA_MS}ms`);
    el.style.setProperty("--presion-ms", `${Math.max(0, ms - ANILLO_ESPERA_MS)}ms`);
    el.innerHTML =
      '<svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="36" pathLength="100" /></svg>';
    document.body.appendChild(el);
    anillo.current = el;
  };
  const dejarDeOir = () => {
    alLevantar.current?.();
    alLevantar.current = null;
  };

  /** Olvida la presión en curso (se movió, se soltó antes, llegó otro dedo). */
  const cancelar = () => {
    const p = presion.current;
    if (p && !p.cumplida) {
      window.clearTimeout(p.t);
      presion.current = null;
    }
    quitarAnillo();
  };

  const alBajar = (
    ev: Puntero & { isPrimary?: boolean },
    alMantener: (x: number, y: number) => void,
    opciones: { tolerancia?: number } = {},
  ) => {
    if (ev.pointerType === "mouse") return;
    cancelar();
    dejarDeOir();
    dedoAbajo.current = false;
    clickPendiente.current = false;
    const x = ev.clientX;
    const y = ev.clientY;
    const yo: Presion = {
      pid: ev.pointerId,
      x,
      y,
      t: 0,
      tolerancia: opciones.tolerancia ?? toleranciaBase,
      cumplida: false,
    };
    yo.t = window.setTimeout(() => {
      if (presion.current !== yo) return;
      yo.cumplida = true;
      quitarAnillo();
      dedoAbajo.current = true;
      clickPendiente.current = true;
      /* El dedo puede levantarse sobre otra cosa (el velo del menú): se oye en
       * la ventana, no en el elemento que se apretó. */
      const levantar = (e: PointerEvent) => {
        if (e.pointerId !== yo.pid) return;
        dedoAbajo.current = false;
        soltadoEn.current = Date.now();
        if (presion.current === yo) presion.current = null;
        dejarDeOir();
        /* Si no llega ningún clic, el siguiente toque no se descarta. */
        window.setTimeout(() => {
          clickPendiente.current = false;
        }, ECO_MS);
      };
      window.addEventListener("pointerup", levantar, true);
      window.addEventListener("pointercancel", levantar, true);
      alLevantar.current = () => {
        window.removeEventListener("pointerup", levantar, true);
        window.removeEventListener("pointercancel", levantar, true);
      };
      alMantener(x, y);
    }, ms);
    presion.current = yo;
    ponerAnillo(x, y);
  };

  const alMover = (ev: Puntero) => {
    const p = presion.current;
    if (!p || p.cumplida || p.pid !== ev.pointerId) return;
    if (Math.hypot(ev.clientX - p.x, ev.clientY - p.y) >= p.tolerancia) cancelar();
  };

  /** ¿El `contextmenu` o el clic que llega es de la presión que ya se atendió? */
  const esEco = () => dedoAbajo.current || Date.now() - soltadoEn.current < ECO_MS;

  /** ¿El clic que llega cerró una presión larga? (entonces no es un toque). */
  const consumirClick = () => {
    const r = clickPendiente.current;
    clickPendiente.current = false;
    return r;
  };

  useEffect(
    () => () => {
      if (presion.current) window.clearTimeout(presion.current.t);
      presion.current = null;
      quitarAnillo();
      dejarDeOir();
    },
    [],
  );

  return { alBajar, alMover, alSoltar: cancelar, cancelar, esEco, consumirClick };
}
