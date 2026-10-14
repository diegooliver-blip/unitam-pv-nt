import { Layers } from "lucide-react";

import { MOTIVO_SIN_PRECIO_DE_BORDADO } from "@/lib/erp/listas-del-cliente";

/* LAS LISTAS QUE ESTE CLIENTE PUEDE USAR, POR ELEMENTO (Diego, 2026-10-14).
 *
 * Se deciden al elegir al cliente, con su prioridad del ERP
 * (`RM00101.CUSTPRIORITY`) en la sucursal de listas (`SUCURSAL_DE_LISTAS`). La
 * prenda y el bordado pueden diferir: el bordado sólo se cobra en las listas
 * donde sus claves LG tienen precio (`LISTAS_CON_PRECIO_DE_BORDADO`). Las que
 * el cliente no tiene se dicen con su motivo, en una línea. */
export function ListasPorElemento({
  prenda,
  bordado,
  ocultas,
}: {
  prenda: readonly string[];
  bordado: readonly string[];
  ocultas: readonly { lista: string; motivo: string }[];
}) {
  const soloPrenda = prenda.filter((l) => !bordado.includes(l));
  const filas = [
    ["Prendas", prenda],
    ["Bordados", bordado],
  ] as const;
  return (
    <section
      className="mt-3 border-t border-border pt-3"
      data-testid="listas-por-elemento"
      aria-label="Listas de precios habilitadas"
    >
      <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--tela-texto-2)]">
        <Layers className="size-3.5" aria-hidden />
        Listas habilitadas para este cliente
      </h3>
      <dl className="mt-1.5 grid gap-1.5">
        {filas.map(([k, listas]) => (
          <div key={k} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <dt className="w-20 shrink-0 text-xs font-semibold text-[var(--tela-texto-2)]">{k}</dt>
            <dd className="flex flex-wrap gap-1" data-testid={`listas-${k.toLowerCase()}`}>
              {listas.length > 0 ? (
                listas.map((l) => (
                  <span
                    key={l}
                    className="rounded-full bg-[var(--tela-azure-suave)] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[var(--tela-navy)]"
                  >
                    {l}
                  </span>
                ))
              ) : (
                <span className="text-xs text-[var(--color-estimado-text)] italic">
                  ninguna: el bordado no tiene precio en sus listas
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {(soloPrenda.length > 0 || ocultas.length > 0) && (
        <p className="mt-1.5 text-[11px] leading-snug text-[var(--tela-texto-2)]">
          {soloPrenda
            .map((l) => `${l} sólo para prendas: ${MOTIVO_SIN_PRECIO_DE_BORDADO(l)}`)
            .join(" · ")}
          {soloPrenda.length > 0 && ocultas.length > 0 ? " · " : ""}
          {ocultas.length > 0 &&
            `No tiene ${ocultas.map((o) => `${o.lista}: ${o.motivo.charAt(0).toLowerCase()}${o.motivo.slice(1)}`).join("; ")}.`}
        </p>
      )}
    </section>
  );
}
