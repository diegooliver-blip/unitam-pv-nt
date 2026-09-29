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
  /* SIN RENO EN EL CIERRE (auditoria C5). Aqui la trabajadora revisa en voz
   * alta con el cliente enfrente, y un panel mas encima del documento repetia
   * lo que el propio cierre ya dice junto a cada seccion y bajo «Levantar el
   * pedido». Los pendientes siguen donde se arreglan, no en otra voz. */
  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-7">
      <div className="grid gap-7 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="entra-escena hoja min-w-0 rounded-3xl p-4 sm:p-6">
          <Paso4Cerrar
            onAtras={onAtras}
            onSiguienteCliente={onSiguienteCliente}
            onIrBordado={onIrBordado}
          />
        </div>
        {/* SOLO AL COSTADO, NUNCA ABAJO (auditoria C6). Por debajo de `xl` la
         * ficha caia debajo del repaso y en el iPad se leia el pedido dos veces.
         * Lo que la ficha avisa ya esta en el cuerpo del cierre: existencia,
         * fecha, cobro, quien atiende y la lista de lo que falta para levantar. */}
        <aside
          className="entra-escena hidden min-w-0 xl:rollo-ticket xl:sticky xl:top-24 xl:block xl:self-start"
          style={{ "--i": 1 } as React.CSSProperties}
        >
          <FichaDelPedido huecos={huecos} vivo={vivo} />
        </aside>
      </div>
    </div>
  );
}
