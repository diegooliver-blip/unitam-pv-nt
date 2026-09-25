import { usePedido } from "@/lib/pedido-erp";
import { huecosDe, huecoVivo } from "@/lib/momentos";
import { FichaDelPedido } from "@/components/ficha";
import { Paso4Cerrar } from "@/components/flujo/Paso4Cerrar";
import { PanelReno } from "@/components/escena/PanelReno";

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
export function Cerrar({
  onAtras,
  onSiguienteCliente,
  onIrBordado,
}: {
  onAtras: () => void;
  /** Al estudio de bordado de esa prenda (desde «qué prendas llevan bordado»). */
  onIrBordado?: ((partidaId?: string) => void) | undefined;
  /** Se pasa tal cual a `Paso4Cerrar`: después de levantar el pedido hay que
   *  reponer la navegación, no solo limpiar el documento. */
  onSiguienteCliente: () => void;
}) {
  const { encabezado, partidas, totales, entrega, opciones, firma, pagos, folio } = usePedido();

  const huecos = huecosDe(
    { encabezado, partidas, totales, entrega, opciones, firma, pagos },
    "cerrar",
  );
  const vivo = huecoVivo(huecos);

  /* Con folio el pedido ya es un documento: la ficha de pendientes sobra y
   * estorba. Lo que se ve entonces es el comprobante. */
  if (folio)
    return (
      <div className="entra-escena hoja mx-auto w-full max-w-5xl rounded-3xl p-4 sm:p-6">
        <Paso4Cerrar onAtras={onAtras} onSiguienteCliente={onSiguienteCliente} />
      </div>
    );

  /* Las mismas dos superficies que en armar, y con el mismo reparto: el repaso
   * es trabajo -va sobre papel-, y la escena solo lo sostiene. El orden se
   * invierte a proposito respecto de armar: aqui lo que manda es el documento
   * completo, asi que la hoja de pendientes va al costado y el repaso ocupa el
   * ancho. */
  /* RENO NO SE CALLA AL CERRAR.
   *
   * Los renglones de este momento SON los puntos de `cierre.ts`, y cada uno ya
   * trae escrito qué pasó y cómo se arregla. Sin RENO aquí, ese "falta la
   * conformidad de la fecha" se quedaba dentro de la hoja, del tamaño de una
   * nota al pie, mientras la escena de arriba quedaba muda -y el cierre es
   * justo el momento donde un pendiente que no se ve cuesta un pedido mal
   * levantado-. La misma voz que armó el pedido es la que dice qué le falta
   * para poder cerrarse. */
  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-7">
      <PanelReno huecos={huecos} onProponer={() => {}} />
      <div className="grid gap-7 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="entra-escena hoja min-w-0 rounded-3xl p-4 sm:p-6">
          <Paso4Cerrar
            onAtras={onAtras}
            onSiguienteCliente={onSiguienteCliente}
            onIrBordado={onIrBordado}
          />
        </div>
        <aside
          className="entra-escena min-w-0 xl:sticky xl:top-24 xl:self-start"
          style={{ "--i": 1 } as React.CSSProperties}
        >
          <FichaDelPedido huecos={huecos} vivo={vivo} />
        </aside>
      </div>
    </div>
  );
}
