/* «ASÍ LO HICE» · el cliente ve cómo su foto se volvió logo, paso por paso, y
 * Diseño ve exactamente qué se le hizo.
 *
 * Recorre la corrida REAL (`asi-lo-hice.ts`): las imágenes que el pipeline
 * produjo, la caja de la detección con su seguridad, el contorno del vector
 * dibujándose y los puntos del trazo apareciendo uno a uno, unidos por la
 * curva real del SVG (con sus puntos de control), hasta cerrarla. Un paso sin imagen lo dice («sin imagen todavía»). Se navega a mano
 * (atrás, adelante, tocar un paso) o se reproduce solo. Con
 * `prefers-reduced-motion` no hay animación: todo aparece de una vez. */

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff, Pause, Play } from "lucide-react";
import { AntesYDespues } from "./AntesYDespues";
import { DAMERO } from "./estilos";
import type { ContornoTrazado, PasoDeLaCorrida, SvgEnPuntos } from "./asi-lo-hice";
import "./asi-lo-hice.css";

const DURACION: Record<string, number> = { contorno: 3200, puntos: 4600 };
const DURACION_BASE = 2800;
const MS_DE_PUNTOS = 3600;

function sinMovimiento(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function AsiLoHice({ pasos }: { pasos: PasoDeLaCorrida[] }) {
  const [i, setI] = useState(0);
  const [solo, setSolo] = useState(() => !sinMovimiento());
  const paso = pasos[i]!;
  const ultimo = i === pasos.length - 1;

  useEffect(() => {
    if (!solo || ultimo) return;
    const t = setTimeout(() => setI((n) => n + 1), DURACION[paso.id] ?? DURACION_BASE);
    return () => clearTimeout(t);
  }, [solo, ultimo, paso.id]);

  const ir = (n: number) => {
    setSolo(false);
    setI(Math.max(0, Math.min(pasos.length - 1, n)));
  };

  return (
    <section
      data-testid="asi-lo-hice"
      data-paso={paso.id}
      data-reproduciendo={solo && !ultimo ? "si" : "no"}
      className="mt-6 rounded-2xl border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[17px] font-bold text-foreground">Así lo hice, paso por paso</h3>
        <button
          type="button"
          data-testid="asi-reproducir"
          onClick={() => {
            if (ultimo) setI(0);
            setSolo((s) => (ultimo ? true : !s));
          }}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-4 text-[14px] font-bold text-foreground"
        >
          {solo && !ultimo ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
          {solo && !ultimo ? "Pausar" : ultimo ? "Ver otra vez" : "Reproducir"}
        </button>
      </div>

      <ol className="mt-3 flex gap-1.5 overflow-x-auto pb-1" data-testid="asi-tira">
        {pasos.map((p, n) => (
          <li key={p.id} className="shrink-0">
            <button
              type="button"
              data-testid={`asi-paso-${p.id}`}
              aria-current={n === i ? "step" : undefined}
              onClick={() => ir(n)}
              className={`min-h-11 rounded-xl border-2 px-3 text-[12px] font-bold whitespace-nowrap ${
                n === i
                  ? "border-azure bg-azure-soft text-azure"
                  : n < i
                    ? "border-success/50 bg-card text-foreground"
                    : "border-border bg-card text-muted-foreground"
              }`}
            >
              <span className="tabular-nums">{n + 1}</span> · {p.corto}
              {p.vista.tipo === "sin-imagen" && (
                <ImageOff size={12} className="ml-1 inline" aria-label="sin imagen" />
              )}
            </button>
          </li>
        ))}
      </ol>

      <p
        data-testid="asi-linea"
        className="mt-3 text-[18px] leading-snug font-semibold text-foreground"
      >
        {paso.linea}
      </p>

      <div className="mt-3" data-testid="asi-vista" data-tipo={paso.vista.tipo}>
        <Vista key={paso.id} paso={paso} />
      </div>

      {paso.nota && (
        <p data-testid="asi-nota" className="mt-2 text-[12px] leading-snug text-muted-foreground">
          Para Diseño: {paso.nota}
        </p>
      )}

      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          data-testid="asi-atras"
          onClick={() => ir(i - 1)}
          disabled={i === 0}
          className="inline-flex min-h-11 min-w-11 items-center gap-1 rounded-xl border border-border bg-background px-4 text-[14px] font-bold text-foreground disabled:opacity-40"
        >
          <ChevronLeft size={20} aria-hidden /> Atrás
        </button>
        <span className="font-mono text-[13px] font-bold tabular-nums text-muted-foreground">
          {i + 1} / {pasos.length}
        </span>
        <button
          type="button"
          data-testid="asi-adelante"
          onClick={() => ir(i + 1)}
          disabled={ultimo}
          className="inline-flex min-h-11 min-w-11 items-center gap-1 rounded-xl border border-border bg-background px-4 text-[14px] font-bold text-foreground disabled:opacity-40"
        >
          Adelante <ChevronRight size={20} aria-hidden />
        </button>
      </div>
    </section>
  );
}

const MARCO =
  "relative grid h-[min(46vh,440px)] w-full place-items-center overflow-hidden rounded-2xl border border-border bg-secondary";

function Vista({ paso }: { paso: PasoDeLaCorrida }) {
  const v = paso.vista;
  switch (v.tipo) {
    case "imagen":
      return (
        <div
          className={`${MARCO} ${v.tela ? "lt-muestra-tela" : ""}`}
          style={v.damero ? DAMERO : undefined}
        >
          <img src={v.src} alt={paso.linea} className="max-h-full max-w-full object-contain p-3" />
        </div>
      );
    case "caja":
      return (
        <div className={MARCO}>
          {/* El contenedor ajusta su tamaño a la foto para que la caja (0..1)
           * caiga exactamente sobre ella. */}
          <div className="relative inline-block max-h-full max-w-full p-3">
            <div className="relative">
              <img
                src={v.src}
                alt="Tu foto, con el logotipo encontrado"
                className="block max-h-[min(40vh,400px)] max-w-full object-contain"
              />
              <div
                data-testid="asi-caja"
                className="asi-caja absolute rounded-md border-[3px] border-azure"
                style={{
                  left: `${v.caja.x * 100}%`,
                  top: `${v.caja.y * 100}%`,
                  width: `${v.caja.w * 100}%`,
                  height: `${v.caja.h * 100}%`,
                }}
              >
                {v.confianzaPct != null && (
                  <span className="absolute -top-8 left-0 rounded-full border-2 border-azure bg-card px-2 py-1 text-[12px] font-bold whitespace-nowrap text-azure tabular-nums">
                    {v.confianzaPct} % · {v.fuente}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    case "contorno":
      return <Contorno svg={v.svg} />;
    case "puntos":
      return <Puntos svg={v.svg} />;
    case "comparar":
      return (
        <AntesYDespues
          antes={v.antes}
          despues={v.despues}
          rotuloDespues={v.rotulo}
          nota="Del lado izquierdo, tu foto ya enderezada; del derecho, lo que va a bordarse."
        />
      );
    case "sin-imagen":
      return (
        <div className={`${MARCO} border-dashed`} data-testid="asi-sin-imagen">
          <div className="max-w-[40ch] p-4 text-center">
            <ImageOff className="mx-auto text-muted-foreground" size={28} aria-hidden />
            <p className="mt-2 text-[14px] font-bold text-foreground">Sin imagen todavía</p>
            <p className="mt-1 text-[12px] leading-snug text-muted-foreground">{v.motivo}</p>
          </div>
        </div>
      );
  }
}

/** El contorno de cada color, dibujándose. */
function Contorno({ svg }: { svg: SvgEnPuntos }) {
  return (
    <div className={MARCO}>
      <svg
        data-testid="asi-contorno"
        viewBox={`0 0 ${svg.ancho} ${svg.alto}`}
        className="max-h-full max-w-full p-4 text-azure"
        style={{ height: "100%", width: "100%" }}
      >
        {svg.capas.map((c, n) => (
          <path
            key={n}
            d={c.d}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
            pathLength={1}
            className="asi-trazo"
          />
        ))}
      </svg>
    </div>
  );
}

/** EL RECORTE POR PUNTOS: los vértices reales del trazo, uno a uno, unidos
 *  por la CURVA REAL del SVG (sus `C`/`Q`/`A`), no por rectas: una recta entre
 *  dos vértices de una curva se mete dentro del borde. El contorno crece tramo
 *  a tramo y, mientras crece, el tramo nuevo enseña sus puntos de control
 *  (cuadritos con su asa). Cada contorno se cierra cuando llega su último
 *  punto, y al final entra el relleno de su color. Con
 *  `prefers-reduced-motion`, todo aparece de una vez y sin asas. */
function Puntos({ svg }: { svg: SvgEnPuntos }) {
  const planos = useMemo(() => {
    let base = 0;
    const out: { hex: string; trazo: ContornoTrazado; desde: number }[] = [];
    for (const c of svg.capas)
      for (const t of c.trazos) {
        out.push({ hex: c.hex, trazo: t, desde: base });
        base += t.tramos.length + 1;
      }
    return out;
  }, [svg]);
  const total = svg.totalPuntos;
  const [cuantos, setCuantos] = useState(() => (sinMovimiento() ? total : 0));

  useEffect(() => {
    if (sinMovimiento()) {
      setCuantos(total);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const paso = (t: number) => {
      const k = Math.min(1, (t - t0) / MS_DE_PUNTOS);
      setCuantos(Math.round(k * total));
      if (k < 1) raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [total]);

  const r = Math.max(svg.ancho, svg.alto) / 160;
  const completo = cuantos >= total;
  const curvos = useMemo(
    () => planos.reduce((n, p) => n + p.trazo.tramos.filter((t) => t.d[0] !== "L").length, 0),
    [planos],
  );

  return (
    <div className={MARCO}>
      <svg
        data-testid="asi-puntos"
        data-puntos-pintados={cuantos}
        data-puntos-total={total}
        data-tramos-curvos={curvos}
        viewBox={`${-r * 2} ${-r * 2} ${svg.ancho + r * 4} ${svg.alto + r * 4}`}
        className="p-4 text-azure"
        style={{ height: "100%", width: "100%" }}
      >
        {completo &&
          svg.capas.map((c, n) => (
            <path
              key={`f${n}`}
              d={c.d}
              fill={c.hex}
              fillRule="evenodd"
              opacity={0.85}
              className="asi-relleno"
            />
          ))}
        {planos.map((c, n) => {
          const { inicio, tramos } = c.trazo;
          const visibles = Math.max(0, Math.min(tramos.length + 1, cuantos - c.desde));
          if (!visibles) return null;
          const hechos = tramos.slice(0, visibles - 1);
          const cerrado = visibles === tramos.length + 1;
          const d = `M${inicio.x} ${inicio.y} ${hechos.map((t) => t.d).join(" ")}${
            cerrado && c.trazo.cerrado ? " Z" : ""
          }`;
          /* Las asas sólo del tramo que acaba de entrar, mientras el contorno
           * crece: enseñan de dónde sale la curva sin tapar el dibujo. */
          const nuevo = !cerrado && hechos.length ? hechos[hechos.length - 1]! : null;
          const previo =
            nuevo && hechos.length > 1 ? hechos[hechos.length - 2]!.fin : nuevo ? inicio : null;
          const vertices = [inicio, ...hechos.map((t) => t.fin)];
          return (
            <g key={n}>
              <path
                d={d}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
                data-contorno-cerrado={cerrado ? "si" : "no"}
              />
              {nuevo && previo && nuevo.control.length > 0 && (
                <g data-testid="asi-control" className="text-accent" opacity={0.9}>
                  {[
                    [previo, nuevo.control[0]!],
                    [nuevo.control[nuevo.control.length - 1]!, nuevo.fin],
                  ].map(([a, b], k) => (
                    <line
                      key={`l${k}`}
                      x1={a!.x}
                      y1={a!.y}
                      x2={b!.x}
                      y2={b!.y}
                      stroke="currentColor"
                      strokeWidth={1}
                      strokeDasharray="3 2"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                  {nuevo.control.map((p, k) => (
                    <rect
                      key={`c${k}`}
                      x={p.x - r * 0.7}
                      y={p.y - r * 0.7}
                      width={r * 1.4}
                      height={r * 1.4}
                      fill="currentColor"
                    />
                  ))}
                </g>
              )}
              {vertices.map((p, k) => (
                <circle
                  key={k}
                  cx={p.x}
                  cy={p.y}
                  r={r}
                  fill="var(--card)"
                  stroke="currentColor"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
          );
        })}
      </svg>
      <span className="absolute right-3 bottom-3 rounded-full bg-card/90 px-3 py-1 font-mono text-[13px] font-bold tabular-nums text-foreground">
        {cuantos.toLocaleString("es-MX")} / {total.toLocaleString("es-MX")} puntos
      </span>
    </div>
  );
}
