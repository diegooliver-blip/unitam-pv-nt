import { useRef, type ReactNode } from "react";
import "./zoom-al-cursor.css";

/* ZOOM AL CURSOR (Diego, 2026-10-19: «me gusta mucho cómo funciona su
 * previsualización y el zoom cuando el cursor pasa sobre la prenda»).
 *
 * Extraído de la hoja digital de Antonio (`.visual-image-frame`): al pasar el
 * cursor la imagen crece ×1.6 con el origen en el punto del cursor, así se
 * acerca justo a lo que se señala; al salir vuelve al centro. Sólo con un
 * puntero fino (mouse): en la tablet un toque no deja «hover» y no tiene que
 * acercar nada. Con movimiento reducido, sin transición. Tocar o hacer clic
 * llama `onAmpliar` (la hoja del pedido abre ahí las 4 vistas). */
export function ZoomAlCursor({
  children,
  onAmpliar,
  etiqueta = "Ampliar",
  aria,
  testId,
  className = "",
}: {
  children: ReactNode;
  onAmpliar?: () => void;
  etiqueta?: string;
  /** Lo que lee un lector de pantalla al enfocar. */
  aria: string;
  testId?: string;
  className?: string;
}) {
  const caja = useRef<HTMLButtonElement>(null);
  const mover = (x: number, y: number) => {
    const el = caja.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--zoom-x", `${((x - r.left) / r.width) * 100}%`);
    el.style.setProperty("--zoom-y", `${((y - r.top) / r.height) * 100}%`);
  };
  const centrar = () => {
    caja.current?.style.setProperty("--zoom-x", "50%");
    caja.current?.style.setProperty("--zoom-y", "50%");
  };
  return (
    <button
      ref={caja}
      type="button"
      className={`zoom-cursor ${className}`}
      data-etiqueta={etiqueta}
      aria-label={aria}
      data-testid={testId}
      onPointerMove={(ev) => ev.pointerType === "mouse" && mover(ev.clientX, ev.clientY)}
      onPointerLeave={centrar}
      onClick={onAmpliar}
    >
      <span className="zoom-cursor__lienzo">{children}</span>
    </button>
  );
}
