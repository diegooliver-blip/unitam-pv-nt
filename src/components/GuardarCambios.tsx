import { useEstadoDeGuardado, usePedido } from "@/lib/pedido-erp";

/* «GUARDAR CAMBIOS» (comentario 16, C38 «lo capturado no se pierde»).
 *
 * El pedido ya se guarda solo al dejar de escribir; este botón lo hace A LA
 * VISTA y a la orden: escribe lo pendiente YA (`guardarAhora`) y dice cómo va.
 * Chico y sin opinión de dónde va: cada estudio lo monta en su barra.
 * Sólo usa tokens de `packages/design-system/tokens.css`. */

const ROTULO = {
  guardado: "Guardado ✓",
  pendiente: "Cambios sin guardar",
  guardando: "Guardando…",
  fallo: "No se pudo guardar",
} as const;

export function GuardarCambios({ className = "" }: { className?: string }) {
  const estadoDeGuardado = useEstadoDeGuardado();
  const { guardarAhora } = usePedido();
  const ocupado = estadoDeGuardado === "guardando";
  return (
    <div
      className={`inline-flex items-center gap-3 ${className}`}
      data-testid="guardar-cambios"
      data-guardar-cambios={estadoDeGuardado}
    >
      <button
        type="button"
        onClick={() => void guardarAhora()}
        disabled={ocupado}
        className="min-h-[44px] min-w-[44px] rounded-full border border-border bg-background px-4 text-sm font-medium text-foreground disabled:opacity-60"
      >
        Guardar cambios
      </button>
      <span
        role="status"
        aria-live="polite"
        className={`text-sm ${estadoDeGuardado === "fallo" ? "text-destructive" : "text-muted-foreground"}`}
      >
        {ROTULO[estadoDeGuardado]}
      </span>
    </div>
  );
}
