import { Minus, Plus } from "lucide-react";

/* P3 · Cantidad, con los atajos de la curva real.
 *
 * POR QUÉ NO BASTA CON −/+.
 *
 * Los pedidos de uniforme no son de uno en uno: una escuela pide seis, un
 * taller pide la docena. Con solo el stepper, pedir doce camisolas son doce
 * toques y una equivocación probable a media conversación. Los atajos cubren
 * la curva que de verdad se levanta en mostrador y dejan el stepper para el
 * ajuste fino, que es lo único para lo que sirve.
 *
 * POR QUÉ TAMBIÉN SE PUEDE TECLEAR.
 *
 * Cuando el pedido es de 47 playeras, ni el stepper ni los atajos ayudan.
 * El teclado numérico contextual (inputMode) abre las teclas grandes del iPad,
 * no el teclado completo: se marca el número y se sigue.
 */

export type AtajoCantidad = { etiqueta: string; suma: number };

/** La curva observada en sucursal: la pieza suelta, el medio paquete y la
 * docena. No son números redondos por bonitos. */
const ATAJOS: readonly AtajoCantidad[] = [
  { etiqueta: "+1", suma: 1 },
  { etiqueta: "+6", suma: 6 },
  { etiqueta: "Docena", suma: 12 },
];

export function PasoCantidad({
  valor,
  onCambio,
  min = 0,
  max = 999,
  atajos = ATAJOS,
  etiqueta = "Cantidad",
}: {
  valor: number;
  onCambio: (cantidad: number) => void;
  min?: number;
  max?: number;
  atajos?: readonly AtajoCantidad[];
  etiqueta?: string;
}) {
  const acotar = (n: number) => Math.min(max, Math.max(min, n));
  const fijar = (n: number) => onCambio(acotar(Number.isFinite(n) ? Math.trunc(n) : min));

  return (
    <div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Quitar una pieza de ${etiqueta.toLowerCase()}`}
          disabled={valor <= min}
          onClick={() => fijar(valor - 1)}
          className="touch press grid shrink-0 place-items-center rounded-xl border-2 border-input bg-card text-foreground disabled:opacity-40"
        >
          <Minus className="size-5" strokeWidth={2.6} />
        </button>

        <input
          inputMode="numeric"
          pattern="[0-9]*"
          aria-label={etiqueta}
          value={String(valor)}
          onChange={(ev) => fijar(Number(ev.target.value.replace(/\D/g, "")))}
          onFocus={(ev) => ev.currentTarget.select()}
          className="h-14 w-24 rounded-xl border-2 border-input bg-card text-center font-display text-2xl font-bold tabular-nums text-foreground outline-none focus:border-azure"
        />

        <button
          type="button"
          aria-label={`Agregar una pieza de ${etiqueta.toLowerCase()}`}
          disabled={valor >= max}
          onClick={() => fijar(valor + 1)}
          className="touch press grid shrink-0 place-items-center rounded-xl border-2 border-input bg-card text-foreground disabled:opacity-40"
        >
          <Plus className="size-5" strokeWidth={2.6} />
        </button>

        <span className="ml-1 text-[13px] leading-snug text-muted-foreground">
          {valor === 1 ? "pieza" : "piezas"}
        </span>
      </div>

      {atajos.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {atajos.map((a) => (
            <button
              key={a.etiqueta}
              type="button"
              disabled={valor >= max}
              onClick={() => fijar(valor + a.suma)}
              className="press rounded-lg border border-input bg-card px-3.5 text-[13px] font-bold tabular-nums text-foreground disabled:opacity-40"
            >
              {a.etiqueta}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
