import { useEffect, useRef, useState, type ReactNode } from "react";
import { useArrastreDelLogo } from "./useArrastreDelLogo";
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

/* El imán (60 px) y la zona bajo el dedo viven en `lib/arrastre-destino.ts`;
 * el gesto, en `useArrastreDelLogo` (v44: una sola implementación). */

/** Vuela del dedo al centro del punto y se encoge: cayó. */
export const cuadrosDeAterrizaje = (dx: number, dy: number): Keyframe[] => [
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
];

/** Soltado lejos de todo punto: regresa a su lugar y se desvanece. */
export const cuadrosDeRegreso = (dx: number, dy: number): Keyframe[] => [
  { transform: "translate(-50%, -50%) scale(1)", opacity: 1 },
  {
    transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.9)`,
    opacity: 0.9,
    offset: 0.85,
  },
  { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.8)`, opacity: 0 },
];

export function LogotiposParaAsignar({
  logotipos,
  tomado,
  onTomar,
  onSoltar,
  onSoltarEn,
  anchoAlSoltar,
  onArrastrando,
  excluir,
}: {
  logotipos: readonly LogotipoParaAsignar[];
  /** La huella del logotipo tomado (o el que va tomado de entrada). */
  tomado: string | null;
  onTomar: (huella: string) => void;
  onSoltar: () => void;
  /** Se soltó un logotipo arrastrado sobre una parte. */
  /** `x`, `y`: dónde soltó el dedo (ahí se pregunta la posición exacta). */
  onSoltarEn: (huella: string, parte: string, x?: number, y?: number) => void;
  /** Ancho en px con que caería en esa parte (o en la suya, sin parte): el
   *  fantasma va a esa escala (Diego, 2026-10-23). */
  anchoAlSoltar?: (huella: string, parte: string | null) => number | null;
  /** v44 · P5: qué logotipo va con el dedo (null al soltar), para enseñar las
   *  3 posiciones más usadas y «Más» junto a la prenda. */
  onArrastrando?: (huella: string | null) => void;
  /** v44 · P5 (30-nov): zonas que no reciben a ESTE logotipo (los puntos fuera
   *  de las 3 más usadas, ocultos mientras se arrastra). */
  excluir?: (huella: string) => (parte: string) => boolean;
}) {
  const arrastre = useArrastreDelLogo<string>({
    excluir: (h) => (parte) => excluir?.(h)(parte) ?? false,
    /* Arrastrar toma el logotipo; nunca lo suelta (tocar sí). */
    alTomar: (h) => {
      if (tomado !== h) onTomar(h);
    },
    alSoltar: (huella, destino, x, y, origen) => {
      /* R4: la zona sin principal disponible regresa el logotipo y el Editor
       * dice por qué (`avisarSinPrincipal`). R5: lejos de todo, regresa. */
      const r = origen.getBoundingClientRect();
      const vuelve = !destino || !destino.disponible;
      setAterriza({
        huella,
        x,
        y,
        hx: vuelve ? r.left + r.width / 2 : destino.cx,
        hy: vuelve ? r.top + r.height / 2 : destino.cy,
        n: Date.now(),
        vuelve,
      });
      if (destino) onSoltarEn(huella, destino.parte, x, y);
    },
  });
  /** El logotipo que «aterriza» en el punto al soltar (vuela del dedo al centro
   *  del destino y se encoge). */
  const [aterriza, setAterriza] = useState<{
    huella: string;
    x: number;
    y: number;
    hx: number;
    hy: number;
    n: number;
    vuelve?: boolean;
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
    const a = el.animate(aterriza.vuelve ? cuadrosDeRegreso(dx, dy) : cuadrosDeAterrizaje(dx, dy), {
      duration: 380,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "forwards",
    });
    a.onfinish = () => setAterriza(null);
    return () => a.cancel();
  }, [aterriza]);

  const conDedo = arrastre.activo?.id ?? null;
  const avisarArrastre = useRef(onArrastrando);
  avisarArrastre.current = onArrastrando;
  useEffect(() => avisarArrastre.current?.(conDedo), [conDedo]);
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
              data-arrastrando={arrastre.activo?.id === g.huella ? "si" : undefined}
              className="logo-mini press"
              onClick={() => {
                /* El clic que cierra un arrastre no es un toque. */
                if (arrastre.fueArrastre()) return;
                onTomar(g.huella);
              }}
              /* Sin el arrastre nativo de la <img>: con ratón cancelaría el gesto. */
              {...arrastre.manejadores(g.huella)}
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
      {arrastre.activo &&
        (() => {
          const { id, sobre } = arrastre.activo;
          const ancho = anchoAlSoltar?.(id, sobre?.parte ?? null) ?? null;
          return createPortal(
            <span
              ref={arrastre.refFantasma}
              className="logo-mini__fantasma"
              data-testid="logotipo-arrastrado"
              data-sobre={sobre ? (sobre.disponible ? "si" : "no-disponible") : undefined}
              data-a-escala={ancho ? "si" : undefined}
              style={{
                left: 0,
                top: 0,
                ["--fantasma" as string]: ancho ? `${ancho}px` : undefined,
              }}
              aria-hidden
            >
              {logotipos.find((g) => g.huella === id)?.miniatura}
              {/* R7: el nombre limpio de la zona, ARRIBA del dedo. */}
              {sobre && (
                <span className="logo-mini__zona" data-testid="zona-bajo-el-dedo">
                  {sobre.disponible ? sobre.nombre : `${sobre.nombre} · no disponible`}
                </span>
              )}
            </span>,
            document.body,
          );
        })()}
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
