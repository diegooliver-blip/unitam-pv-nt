import { usePedido } from "@/lib/pedido-erp";
import { huecosDe, huecoVivo } from "@/lib/momentos";
import { FichaDelPedido } from "@/components/ficha";
import { Paso4Cerrar } from "@/components/flujo/Paso4Cerrar";

/* MOMENTO 2 · CERRAR.
 *
 * Es el momento en el que se revisa EN VOZ ALTA con el cliente: el resumen
 * completo y editable, la entrega, los cargos desglosados, la firma y la
 * confirmación. Por eso aquí la densidad de información sube a propósito —se
 * tiene que poder leer todo de un vistazo—, al revés que en armar, donde lo
 * que manda es una pregunta a la vez.
 *
 * Volver a armar no destruye nada: la ficha es la misma, solo cambia lo que
 * se está haciendo con ella.
 */
export function Cerrar({ onAtras }: { onAtras: () => void }) {
  const { encabezado, partidas, totales, entrega, opciones, firma, pagos, folio } = usePedido();

  const huecos = huecosDe(
    { encabezado, partidas, totales, entrega, opciones, firma, pagos },
    "cerrar",
  );
  const vivo = huecoVivo(huecos);

  /* Con folio el pedido ya es un documento: la ficha de pendientes sobra y
   * estorba. Lo que se ve entonces es el comprobante. */
  if (folio) return <Paso4Cerrar onAtras={onAtras} />;

  return (
    <div className="mx-auto grid w-full max-w-[1400px] gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
      <aside className="min-w-0 xl:sticky xl:top-24 xl:self-start">
        <FichaDelPedido huecos={huecos} vivo={vivo} />
      </aside>
      <div className="min-w-0">
        <Paso4Cerrar onAtras={onAtras} />
      </div>
    </div>
  );
}
