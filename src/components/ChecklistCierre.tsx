import { useState } from "react";
import { AlertTriangle, Check, ChevronDown, CircleAlert } from "lucide-react";
import { avance, bloqueos, revisarCierre, type PuntoDeCierre } from "@/lib/cierre";
import { usePedido } from "@/lib/pedido-erp";

/* El checklist de cierre, visible desde el paso 1.
 *
 * EL PROBLEMA QUE RESUELVE. Todas las reglas que se tradujeron del ERP
 * —existencia, fecha, digitalización, cobro, firma— viven al final del flujo.
 * Eso reproduce el defecto del ERP: la vendedora se entera de que algo falta
 * cuando ya capturó veinte renglones y el aviso llega al guardar.
 *
 * Aquí el pedido dice en todo momento qué le falta, y tocando un renglón se va
 * al paso donde se arregla. Cerrado ocupa una línea; abierto, lo que necesite.
 */

const COLOR = {
  bloquea: "text-destructive",
  avisa: "text-warning-foreground",
  listo: "text-success",
} as const;

function Icono({ estado }: { estado: PuntoDeCierre["estado"] }) {
  if (estado === "listo") return <Check className="size-3.5" strokeWidth={3} />;
  if (estado === "bloquea") return <CircleAlert className="size-3.5" strokeWidth={2.5} />;
  return <AlertTriangle className="size-3.5" strokeWidth={2.5} />;
}

export function ChecklistCierre({ onIrAPaso }: { onIrAPaso: (paso: number) => void }) {
  const { encabezado, partidas, totales, entrega, firma, opciones, pagos } = usePedido();
  const [abierto, setAbierto] = useState(false);

  const puntos = revisarCierre(
    encabezado,
    partidas,
    totales,
    entrega,
    firma,
    opciones.incluirLogo,
    pagos,
  );
  const frena = bloqueos(puntos);
  const pct = Math.round(avance(puntos) * 100);
  const listos = puntos.filter((p) => p.estado === "listo").length;

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="press flex w-full items-center gap-3 px-3.5 py-2.5 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
              Para cerrar
            </span>
            <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">
              {listos} de {puntos.length}
            </span>
          </span>
          {/* La barra: avance real, no decorativo. */}
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-secondary">
            <span
              className={`block h-full rounded-full transition-[width] duration-500 ${
                frena.length > 0 ? "bg-warning" : "bg-success"
              }`}
              style={{ width: `${pct}%` }}
            />
          </span>
          <span className="mt-1 block truncate text-[11px] text-muted-foreground">
            {frena.length > 0 ? frena[0]!.detalle : "Todo en orden para levantar el pedido."}
          </span>
        </span>
        <ChevronDown
          className={`size-4 shrink-0 text-muted-foreground transition-transform duration-300 ${
            abierto ? "rotate-180" : ""
          }`}
        />
      </button>

      <div className="disclose" data-abierto={abierto}>
        <ul className="divide-y divide-border border-t border-border">
          {puntos.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => p.paso >= 0 && onIrAPaso(p.paso)}
                className="press flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left"
              >
                <span className={`mt-0.5 shrink-0 ${COLOR[p.estado]}`}>
                  <Icono estado={p.estado} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-foreground">{p.titulo}</span>
                  <span className="block text-[11px] leading-snug text-muted-foreground">
                    {p.detalle}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
