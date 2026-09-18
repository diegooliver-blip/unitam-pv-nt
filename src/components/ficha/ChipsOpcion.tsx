import { Check } from "lucide-react";

/* P3 · Opciones cerradas, como chips.
 *
 * POR QUÉ NUNCA UN <select>.
 *
 * El desplegable nativo del iPad abre una rueda que tapa media pantalla, pide
 * girar, apuntar y confirmar: tres gestos y una tapadera para elegir entre dos
 * cosas. Y mientras está abierta, el cliente no ve su pedido. Los chips
 * enseñan todas las respuestas a la vez y se contestan con un dedo.
 *
 * EL TAMANO LO DECIDE CUANTAS SON.
 *
 * Dos o tres opciones son LA respuesta a la pregunta que RENO acaba de hacer
 * en grande: son lo unico que hay que tocar en la pantalla, y se dibujan como
 * tal -bloques altos, texto de lectura, la nota que desambigua con aire-. Una
 * lista de dieciseis regimenes fiscales es otra cosa: ahi lo que se necesita
 * es recorrerla, y un bloque alto por opcion obligaria a hacer scroll para ver
 * tres. Mismo componente, misma semantica, dos densidades; la frontera esta en
 * tres porque es donde deja de caber una fila de bloques altos en tablet.
 *
 * EL ORDEN NO ES DECORATIVO.
 *
 * El primer lugar del primer renglón es el tap más barato que existe, y es
 * gratis: no cuesta nada ponerlo ahí. Por eso este componente pinta las
 * opciones EN EL ORDEN EN QUE LLEGAN y no las reordena nunca —ni alfabético,
 * ni por longitud—. Quien arma la lista pone primero lo que casi siempre se
 * contesta: venta de mostrador antes que factura, entrega en tienda antes que
 * envío. Si un día cambia el caso común, cambia la lista, no el componente.
 */

export type OpcionChip = {
  clave: string;
  etiqueta: string;
  /** Una línea corta que desambigua. No es ayuda: es la diferencia entre las
   * dos opciones dicha en el idioma del mostrador. */
  nota?: string;
};

const REJILLA: Record<1 | 2 | 3, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
};

export function ChipsOpcion({
  opciones,
  valor,
  onElegir,
  columnas = 2,
  etiqueta,
}: {
  opciones: readonly OpcionChip[];
  valor?: string | null;
  onElegir: (clave: string) => void;
  columnas?: 1 | 2 | 3;
  /** Para qué es este grupo. No se pinta: lo lee el lector de pantalla. */
  etiqueta?: string;
}) {
  const pocas = opciones.length <= 3;

  return (
    <div
      role="group"
      aria-label={etiqueta}
      className={`grid ${pocas ? "gap-3" : "gap-2"} ${REJILLA[columnas]} ${
        opciones.length > 4 ? "max-h-[19rem] overflow-y-auto" : ""
      }`}
    >
      {opciones.map((o) => {
        const elegida = o.clave === valor;
        return (
          <button
            key={o.clave}
            type="button"
            aria-pressed={elegida}
            onClick={() => onElegir(o.clave)}
            className={`touch press flex items-start gap-2.5 rounded-xl border-2 text-left transition-colors ${
              pocas ? "min-h-[6.5rem] px-4 py-4" : "px-3.5 py-2.5"
            } ${
              /* Sin sombra en la opción elegida: el borde azure y el relleno
               * azure-soft ya distinguen la selección, y una sombra aquí
               * sería una tercera elevación apilada sobre la de la hoja. */
              elegida ? "border-azure bg-azure-soft" : "border-input bg-card"
            }`}
          >
            {/* El hueco de la palomita existe siempre, elegida o no: si
             * apareciera al elegir, el texto brincaría de lugar y el dedo
             * perdería el chip que acaba de tocar. */}
            <span
              className={`grid shrink-0 place-items-center ${pocas ? "mt-1 size-5" : "mt-0.5 size-4"}`}
            >
              {elegida && (
                <Check
                  className={pocas ? "size-5 text-azure" : "size-4 text-azure"}
                  strokeWidth={3}
                />
              )}
            </span>
            <span className="min-w-0">
              <span
                className={`block leading-snug font-bold ${
                  pocas ? "font-display text-lg" : "text-sm"
                } ${elegida ? "text-navy" : "text-foreground"}`}
              >
                {o.etiqueta}
              </span>
              {o.nota && (
                <span
                  className={`block leading-snug text-muted-foreground ${
                    pocas ? "mt-1.5 text-[13px]" : "mt-0.5 text-[11px]"
                  }`}
                >
                  {o.nota}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
