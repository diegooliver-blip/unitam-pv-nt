import { useRef } from "react";
import type { Punto } from "@/lib/avisos-prenda/geometria";

/* EL LIENZO DEL PANEL DE CARACTERÍSTICAS (v44 P7) · dibujar un polígono sobre
 * la foto de la vista tocando puntos.
 *
 * EL MARCO ES EL DEL ESTUDIO. La foto va en una caja 2:3 con `object-cover`
 * (Editor.tsx: «LA FOTO COMPLETA», 800×1200) y las coordenadas (u, v) son la
 * franja 3:4 central de esa caja (`.prenda-coordenadas`, styles-bordado.css:
 * top 1/18, alto 8/9). Así un punto dibujado aquí cae en el mismo lugar de la
 * foto que el motor (`avisos-prenda/motor.ts`) y que los bordados.
 *
 * iPad: Pointer Events con `touch-action: none` en la franja (el dedo no hace
 * scroll ni zoom mientras dibuja). Tocar el fondo agrega un punto; cada punto
 * es un asa de 44 px que se arrastra (captura del puntero) y, si se toca sin
 * moverla, queda elegida para «Borrar punto». */

export type PoligonoAjeno = { id: string; poligono: readonly Punto[]; etiqueta: string };

type Props = {
  foto: string;
  alt: string;
  puntos: readonly Punto[];
  onPuntos: (p: Punto[]) => void;
  elegido: number | null;
  onElegir: (i: number | null) => void;
  /** Las ya publicadas de esta vista, en tenue. */
  otras: readonly PoligonoAjeno[];
};

const ANCHO = 300;
const ALTO = 400;
const MOVER_PX = 6;
const r4 = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1e4) / 1e4;

export function LienzoDePoligono({ foto, alt, puntos, onPuntos, elegido, onElegir, otras }: Props) {
  const franja = useRef<HTMLDivElement>(null);
  const arrastre = useRef<{ i: number; x: number; y: number; movio: boolean } | null>(null);

  const aUV = (x: number, y: number): Punto => {
    const r = franja.current!.getBoundingClientRect();
    return [r4((x - r.left) / r.width), r4((y - r.top) / r.height)];
  };
  const pts = (p: readonly Punto[]) => p.map(([u, v]) => `${u * ANCHO},${v * ALTO}`).join(" ");

  return (
    <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl border border-border bg-secondary">
      <img
        src={foto}
        alt={alt}
        draggable={false}
        className="absolute inset-0 size-full object-cover select-none"
      />
      <div
        ref={franja}
        data-testid="lienzo-caracteristica"
        className="absolute inset-x-0 cursor-crosshair"
        style={{ top: "calc(100% / 18)", height: "calc(800% / 9)", touchAction: "none" }}
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget && !(e.target instanceof SVGElement)) return;
          e.preventDefault();
          onPuntos([...puntos, aUV(e.clientX, e.clientY)]);
          onElegir(puntos.length);
        }}
      >
        <svg
          viewBox={`0 0 ${ANCHO} ${ALTO}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
          aria-hidden
        >
          {otras.map((o) => (
            <polygon
              key={o.id}
              points={pts(o.poligono)}
              className="fill-warning/20 stroke-warning"
              strokeWidth={2}
              strokeDasharray="6 4"
              vectorEffect="non-scaling-stroke"
            >
              <title>{o.etiqueta}</title>
            </polygon>
          ))}
          {puntos.length >= 3 ? (
            <polygon
              points={pts(puntos)}
              data-testid="poligono-en-edicion"
              className="fill-azure/25 stroke-azure"
              strokeWidth={2.5}
              vectorEffect="non-scaling-stroke"
            />
          ) : puntos.length === 2 ? (
            <polyline
              points={pts(puntos)}
              className="fill-none stroke-azure"
              strokeWidth={2.5}
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </svg>
        {puntos.map(([u, v], i) => (
          <button
            key={i}
            type="button"
            data-testid="asa-punto"
            aria-label={`Punto ${i + 1}${elegido === i ? " (elegido)" : ""}`}
            aria-pressed={elegido === i}
            className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full"
            style={{ left: `${u * 100}%`, top: `${v * 100}%`, touchAction: "none" }}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              arrastre.current = { i, x: e.clientX, y: e.clientY, movio: false };
            }}
            onPointerMove={(e) => {
              const a = arrastre.current;
              if (!a || a.i !== i) return;
              if (!a.movio && Math.hypot(e.clientX - a.x, e.clientY - a.y) < MOVER_PX) return;
              a.movio = true;
              const nuevo = [...puntos];
              nuevo[i] = aUV(e.clientX, e.clientY);
              onPuntos(nuevo);
            }}
            onPointerUp={(e) => {
              const a = arrastre.current;
              arrastre.current = null;
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                e.currentTarget.releasePointerCapture(e.pointerId);
              if (a && !a.movio) onElegir(elegido === i ? null : i);
              else onElegir(i);
            }}
            onPointerCancel={() => {
              arrastre.current = null;
            }}
          >
            <span
              className={
                elegido === i
                  ? "block size-5 rounded-full border-2 border-card bg-destructive shadow"
                  : "block size-4 rounded-full border-2 border-card bg-azure shadow"
              }
            />
          </button>
        ))}
      </div>
    </div>
  );
}
