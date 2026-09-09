import { useState } from "react";
import { ArrowRight, Building2, Check, UserPlus } from "lucide-react";
import { CONDICIONES_PAGO, ivaDeSucursal, LISTAS_PRECIOS, SUCURSALES } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";

const RFC_MOSTRADOR = "RFC-RETIRADO";

export function Paso1Cliente({ onContinuar }: { onContinuar: () => void }) {
  const { encabezado: e, setEncabezado } = usePedido();
  const [avanzado, setAvanzado] = useState(false);
  const listo = e.cliente.trim().length > 1;
  const suc = SUCURSALES.find((s) => s.clave === e.sucursal);

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        if (listo) onContinuar();
      }}
      className="mx-auto w-full max-w-2xl"
    >
      <header>
        <p className="text-[11px] font-bold tracking-[0.16em] text-primary uppercase">Paso 1 de 4</p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-foreground sm:text-4xl">
          ¿Quién es el cliente?
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Escribe el nombre y sigue con <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 text-[11px] font-semibold">Enter</kbd>.
          Lo demás solo si hace falta.
        </p>
      </header>

      <div className="mt-7 space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold text-foreground">
            Nombre del cliente
          </span>
          <input
            autoFocus
            value={e.cliente}
            onChange={(ev) => setEncabezado({ cliente: ev.target.value })}
            placeholder="Nombre, empresa o escuela"
            className="w-full rounded-xl border border-input bg-card px-4 py-4 text-lg font-semibold outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-foreground">RFC</span>
            <span className="flex gap-2">
              <input
                value={e.rfc}
                onChange={(ev) => setEncabezado({ rfc: ev.target.value.toUpperCase() })}
                placeholder={RFC_MOSTRADOR}
                className="min-w-0 flex-1 rounded-xl border border-input bg-card px-3 py-3 font-mono text-sm uppercase outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
              />
              <button
                type="button"
                onClick={() => setEncabezado({ rfc: RFC_MOSTRADOR })}
                className="touch shrink-0 rounded-xl border border-border bg-card px-3 text-xs font-bold text-muted-foreground"
              >
                Mostrador
              </button>
            </span>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-foreground">
              WhatsApp o teléfono
            </span>
            <input
              inputMode="tel"
              value={e.telefono}
              onChange={(ev) => setEncabezado({ telefono: ev.target.value })}
              placeholder="10 dígitos"
              className="w-full rounded-xl border border-input bg-card px-3 py-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
            />
          </label>
        </div>

        {/* La sucursal la trae la tablet: se muestra, no se pregunta. */}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-secondary/60 px-4 py-3">
          <Building2 className="size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
              Sucursal de esta tablet
            </p>
            <p className="truncate text-sm font-bold text-foreground">
              {suc?.clave} · serie {suc?.serie} · IVA{" "}
              {(ivaDeSucursal(e.sucursal) * 100).toFixed(0)} %
            </p>
          </div>
          <select
            value={e.sucursal}
            onChange={(ev) => setEncabezado({ sucursal: ev.target.value })}
            aria-label="Cambiar sucursal"
            className="max-w-[9rem] rounded-lg border border-input bg-card px-2 py-2 text-xs font-semibold outline-none focus:border-primary"
          >
            {SUCURSALES.map((s) => (
              <option key={s.clave} value={s.clave}>
                {s.clave}
              </option>
            ))}
          </select>
        </div>

        {!avanzado ? (
          <button
            type="button"
            onClick={() => setAvanzado(true)}
            className="text-sm font-bold text-primary"
          >
            + Lista de precios, orden de compra, agente
          </button>
        ) : (
          <div className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-foreground">
                Lista de precios
              </span>
              <select
                value={e.lista}
                onChange={(ev) => setEncabezado({ lista: ev.target.value })}
                className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
              >
                {LISTAS_PRECIOS.map((l) => (
                  <option key={l.valor} value={l.valor}>
                    {l.valor}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-foreground">
                Condición de pago
              </span>
              <select
                value={e.condicionPago}
                onChange={(ev) => setEncabezado({ condicionPago: ev.target.value })}
                className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
              >
                {CONDICIONES_PAGO.map((c) => (
                  <option key={c.valor} value={c.valor}>
                    {c.valor}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-foreground">
                Orden de compra
              </span>
              <input
                value={e.ordenCompra}
                onChange={(ev) => setEncabezado({ ordenCompra: ev.target.value })}
                placeholder="Referencia del cliente"
                className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-foreground">Agente</span>
              <input
                value={e.agente}
                onChange={(ev) => setEncabezado({ agente: ev.target.value })}
                placeholder="Catálogo pendiente"
                className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1.5 block text-xs font-bold text-foreground">Correo</span>
              <input
                type="email"
                value={e.correo}
                onChange={(ev) => setEncabezado({ correo: ev.target.value })}
                placeholder="Para enviarle el pedido"
                className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
              />
            </label>
          </div>
        )}
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={!listo}
          className="touch inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
        >
          Elegir prendas
          <ArrowRight className="size-5" strokeWidth={2.5} />
        </button>
        <button
          type="button"
          onClick={() => setEncabezado({ cliente: "Cliente de mostrador", rfc: RFC_MOSTRADOR })}
          className="touch inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
        >
          {e.rfc === RFC_MOSTRADOR && e.cliente ? (
            <Check className="size-4 text-success" strokeWidth={3} />
          ) : (
            <UserPlus className="size-4" />
          )}
          Venta de mostrador
        </button>
      </div>
    </form>
  );
}
