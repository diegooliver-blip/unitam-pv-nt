import { useEffect, useRef, useState } from "react";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";
import { dibujarBoton, leerPaleta, prefiereQuieto } from "./dibujo";

/* Celebracion · el festejo de hilo, de alta costura (2026-11-16).
 *
 *   <Celebracion disparo={contador} motivo="pedido" mensaje="Pedido levantado" />
 *
 * Cada vez que `disparo` cambia a un número nuevo (no null), desde `origen`
 * (px de la ventana; por omisión el centro) SE COSEN hilos: cada uno sale como
 * pespunte que se dibuja en curva, se remata con su nudo y se eleva apagándose;
 * dos vueltas de puntada se abren como un aro y unos pocos botones de camisa
 * suben despacio. Nada cae encima de lo que se lee: todo sube y se apaga en
 * ≤ 2.4 s (`--duration-celebration`). Sin confeti genérico: hilos y puntadas
 * del mundo (docs/rediseno/09-alta-costura.md).
 *
 * Canvas propio colgado del <body> (portal), pointer-events: none: nunca tapa
 * un toque ni retrasa «Siguiente cliente». Sin librerías (la CSP no permite
 * 'unsafe-eval'). Con movimiento reducido no hay dibujo; sólo se anuncia
 * `mensaje` al lector de pantalla. Los montos NO se animan aquí (DEFINIDO D1).
 *
 * BANDA DEL FOLIO. Si en pantalla está la etiqueta del folio
 * (data-testid="folio-cosido", el comprobante) y no se pasó `origen`, el
 * festejo sale de esa etiqueta hacia arriba y el lienzo sólo mide la banda que
 * hay encima de ella: el folio, los montos y «Siguiente cliente» quedan
 * siempre descubiertos. */

export type MotivoCelebracion = "pedido" | "logotipo" | "firma";

/* Pocos hilos y cortos (2026-11-16): con 18 y alcance de 340 px cruzaban el
 * título y el texto del comprobante; se leía desordenado, no de sastrería. */
const HILOS: Record<MotivoCelebracion, number> = { pedido: 10, logotipo: 9, firma: 7 };
const BOTONES: Record<MotivoCelebracion, number> = { pedido: 9, logotipo: 6, firma: 4 };
const DURA_MS = 2400;

type Hilo = {
  a: number;
  largo: number;
  curva: number;
  espera: number;
  color: string;
  ancho: number;
};
type Boton = { x: number; y: number; vy: number; fase: number; tam: number; color: string };

const salida = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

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
    const colores = [p.navy, p.azure, p.navy, p.azure, p.tinta];
    const ox = origen?.x ?? (rf && tope ? rf.left + rf.width / 2 : w / 2);
    const oy = origen?.y ?? (tope ? h - 2 : h * 0.45);
    const alcance = Math.min(tope ? h - 16 : h * 0.3, 210);

    const cuantos = HILOS[motivo];
    const hilos: Hilo[] = Array.from({ length: cuantos }, (_, i) => {
      // En banda, un abanico hacia arriba; si no, la rosa completa.
      const base = tope ? -Math.PI + (Math.PI * (i + 0.5)) / cuantos : (Math.PI * 2 * i) / cuantos;
      return {
        a: base + (Math.random() - 0.5) * 0.18,
        largo: alcance * (0.55 + Math.random() * 0.45),
        curva: (Math.random() < 0.5 ? -1 : 1) * (0.14 + Math.random() * 0.22),
        espera: (i % 6) * 38 + Math.random() * 60,
        color: colores[i % colores.length] ?? p.navy,
        ancho: i % 4 === 0 ? 2.6 : 2,
      };
    });
    const botones: Boton[] = Array.from({ length: BOTONES[motivo] }, (_, i) => ({
      x: ox + (Math.random() - 0.5) * Math.min(w * 0.5, 520),
      y: oy - Math.random() * 30,
      vy: 46 + Math.random() * 70,
      fase: Math.random() * Math.PI * 2,
      tam: 5 + Math.random() * 4,
      color: i % 2 ? p.azure : p.navy,
    }));

    let raf = 0;
    let inicio = 0;
    function cuadro(ahora: number) {
      if (!inicio) inicio = ahora;
      const t = ahora - inicio;
      const c = ctx!;
      c.clearRect(0, 0, w, h);
      // Al final todo se apaga junto: salir más rápido que entrar.
      const final = t > DURA_MS - 700 ? Math.max(0, (DURA_MS - t) / 700) : 1;

      // Dos vueltas de puntada que se abren como un aro.
      for (const [k, retraso] of [
        [0, 0],
        [1, 140],
      ] as const) {
        const q = Math.min(1, Math.max(0, (t - retraso) / 1000));
        if (q <= 0 || q >= 1) continue;
        c.save();
        c.globalAlpha = (1 - q) * 0.55;
        c.strokeStyle = k ? p.azure : p.navy;
        c.lineWidth = 1.6;
        c.setLineDash([6, 6]);
        c.lineDashOffset = -t / 30;
        c.beginPath();
        c.arc(ox, oy, 14 + salida(q) * (alcance * (k ? 0.62 : 0.4)), 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }

      // Los hilos: pespunte que se dibuja en curva, nudo y se eleva.
      c.lineCap = "round";
      for (const hi of hilos) {
        const q = Math.min(1, Math.max(0, (t - hi.espera) / 760));
        if (q <= 0) continue;
        const avance = salida(q);
        const sube = salida(Math.min(1, Math.max(0, (t - hi.espera - 500) / 1600))) * 22;
        const cx = Math.cos(hi.a);
        const cy = Math.sin(hi.a);
        const x0 = ox + cx * (18 + sube);
        const y0 = oy + cy * (18 + sube) - sube * 0.6;
        const x1 = ox + cx * (hi.largo + sube);
        const y1 = oy + cy * (hi.largo + sube) - sube * 0.6;
        // Control perpendicular a la mitad: la curva del hilo suelto.
        const mx = (x0 + x1) / 2 - cy * hi.largo * hi.curva;
        const my = (y0 + y1) / 2 + cx * hi.largo * hi.curva;
        const punto = (s: number) => {
          const u = 1 - s;
          return [
            u * u * x0 + 2 * u * s * mx + s * s * x1,
            u * u * y0 + 2 * u * s * my + s * s * y1,
          ];
        };
        c.save();
        c.globalAlpha = final * (q < 1 ? 0.7 : 0.6);
        c.strokeStyle = hi.color;
        c.lineWidth = hi.ancho;
        c.setLineDash([7, 5]);
        c.beginPath();
        const pasos = 26;
        for (let s = 0; s <= pasos; s++) {
          const [x, y] = punto((s / pasos) * avance);
          if (s === 0) c.moveTo(x!, y!);
          else c.lineTo(x!, y!);
        }
        c.stroke();
        if (avance > 0.97) {
          const [x, y] = punto(1);
          c.setLineDash([]);
          c.fillStyle = hi.color;
          c.beginPath();
          c.arc(x!, y!, hi.ancho + 0.9, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }

      // Botones de camisa que suben despacio, meciéndose.
      for (const b of botones) {
        const s = t / 1000;
        const entra = Math.min(1, t / 260);
        c.save();
        c.globalAlpha = entra * final;
        c.translate(b.x + Math.sin(s * 2.2 + b.fase) * 10, b.y - b.vy * s);
        c.rotate(Math.sin(s * 1.6 + b.fase) * 0.5);
        dibujarBoton(c, b.tam, b.color, p.papel);
        c.restore();
      }

      if (t < DURA_MS) raf = requestAnimationFrame(cuadro);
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
