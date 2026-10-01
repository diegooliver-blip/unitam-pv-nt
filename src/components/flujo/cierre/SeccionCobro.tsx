import { CreditCard, Wallet } from "lucide-react";
import { formatoMXN } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import type { useCobro } from "./useCobro";

/* EL COBRO SE QUEDÓ EN UNA SOLA DECISIÓN: ¿anticipo o total?
 *
 * Aquí había seis formas de pago, un importe, una referencia y dos botones
 * («Cobrar» / «Registrar pago») que había que tocar antes de poder levantar.
 * Diego lo reportó como lo más confuso del cierre (2026-09-30). Ahora el pago
 * se asienta solo con tarjeta (`useCobro`, `MEDIO_POR_OMISION`) y el método
 * definitivo lo decide caja en el NT. Lo único que se elige es cuánto. */
export function SeccionCobro({ cobro }: { cobro: ReturnType<typeof useCobro> }) {
  const { totales: t } = usePedido();
  const { anticipo, pagado, setCobrarTotal, aCobrarHoy, faltaCobro } = cobro;
  /* El pago con tarjeta ya está asentado: «sin pago» ya no le toca decirlo a
   * nadie. Lo que sigue bloqueando (digitalización, régimen fiscal) sí se dice. */
  const avisos = faltaCobro.filter((f) => f.id !== "sin-forma" && f.id !== "incompleto");
  return (
    <section className="mt-5 rounded-2xl border border-border bg-card p-4" data-testid="cobro">
      <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-primary">
        <Wallet className="size-3.5" />
        Qué se cobra hoy
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{anticipo.explicacion}</p>

      {anticipo.admiteAnticipo && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            type="button"
            data-testid="cobrar-anticipo"
            aria-pressed={Math.abs(aCobrarHoy - anticipo.montoMinimo) < 0.01}
            onClick={() => setCobrarTotal(false)}
            className={`touch press rounded-xl border-2 px-3.5 text-xs font-bold ${
              Math.abs(aCobrarHoy - anticipo.montoMinimo) < 0.01
                ? "border-primary bg-brand-50 text-primary"
                : "border-border bg-card text-muted-foreground"
            }`}
          >
            Anticipo 50 %
            <span className="ml-1.5 tabular-nums">{formatoMXN(anticipo.montoMinimo)}</span>
          </button>
          <button
            type="button"
            data-testid="cobrar-total"
            aria-pressed={Math.abs(aCobrarHoy - t.total) < 0.01}
            onClick={() => setCobrarTotal(true)}
            className={`touch press rounded-xl border-2 px-3.5 text-xs font-bold ${
              Math.abs(aCobrarHoy - t.total) < 0.01
                ? "border-primary bg-brand-50 text-primary"
                : "border-border bg-card text-muted-foreground"
            }`}
          >
            Pago total
            <span className="ml-1.5 tabular-nums">{formatoMXN(t.total)}</span>
          </button>
        </div>
      )}

      <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-border bg-muted/40 px-3 py-2.5">
        <CreditCard className="size-4 shrink-0 text-primary" aria-hidden />
        <p className="text-xs leading-snug">
          <span className="font-bold text-foreground">Con tarjeta</span>
          <span className="text-muted-foreground">
            {" "}
            · el método de pago definitivo se elige en caja, en el NT.
          </span>
        </p>
        <span className="ml-auto text-sm font-bold tabular-nums text-foreground">
          {formatoMXN(pagado)}
        </span>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Queda a deber{" "}
        <span className="font-bold tabular-nums text-foreground">
          {formatoMXN(Math.max(0, t.total - pagado))}
        </span>
      </p>

      {avisos.map((f) => (
        <p
          key={f.id}
          role="status"
          data-bloquea={f.bloquea ? "" : undefined}
          className={`mt-2 rounded-xl px-3 py-2 text-[11px] font-semibold ${
            f.bloquea
              ? "border border-dashed border-[var(--tela-aviso)] text-foreground"
              : "text-muted-foreground"
          }`}
        >
          {f.que}
        </p>
      ))}
    </section>
  );
}
