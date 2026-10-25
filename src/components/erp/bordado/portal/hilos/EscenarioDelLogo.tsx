import { useEffect, useRef, type ReactNode } from "react";

/* EL LOGOTIPO SE MANIPULA (Diego, 2026-10-24: «permite que se pueda manipular
 * el logotipo, que se le pueda hacer zoom, arrastrar»).
 *
 * El escenario del estudio de hilos acerca con la rueda del mouse (hacia el
 * puntero), con el pellizco de dos dedos y con los botones de la barra; con el
 * logotipo acercado, arrastrar lo mueve (desplaza el escenario). Un toque SIN
 * arrastre sigue siendo del gotero: pinta la zona con el hilo activo
 * (`Gotero.tsx` ignora el toque si el dedo se movió más de `UMBRAL_ARRASTRE`).
 * Todo es vista: nada de esto viaja al pedido. */

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 4;
/** Píxeles que separan un toque de un arrastre (el gotero usa el mismo). */
export const UMBRAL_ARRASTRE = 6;

const limitar = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));

type Props = {
  zoom: number;
  onZoom: (z: number) => void;
  fondo: string;
  children: ReactNode;
};

export function EscenarioDelLogo({ zoom, onZoom, fondo, children }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const zoomVivo = useRef(zoom);
  zoomVivo.current = zoom;
  /** Punto de la imagen que debe quedar bajo el puntero tras acercar. */
  const ancla = useRef<{ x: number; y: number; z0: number; z1: number } | null>(null);
  const dedos = useRef(new Map<number, { x: number; y: number }>());
  const arrastre = useRef<{ x: number; y: number; sl: number; st: number } | null>(null);
  const pellizco = useRef<{ d: number; z: number } | null>(null);

  /* Acercar hacia un punto: tras el render con el zoom nuevo, el scroll se
   * corrige para que lo que estaba bajo el puntero siga ahí. */
  const acercarHacia = (z1: number, clientX: number, clientY: number) => {
    const c = caja.current;
    const z0 = zoomVivo.current;
    const z = limitar(z1);
    if (!c || z === z0) return;
    const r = c.getBoundingClientRect();
    ancla.current = { x: clientX - r.left, y: clientY - r.top, z0, z1: z };
    onZoom(z);
  };

  useEffect(() => {
    const c = caja.current;
    const a = ancla.current;
    if (!c || !a || a.z1 !== zoom) return;
    ancla.current = null;
    const k = a.z1 / a.z0;
    c.scrollLeft = (c.scrollLeft + a.x) * k - a.x;
    c.scrollTop = (c.scrollTop + a.y) * k - a.y;
  }, [zoom]);

  /* La rueda necesita un oyente no pasivo para no desplazar la página. */
  useEffect(() => {
    const c = caja.current;
    if (!c) return;
    const rueda = (e: WheelEvent) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0015);
      acercarHacia(zoomVivo.current * factor, e.clientX, e.clientY);
    };
    c.addEventListener("wheel", rueda, { passive: false });
    return () => c.removeEventListener("wheel", rueda);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const distancia = () => {
    const [p, q] = [...dedos.current.values()];
    return p && q ? Math.hypot(p.x - q.x, p.y - q.y) : 0;
  };

  return (
    <div
      ref={caja}
      className="hl-escenario"
      data-fondo={fondo}
      data-zoom={zoom === 1 ? "no" : "si"}
      data-testid="hilos-escenario"
      style={{ ["--hl-zoom" as string]: zoom }}
      onPointerDown={(e) => {
        dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (dedos.current.size === 2) {
          pellizco.current = { d: distancia(), z: zoomVivo.current };
          arrastre.current = null;
        } else if (caja.current) {
          arrastre.current = {
            x: e.clientX,
            y: e.clientY,
            sl: caja.current.scrollLeft,
            st: caja.current.scrollTop,
          };
        }
      }}
      onPointerMove={(e) => {
        if (!dedos.current.has(e.pointerId)) return;
        dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const c = caja.current;
        if (!c) return;
        if (pellizco.current && dedos.current.size === 2) {
          const [p, q] = [...dedos.current.values()];
          const d = distancia();
          if (d > 0 && pellizco.current.d > 0)
            acercarHacia(
              (pellizco.current.z * d) / pellizco.current.d,
              (p!.x + q!.x) / 2,
              (p!.y + q!.y) / 2,
            );
          return;
        }
        const a = arrastre.current;
        if (!a || zoomVivo.current === 1) return;
        const dx = e.clientX - a.x;
        const dy = e.clientY - a.y;
        if (Math.hypot(dx, dy) < UMBRAL_ARRASTRE) return;
        c.dataset["arrastrando"] = "si";
        c.scrollLeft = a.sl - dx;
        c.scrollTop = a.st - dy;
      }}
      onPointerUp={(e) => {
        dedos.current.delete(e.pointerId);
        if (dedos.current.size < 2) pellizco.current = null;
        arrastre.current = null;
        if (caja.current) delete caja.current.dataset["arrastrando"];
      }}
      onPointerCancel={(e) => {
        dedos.current.delete(e.pointerId);
        pellizco.current = null;
        arrastre.current = null;
        if (caja.current) delete caja.current.dataset["arrastrando"];
      }}
    >
      {children}
    </div>
  );
}
