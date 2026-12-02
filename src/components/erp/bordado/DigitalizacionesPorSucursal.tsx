import { useMemo, useState } from "react";
import { Building2 } from "lucide-react";
import { useDigitalizacionesPorSucursal } from "@/lib/erp/bridge-cliente";
import { deLaSucursal, resumenPorSucursal } from "@/lib/erp/logotipos-por-sucursal";

/* DIGITALIZACIONES POR SUCURSAL (Diego, 2026-10-18).
 *
 * Cuántos logotipos tiene cada sucursal en el ERP (`pvcatlogotipos` por
 * `cve_sucursal`): nuevos, recodificados, modificados, autorizados, cancelados,
 * la última alta y cuántos tiene en la lista de no recodificables. Sirve para
 * saber, antes de buscar, si un logotipo de otra sucursal se tomará como
 * recodificación (sin costo desde el 2026-11-24) y qué tan al día está cada sucursal.
 *
 * Vivo por el bridge (`/erp/logotipos/por-sucursal` o `/api/v1/…`); sin bridge, la
 * copia del repo con su fecha (`npm run datos:logotipos-por-sucursal`). Tocar
 * una sucursal la elige para ver sus digitalizaciones en el buscador. */

const n = (x: number) => x.toLocaleString("es-MX");
const fecha = (iso: string | null) =>
  iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("es-MX") : "—";

export function DigitalizacionesPorSucursal({
  sucursalQuePide,
  elegida,
  onElegir,
}: {
  sucursalQuePide: string;
  /** La sucursal cuyas digitalizaciones se están viendo; null = buscar en todas. */
  elegida: string | null;
  onElegir: (sucursal: string | null) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const { r, cargando } = useDigitalizacionesPorSucursal(true);
  const resumen = useMemo(() => resumenPorSucursal(r?.datos), [r]);
  const propia = deLaSucursal(resumen, sucursalQuePide);
  const origen =
    resumen.origen === "vivo"
      ? "ERP en vivo"
      : `copia del ERP del ${fecha(resumen.leidoEl)}${cargando ? " · consultando…" : ""}`;

  return (
    <section className="mt-3" data-testid="digitalizaciones-por-sucursal">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-snug text-muted-foreground">
        <Building2 className="size-3.5 shrink-0" aria-hidden />
        <span data-testid="digitalizaciones-propias">
          <b className="text-foreground">{sucursalQuePide}</b> tiene{" "}
          <b className="text-foreground">{propia ? n(propia.total) : "0"}</b> logotipos dados de
          alta. Los de otra sucursal se cobran como recodificación.
        </span>
        <button
          type="button"
          onClick={() => setAbierto((a) => !a)}
          aria-expanded={abierto}
          data-testid="ver-por-sucursal"
          className="press min-h-11 rounded-lg px-2 font-semibold text-azure underline-offset-2 hover:underline"
        >
          {abierto ? "Ocultar sucursales" : `Ver las ${resumen.filas.length} sucursales`}
        </button>
      </p>

      {abierto && (
        <div className="mt-2 rounded-xl border border-border">
          <p className="border-b border-border px-3 py-2 text-[12px] text-muted-foreground">
            {n(resumen.total)} logotipos en {resumen.filas.length} sucursales · {origen}. Toque una
            sucursal para ver sus digitalizaciones.
          </p>
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="sticky top-0 bg-card text-[11px] text-muted-foreground">
                <tr>
                  <th className="px-3 py-1.5 font-semibold">Sucursal</th>
                  <th className="px-2 py-1.5 text-right font-semibold">Total</th>
                  <th className="px-2 py-1.5 text-right font-semibold">Nuevos</th>
                  <th className="px-2 py-1.5 text-right font-semibold">Recodif.</th>
                  <th className="px-2 py-1.5 text-right font-semibold">Autoriz.</th>
                  <th className="px-2 py-1.5 text-right font-semibold">No recod.</th>
                  <th className="px-3 py-1.5 font-semibold">Última alta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {resumen.filas.map((f) => {
                  const esPropia = f.cveSucursal === sucursalQuePide.trim().toUpperCase();
                  const activa = elegida === f.cveSucursal;
                  return (
                    <tr
                      key={f.cveSucursal}
                      data-testid="fila-sucursal"
                      data-propia={esPropia ? "si" : undefined}
                      className={activa ? "bg-azure-soft" : esPropia ? "bg-success/8" : ""}
                    >
                      <td className="px-3 py-0">
                        <button
                          type="button"
                          onClick={() => onElegir(activa ? null : f.cveSucursal)}
                          aria-pressed={activa}
                          className="press min-h-11 w-full text-left"
                        >
                          <span className="font-mono font-bold text-foreground">
                            {f.cveSucursal}
                          </span>
                          {esPropia && (
                            <span className="ml-1.5 text-[10.5px] font-semibold text-success">
                              esta sucursal
                            </span>
                          )}
                          <span className="block text-[11px] text-muted-foreground">
                            {f.nombre}
                          </span>
                        </button>
                      </td>
                      <td className="px-2 text-right font-semibold tabular-nums">{n(f.total)}</td>
                      <td className="px-2 text-right tabular-nums">{n(f.nuevos)}</td>
                      <td className="px-2 text-right tabular-nums">{n(f.recodificados)}</td>
                      <td className="px-2 text-right tabular-nums">{n(f.autorizados)}</td>
                      <td className="px-2 text-right tabular-nums">
                        {f.enListaNegra ? n(f.enListaNegra) : "—"}
                      </td>
                      <td className="px-3 tabular-nums">{fecha(f.ultimaAlta)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
