import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { encuadreEnVista } from "@/lib/bordado";
import { posicionesMarcadas, vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import { type Eleccion } from "@/lib/pedido-erp";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";
import { BordadoCompuesto } from "./BordadoCompuesto";

/* ── EL VISOR DE 4 VISTAS · girar la prenda con el dedo ────────────────────
 *
 * NO ES UN 360°. No hay modelo 3D de ninguna prenda: hay hasta cuatro fotos
 * reales (frente, espalda y los dos laterales). Llamarlo 360° prometería
 * ángulos intermedios que no existen, así que se etiqueta «4 vistas».
 *
 * EL ORDEN ES EL DE DAR LA VUELTA A LA PRENDA, no el del catálogo de fotos:
 * Frente → Lateral izquierdo → Espalda → Lateral derecho → Frente. Arrastrar a
 * la izquierda avanza; a la derecha regresa. El arrastre salta a la vista más
 * cercana (snap) y el cambio es un fundido de ~200 ms hecho solo con opacidad,
 * para que vaya a 60 fps en la tablet. Con «reducir movimiento» el cambio es
 * directo (ver `.visor-vistas__capa` en styles-bordado.css).
 *
 * Una vista que el modelo no tiene en foto SE OMITE de la vuelta: simularla
 * sería inventar cómo se ve esa cara de la prenda.
 *
 * Los logotipos se pintan con `BordadoCompuesto`, la misma composición del
 * editor y de la pantalla anterior: la posición que se ve aquí es la que se
 * borda, cuello incluido.
 */

export const VUELTA = ["Frente", "Lateral izquierdo", "Espalda", "Lateral derecho"] as const;

type Foto = { principal: string; vistas: ReadonlyArray<readonly [string, string]> } | null;
type Renglon = { elecciones: Record<string, Eleccion>; sku?: string };

/** Las vistas de la vuelta que de verdad tienen foto. Sin fotos, solo el frente. */
export function vistasDeLaVuelta(foto: Foto): string[] {
  const hay = VUELTA.filter((v) => foto?.vistas.some((x) => x[0] === v));
  return hay.length > 0 ? hay : ["Frente"];
}

const idDeVista = (v: string) => v.replace(/\s+/g, "-");

export function VisorDeVistas({
  foto,
  renglon,
  titulo,
  vistaInicial,
  onCerrar,
  realista,
}: {
  foto: Foto;
  renglon: Renglon;
  titulo: string;
  vistaInicial: string;
  onCerrar: () => void;
  /** El bordado realista de «Generar» (punto 10), con más resolución para la lupa. */
  realista?: { luz: number; original: boolean; resolucion?: number } | undefined;
}) {
  const vistas = useMemo(() => vistasDeLaVuelta(foto), [foto]);
  const [indice, setIndice] = useState(() => Math.max(0, vistas.indexOf(vistaInicial)));
  const [lupa, setLupa] = useState(1);
  const [desliz, setDesliz] = useState(0);
  const [arrastrando, setArrastrando] = useState(false);
  const arrastre = useRef<{ x: number; base: number; ancho: number } | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  const cerrar = useRef<HTMLButtonElement>(null);
  /* `onCerrar` llega como función nueva en cada render del padre: se guarda en
   * una ref para que el efecto del teclado no se rehaga (ni robe el foco). */
  const alCerrar = useRef(onCerrar);
  useEffect(() => {
    alCerrar.current = onCerrar;
  }, [onCerrar]);

  const vista = vistas[indice] ?? "Frente";
  const n = vistas.length;
  const ir = (i: number) => setIndice(((i % n) + n) % n);

  /* LAS CUATRO FOTOS SE PIDEN AL ABRIR, no al girar: el fundido no puede
   * esperar a la red, o la vuelta enseña un hueco a media animación. */
  useEffect(() => {
    for (const [, url] of foto?.vistas ?? []) {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
    }
  }, [foto]);

  /* Escape cierra, Tab no se sale del diálogo, y al cerrar el foco vuelve a
   * lo que lo abrió: es lo que espera quien navega con teclado o lector. */
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    cerrar.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        alCerrar.current();
        return;
      }
      if (e.key === "ArrowRight") setIndice((i) => (i + 1) % n);
      if (e.key === "ArrowLeft") setIndice((i) => (i - 1 + n) % n);
      if (e.key !== "Tab" || !caja.current) return;
      const enfocables = caja.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      );
      if (enfocables.length === 0) return;
      const primero = enfocables[0]!;
      const ultimo = enfocables[enfocables.length - 1]!;
      if (e.shiftKey && document.activeElement === primero) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      previo?.focus?.();
    };
  }, [n]);

  /* EL ACERCAMIENTO VA AL BORDADO, no al centro de la foto: misma cuenta
   * (`encuadreEnVista`) con que se dibuja el logotipo. */
  const propia = foto?.vistas.some((v) => v[0] === vista);
  const primera = posicionesMarcadas(renglon.elecciones, renglon.sku).find(
    (p) => vistaDeLaPosicion(p) === vista,
  );
  const foco = primera
    ? encuadreEnVista(primera, propia ? vista : "Frente")
    : { xPct: 50, yPct: 50 };

  /* Un paso de la vuelta por cada 30 % del ancho arrastrado. Mientras el dedo
   * se mueve, la vista ya cambia (snap en vivo) y la foto acompaña al dedo un
   * poco, amortiguada, para que se sienta que se está girando algo. */
  const paso = (dx: number, ancho: number) => Math.round(-dx / Math.max(1, ancho * 0.3));
  const puedeGirar = n > 1 && lupa === 1;
  const soltar = () => {
    arrastre.current = null;
    setArrastrando(false);
    setDesliz(0);
  };

  return (
    <SobreLaPantalla>
      <div
        className="visor-vistas backdrop-in fixed inset-0 z-[60] grid place-items-center bg-navy/90 p-4 backdrop-blur"
        role="dialog"
        aria-modal="true"
        aria-label={`${titulo} · 4 vistas`}
        data-testid="visor-de-vistas"
        data-vista={vista}
        onClick={(e) => {
          if (e.target === e.currentTarget) onCerrar();
        }}
      >
        <div ref={caja} className="w-full max-w-md">
          <div className="mb-2 flex items-center justify-between gap-3 text-white">
            <p className="min-w-0 truncate text-sm font-bold">
              {titulo}
              <span className="ml-2 rounded-full border border-white/30 px-2 py-0.5 text-[11px] font-semibold text-white/80">
                4 vistas
              </span>
            </p>
            <button
              ref={cerrar}
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar visor"
              className="touch press grid place-items-center rounded-xl bg-white px-3 text-navy"
            >
              <X className="size-5" />
            </button>
          </div>

          <div
            className={`visor-vistas__escena overflow-hidden rounded-xl ${puedeGirar ? "cursor-grab touch-pan-y" : ""}`}
            /* Sin esto, el ratón arrastra la foto como archivo y el navegador
             * cancela el gesto antes de girar nada. */
            onDragStart={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              if (!puedeGirar) return;
              arrastre.current = {
                x: e.clientX,
                base: indice,
                ancho: e.currentTarget.getBoundingClientRect().width,
              };
              setArrastrando(true);
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const a = arrastre.current;
              if (!a) return;
              const dx = e.clientX - a.x;
              setDesliz(dx * 0.12);
              ir(a.base + paso(dx, a.ancho));
            }}
            onPointerUp={soltar}
            onPointerCancel={soltar}
          >
            <div
              className="visor-vistas__pila relative aspect-[3/4] w-full"
              data-arrastrando={arrastrando ? "" : undefined}
              style={{
                transform: `translateX(${desliz}px) scale(${lupa})`,
                transformOrigin: `${foco.xPct}% ${foco.yPct}%`,
              }}
            >
              {vistas.map((v) => (
                <div
                  key={v}
                  className="visor-vistas__capa absolute inset-0"
                  data-activa={v === vista ? "" : undefined}
                  aria-hidden={v !== vista}
                >
                  <BordadoCompuesto foto={foto} vista={v} renglon={renglon} realista={realista} />
                </div>
              ))}
            </div>
          </div>

          <div
            className="mt-3 flex flex-wrap justify-center gap-2"
            role="group"
            aria-label="Vistas"
          >
            {vistas.map((v, i) => (
              <button
                key={v}
                type="button"
                onClick={() => setIndice(i)}
                aria-pressed={v === vista}
                data-testid={`vista-${idDeVista(v)}`}
                className="visor-vistas__chip touch press rounded-full px-4 text-[13px] font-semibold"
              >
                {v}
              </button>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setLupa((v) => Math.max(1, v - 1))}
              disabled={lupa === 1}
              aria-label="Alejar"
              className="touch press grid place-items-center rounded-xl border border-white/30 bg-white/10 px-4 text-white disabled:opacity-40"
            >
              <Minus className="size-5" />
            </button>
            <span className="min-w-12 text-center text-sm font-bold text-white tabular-nums">
              {lupa}×
            </span>
            <button
              type="button"
              onClick={() => setLupa((v) => Math.min(3, v + 1))}
              disabled={lupa === 3}
              aria-label="Acercar al bordado"
              className="touch press grid place-items-center rounded-xl border border-white/30 bg-white/10 px-4 text-white disabled:opacity-40"
            >
              <Plus className="size-5" />
            </button>
          </div>

          <p className="mt-2 text-center text-[11px] text-white/75">
            {n > 1
              ? lupa === 1
                ? "Arrastra a los lados para girar la prenda"
                : "Aleja para volver a girar la prenda"
              : "De este modelo solo hay una vista fotográfica; las demás no se simulan"}
          </p>
        </div>
      </div>
    </SobreLaPantalla>
  );
}
