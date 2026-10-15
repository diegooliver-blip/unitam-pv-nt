import { Paso4Cerrar } from "@/components/flujo/Paso4Cerrar";
import { useNivelDelCarrito } from "@/components/flujo/navegacion";

/* MOMENTO 2 · CERRAR.
 *
 * Es el momento en el que se revisa EN VOZ ALTA con el cliente: la entrega,
 * los cargos, la firma y la confirmación. El resumen ya no es una columna de
 * pendientes al costado: lo que lleva el pedido cuelga del hilo de arriba, y
 * lo que falta para levantar lo dice el propio cierre junto a cada sección.
 *
 * Volver a armar no destruye nada: el pedido es el mismo, solo cambia lo que
 * se está haciendo con él. Con folio, lo que se ve es el comprobante.
 */
export function Cerrar({
  onAtras,
  onSiguienteCliente,
  onIrBordado,
  onVerCarrito,
}: {
  /** Abre la hoja del carrito: el «Pedido» del cierre es de sólo lectura. */
  onVerCarrito?: (() => void) | undefined;
  onAtras: () => void;
  /** Al estudio de bordado de esa prenda (desde «qué prendas llevan bordado»). */
  onIrBordado?: ((partidaId?: string) => void) | undefined;
  /** Se pasa tal cual a `Paso4Cerrar`: después de levantar el pedido hay que
   *  reponer la navegación, no solo limpiar el documento. */
  onSiguienteCliente: () => void;
}) {
  /* Con la hoja del carrito abierta, atrás la cierra y no sale del cierre. */
  useNivelDelCarrito();
  return (
    <div className="mx-auto w-full max-w-[1180px] min-w-0 min-[1600px]:max-w-[1720px]">
      <Paso4Cerrar
        onAtras={onAtras}
        onSiguienteCliente={onSiguienteCliente}
        onIrBordado={onIrBordado}
        onVerCarrito={onVerCarrito}
      />
    </div>
  );
}
