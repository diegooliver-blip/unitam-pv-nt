import { ChevronRight } from "lucide-react";
import { ROTULO_DE_SEVERIDAD, type AlarmaDelPedido } from "@/lib/alarmas/modelo";

/* LA TARJETA DE UNA ALARMA (v45). La misma en la campana y en el cierre: qué
 * está pasando, el tip (qué hacer) y «Ir a arreglarlo». Toda la tarjeta es UN
 * botón (un solo toque, ≥ 44 px) que lleva al control exacto (`irAAlarma`). */

const ESTILO: Record<AlarmaDelPedido["severidad"], string> = {
  bloquea: "border-destructive/40 bg-destructive/8",
  importante: "border-warning bg-warning/10",
  aviso: "border-border bg-card",
};

export function TarjetaDeAlarma({
  alarma,
  etiqueta,
  testid = "alarma",
  onIr,
}: {
  alarma: AlarmaDelPedido;
  /** Arriba, en chico: de qué es (la prenda, el punto del cierre). */
  etiqueta?: string | undefined;
  testid?: string;
  onIr: () => void;
}) {
  return (
    <button
      type="button"
      data-testid={testid}
      data-alarma={alarma.id}
      data-nivel={alarma.severidad}
      data-pantalla={alarma.destino.pantalla}
      onClick={onIr}
      className={`press block w-full rounded-xl border px-3 py-2 text-left ${ESTILO[alarma.severidad]}`}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-semibold text-muted-foreground">{etiqueta ?? ""}</span>
        <span className="shrink-0 text-[11px] font-semibold text-muted-foreground">
          {ROTULO_DE_SEVERIDAD[alarma.severidad]}
        </span>
      </span>
      <span
        data-testid="alarma-que-pasa"
        className="mt-0.5 block text-[13px] leading-snug font-bold text-foreground"
      >
        {alarma.queEstaPasando}
      </span>
      <span
        data-testid="alarma-tip"
        className="mt-0.5 block text-[12px] leading-snug text-foreground"
      >
        {alarma.tip}
      </span>
      <span className="mt-1.5 flex justify-end">
        <span className="alarma-tarjeta__ir" data-testid="ir-a-arreglarlo">
          Ir a arreglarlo
          <ChevronRight className="size-4" aria-hidden />
        </span>
      </span>
    </button>
  );
}
