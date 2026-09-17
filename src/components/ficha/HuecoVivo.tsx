import type { ReactNode } from "react";
import type { Hueco } from "@/lib/momentos";

/* LA pregunta viva. Una sola, y con su porqué a la vista.
 *
 * POR QUÉ UNA Y NO LAS QUE QUEPAN.
 *
 * Un formulario abre catorce campos a la vez porque le sale gratis: el que
 * decide por dónde empezar es el cliente. En mostrador eso se traduce en la
 * vendedora leyendo la pantalla en voz alta para no saltarse nada, mientras el
 * cliente espera. Aquí solo hay una pregunta abierta, así que la conversación
 * la lleva la persona y la pantalla solo va anotando.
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
  const marco =
    hueco.estado === "aviso"
      ? "border-warning bg-warning/5"
      : "border-azure bg-card shadow-[var(--shadow-soft)]";
  const rotulo = hueco.estado === "aviso" ? "text-warning-foreground" : "text-azure";

  return (
    <section
      key={hueco.id}
      aria-live="polite"
      className={`sheet-up rounded-xl border-2 px-4 py-3.5 ${marco}`}
    >
      <p className={`text-[10px] font-bold tracking-[0.14em] uppercase ${rotulo}`}>
        {hueco.bloque}
      </p>

      <h3 className="mt-0.5 font-display text-xl leading-tight font-semibold text-foreground">
        {hueco.titulo}
      </h3>

      {/* Lo que falta, dicho con todas sus letras. Es el MISMO texto que este
       * hueco enseñaría en su renglón si nadie lo estuviera preguntando: al
       * volverse la pregunta viva no puede perder la explicación, o la ficha
       * dejaría de decir qué falta justo mientras se captura -que es la
       * promesa que este formato existe para cumplir. */}
      {hueco.detalle && (
        <p className="mt-0.5 max-w-[46ch] text-[13px] leading-snug text-muted-foreground">
          {hueco.detalle}
        </p>
      )}

      {/* El porqué. Es la línea que convierte "llenar un campo" en "me están
       * atendiendo": el cliente da el teléfono porque le van a mandar el logo
       * a autorizar, no porque el sistema lo pida. */}
      {hueco.motivo && (
        <p className="mt-1 max-w-[46ch] text-[13px] leading-snug text-muted-foreground">
          {hueco.motivo}
        </p>
      )}

      <div className="mt-3.5">{children}</div>
    </section>
  );
}
