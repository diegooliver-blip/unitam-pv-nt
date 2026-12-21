import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { siguientePaso, type PasoDeLaBarra, type PasoDelLogo } from "@/lib/pasos-del-logo";

/* LA BARRA DE PASOS DEL LOGOTIPO NUEVO (comentario 16, P16-R7 · 2026-12-21).
 *
 * «Subir · Recortar · Hilos · Bordado · Listo», a la vista mientras se trabaja
 * un logotipo nuevo. Cada paso se toca (≥44 px) y dice cómo va; «Continuar»
 * GUARDA lo anterior y pasa al siguiente. La lógica es de
 * `src/lib/pasos-del-logo.ts`; aquí sólo se pinta.
 *
 * No agrega toques obligatorios: nada del camino exige pasar por la barra.
 * Sólo tokens del sistema; la única animación es de opacidad/transform y se
 * apaga con `prefers-reduced-motion`. */
export function PasosDelLogo({
  pasos,
  onIr,
  onContinuar,
}: {
  pasos: readonly PasoDeLaBarra[];
  onIr: (paso: PasoDelLogo) => void;
  /** Guarda y lleva al siguiente paso. Resuelve cuando ya se guardó. */
  onContinuar: (siguiente: PasoDelLogo) => Promise<void>;
}) {
  const [ocupado, setOcupado] = useState(false);
  const actual = pasos.find((p) => p.estado === "actual")?.paso ?? "subir";
  const sigue = siguientePaso(actual);
  const sigueTocable = sigue ? (pasos.find((p) => p.paso === sigue)?.tocable ?? false) : false;
  return (
    <nav
      aria-label="Pasos del logotipo nuevo"
      data-testid="pasos-del-logo"
      data-paso-actual={actual}
      className="mt-3 flex flex-wrap items-center gap-2"
    >
      <ol className="flex flex-1 flex-wrap items-center gap-1.5">
        {pasos.map((p, i) => (
          <li key={p.paso} className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid={`paso-del-logo-${p.paso}`}
              data-estado={p.estado}
              aria-current={p.estado === "actual" ? "step" : undefined}
              disabled={!p.tocable}
              onClick={() => onIr(p.paso)}
              className={`inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-[opacity,transform] duration-150 active:scale-[0.97] disabled:opacity-50 motion-reduce:transition-none motion-reduce:active:scale-100 ${
                p.estado === "actual"
                  ? "border-primary bg-primary text-primary-foreground"
                  : p.estado === "hecho"
                    ? "border-border bg-background text-foreground"
                    : "border-dashed border-border bg-background text-muted-foreground"
              }`}
            >
              {p.estado === "hecho" ? (
                <Check className="size-4" strokeWidth={2.5} aria-hidden />
              ) : (
                <span aria-hidden className="tabular-nums opacity-75">
                  {i + 1}
                </span>
              )}
              {p.rotulo}
              <span className="sr-only">
                {p.estado === "hecho" ? " (hecho)" : p.estado === "actual" ? " (aquí vas)" : ""}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {sigue && (
        <button
          type="button"
          data-testid="pasos-del-logo-continuar"
          disabled={ocupado || !sigueTocable}
          onClick={() => {
            setOcupado(true);
            void onContinuar(sigue).finally(() => setOcupado(false));
          }}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border bg-background px-4 text-sm font-medium text-foreground disabled:opacity-50"
        >
          {ocupado ? "Guardando…" : "Continuar"}
          <ArrowRight className="size-4" aria-hidden />
        </button>
      )}
    </nav>
  );
}
