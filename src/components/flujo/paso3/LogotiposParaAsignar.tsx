import { useEffect, useRef, useState, type ReactNode } from "react";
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
}: {
  logotipos: readonly LogotipoParaAsignar[];
  /** La huella del logotipo tomado (o el que va tomado de entrada). */
  tomado: string | null;
  onTomar: (huella: string) => void;
  onSoltar: () => void;
  /** Se soltó un logotipo arrastrado sobre una parte. */
  onSoltarEn: (huella: string, parte: string) => void;
}) {
  const [arrastre, setArrastre] = useState<{
    huella: string;
    x: number;
    y: number;
    sobre: string | null;
  } | null>(null);
  const inicio = useRef<{ huella: string; x: number; y: number; id: number } | null>(null);
  const arrastrando = useRef(false);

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
                setArrastre({
                  huella: i.huella,
                  x: ev.clientX,
                  y: ev.clientY,
                  sobre: parteBajo(ev.clientX, ev.clientY),
                });
              }}
              onPointerUp={(ev) => {
                const i = inicio.current;
                inicio.current = null;
                if (!i || !arrastrando.current) return;
                const parte = parteBajo(ev.clientX, ev.clientY);
                setArrastre(null);
                if (parte) onSoltarEn(i.huella, parte);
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
      {arrastre && (
        <span
          className="logo-mini__fantasma"
          data-sobre={arrastre.sobre ? "si" : undefined}
          style={{ left: arrastre.x, top: arrastre.y }}
          aria-hidden
        >
          {logotipos.find((g) => g.huella === arrastre.huella)?.miniatura}
          {arrastre.sobre && <span className="logo-mini__fantasma-destino">{arrastre.sobre}</span>}
        </span>
      )}
    </div>
  );
}
