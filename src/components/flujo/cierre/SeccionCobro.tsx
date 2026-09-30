import { Wallet } from "lucide-react";
import { formatoMXN } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import { UMBRAL_ANTICIPO_MXN } from "@/lib/anticipo";
import {
  AVISO_CREDITO_SIN_VALIDAR,
  esCredito,
  FORMAS_PAGO,
  formaDe,
  metodoDePago,
  quitarPago,
  explicacionMetodo,
  type Pago,
} from "@/lib/pago";
import type { useCobro } from "./useCobro";

export function SeccionCobro({ cobro }: { cobro: ReturnType<typeof useCobro> }) {
  const { totales: t, pagos } = usePedido();
  const {
    cambio,
    setCambio,
    medio,
    setMedio,
    importeTecleado,
    setImporteTecleado,
    referencia,
    setReferencia,
    rechazoPago,
    setRechazoPago,
    anticipo,
    pagado,
    setCobrarTotal,
    aCobrarHoy,
    pendiente,
    cobroInsuficiente,
    faltaCobro,
    noHayCredito,
    asentarPagos,
    capturarPago,
  } = cobro;
  return (
    <section className="mt-5 rounded-2xl border border-border bg-card p-4">
      <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-primary">
        <Wallet className="size-3.5" />
        Qué se cobra hoy
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{anticipo.explicacion}</p>

      {/* Cuánto: el anticipo mínimo o el total. */}
      {anticipo.admiteAnticipo && (
        <div className="mt-3 flex gap-1.5">
          <button
            type="button"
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

      {/* Con qué: las formas de pago reales del ticket. */}
      <p className="mt-4 text-[11px] font-bold text-foreground">Con qué está pagando</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {FORMAS_PAGO.map((f) => {
          const vetado = f.clave === "CR" ? noHayCredito : null;
          return (
            <button
              key={f.clave}
              type="button"
              disabled={Boolean(vetado)}
              title={vetado ?? f.nombre}
              onClick={() => {
                setMedio(f.clave);
                setRechazoPago(null);
              }}
              className={`touch press rounded-xl border-2 px-3 text-xs font-bold disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground ${
                medio === f.clave
                  ? "border-primary bg-brand-50 text-primary"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              {f.corto}
            </button>
          );
        })}
      </div>
      {noHayCredito && <p className="mt-1.5 text-[11px] text-muted-foreground">{noHayCredito}</p>}

      <div className="mt-3 flex flex-wrap items-end gap-2.5">
        {medio !== "CR" && (
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold text-foreground">
              {formaDe(medio).nombre}
            </span>
            <input
              inputMode="decimal"
              aria-label="Importe del pago"
              value={importeTecleado}
              placeholder={pendiente.toFixed(2)}
              onChange={(ev) => {
                setImporteTecleado(ev.target.value);
                setRechazoPago(null);
              }}
              className={`min-h-12 w-32 rounded-xl border bg-card px-3 text-sm font-bold tabular-nums outline-none focus:ring-4 focus:ring-ring/20 ${
                rechazoPago ? "border-destructive" : "border-input focus:border-primary"
              }`}
            />
          </label>
        )}
        {formaDe(medio).pideReferencia && (
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold text-foreground">Referencia</span>
            <input
              aria-label="Referencia del pago"
              value={referencia}
              placeholder="últimos 4 dígitos"
              onChange={(ev) => setReferencia(ev.target.value)}
              className="min-h-12 w-40 rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
            />
          </label>
        )}
        <button
          type="button"
          onClick={capturarPago}
          className="touch press min-h-12 rounded-xl border-2 border-primary bg-brand-50 px-4 text-xs font-bold text-primary"
        >
          {medio === "CR"
            ? `Dejar a crédito ${formatoMXN(t.total)}`
            : importeTecleado.trim()
              ? "Registrar pago"
              : `Cobrar ${formatoMXN(pendiente)}`}
        </button>

        <p className="text-[11px] text-muted-foreground">
          Falta por cubrir{" "}
          <span className="font-bold tabular-nums text-foreground">{formatoMXN(pendiente)}</span>
          <br />
          Queda a deber{" "}
          <span className="font-bold tabular-nums text-foreground">
            {formatoMXN(Math.max(0, t.total - pagado))}
          </span>
        </p>
      </div>

      {rechazoPago && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-[11px] font-semibold text-destructive"
        >
          {rechazoPago}
        </p>
      )}

      {/* Lo capturado. Cada renglón se puede quitar: el ERP también deja. */}
      {pagos.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {pagos.map((pg) => (
            <li
              key={pg.id}
              className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs"
            >
              <span className="font-bold text-foreground">{formaDe(pg.clave).nombre}</span>
              {pg.referencia && <span className="text-muted-foreground">ref. {pg.referencia}</span>}
              <span className="ml-auto font-bold tabular-nums text-foreground">
                {formatoMXN(pg.importe)}
              </span>
              <button
                type="button"
                aria-label={`Quitar el pago con ${formaDe(pg.clave).nombre}`}
                onClick={() => {
                  asentarPagos(quitarPago(pagos, pg.id));
                  setCambio(0);
                }}
                className="touch press rounded-lg border border-border bg-card px-2 text-[11px] font-bold text-muted-foreground"
              >
                Quitar
              </button>
            </li>
          ))}
          <li className="flex flex-wrap items-center gap-x-2 px-3 pt-1 text-xs">
            <span className="font-bold text-foreground">Método de pago {metodoDePago(pagos)}</span>
            <span className="text-muted-foreground">{explicacionMetodo(metodoDePago(pagos))}</span>
            <span className="ml-auto font-bold tabular-nums text-foreground">
              {formatoMXN(pagado)}
            </span>
          </li>
        </ul>
      )}

      {esCredito(pagos) && (
        <p className="mt-2 rounded-xl border border-warning bg-warning/10 px-3 py-2 text-[11px] font-semibold text-warning-foreground">
          {AVISO_CREDITO_SIN_VALIDAR}
        </p>
      )}

      {cambio > 0 && (
        <p className="mt-2 text-[11px] font-bold tabular-nums text-success">
          Cambio para el cliente: {formatoMXN(cambio)}
        </p>
      )}
      {cobroInsuficiente && (
        <p className="mt-2 text-[11px] font-semibold text-warning-foreground">
          Con {formatoMXN(pagado)} no alcanza. Un pedido de más de {formatoMXN(UMBRAL_ANTICIPO_MXN)}{" "}
          se puede dejar con el 50 %, pero no con menos.
        </p>
      )}
      {faltaCobro.map((f) => (
        <p
          key={f.id}
          /* INDICACIÓN, NO ERROR: al llegar aquí nadie ha intentado nada
           * todavía. La regla de bloqueo no cambia —la barra del cierre es la
           * que avisa en rojo si se intenta levantar—; aquí solo se indica. */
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
