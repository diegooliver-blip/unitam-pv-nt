import type { ReactNode } from "react";
import type { Hueco } from "@/lib/momentos";

/* EL LUGAR DONDE SE CONTESTA. Uno solo, y nada más que el control.
 *
 * POR QUÉ UNA PREGUNTA Y NO LAS QUE QUEPAN.
 *
 * Un formulario abre catorce campos a la vez porque le sale gratis: el que
 * decide por dónde empezar es el cliente. En mostrador eso se traduce en la
 * vendedora leyendo la pantalla en voz alta para no saltarse nada, mientras el
 * cliente espera. Aquí solo hay una pregunta abierta, así que la conversación
 * la lleva la persona y la pantalla solo va anotando.
 *
 * POR QUÉ ESTE BLOQUE YA NO REPITE LA PREGUNTA.
 *
 * Antes pintaba el rótulo del bloque, el título del dato, el detalle y el
 * motivo, y encima de todo eso el control. Con RENO preguntando en grande
 * sobre la escena, eso era decir lo mismo dos veces en la misma pantalla: el
 * motivo salía palabra por palabra idéntico arriba y abajo. Leer dos veces la
 * misma frase no es redundancia inofensiva —le enseña a la vendedora que la
 * pantalla se repite, y a partir de ahí deja de leerla.
 *
 * El reparto quedó así, y cada texto vive en UN solo lugar:
 *   · qué se pregunta y por qué  →  RENO, en la escena (`PanelReno`).
 *   · qué falta en ese renglón   →  el renglón de la hoja (`RenglonFicha`).
 *   · con qué se contesta        →  aquí.
 *
 * POR QUÉ LO DEMÁS SE RETIRA Y NO DESAPARECE.
 *
 * Si los otros renglones se ocultan mientras se pregunta uno, el cliente
 * pierde de vista su pedido y con él la única prueba de que el sistema no
 * olvidó nada. Se bajan de contraste; la pregunta viva sube de escala. La
 * diferencia la hace el contraste, no el apagado.
 *
 * POR QUÉ NO ES UN MODAL.
 *
 * Un modal tapa el documento justo cuando hay que escribir en él, y obliga a
 * un toque extra para cerrarlo. Si una pregunta necesita tapar la ficha para
 * caber, la pregunta está mal planteada: son dos preguntas.
 */

export function HuecoVivo({ hueco, children }: { hueco: Hueco; children: ReactNode }) {
  /* Un aviso vivo no se pinta del color de una pregunta: el marco toma el
   * estado, igual que la marca del renglón. */
  const esAviso = hueco.estado === "aviso";

  return (
    /* Sin `aria-label` propio, a proposito: el control que va dentro ya se
     * llama como el dato -"Clave del cliente", "WhatsApp del cliente"-, y
     * ponerle el mismo nombre a la region que lo envuelve deja dos elementos
     * distintos respondiendo al mismo nombre. Para quien navega por voz eso no
     * es un detalle de pruebas: es pedir "ve a Clave del cliente" y que el
     * sistema no sepa a cual de los dos. La region solo anuncia que cambio. */
    <section
      key={hueco.id}
      aria-live="polite"
      /* El marco completo, no una pestana al costado: esto no es una etiqueta
       * decorativa, es el control que esta activo ahora mismo, y un anillo
       * cerrado es como se lee "aqui se contesta" en cualquier pantalla. El
       * color toma el estado, igual que la marca del renglon: ambar cuando lo
       * vivo es un aviso, azure cuando es una pregunta. */
      /* Sin sombra propia, a propósito: la sombra del documento ya la puso la
       * hoja que envuelve este bloque, y una segunda sombra aquí adentro se
       * lee como una tarjeta metida dentro de otra tarjeta. El anillo de
       * color (azure o ámbar) ya dice "aquí se contesta" sin necesitar
       * elevación encima. */
      className={`sheet-up rounded-xl border-2 bg-card px-3.5 py-3 ${
        esAviso ? "border-warning" : "border-azure"
      }`}
    >
      {children}
    </section>
  );
}
