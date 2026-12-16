import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { destinoEn, type DestinoMedido } from "@/lib/arrastre-destino";

/* EL GESTO DE ARRASTRAR UN LOGOTIPO · una sola implementación (v44).
 *
 * Lo usan la tira de logotipos (`LogotiposParaAsignar`) y el logotipo ya
 * puesto sobre la prenda (`Editor`). Sólo MUEVE: entrega en qué zona quedó el
 * dedo al soltar; la posición la decide `posicionPrincipal` del lado de quien
 * lo usa. Cero lógica de posición aquí.
 *
 * FLUIDEZ (Diego, 2026-11-09: «que fluya mucho más suave», en la tablet):
 *  - Pointer Events con captura del puntero: dedo, ratón y lápiz igual. Nada
 *    del drag and drop nativo de HTML5.
 *  - Las medidas del DOM (puntos, filas, bordados) se leen UNA vez, al empezar
 *    el arrastre (y otra si la página se desplaza); en cada movimiento sólo
 *    hay geometría pura (`destinoEn`).
 *  - El fantasma se mueve con la propiedad `translate` en un
 *    `requestAnimationFrame`, sin re-render: React sólo se entera cuando
 *    cambia la ZONA bajo el dedo (para el nombre y la escala del fantasma).
 *  - La zona se ilumina con `data-soltar-sobre` puesto directo en sus
 *    elementos (medidos al empezar), sin buscar en el documento.
 *  - La página no se desplaza: el elemento que se agarra lleva
 *    `touch-action: none` (styles-bordado.css). */

/** Distancia (px) antes de que apretar se vuelva arrastre y no toque. */
export const UMBRAL_DE_ARRASTRE = 8;
/** Con el DEDO el umbral es mayor (pantalla táctil, 2026-12-16): un dedo quieto
 *  tiembla más que un ratón, y con 8 px mantener presionado un logotipo puesto
 *  se volvía arrastre antes de que abriera su menú. */
export const UMBRAL_DE_ARRASTRE_DEDO = 12;

type Medidos = { destinos: DestinoMedido[]; elementos: Map<string, HTMLElement[]> };

/** Todos los destinos de la pantalla (`data-soltar-parte`), medidos una vez. */
function medirDestinos(
  excluir?: (parte: string) => boolean,
  noDisponible?: (parte: string) => boolean,
): Medidos {
  const destinos: DestinoMedido[] = [];
  const elementos = new Map<string, HTMLElement[]>();
  document.querySelectorAll<HTMLElement>("[data-soltar-parte]").forEach((n) => {
    if (n.closest(".logos-mini")) return;
    /* R1: sobre la prenda decide el PUNTO de la zona más cercano; el bordado ya
     * puesto no compite (su zona ya tiene su punto, ocupado, debajo). */
    if (n.classList.contains("prenda-marca")) return;
    const parte = n.dataset["soltarParte"];
    if (!parte || excluir?.(parte)) return;
    const r = n.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return;
    destinos.push({
      parte,
      nombre: n.dataset["posicion"] ?? parte.split("#")[0]!,
      tipo: n.hasAttribute("data-punto-parte") ? "punto" : "caja",
      cx: r.left + r.width / 2,
      cy: r.top + r.height / 2,
      izq: r.left,
      arr: r.top,
      der: r.right,
      aba: r.bottom,
      disponible: !n.hasAttribute("data-soltar-no-disponible") && !noDisponible?.(parte),
    });
    elementos.set(parte, [...(elementos.get(parte) ?? []), n]);
  });
  return { destinos, elementos };
}

type Gesto<Id> = {
  id: Id;
  pid: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  arrastra: boolean;
  medidos: Medidos | null;
  sobre: DestinoMedido | null;
  raf: number;
};

export function useArrastreDelLogo<Id>(o: {
  /** Zonas que no cuentan para este logotipo (la suya, al mover uno puesto). */
  excluir?: (id: Id) => (parte: string) => boolean;
  /** Zonas que se ven pero no reciben a ESTE elemento (un texto fuera del
   *  pecho, R5): se iluminan «no disponible» y soltar ahí lo regresa. */
  noDisponible?: (id: Id) => (parte: string) => boolean;
  /** Empezó el arrastre (pasó el umbral). */
  alTomar?: (id: Id) => void;
  /** Se soltó: la zona bajo el dedo (o `null`) y dónde. */
  alSoltar: (
    id: Id,
    destino: DestinoMedido | null,
    x: number,
    y: number,
    origen: HTMLElement,
  ) => void;
}) {
  const opciones = useRef(o);
  opciones.current = o;
  const gesto = useRef<Gesto<Id> | null>(null);
  const recienArrastro = useRef(false);
  /** Lo único que React ve: qué logotipo va con el dedo y sobre qué zona. */
  const [activo, setActivo] = useState<{ id: Id; sobre: DestinoMedido | null } | null>(null);
  const fantasma = useRef<HTMLElement | null>(null);

  const pintar = () => {
    const g = gesto.current;
    if (!g) return;
    g.raf = 0;
    if (fantasma.current) fantasma.current.style.translate = `${g.x}px ${g.y}px`;
  };
  /** El fantasma se monta ya en su lugar (callback ref). */
  const refFantasma = useCallback((el: HTMLElement | null) => {
    fantasma.current = el;
    const g = gesto.current;
    if (el && g) el.style.translate = `${g.x}px ${g.y}px`;
  }, []);

  const iluminar = (g: Gesto<Id>, antes: DestinoMedido | null, ahora: DestinoMedido | null) => {
    if (antes)
      for (const n of g.medidos?.elementos.get(antes.parte) ?? [])
        n.removeAttribute("data-soltar-sobre");
    if (ahora)
      for (const n of g.medidos?.elementos.get(ahora.parte) ?? [])
        n.setAttribute("data-soltar-sobre", ahora.disponible ? "si" : "no-disponible");
  };
  const terminar = () => {
    const g = gesto.current;
    gesto.current = null;
    if (!g) return null;
    if (g.raf) cancelAnimationFrame(g.raf);
    iluminar(g, g.sobre, null);
    if (g.arrastra) setActivo(null);
    return g;
  };

  /* Si la página se desplaza a media arrastrada, se vuelve a medir.
   * TAMBIÉN SI LA CÁMARA SE MUEVE (30-nov, «ya no me deja poner logotipos»):
   * colocar un logotipo acerca la prenda 1.6 s y tomar otro la regresa a la
   * prenda completa. Las medidas del primer cuadro eran las de la prenda
   * ACERCADA: el punto del pecho derecho se veía en su sitio, pero el imán
   * seguía donde estaba el cuello en el acercamiento y soltar ahí abría el
   * menú de otra zona. Se mide otra vez ya pintado el cambio (este efecto
   * corre después del render que dispara `alTomar`) y al terminar cada
   * transición de la lente. */
  useEffect(() => {
    if (!activo) return;
    const remedir = () => {
      const g = gesto.current;
      if (!g?.arrastra) return;
      iluminar(g, g.sobre, null);
      g.medidos = medirDestinos(
        opciones.current.excluir?.(g.id),
        opciones.current.noDisponible?.(g.id),
      );
      g.sobre = null;
      const d = destinoEn(g.x, g.y, g.medidos.destinos, null);
      if (d) {
        iluminar(g, null, d);
        g.sobre = d;
        setActivo({ id: g.id, sobre: d });
      }
    };
    remedir();
    const alTransicionar = (ev: TransitionEvent) => {
      const t = ev.target as Element | null;
      if (ev.propertyName === "transform" && t?.matches?.(".prenda-lente, .estudio-camara__vista"))
        remedir();
    };
    window.addEventListener("scroll", remedir, true);
    window.addEventListener("transitionend", alTransicionar, true);
    return () => {
      window.removeEventListener("scroll", remedir, true);
      window.removeEventListener("transitionend", alTransicionar, true);
    };
  }, [activo !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ESCAPE CANCELA EL GESTO (v73, caso 8): antes se ignoraba y al soltar el
   * logotipo caía donde estuviera el dedo. Cancelar limpia luz y fantasma; el
   * `pointerup` que sigue ya no encuentra gesto y no pone nada. El clic que
   * cierra el gesto tampoco cuenta como toque. */
  useEffect(() => {
    if (!activo) return;
    const alTeclear = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape" || !gesto.current?.arrastra) return;
      ev.preventDefault();
      terminar();
      recienArrastro.current = true;
    };
    window.addEventListener("keydown", alTeclear, true);
    return () => window.removeEventListener("keydown", alTeclear, true);
  }, [activo !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Sin fugas: desmontar a media arrastrada limpia la luz y el cuadro. */
  useEffect(() => () => void terminar(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const manejadores = (id: Id) => ({
    onDragStart: (ev: { preventDefault: () => void }) => ev.preventDefault(),
    onPointerDown: (ev: PointerEvent<HTMLElement>) => {
      if (ev.button !== 0) return;
      /* Un segundo dedo o la palma a media arrastrada no pisan el gesto vivo:
       * si lo pisaran, el fantasma y la zona iluminada se quedaban pegados. */
      const vivo = gesto.current;
      if (vivo?.arrastra && vivo.pid !== ev.pointerId) return;
      recienArrastro.current = false;
      gesto.current = {
        id,
        pid: ev.pointerId,
        x0: ev.clientX,
        y0: ev.clientY,
        x: ev.clientX,
        y: ev.clientY,
        arrastra: false,
        medidos: null,
        sobre: null,
        raf: 0,
      };
      /* CAPTURA DESDE QUE SE APRIETA (v44, 1920×1080 con ratón). El dedo ya
       * viene capturado por el navegador; el ratón no: si el primer movimiento
       * salía del botón antes de pasar el umbral (un jalón rápido desde la
       * tira), los `pointermove` iban a otro elemento, el gesto nunca empezaba
       * y soltar sobre el punto no asignaba nada. */
      try {
        ev.currentTarget.setPointerCapture(ev.pointerId);
      } catch {
        /* Puntero ya liberado: el gesto sigue sin captura. */
      }
    },
    onPointerMove: (ev: PointerEvent<HTMLElement>) => {
      const g = gesto.current;
      if (!g || g.pid !== ev.pointerId) return;
      g.x = ev.clientX;
      g.y = ev.clientY;
      if (!g.arrastra) {
        const umbral = ev.pointerType === "mouse" ? UMBRAL_DE_ARRASTRE : UMBRAL_DE_ARRASTRE_DEDO;
        if (Math.hypot(g.x - g.x0, g.y - g.y0) < umbral) return;
        g.arrastra = true;
        ev.currentTarget.setPointerCapture(ev.pointerId);
        g.medidos = medirDestinos(
          opciones.current.excluir?.(id),
          opciones.current.noDisponible?.(id),
        );
        opciones.current.alTomar?.(id);
        setActivo({ id, sobre: null });
      }
      const d = destinoEn(g.x, g.y, g.medidos!.destinos, g.sobre?.parte ?? null);
      if ((d?.parte ?? null) !== (g.sobre?.parte ?? null)) {
        iluminar(g, g.sobre, d);
        g.sobre = d;
        setActivo({ id, sobre: d });
      }
      if (!g.raf) g.raf = requestAnimationFrame(pintar);
    },
    onPointerUp: (ev: PointerEvent<HTMLElement>) => {
      if (gesto.current && gesto.current.pid !== ev.pointerId) return;
      const g = terminar();
      if (!g?.arrastra) return;
      recienArrastro.current = true;
      const d = destinoEn(ev.clientX, ev.clientY, g.medidos!.destinos, g.sobre?.parte ?? null);
      opciones.current.alSoltar(id, d, ev.clientX, ev.clientY, ev.currentTarget);
    },
    onPointerCancel: (ev: PointerEvent<HTMLElement>) => {
      if (gesto.current && gesto.current.pid !== ev.pointerId) return;
      terminar();
    },
  });

  /** ¿El clic que llega cerró un arrastre? (entonces no es un toque). */
  const fueArrastre = () => {
    const r = recienArrastro.current;
    recienArrastro.current = false;
    return r;
  };

  /** Suelta el gesto sin colocar nada (lo usa la presión larga: una vez abierto
   *  el menú, mover el dedo ya no arrastra). */
  const cancelar = () => {
    if (terminar()?.arrastra) recienArrastro.current = true;
  };

  return { activo, refFantasma, manejadores, fueArrastre, cancelar };
}
