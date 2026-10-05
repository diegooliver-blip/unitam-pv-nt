import { formatoMXN } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";

/** `soloOpciones`: en el cierre el total, el subtotal y el IVA ya los dice
 *  `ResumenCostos` (una sola vez); aquí quedan sólo las opciones. */
export function SeccionTotales({ soloOpciones = false }: { soloOpciones?: boolean } = {}) {
  const { totales: t, opciones, toggle } = usePedido();
  return (
    <section className="surface mt-5 rounded-2xl px-4 py-4">
      {!soloOpciones && (
        <>
          <dl className="space-y-1.5 text-sm">
            {(
              [
                ["Prendas", formatoMXN(t.subtotalPrendas)],
                ...(t.subtotalBordados
                  ? [["Bordados", formatoMXN(t.subtotalBordados)] as const]
                  : []),
                ...(t.cargos ? [["Cargos", formatoMXN(t.cargos)] as const] : []),
                ["Sub Total", formatoMXN(t.subtotal)],
                [`IVA ${(t.tasaIva * 100).toFixed(0)} %`, formatoMXN(t.iva)],
              ] as ReadonlyArray<readonly [string, string]>
            ).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-semibold tabular-nums text-foreground">{v}</dd>
              </div>
            ))}
          </dl>
          {/* El total no es un renglón más: lleva su propio peso tipográfico
           * y un divisor marcado, para que la vista aterrice ahí. */}
          <div className="mt-3 flex items-baseline justify-between gap-3 border-t-2 border-foreground/15 pt-4">
            <p className="text-xs font-semibold text-muted-foreground">Total</p>
            <p className="font-display text-4xl font-black tracking-tight tabular-nums text-foreground">
              {formatoMXN(t.total)}
            </p>
          </div>
        </>
      )}
      <div className="mt-3 grid gap-2 border-t border-border pt-3 text-xs sm:grid-cols-2">
        {(
          [
            [
              "ivaDesglosado",
              "Mostrar el IVA aparte",
              "El cliente ve prendas e IVA en renglones distintos.",
            ],
            [
              "surtirParcial",
              "Se puede entregar incompleto",
              "Si falta una talla, el resto se entrega y lo demás queda pendiente.",
            ],
            [
              "prendasDanadas",
              "Incluye prendas con detalle",
              "Se marca cuando el pedido lleva prenda de segunda a precio acordado.",
            ],
            [
              "incluirCinta",
              "Cobrar la cinta",
              "Suma al total el costo de las cintas reflejantes de la partida.",
            ],
          ] as const
        ).map(([k, etiqueta, ayuda]) => (
          <label
            key={k}
            className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-md border border-border bg-card px-3 py-2"
          >
            <input
              type="checkbox"
              checked={opciones[k]}
              onChange={() => toggle(k)}
              className="mt-0.5 size-4 shrink-0 accent-[var(--azure)]"
            />
            <span className="min-w-0">
              <span className="block font-semibold text-foreground">{etiqueta}</span>
              <span className="block text-[11px] leading-snug text-muted-foreground">{ayuda}</span>
            </span>
          </label>
        ))}
      </div>
    </section>
  );
}
