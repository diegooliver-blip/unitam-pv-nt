import { useMemo } from "react";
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

export function PlanAlPuntoDeVenta() {
  const { encabezado, partidas, opciones } = usePedido();
  const plan = useMemo(
    () => planDeTransacciones({ encabezado, partidas, opciones }),
    [encabezado, partidas, opciones],
  );

  return (
    <details
      className="mt-3 rounded-xl bg-muted/50 px-3 py-2 text-[11px]"
      data-testid="plan-punto-de-venta"
    >
      <summary className="cursor-pointer font-bold text-foreground">
        Lo que se enviará al punto de venta (simulado)
      </summary>
      <p className="mt-1 text-muted-foreground">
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
    </details>
  );
}
