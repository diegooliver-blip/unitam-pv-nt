import type { ReactNode } from "react";
import type { Hueco } from "@/lib/momentos";
import { RenglonFicha } from "@/components/ficha/RenglonFicha";

/* EL DOCUMENTO.
 *
 * POR QUÉ NO HAY CONTADOR DE PASOS.
 *
 * "Paso 2 de 4" le dice al cliente cuánto falta para que el sistema termine su
 * trámite. No le dice nada de su pedido. Aquí el avance se lee en la hoja: los
 * renglones que ya tienen valor están escritos y los que faltan siguen en
 * blanco, igual que en la libreta que las compañeras usan cuando el ERP se
 * cae. Por eso esta ficha recibe TODOS los huecos —resueltos y pendientes— y
 * no una lista de lo que falta: un pedido que se ve tomando forma es el único
 * indicador de avance que el cliente entiende sin que se lo expliquen.
 *
 * POR QUÉ ES UNA SOLA HOJA Y NO UNA TARJETA POR BLOQUE.
 *
 * Si cada bloque fuera una tarjeta con su borde, su sombra y su radio, todos
 * pesarían lo mismo y ninguno diría nada: seis objetos sueltos en vez de un
 * documento. El borde y la sombra se gastan una sola vez, en la hoja, porque
 * la hoja sí es un objeto aparte de la pantalla. Adentro solo hay líneas de
 * aire entre bloques, que es como se separa un documento de verdad.
 */

type Bloque = { bloque: Hueco["bloque"]; huecos: Hueco[] };

/** Agrupa respetando el orden de llegada: quien arma la lista de huecos ya
 * decidió en qué orden se cuenta el pedido, y esta hoja no lo reordena. */
function agrupar(huecos: Hueco[]): Bloque[] {
  const orden: Hueco["bloque"][] = [];
  const porBloque = new Map<Hueco["bloque"], Hueco[]>();
  for (const h of huecos) {
    const ya = porBloque.get(h.bloque);
    if (ya) {
      ya.push(h);
    } else {
      porBloque.set(h.bloque, [h]);
      orden.push(h.bloque);
    }
  }
  return orden.map((bloque) => ({ bloque, huecos: porBloque.get(bloque) ?? [] }));
}

export function FichaDelPedido({
  huecos,
  vivo,
  onEditar,
  children,
}: {
  huecos: Hueco[];
  /** La única pregunta abierta. Si es null, no hay nada que preguntar. */
  vivo: Hueco | null;
  /** Corregir cuesta un toque sobre el renglón, nunca una pantalla aparte.
   * Sin este manejador la hoja se vuelve de solo lectura —el resumen que se
   * repasa en voz alta junto a otra pantalla que sí edita—, y entonces los
   * renglones dejan de ser botones en vez de ser botones que no hacen nada. */
  onEditar?: (id: string) => void;
  /** La pregunta viva. Se monta pegada al renglón que va a llenar, dentro de
   * la hoja: preguntar encima del documento en un modal es admitir que el
   * documento y la pregunta son dos cosas, y aquí son la misma. */
  children?: ReactNode;
}) {
  const bloques = agrupar(huecos);
  const hayPregunta = vivo !== null;

  return (
    <article className="surface mx-auto w-full max-w-2xl overflow-hidden rounded-2xl">
      {bloques.map(({ bloque, huecos: renglones }, i) => (
        <section key={bloque} className={i > 0 ? "border-t border-border" : undefined}>
          <h3 className="px-4 pt-3.5 pb-1 text-[10px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
            {bloque}
          </h3>
          <div className="pb-2">
            {renglones.map((h) => {
              const esVivo = vivo?.id === h.id;
              return (
                <div key={h.id}>
                  <RenglonFicha
                    hueco={h}
                    onEditar={onEditar}
                    vivo={esVivo}
                    atenuado={hayPregunta && !esVivo}
                  />
                  {esVivo && children && <div className="px-3 pt-1 pb-3">{children}</div>}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {/* Sin pregunta viva, lo que venga de fuera cierra la hoja: el gesto de
       * cerrar el pedido pertenece al documento, no a una barra flotante. */}
      {!hayPregunta && children && (
        <div className="border-t border-border px-3 pt-3 pb-3">{children}</div>
      )}
    </article>
  );
}
