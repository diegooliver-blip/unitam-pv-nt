import { createFileRoute, notFound } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { crearProbador, type Probador } from "@/lib/probador-telas/render";
import { mapasDeEjemplo } from "@/lib/probador-telas/render/ejemplo";
import type { Tejido } from "@/lib/probador-telas/tipos";

/* /probador · banco de pruebas del motor de render del probador de telas.
 *
 * SÓLO EN DESARROLLO, igual que /tela: en producción contesta «esta pantalla
 * no existe». Los mapas son SINTÉTICOS de ejemplo (`ejemplo.ts`), no un
 * logotipo real. Arrastrar mueve la luz; la rueda acerca; mayús + arrastrar
 * mueve la vista. */
export const Route = createFileRoute("/probador")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  head: () => ({ meta: [{ title: "UNITAM · Probador de telas (desarrollo)" }] }),
  component: Banco,
});

const TEJIDOS: Tejido[] = [
  "pique",
  "jersey",
  "oxford",
  "gabardina",
  "mezclilla",
  "popelina",
  "lino",
  "nylon",
  "malla",
  "foamy",
];

function Banco() {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const motor = useRef<Probador | null>(null);
  const mapas = useMemo(() => mapasDeEjemplo(), []);
  const [tejido, setTejido] = useState<Tejido>("gabardina");
  const [colorHex, setColorHex] = useState("#1c2b4a");
  const [luz, setLuz] = useState({ azimut: -2.3, elevacion: 0.75 });
  const [zoom, setZoom] = useState(1);
  const [centro, setCentro] = useState({ x: 0.5, y: 0.5 });
  const [fps, setFps] = useState(0);
  const arrastre = useRef<{ x: number; y: number; pan: boolean } | null>(null);

  useEffect(() => {
    if (!lienzo.current) return;
    motor.current = crearProbador(lienzo.current);
    return () => motor.current?.destruir();
  }, []);

  // cuadro continuo para medir fps de verdad
  const escena = useRef({ mapas, tela: { tejido, colorHex }, luz, zoom, centro });
  escena.current = { mapas, tela: { tejido, colorHex }, luz, zoom, centro };
  useEffect(() => {
    let id = 0;
    let n = 0;
    let t0 = performance.now();
    const cuadro = () => {
      motor.current?.dibujar(escena.current);
      if (++n === 30) {
        const t = performance.now();
        setFps(Math.round((30 * 1000) / (t - t0)));
        t0 = t;
        n = 0;
      }
      id = requestAnimationFrame(cuadro);
    };
    id = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6">
      <h1 className="font-display text-2xl font-semibold text-foreground">
        Probador de telas · motor
      </h1>
      <p className="text-sm text-muted-foreground">
        Mapas de EJEMPLO, no un logotipo real. Arrastra para mover la luz, rueda para acercar, mayús
        + arrastrar para mover la vista.{" "}
        {motor.current && !motor.current.soportado ? "Este equipo no tiene WebGL2." : `${fps} fps`}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {TEJIDOS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTejido(t)}
            className={`rounded-full border px-3 py-1 text-sm ${
              t === tejido
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground"
            }`}
          >
            {t}
          </button>
        ))}
        <label className="ml-2 flex items-center gap-2 text-sm text-muted-foreground">
          Color
          <input type="color" value={colorHex} onChange={(e) => setColorHex(e.target.value)} />
        </label>
      </div>
      <canvas
        ref={lienzo}
        className="aspect-[16/10] w-full touch-none rounded-2xl border border-border"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          arrastre.current = { x: e.clientX, y: e.clientY, pan: e.shiftKey };
        }}
        onPointerMove={(e) => {
          const a = arrastre.current;
          if (!a) return;
          const r = e.currentTarget.getBoundingClientRect();
          if (a.pan) {
            const k = 1 / (zoom * 0.78 * Math.min(r.width / mapas.ancho, r.height / mapas.alto));
            setCentro((c) => ({
              x: c.x - ((e.clientX - a.x) * k) / mapas.ancho,
              y: c.y - ((e.clientY - a.y) * k) / mapas.alto,
            }));
            arrastre.current = { ...a, x: e.clientX, y: e.clientY };
          } else {
            const dx = (e.clientX - r.left) / r.width - 0.5;
            const dy = (e.clientY - r.top) / r.height - 0.5;
            setLuz({
              azimut: Math.atan2(dy, dx),
              elevacion: Math.max(0.12, (Math.PI / 2) * (1 - Math.min(1, Math.hypot(dx, dy) * 2))),
            });
          }
        }}
        onPointerUp={() => (arrastre.current = null)}
        onWheel={(e) =>
          setZoom((z) => Math.min(40, Math.max(0.5, z * Math.exp(-e.deltaY * 0.0015))))
        }
      />
    </div>
  );
}
