import { ArrowLeft, Check } from "lucide-react";
import { usePedido } from "@/lib/pedido-erp";
import { faltanDigitalizaciones, motivoDigitalizacion } from "@/lib/digitalizacion";
import { faltaExistencia, motivoExistencia } from "@/lib/existencia";
import { textoDelError } from "@/lib/pedido-solicitud";
import { bloqueosParaLevantar } from "@/lib/cierre";
import { bordadosImposibles, falta3D, motivo3D } from "@/lib/limites-logo";
import { logotiposSinPrecio } from "@/lib/cotizacion-vida";

/** Atrás, levantar el pedido y todo lo que dice por qué todavía no se puede. */
export function BarraCierre({
  onAtras,
  impedimentos,
  faltaStock,
  sinPrecioLogo,
  regaladas,
  bordadoImposible,
  sin3D,
  faltaDigi,
}: {
  onAtras: () => void;
  impedimentos: ReturnType<typeof bloqueosParaLevantar>;
  faltaStock: ReturnType<typeof faltaExistencia>;
  sinPrecioLogo: ReturnType<typeof logotiposSinPrecio>;
  regaladas: string[];
  bordadoImposible: ReturnType<typeof bordadosImposibles>;
  sin3D: ReturnType<typeof falta3D>;
  faltaDigi: ReturnType<typeof faltanDigitalizaciones>;
}) {
  const { encabezado: e, confirmar, levantando, errorAlLevantar } = usePedido();
  return (
    <>
      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onAtras}
          className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
        >
          <ArrowLeft className="size-4" />
          Atrás
        </button>
        <button
          type="button"
          onClick={() => void confirmar()}
          disabled={impedimentos.length > 0 || levantando}
          aria-busy={levantando}
          aria-describedby={impedimentos.length > 0 ? "falta-para-levantar" : undefined}
          className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground"
        >
          <Check className="size-5" strokeWidth={3} />
          {levantando ? "Levantando el pedido…" : "Levantar el pedido"}
        </button>
      </div>
      {/* LO QUE CONTESTÓ EL SERVIDOR CUANDO NO LEVANTÓ. Cada código con su
       * frase (`QUE_HACER` en server/pedidos/contrato.ts): qué pasó y qué
       * hacer. Sin conexión no hay folio provisional: el ERP tampoco lo da. */}
      {errorAlLevantar && !levantando && (
        <div
          role="alert"
          data-testid="error-al-levantar"
          data-codigo={errorAlLevantar.codigo}
          className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <p className="font-bold">{textoDelError(errorAlLevantar).titulo}</p>
          {textoDelError(errorAlLevantar).detalle.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-4 font-semibold">
              {textoDelError(errorAlLevantar).detalle.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {faltaStock.length > 0 && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-center text-xs font-semibold text-destructive"
        >
          {motivoExistencia(faltaStock)}
        </p>
      )}
      {(sinPrecioLogo.length > 0 || regaladas.length > 0) && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-center text-xs font-semibold text-destructive"
        >
          {regaladas.length > 0
            ? `Sin precio en la lista ${e.lista}: ${regaladas.slice(0, 3).join(", ")}. Así saldría regalado.`
            : sinPrecioLogo[0]!.que}
        </p>
      )}
      {(bordadoImposible.length > 0 || sin3D.length > 0) && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-center text-xs font-semibold text-destructive"
        >
          {bordadoImposible.length > 0 ? bordadoImposible[0]!.que : motivo3D(sin3D)}
        </p>
      )}
      {faltaDigi.length > 0 && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-warning bg-warning/10 px-3 py-2 text-center text-xs font-semibold text-warning-foreground"
        >
          {motivoDigitalizacion(faltaDigi)}
        </p>
      )}
      {/* LO QUE DE VERDAD FALTA, no un «solo falta la firma» fijo. La lista
       * sale de `bloqueosParaLevantar` (cierre.ts), la misma que apaga el
       * botón: si el botón está muerto, aquí se lee por qué. */}
      {impedimentos.length > 0 && (
        <div
          id="falta-para-levantar"
          role="status"
          data-testid="falta-para-levantar"
          className="mt-2 rounded-xl border border-border bg-card px-3 py-2 text-xs text-muted-foreground"
        >
          <p className="font-bold text-foreground">
            {impedimentos.length === 1
              ? "Para levantar el pedido falta una cosa:"
              : `Para levantar el pedido faltan ${impedimentos.length} cosas:`}
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {impedimentos.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
