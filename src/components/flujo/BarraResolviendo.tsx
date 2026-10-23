import { useEffect, useRef } from "react";
import { ArrowLeft } from "lucide-react";
import { useNivelAtras } from "@/lib/atras";

/* «RESOLVIENDO: … · VOLVER AL RESUMEN» (Diego, 2026-10-15 noche).
 *
 * La barra discreta del modo «resolver y volver»: se llegó aquí tocando una
 * alarma del cierre. Registra un nivel de atrás (más superficial que el
 * carrito, más profundo que los sub-pasos del estudio) para que la flecha y el
 * atrás del navegador regresen al resumen igual que el botón. */
export function BarraResolviendo({
  que,
  resuelto,
  volverA = "resumen",
  onVolver,
}: {
  que: string;
  resuelto: boolean;
  /** «resumen» si se vino del cierre; «donde-estaba» si fue la campana en armar. */
  volverA?: "resumen" | "donde-estaba";
  onVolver: () => void;
}) {
  /* ATRÁS = EL PASO INMEDIATO ANTERIOR, TAMBIÉN AQUÍ (Diego, 2026-10-23: «no
   * que me regrese 5 pasos atrás»). Antes este nivel contestaba SIEMPRE: tras
   * entrar por la campana a 4.1 y avanzar a 4.3, un atrás saltaba directo al
   * resumen. Ahora sólo regresa al resumen desde el paso POR EL QUE SE ENTRÓ
   * (y sin capa encima); desde los que se avanzó después, contestan los
   * sub-pasos de siempre (4.3 → 4.2 → 4.1). El paso de entrada es el primero
   * que se queda quieto tras abrir la barra: la ruta puede pintar uno de paso
   * antes de llegar. La barra «Volver al resumen» sigue siendo el atajo. */
  const entrada = useRef<string | null>(null);
  useEffect(() => {
    const raiz = document.documentElement;
    let reloj = 0;
    const fijar = () => {
      window.clearTimeout(reloj);
      reloj = window.setTimeout(() => {
        if (entrada.current === null) entrada.current = raiz.dataset["pasoDelFlujo"] ?? null;
      }, 600);
    };
    const obs = new MutationObserver(() => {
      if (entrada.current === null) fijar();
    });
    obs.observe(raiz, { attributes: true, attributeFilter: ["data-paso-del-flujo"] });
    fijar();
    return () => {
      obs.disconnect();
      window.clearTimeout(reloj);
    };
  }, []);
  const capaEncima = () =>
    document.querySelector(
      '[data-testid="ficha-de-la-prenda"], [data-testid="camino-automatico"]',
    ) !== null;
  useNivelAtras({
    profundidad: 80,
    puede: () =>
      entrada.current === null ||
      (document.documentElement.dataset["pasoDelFlujo"] === entrada.current && !capaEncima()),
    volver: onVolver,
  });
  /* Ya sin sub-pasos que deshacer (p. ej. se entró en 4.2 y se retrocedió a
   * 4.1), el siguiente atrás regresa al resumen y no sale al catálogo: va
   * antes que la alarma del estudio (1.5) y que los bloques de Armar (1). */
  useNivelAtras({ profundidad: 1.6, puede: () => true, volver: onVolver });
  return (
    <div
      role="status"
      data-testid="barra-resolviendo"
      className="fixed bottom-4 left-1/2 z-[60] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full border border-border bg-card px-4 py-2 text-sm shadow-lg"
    >
      <span className="min-w-0 truncate text-foreground">
        <span className="font-semibold">{resuelto ? "Resuelto" : "Resolviendo"}:</span> {que}
      </span>
      <button
        type="button"
        onClick={onVolver}
        data-testid="volver-al-resumen"
        className="press flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-primary px-3 font-semibold text-primary-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {volverA === "resumen" ? "Volver al resumen" : "Volver a donde estaba"}
      </button>
    </div>
  );
}
