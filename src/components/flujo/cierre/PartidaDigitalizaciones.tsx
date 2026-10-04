import { formatoMXN } from "@/lib/datos-reales";
import type { Digitalizacion } from "@/lib/digitalizacion";
import {
  ETIQUETA_ESTADO,
  NOTA_SIN_MONTO,
  partidaDeDigitalizaciones,
} from "@/lib/pdf/partida-digitalizaciones";
import { usePedido } from "@/lib/pedido-erp";
import { ClaveDeLogo } from "@/components/flujo/paso3/ClaveDeLogo";

/* LA PARTIDA «DIGITALIZACIONES» DEL CIERRE (v40).
 *
 * Separada de prendas y bordados porque es otra cosa: se cobra una vez por
 * logotipo + técnica + tamaño en TODO el pedido, no por prenda. Cada fila es
 * un cargo del motor (`cargosDeDigitalizacion`) con su motivo tal cual: el
 * mismo texto que dice RENO y que imprime el PDF.
 *
 * El monto va con IVA de la sucursal («IVA incl.»), como lo dice el mostrador;
 * el subtotal enseña también la cifra sin IVA, que es la que entra a «Cargos»
 * en el desglose del total. Lo que no suma va marcado y sin monto. */
export function PartidaDigitalizaciones({ cargos }: { cargos: readonly Digitalizacion[] }) {
  const { partidas, totales: t } = usePedido();
  if (cargos.length === 0) return null;
  const p = partidaDeDigitalizaciones(cargos, partidas, t.tasaIva);
  const iva = `${(t.tasaIva * 100).toFixed(0)} %`;

  return (
    <section className="tela-tarjeta mt-4" data-testid="partida-digitalizaciones">
      <h3 className="text-[13px] font-semibold text-primary">Digitalizaciones</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Una por logotipo, técnica y tamaño en todo el pedido, no por prenda. Montos con IVA {iva}{" "}
        incluido.
      </p>
      <ul className="mt-2 divide-y divide-border">
        {p.filas.map((f) => (
          <li
            key={f.id}
            data-testid="fila-digitalizacion"
            data-estado={f.estado}
            className="grid gap-x-3 gap-y-1 py-2 text-sm sm:grid-cols-[1fr_auto]"
          >
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-x-2">
                {/* La misma etiqueta de clave que el estudio y el Modelado. */}
                <ClaveDeLogo clave={f.clave} />
                <span className="text-muted-foreground">
                  {f.tecnica} · {f.tamano}
                </span>
              </p>
              <p className="text-xs text-foreground" data-testid="motivo-digitalizacion">
                {f.motivo}
              </p>
              <p className="text-xs text-muted-foreground">Aplica en: {f.aplicaEn.join(" · ")}</p>
            </div>
            <div className="text-right sm:self-start">
              {f.montoConIva != null ? (
                <>
                  <span className="block font-bold tabular-nums">{formatoMXN(f.montoConIva)}</span>
                  <span className="block text-[11px] text-muted-foreground">IVA incl.</span>
                </>
              ) : (
                <span className="cierre-tela__aviso inline-block px-2 py-0.5 text-xs font-bold">
                  {ETIQUETA_ESTADO[f.estado]}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div
        className="mt-2 flex items-baseline justify-between gap-3 border-t border-border pt-2 text-sm"
        data-testid="subtotal-digitalizaciones"
      >
        <span className="font-semibold text-foreground">Subtotal de digitalizaciones</span>
        <span className="text-right">
          <span className="block font-bold tabular-nums">{formatoMXN(p.subtotalConIva)}</span>
          <span className="block text-[11px] text-muted-foreground">
            IVA incl. · {formatoMXN(p.subtotalSinIva)} + IVA en «Cargos»
          </span>
        </span>
      </div>
      {p.sinMonto > 0 && <p className="mt-2 text-xs text-muted-foreground">{NOTA_SIN_MONTO}</p>}
    </section>
  );
}
