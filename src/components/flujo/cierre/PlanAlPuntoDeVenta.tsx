import { useEffect, useMemo, useState } from "react";
import { usePedido } from "@/lib/pedido-erp";
import {
  esPendiente,
  planDeTransacciones,
  type ValorDeParametro,
} from "@/lib/erp/transacciones-del-pedido";

/* LO QUE SE ENVIARÍA AL PUNTO DE VENTA · SIMULACIÓN, NO ENVÍA NADA.
 *
 * Pinta el plan de `transacciones-del-pedido.ts` (dry-run): los SP del NT en
 * orden, con sus parámetros clave. Sin montos del servidor —la tablet no los
 * tiene hasta levantar—, cada monto sale PENDIENTE: nunca se calculan aquí. */

const CLAVE: Record<string, readonly string[]> = {
  solicitud: ["nombre_cliente", "tipologo", "tamano", "cvetamano", "cve_sucursal", "qgenera"],
  hilos: ["cve_logo", "hilos"],
  "encabezado-partidas-personalizacion": [
    "pCve_Sucursal",
    "pCve_Usuario",
    "pCve_Cte",
    "pLista",
    "pTotal",
  ],
  pagos: ["Pedido", "Pagos"],
};

function texto(v: ValorDeParametro | undefined): string {
  if (v === undefined || v === null) return "null";
  if (Array.isArray(v)) return `${v.length} renglón(es)`;
  return String(v);
}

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

/** El plan en sí (también lo usa `/datos`). */
export function PlanDelPedido() {
  const { encabezado, partidas, opciones } = usePedido();
  const plan = useMemo(
    () => planDeTransacciones({ encabezado, partidas, opciones }),
    [encabezado, partidas, opciones],
  );

  return (
    <div className="text-xs" data-testid="plan-punto-de-venta">
      <p className="text-muted-foreground">
        Simulación: no se envía nada al NT. {plan.pendientes.length} dato(s) pendientes.
      </p>
      <ol className="mt-2 space-y-2">
        {plan.pasos.map((p, i) => {
          const items = p.parametros["pLogotipos"];
          return (
            <li key={i}>
              <div className="font-bold text-foreground">
                {i + 1}. Transacción {p.transaccion} · {p.sp}
                {p.logotipo ? ` · ${p.logotipo}` : ""}
              </div>
              <ul className="mt-0.5 space-y-0.5 text-muted-foreground">
                {(CLAVE[p.paso] ?? []).map((k) => {
                  const v = p.parametros[k];
                  return (
                    <li key={k} className="break-words">
                      <span className="font-mono">@{k}</span> ={" "}
                      <span className={esPendiente(v) ? "italic" : "font-mono text-foreground"}>
                        {texto(v)}
                      </span>
                    </li>
                  );
                })}
                {Array.isArray(items) &&
                  items.map((it, j) => (
                    <li key={`kit-${j}`} className="break-words">
                      pvPedKitLog partida {String(it["POS"])}: logo{" "}
                      <span className="font-mono text-foreground">{String(it["Clave"])}</span>,
                      tamaño{" "}
                      <span className="font-mono text-foreground">{String(it["Tamanio"])}</span>
                    </li>
                  ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
