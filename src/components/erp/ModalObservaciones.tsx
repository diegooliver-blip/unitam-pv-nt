import { Check, X, Lock } from "lucide-react";
import { PAQUETERIAS, SUCURSALES } from "@/lib/datos-reales";
import { usePedidoErp, type DireccionEntrega } from "@/lib/pedido-erp";

const CAMPOS: ReadonlyArray<
  readonly [keyof DireccionEntrega, string, ("ancho" | "normal")?]
> = [
  ["direccion", "Dirección"],
  ["numExt", "Núm. Ext."],
  ["numInt", "Núm. Int."],
  ["calle", "Calle", "ancho"],
  ["codigoPostal", "Código Postal"],
  ["colonia", "Colonia"],
  ["atencionA", "Atención a"],
  ["telefono", "Teléfono"],
  ["celular", "Celular"],
  ["municipio", "Municipio / Deleg."],
  ["estado", "Estado"],
];

export function ModalObservaciones({ onCerrar }: { onCerrar: () => void }) {
  const { observaciones, setObservaciones, direccion, setDireccion, totales } = usePedidoErp();

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-navy/45 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="animate-fade flex h-full w-full flex-col overflow-hidden bg-card shadow-2xl sm:h-auto sm:max-h-[92vh] sm:max-w-4xl sm:rounded-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-secondary px-4 py-3 sm:px-6">
          <h2 className="font-display text-lg font-semibold text-foreground">Observaciones</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCerrar}
              className="touch inline-flex items-center gap-2 rounded-lg bg-success px-4 text-sm font-bold text-white"
            >
              <Check className="size-4" strokeWidth={3} />
              Aceptar
            </button>
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar"
              className="touch grid place-items-center rounded-lg border border-border bg-card text-destructive"
            >
              <X className="size-5" strokeWidth={2.5} />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6">
          <section>
            <label htmlFor="obs" className="mb-2 block text-sm font-bold text-foreground">
              Observaciones del pedido
            </label>
            <textarea
              id="obs"
              rows={4}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              className="w-full resize-y rounded-xl border border-input bg-background px-3 py-2.5 text-sm leading-relaxed outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
            />
            <p className="mt-1.5 text-xs text-muted-foreground">
              Texto legal precargado y editable. La regla que sostiene el primer párrafo es real:
              un apartado ya facturado no admite modificación, devolución ni cancelación.
            </p>
          </section>

          <section>
            <h3 className="mb-3 text-sm font-bold text-foreground">Dirección de Entrega</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CAMPOS.map(([k, etiqueta, ancho]) => (
                <label key={k} className={ancho === "ancho" ? "sm:col-span-2" : undefined}>
                  <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                    {etiqueta}
                  </span>
                  <input
                    value={direccion[k]}
                    onChange={(e) => setDireccion({ [k]: e.target.value })}
                    placeholder="Sin capturar"
                    className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
                  />
                </label>
              ))}

              <label>
                <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                  Paquetería
                </span>
                <select
                  value={direccion.paqueteria}
                  onChange={(e) => setDireccion({ paqueteria: e.target.value })}
                  className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-primary"
                >
                  {PAQUETERIAS.map((p) => (
                    <option key={p.valor} value={p.valor}>
                      {p.valor}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                  Sucursal de despacho
                </span>
                <select
                  value={direccion.sucursalDespacho}
                  onChange={(e) => setDireccion({ sucursalDespacho: e.target.value })}
                  className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-primary"
                >
                  {SUCURSALES.map((s) => (
                    <option key={s.clave} value={s.clave}>
                      {s.clave}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <section>
            <h3 className="mb-1 text-sm font-bold text-foreground">Campos calculados</h3>
            <p className="mb-3 text-xs text-muted-foreground">
              El sistema los calcula, nadie los captura a mano.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  ["Peso máx. por paquete", "Kg", null],
                  ["Peso total del pedido", "Kg", totales.pesoKg],
                  ["Fletes a cobrar", "", null],
                ] as const
              ).map(([etiqueta, unidad, valor]) => (
                <div
                  key={etiqueta}
                  className="rounded-xl border border-dashed border-border bg-secondary/60 px-3 py-2.5"
                >
                  <p className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                    <Lock className="size-3" />
                    {etiqueta}
                  </p>
                  <p className="mt-1 font-display text-lg font-semibold tabular-nums text-foreground">
                    {valor === null || valor === undefined ? "—" : valor}
                    {unidad && valor !== null && ` ${unidad}`}
                  </p>
                  {(valor === null || valor === undefined) && (
                    <p className="text-[11px] leading-snug text-warning-foreground">
                      Pendiente: falta el peso por prenda y la tarifa de flete
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
