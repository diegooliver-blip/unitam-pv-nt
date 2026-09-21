import type { ReactNode } from "react";
import type { Hueco } from "@/lib/momentos";
import { avanceDe, estaResuelto } from "@/lib/momentos";
import { RenglonFicha } from "@/components/ficha/RenglonFicha";
import { useContador } from "@/lib/motion";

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

/** El arco de avance del encabezado.
 *
 * POR QUÉ UN ARCO Y NO "PASO N DE M".
 *
 * Un paso numerado mide al sistema, no al pedido: le dice al cliente cuántas
 * pantallas le faltan por cruzar. El arco mide lo mismo que la propia hoja
 * —cuánto del documento ya está escrito— nada más que de un vistazo, sin
 * tener que leer los seis bloques. Por eso vive junto al texto que sí dice
 * el número, nunca solo.
 *
 * POR QUÉ `stroke-dashoffset` y no ancho o transform.
 *
 * Cambiar un ancho o un `scale` dispara layout o composición sobre una caja
 * cuadrada; el arco es un trazo, así que lo que avanza es cuánto de ese
 * trazo se ve, con una sola propiedad que el navegador anima sin recalcular
 * nada más. */
function AnilloAvance({ avance }: { avance: number }) {
  const radio = 15;
  const circunferencia = 2 * Math.PI * radio;
  const lleno = Math.min(1, Math.max(0, avance));

  return (
    <svg viewBox="0 0 36 36" className="size-9 shrink-0 -rotate-90" aria-hidden focusable="false">
      <circle cx="18" cy="18" r={radio} fill="none" stroke="var(--border)" strokeWidth="3" />
      <circle
        cx="18"
        cy="18"
        r={radio}
        fill="none"
        stroke="var(--azure)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={circunferencia}
        strokeDashoffset={circunferencia * (1 - lleno)}
        className="transition-[stroke-dashoffset] duration-[420ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
      />
    </svg>
  );
}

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

  const total = huecos.length;
  const resueltos = huecos.filter(estaResuelto).length;
  /* El número cuenta hacia arriba en vez de saltar: cada renglón que se
   * resuelve mientras se platica se ve sumarse, no reemplazarse de golpe. */
  const resueltosAnimados = Math.round(useContador(resueltos));

  return (
    /* EL TICKET. Ver `@utility ticket` en `styles-escena.css`: el dentado, los
     * renglones de puntos y la tipografía de ancho fijo son lo que hace que
     * esto se lea como el papel que el cliente se lleva y no como la séptima
     * tarjeta blanca de la pantalla. */
    <article className="ticket mx-auto w-full max-w-2xl" data-testid="ticket-del-pedido">
      <header className="px-4 pb-3 text-center">
        <p className="font-marca text-lg leading-none font-semibold text-foreground">UNITAM</p>
        <p className="mt-1 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
          Uniformes de Tampico
        </p>
        {total > 0 && (
          <p className="mt-2.5 flex items-center justify-center gap-2 text-[11px] text-muted-foreground">
            <AnilloAvance avance={avanceDe(huecos)} />
            <span className="font-mono tabular-nums">
              {resueltosAnimados}/{total}
            </span>
            renglones escritos
          </p>
        )}
      </header>

      {bloques.map(({ bloque, huecos: renglones }, i) => (
        <section key={bloque} className={i > 0 ? "ticket-corte" : undefined}>
          {/* 10px es ilegible en tablet -por debajo de 11px deja de leerse-;
           * sube a 11px, la misma medida que ya usa el renglón "N de M
           * renglones escritos" del encabezado. */}
          {/* El rotulo de apartado es un Label, no una clave: Geist 700 a
           * 11 px con el tracking del sistema. Estaba en Geist Mono a 0.2em,
           * que es monoespaciado usado de disfraz. */}
          <h3 className="px-4 pt-4 pb-1.5 text-center text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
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
      {!hayPregunta && children && <div className="ticket-corte px-3 pt-3 pb-3">{children}</div>}
    </article>
  );
}
