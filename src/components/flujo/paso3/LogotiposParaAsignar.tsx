import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, Hand, X } from "lucide-react";

/* LA TIRA MINI DE LOGOTIPOS, DEBAJO DE LA PRENDA (Diego, 2026-10-19).
 *
 * Antes era una columna de tarjetas pegada al lado de la prenda en 4.2 y se
 * comía su ancho: «así se ve muy chiquita la prenda». Ahora es una tira baja
 * debajo de la previsualización, y la asignación se hace de dos maneras que
 * dicen lo mismo:
 *
 *  - TOCAR: tocar un logotipo lo TOMA (queda marcado y dice dónde está
 *    puesto); cada toque en una parte de la lista o en un punto de la prenda
 *    lo pone ahí. Se queda tomado para ponerlo en otra posición más («no me
 *    deja asignar un mismo logotipo a diferentes posiciones»). «Soltar» lo
 *    suelta.
 *  - ARRASTRAR: con el dedo o el ratón (pointer events), se lleva el logotipo
 *    de la tira hasta un punto de la prenda o una fila de la lista. El destino
 *    es cualquier elemento con `data-soltar-parte="<nombre de la parte>"`; lo
 *    resuelve el Editor con la misma regla que el toque (`activar`).
 *
 * Arrastrar no es uno de los 6 toques: es la misma asignación de posición. */

export type LogotipoParaAsignar = {
  huella: string;
  nombre: string;
  /** Dónde está puesto, o «Sin posición». */
  detalle: string;
  sinPosicion: boolean;
  miniatura: ReactNode;
};

/** Distancia (px) antes de que apretar se vuelva arrastre y no toque. */
const UMBRAL = 8;

export function LogotiposParaAsignar({
  logotipos,
  tomado,
  onTomar,
  onSoltar,
  onSoltarEn,
  anchoAlSoltar,
}: {
  logotipos: readonly LogotipoParaAsignar[];
  /** La huella del logotipo tomado (o el que va tomado de entrada). */
  tomado: string | null;
  onTomar: (huella: string) => void;
  onSoltar: () => void;
  /** Se soltó un logotipo arrastrado sobre una parte. */
  onSoltarEn: (huella: string, parte: string) => void;
  /** Ancho en px con que caería en esa parte (o en la suya, sin parte): el
   *  fantasma va a esa escala (Diego, 2026-10-23). */
  anchoAlSoltar?: (huella: string, parte: string | null) => number | null;
}) {
  const [arrastre, setArrastre] = useState<{
    huella: string;
    x: number;
    y: number;
    sobre: string | null;
    ancho: number | null;
  } | null>(null);
  const inicio = useRef<{ huella: string; x: number; y: number; id: number } | null>(null);
  const arrastrando = useRef(false);
  /** El logotipo que «aterriza» en el punto al soltar (vuela del dedo al centro
   *  del destino y se encoge). */
  const [aterriza, setAterriza] = useState<{
    huella: string;
    x: number;
    y: number;
    hx: number;
    hy: number;
    n: number;
  } | null>(null);
  const aterrizaRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = aterrizaRef.current;
    if (!aterriza || !el) return;
    const quieto = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (quieto || typeof el.animate !== "function") {
      setAterriza(null);
      return;
    }
    const dx = aterriza.hx - aterriza.x;
    const dy = aterriza.hy - aterriza.y;
    const a = el.animate(
      [
        { transform: "translate(-50%, -60%) scale(1.1)", opacity: 1 },
        {
          transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.55)`,
          opacity: 1,
          offset: 0.7,
        },
        {
          transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.2)`,
          opacity: 0,
        },
      ],
      { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" },
    );
    a.onfinish = () => setAterriza(null);
    return () => a.cancel();
  }, [aterriza]);

  /* Mientras se arrastra, el destino bajo el dedo se ilumina
   * (`data-soltar-sobre`), para que se vea dónde va a caer. */
  useEffect(() => {
    const marcados = document.querySelectorAll("[data-soltar-sobre]");
    marcados.forEach((n) => n.removeAttribute("data-soltar-sobre"));
    if (!arrastre?.sobre) return;
    document
      .querySelectorAll(`[data-soltar-parte="${CSS.escape(arrastre.sobre)}"]`)
      .forEach((n) => n.setAttribute("data-soltar-sobre", "si"));
  }, [arrastre?.sobre]);
  useEffect(
    () => () => {
      document
        .querySelectorAll("[data-soltar-sobre]")
        .forEach((n) => n.removeAttribute("data-soltar-sobre"));
    },
    [],
  );

  const parteBajo = (x: number, y: number): string | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-soltar-parte]");
    return el?.dataset["soltarParte"] ?? null;
  };

  const elTomado = logotipos.find((g) => g.huella === tomado) ?? null;

  return (
    <div className="logos-mini" data-testid="logotipos-para-asignar">
      <p className="logos-mini__ayuda" aria-live="polite">
        <Hand className="size-3.5 shrink-0" aria-hidden />
        {elTomado ? (
          <span>
            <b>{elTomado.nombre}</b> tomado: toca o arrastra a cada posición donde va.
          </span>
        ) : (
          <span>Toca un logotipo para tomarlo, o arrástralo a la prenda.</span>
        )}
        {tomado && (
          <button
            type="button"
            className="logos-mini__soltar press"
            onClick={onSoltar}
            data-testid="soltar-logotipo"
          >
            <X className="size-3.5" aria-hidden />
            Soltar
          </button>
        )}
      </p>
      <div className="logos-mini__tira" role="radiogroup" aria-label="Logotipos para asignar">
        {logotipos.map((g) => {
          const sel = g.huella === tomado;
          return (
            <button
              key={g.huella}
              type="button"
              role="radio"
              aria-checked={sel}
              data-testid="logotipo-para-asignar"
              data-seleccionado={sel ? "si" : undefined}
              data-sin-posicion={g.sinPosicion ? "si" : undefined}
              data-arrastrando={arrastre?.huella === g.huella ? "si" : undefined}
              className="logo-mini press"
              onClick={() => {
                /* El clic que cierra un arrastre no es un toque. */
                if (arrastrando.current) {
                  arrastrando.current = false;
                  return;
                }
                onTomar(g.huella);
              }}
              onPointerDown={(ev) => {
                if (ev.button !== 0) return;
                inicio.current = {
                  huella: g.huella,
                  x: ev.clientX,
                  y: ev.clientY,
                  id: ev.pointerId,
                };
                arrastrando.current = false;
              }}
              onPointerMove={(ev) => {
                const i = inicio.current;
                if (!i || i.id !== ev.pointerId) return;
                if (!arrastrando.current) {
                  if (Math.hypot(ev.clientX - i.x, ev.clientY - i.y) < UMBRAL) return;
                  arrastrando.current = true;
                  ev.currentTarget.setPointerCapture(ev.pointerId);
                  /* Arrastrar toma el logotipo; nunca lo suelta (tocar sí). */
                  if (tomado !== i.huella) onTomar(i.huella);
                }
                const sobre = parteBajo(ev.clientX, ev.clientY);
                setArrastre({
                  huella: i.huella,
                  x: ev.clientX,
                  y: ev.clientY,
                  sobre,
                  ancho: anchoAlSoltar?.(i.huella, sobre) ?? null,
                });
              }}
              onPointerUp={(ev) => {
                const i = inicio.current;
                inicio.current = null;
                if (!i || !arrastrando.current) return;
                const parte = parteBajo(ev.clientX, ev.clientY);
                setArrastre(null);
                if (parte) {
                  const destino = document
                    .elementFromPoint(ev.clientX, ev.clientY)
                    ?.closest<HTMLElement>("[data-soltar-parte]")
                    ?.getBoundingClientRect();
                  setAterriza({
                    huella: i.huella,
                    x: ev.clientX,
                    y: ev.clientY,
                    hx: destino ? destino.left + destino.width / 2 : ev.clientX,
                    hy: destino ? destino.top + destino.height / 2 : ev.clientY,
                    n: Date.now(),
                  });
                  onSoltarEn(i.huella, parte);
                }
              }}
              onPointerCancel={() => {
                inicio.current = null;
                arrastrando.current = false;
                setArrastre(null);
              }}
            >
              <span className="logo-mini__arte">{g.miniatura}</span>
              <span className="logo-mini__texto">
                <span className="logo-mini__nombre">{g.nombre}</span>
                <span className="logo-mini__detalle tabular-nums">{g.detalle}</span>
              </span>
              {sel && (
                <span className="logo-mini__check" aria-hidden>
                  <Check className="size-3" strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {/* EL FANTASMA VA EN EL <body> (Diego, 2026-10-23: «no veo la animación
       * de arrastrar»). Vivía dentro del muelle de logotipos, que lleva
       * `transform`: un `position: fixed` dentro de un ancestro transformado
       * se mide contra ESE ancestro, no contra la pantalla, y el logotipo
       * corría desplazado fuera de la vista. */}
      {arrastre &&
        createPortal(
          <span
            className="logo-mini__fantasma"
            data-testid="logotipo-arrastrado"
            data-sobre={arrastre.sobre ? "si" : undefined}
            data-a-escala={arrastre.ancho ? "si" : undefined}
            style={{
              left: arrastre.x,
              top: arrastre.y,
              ["--fantasma" as string]: arrastre.ancho ? `${arrastre.ancho}px` : undefined,
            }}
            aria-hidden
          >
            {logotipos.find((g) => g.huella === arrastre.huella)?.miniatura}
            {arrastre.sobre && (
              <span className="logo-mini__fantasma-destino">
                Soltar en {arrastre.sobre.split("#")[0]}
              </span>
            )}
          </span>,
          document.body,
        )}
      {aterriza &&
        createPortal(
          <span
            key={aterriza.n}
            ref={aterrizaRef}
            className="logo-mini__fantasma logo-mini__aterriza"
            data-testid="logotipo-aterrizando"
            style={{ left: aterriza.x, top: aterriza.y }}
            aria-hidden
          >
            {logotipos.find((g) => g.huella === aterriza.huella)?.miniatura}
          </span>,
          document.body,
        )}
    </div>
  );
}
