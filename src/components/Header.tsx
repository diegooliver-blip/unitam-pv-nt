import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Home, ShoppingCart } from "lucide-react";
import { SUCURSALES } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import { useLlaveDeCambio } from "@/lib/motion";

/* El ancla de marca.
 *
 * Vivia dentro de routes/index.tsx, en la misma funcion que la maquina de
 * pasos y la cascada de ternarios del main. Ahi no habia forma de demostrar
 * que un rediseno de lo de abajo no lo tocaba: el diff siempre salia sucio.
 * Aqui si: este archivo se queda igual aunque el flujo cambie entero.
 *
 * Lo que entra por props es solo lo que el header no puede saber por si
 * mismo -en que paso va el pedido y a donde puede ir-; el resto lo lee del
 * estado del pedido, que es su fuente, y la sombra al hacer scroll es suya.
 */

const PASOS = ["Cliente", "Prendas", "Bordado", "Cerrar"] as const;

export function Header({
  paso,
  puedeIr,
  onIr,
  onInicio,
}: {
  paso: number;
  puedeIr: (i: number) => boolean;
  onIr: (i: number) => void;
  onInicio: () => void;
}) {
  const { encabezado, totales, folio } = usePedido();
  const suc = SUCURSALES.find((s) => s.clave === encabezado.sucursal);
  const llaveCarrito = useLlaveDeCambio(totales.prendas);
  const [conSombra, setConSombra] = useState(false);

  /* Sombra del header solo con scroll: antes estaba plano siempre. */
  useEffect(() => {
    const on = () => setConSombra(window.scrollY > 4);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header
      className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur transition-shadow duration-200"
      style={{ boxShadow: conSombra ? "var(--shadow-soft)" : "none" }}
    >
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onInicio}
            title="Empezar un pedido nuevo"
            className="press grid size-11 place-items-center rounded-xl border border-border bg-card text-muted-foreground"
          >
            <Home className="size-4" />
            <span className="sr-only">Volver al inicio</span>
          </button>
          {/* Atras global: acompana todo el proceso, no solo los pasos que
           * traen su propio boton al pie. En tablet es el gesto que la
           * vendedora busca primero cuando se equivoco de pantalla. */}
          <button
            type="button"
            disabled={paso < 0 || Boolean(folio)}
            onClick={() => onIr(paso - 1)}
            title="Regresar un paso"
            className="press grid size-11 place-items-center rounded-xl border border-border bg-card text-foreground disabled:opacity-35"
          >
            <ArrowLeft className="size-5" />
            <span className="sr-only">Atras</span>
          </button>
          <img
            src="/logo-unitam.png"
            alt={`UNITAM · sucursal ${suc?.clave ?? ""}`}
            width={132}
            height={42}
            className="h-8 w-auto"
          />
        </div>

        {paso >= 0 && <Stepper paso={paso} folio={folio} puedeIr={puedeIr} onIr={onIr} />}

        <div className="ml-auto flex items-center gap-2">
          <span
            id="icono-carrito"
            className="relative grid size-9 place-items-center rounded-xl border border-border bg-card text-primary"
          >
            <span key={`t${llaveCarrito}`} className={llaveCarrito > 0 ? "tilt-once" : undefined}>
              <ShoppingCart className="size-4" />
            </span>
            {totales.prendas > 0 && (
              <span
                key={`b${llaveCarrito}`}
                className="pop-in absolute -top-1.5 -right-1.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground tabular-nums"
              >
                {totales.prendas}
              </span>
            )}
          </span>
          <span className="text-[10px] font-bold tracking-[0.16em] text-foreground uppercase">
            Carrito
          </span>
        </div>
      </div>
    </header>
  );
}

/** Stepper continuo: una sola pastilla que se desliza al paso activo, checks
 * que se dibujan y conectores que se rellenan. La pastilla es un elemento
 * aparte movido con transform, así que moverla no dispara layout. */
function Stepper({
  paso,
  folio,
  puedeIr,
  onIr,
}: {
  paso: number;
  folio: string | null;
  puedeIr: (i: number) => boolean;
  onIr: (i: number) => void;
}) {
  const lista = useRef<HTMLOListElement | null>(null);
  const botones = useRef<Array<HTMLButtonElement | null>>([]);
  const [pastilla, setPastilla] = useState<{ x: number; w: number } | null>(null);

  useEffect(() => {
    const activo = botones.current[paso];
    const cont = lista.current;
    if (!activo || !cont || folio) {
      setPastilla(null);
      return;
    }
    const a = activo.getBoundingClientRect();
    const c = cont.getBoundingClientRect();
    setPastilla({ x: a.left - c.left, w: a.width });
  }, [paso, folio]);

  return (
    <nav aria-label="Pasos del pedido" className="order-3 w-full sm:order-none sm:w-auto">
      <ol ref={lista} className="relative flex items-center gap-1">
        {pastilla && (
          <li
            aria-hidden
            className="slider-pill absolute top-0 bottom-0 left-0 rounded-full bg-primary"
            style={{ transform: `translateX(${pastilla.x}px)`, width: pastilla.w }}
          />
        )}
        {PASOS.map((etiqueta, i) => {
          const hecho = i < paso || Boolean(folio);
          const actual = i === paso && !folio;
          const habilitado = puedeIr(i);
          return (
            <li key={etiqueta} className="relative flex items-center">
              <button
                ref={(el) => {
                  botones.current[i] = el;
                }}
                type="button"
                onClick={() => habilitado && onIr(i)}
                disabled={!habilitado}
                aria-current={actual ? "step" : undefined}
                className={`press inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold ${
                  actual
                    ? "text-primary-foreground"
                    : hecho
                      ? "text-success"
                      : habilitado
                        ? "text-muted-foreground"
                        : "text-muted-foreground/45"
                }`}
              >
                <span
                  className={`grid size-5 shrink-0 place-items-center rounded-full text-[10px] ${
                    actual
                      ? "bg-white/20"
                      : hecho
                        ? "pop-in bg-success/20"
                        : "border border-current"
                  }`}
                >
                  {hecho ? <CheckDibujado /> : i + 1}
                </span>
                <span className="hidden sm:inline">{etiqueta}</span>
              </button>
              {i < PASOS.length - 1 && (
                <span
                  aria-hidden
                  className="relative mx-0.5 h-px w-3 overflow-hidden bg-border sm:w-5"
                >
                  <span
                    className="absolute inset-0 origin-left bg-success/60 transition-transform duration-300 ease-out"
                    style={{ transform: `scaleX(${hecho ? 1 : 0})` }}
                  />
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** El check no aparece: se dibuja. */
function CheckDibujado() {
  return (
    <svg viewBox="0 0 24 24" className="size-3" fill="none" aria-hidden>
      <path
        d="M4 12.5 9.5 18 20 6.5"
        stroke="currentColor"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="draw-stroke"
        style={{ ["--largo" as string]: "26" }}
      />
    </svg>
  );
}
