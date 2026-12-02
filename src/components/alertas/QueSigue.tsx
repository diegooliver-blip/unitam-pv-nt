import { useMemo } from "react";
import { ArrowRight } from "lucide-react";
import { usePedido } from "@/lib/pedido-erp";
import { alarmaDeAlerta } from "@/lib/alarmas/adaptadores";
import { irAAlarma } from "@/lib/alarmas/ir";
import { queSigue } from "@/lib/alarmas/que-sigue";
import { useAlertasDelPedido } from "./CentroDeAlertas";

/* «QUÉ SIGUE» (v46): una línea discreta y persistente con el siguiente paso
 * concreto del pedido. Si detrás hay una alarma, tocarla lleva a resolverla
 * (`irAAlarma`, el mismo camino que la campana). */
export function QueSigue({
  className = "",
  enCliente = false,
}: {
  className?: string;
  enCliente?: boolean;
}) {
  const { encabezado, partidas, folio } = usePedido();
  const alertas = useAlertasDelPedido();
  const sigue = useMemo(
    () =>
      queSigue(
        encabezado,
        partidas,
        alertas.map((a) => alarmaDeAlerta(a, partidas)),
        enCliente,
      ),
    [encabezado, partidas, alertas, enCliente],
  );
  if (folio) return null;
  const contenido = (
    <>
      <ArrowRight className="size-4 shrink-0 text-[var(--tela-azure)]" aria-hidden />
      <span className="min-w-0 truncate">{sigue.frase}</span>
    </>
  );
  const clase = `que-sigue flex min-h-8 max-w-full items-center gap-1.5 text-sm font-semibold text-muted-foreground ${className}`;
  return sigue.alarma ? (
    <button
      type="button"
      data-testid="que-sigue"
      onClick={() => sigue.alarma && irAAlarma(sigue.alarma)}
      className={`${clase} press min-h-11 text-left underline-offset-2 hover:underline`}
    >
      {contenido}
    </button>
  ) : (
    <p role="status" data-testid="que-sigue" className={clase}>
      {contenido}
    </p>
  );
}
