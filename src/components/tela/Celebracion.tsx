import { useEffect, useRef, useState } from "react";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";
import { dibujarBoton, leerPaleta, prefiereQuieto } from "./dibujo";

/* Celebracion · el festejo de hilo.
 *
 *   <Celebracion disparo={contador} motivo="pedido" mensaje="Pedido levantado" />
 *
 * Cada vez que `disparo` cambia a un número nuevo (no null), estallan
 * puntadas y botones de camisa desde `origen` (px de la ventana; por omisión
 * el centro) y caen con gravedad ~2.2 s. Canvas propio colgado del <body>
 * (portal), pointer-events: none: nunca tapa un toque. Sin librerías (la CSP
 * no permite 'unsafe-eval'). Con movimiento reducido no hay partículas; solo
 * se anuncia `mensaje` al lector de pantalla. Los montos NO se animan aquí.
 *
 * BANDA DEL FOLIO. Si en pantalla está la etiqueta del folio
 * (data-testid="folio-cosido", el comprobante) y no se pasó `origen`, el
 * festejo sale de esa etiqueta hacia arriba y el lienzo solo mide la banda
 * que hay encima de ella: las partículas que caen se pierden detrás del
 * folio en vez de pasar sobre el folio, los montos o «Siguiente cliente». */

export type MotivoCelebracion = "pedido" | "logotipo" | "firma";

const CUANTAS: Record<MotivoCelebracion, number> = { pedido: 110, logotipo: 70, firma: 55 };
const DURA_MS = 2400;

type Particula = {
  tipo: "puntada" | "boton";
  x: number;
  y: number;
  vx: number;
  vy: number;
  giro: number;
  vgiro: number;
  tam: number;
  color: string;
};

export function Celebracion({
  disparo,
  motivo = "pedido",
  origen,
  mensaje,
}: {
  disparo: number | null;
  motivo?: MotivoCelebracion;
  origen?: { x: number; y: number };
  mensaje?: string;
}) {
  const [activa, setActiva] = useState<number | null>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (disparo == null) return;
    setActiva(disparo);
  }, [disparo]);

  useEffect(() => {
    if (activa == null) return;
    if (prefiereQuieto()) {
      const id = window.setTimeout(() => setActiva(null), 1200);
      return () => window.clearTimeout(id);
    }
    const cv = lienzo.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const folio = origen ? null : document.querySelector('[data-testid="folio-cosido"]');
    const rf = folio?.getBoundingClientRect();
    // Banda: de arriba hasta el borde superior de la etiqueta del folio.
    const tope = rf && rf.top > 120 && rf.top < window.innerHeight ? Math.round(rf.top) : null;
    const h = tope ?? window.innerHeight;
    cv.style.height = tope != null ? `${tope}px` : "100%";
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const p = leerPaleta();
    const colores = [p.navy, p.azure, p.azure, p.navy, p.tinta];
    const ox = origen?.x ?? (rf && tope ? rf.left + Math.min(rf.width, 320) / 2 : w / 2);
    const oy = origen?.y ?? (tope ? h - 4 : h * 0.45);
    const parts: Particula[] = Array.from({ length: CUANTAS[motivo] }, (_, i) => {
      // En banda, el abanico apunta hacia arriba (sale de la etiqueta).
      const a = tope
        ? -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9
        : Math.random() * Math.PI * 2;
      const v = tope ? 180 + Math.random() * Math.min(460, h * 1.1) : 260 + Math.random() * 520;
      return {
        tipo: i % 3 === 0 ? "boton" : "puntada",
        x: ox,
        y: oy,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - (tope ? 120 : 320),
        giro: Math.random() * Math.PI,
        vgiro: (Math.random() - 0.5) * 12,
        tam: i % 3 === 0 ? 5 + Math.random() * 6 : 8 + Math.random() * 8,
        color: colores[i % colores.length] ?? p.navy,
      };
    });
    let raf = 0;
    let inicio = 0;
    let ultimo = 0;
    function cuadro(ahora: number) {
      if (!inicio) inicio = ultimo = ahora;
      const dt = Math.min(0.04, (ahora - ultimo) / 1000);
      ultimo = ahora;
      const trans = ahora - inicio;
      ctx!.clearRect(0, 0, w, h);
      const desv = trans > DURA_MS - 600 ? Math.max(0, (DURA_MS - trans) / 600) : 1;
      for (const q of parts) {
        q.vy += 980 * dt;
        q.vx *= 1 - 1.4 * dt;
        q.vy *= 1 - 0.6 * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.giro += q.vgiro * dt;
        ctx!.save();
        ctx!.translate(q.x, q.y);
        ctx!.rotate(q.giro);
        ctx!.globalAlpha = desv;
        if (q.tipo === "boton") dibujarBoton(ctx!, q.tam, q.color, p.papel);
        else {
          ctx!.strokeStyle = q.color;
          ctx!.lineWidth = 2.4;
          ctx!.lineCap = "round";
          ctx!.beginPath();
          ctx!.moveTo(-q.tam / 2, 0);
          ctx!.lineTo(q.tam / 2, 0);
          ctx!.stroke();
        }
        ctx!.restore();
      }
      if (trans < DURA_MS) raf = requestAnimationFrame(cuadro);
      else setActiva(null);
    }
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
    // `origen` y `motivo` se leen al disparar; cambiarlos no relanza.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activa]);

  return (
    <>
      {mensaje && (
        <span className="sr-only" role="status" aria-live="polite">
          {activa != null ? mensaje : ""}
        </span>
      )}
      {activa != null && (
        <SobreLaPantalla>
          <canvas
            ref={lienzo}
            className="tela-celebracion"
            aria-hidden="true"
            style={{ width: "100%" }}
          />
        </SobreLaPantalla>
      )}
    </>
  );
}
