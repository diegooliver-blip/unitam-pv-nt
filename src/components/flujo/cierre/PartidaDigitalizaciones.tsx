import { formatoMXN } from "@/lib/datos-reales";
import type { Digitalizacion } from "@/lib/digitalizacion";
import { NOTA_SIN_MONTO, partidaDeDigitalizaciones } from "@/lib/pdf/partida-digitalizaciones";
import { presentacionDeCobro, TITULO_DIGITALIZACION } from "@/lib/presentacion-de-cobro";
import { usePedido } from "@/lib/pedido-erp";
import { LineaDigitalizacion } from "./NotaDeCobro";

/* EL BLOQUE «DIGITALIZACIÓN (CARGO ÚNICO POR DISEÑO)» DEL CIERRE.
 *
 * Separado de prendas y bordados porque es otra cosa: se cobra una vez por
 * logotipo + técnica + tamaño en TODO el pedido, no por prenda, y se
 * reutiliza en pedidos futuros. Las líneas salen de `presentacionDeCobro`
 * (lenguaje del cliente, claves en letra chica); las que ya están
 * digitalizadas se dicen «sin costo». Los montos van «+ IVA», como entran al
 * subtotal; debajo, la cifra con el IVA de la sucursal. */
export function PartidaDigitalizaciones({ cargos }: { cargos: readonly Digitalizacion[] }) {
  const { partidas, totales: t, opciones } = usePedido();
  const nota = presentacionDeCobro({ partidas, opciones, totales: t, digitalizaciones: cargos });
  if (nota.digitalizaciones.length === 0) return null;
  const p = partidaDeDigitalizaciones(cargos, partidas, t.tasaIva);

  return (
    <section className="tela-tarjeta mt-4" data-testid="partida-digitalizaciones">
      <h3 className="text-[13px] font-semibold text-primary">{TITULO_DIGITALIZACION}</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Una por logotipo, técnica y tamaño en todo el pedido, no por prenda.
      </p>
      <ul className="nota-cobro mt-2">
        {nota.digitalizaciones.map((d) => (
          <LineaDigitalizacion key={d.id} d={d} etiquetaIva={nota.etiquetaIva} />
        ))}
      </ul>
      {cargos.length > 0 && (
        <div
          className="nota-cobro__fila border-t border-border text-sm"
          data-testid="subtotal-digitalizaciones"
        >
          <span className="font-semibold text-foreground">Digitalización, en total</span>
          <span className="text-right">
            <span className="nota-cobro__importe block">{formatoMXN(p.subtotalSinIva)} + IVA</span>
            <span className="block text-[11px] tabular-nums text-muted-foreground">
              {formatoMXN(p.subtotalConIva)} con {nota.etiquetaIva}
            </span>
          </span>
        </div>
      )}
      {p.sinMonto > 0 && <p className="mt-2 text-xs text-muted-foreground">{NOTA_SIN_MONTO}</p>}
    </section>
  );
}
