import { useEffect, useMemo, useState } from "react";
import { usePedido } from "@/lib/pedido-erp";
import { altasDeLasPartidas, planDelEnvio, textoJsonDelPlan } from "@/lib/erp/plan-json";
import { tecnicaDelCompilador } from "@/components/erp/AjustarLogotipo";

/* LO QUE SE ENVIARÍA AL PUNTO DE VENTA · SIMULACIÓN, NO ENVÍA NADA.
 *
 * Pinta `planDelEnvio` (`plan-json.ts`): el JSON armado con los MISMOS
 * armadores del envío real (alta + pedido), los SP del NT en orden con todas
 * sus variables. Los montos son los de la cuenta pura del servidor
 * (`calcularPedido`); al levantar, el servidor los vuelve a calcular. */

/** BOTÓN «SIMULAR ENVÍO AL PUNTO DE VENTA» (Diego, 2026-10-05: «me ayuda mucho
 *  esa función»). Vive en el panel de costos del cierre —visible en Pedido y
 *  en Cobro y levantar— y abre el plan en una hoja con su propio scroll. */
export function PlanAlPuntoDeVenta() {
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (ev: KeyboardEvent) => ev.key === "Escape" && setAbierto(false);
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto]);
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        data-testid="simular-punto-de-venta"
        className="touch mt-3 w-full rounded-xl border border-border bg-card px-3 text-sm font-bold text-primary"
      >
        Simular envío al punto de venta
      </button>
      {abierto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Lo que se enviará al punto de venta (simulado)"
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4"
          onClick={() => setAbierto(false)}
        >
          <div
            className="flex max-h-[85dvh] w-full max-w-2xl flex-col rounded-2xl bg-card shadow-xl"
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <h2 className="font-display text-base font-semibold text-foreground">
                Lo que se enviará al punto de venta (simulado)
              </h2>
              <button
                type="button"
                onClick={() => setAbierto(false)}
                className="touch rounded-lg px-3 text-sm font-bold text-primary"
              >
                Cerrar
              </button>
            </div>
            <div className="overflow-y-auto overscroll-contain px-4 py-3">
              <PlanDelPedido />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** El plan en sí (también lo usa `/datos`): SIEMPRE en JSON, que es lo que
 *  pide el NT (Diego, 2026-10-06 — bloqueado en DEFINIDO-POR-DIEGO). Todas las
 *  variables de cada SP, con sus valores; los PENDIENTE van como texto. */
export function PlanDelPedido() {
  const { encabezado, partidas, opciones, entrega, observaciones, pagos } = usePedido();
  const plan = useMemo(
    () =>
      planDelEnvio({
        estado: { encabezado, partidas, opciones, entrega, observaciones, pagos, totalMostrado: 0 },
        altas: altasDeLasPartidas(encabezado, partidas, tecnicaDelCompilador),
      }),
    [encabezado, partidas, opciones, entrega, observaciones, pagos],
  );
  const json = useMemo(() => textoJsonDelPlan(plan), [plan]);
  const [copiado, setCopiado] = useState<"si" | "no" | null>(null);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(json);
      setCopiado("si");
    } catch {
      setCopiado("no");
    }
  }

  return (
    <div className="text-xs" data-testid="plan-punto-de-venta">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground">
          Simulación: no se envía nada al NT. {plan.pendientes.length} dato(s) pendientes.
        </p>
        <button
          type="button"
          onClick={copiar}
          data-testid="copiar-json-del-plan"
          className="touch rounded-lg border border-border bg-card px-3 text-xs font-bold text-primary"
        >
          {copiado === "si" ? "JSON copiado" : "Copiar JSON"}
        </button>
      </div>
      {copiado === "no" && (
        <p role="status" className="mt-1 text-warning-foreground">
          Este navegador no dejó copiar: selecciona el texto y cópialo a mano.
        </p>
      )}
      <pre
        data-testid="plan-json"
        className="mt-2 overflow-x-auto rounded-lg border border-border bg-secondary p-3 font-mono text-[11px] leading-relaxed whitespace-pre text-foreground select-all"
      >
        {json}
      </pre>
    </div>
  );
}
