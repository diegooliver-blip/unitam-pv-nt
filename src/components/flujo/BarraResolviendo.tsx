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
  useNivelAtras({ profundidad: 80, puede: () => true, volver: onVolver });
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
