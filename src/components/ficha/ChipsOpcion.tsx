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
  return (
    <div
      role="group"
      aria-label={etiqueta}
      className={`grid gap-2 ${REJILLA[columnas]} ${opciones.length > 4 ? "max-h-[19rem] overflow-y-auto" : ""}`}
    >
      {opciones.map((o) => {
        const elegida = o.clave === valor;
        return (
          <button
            key={o.clave}
            type="button"
            aria-pressed={elegida}
            onClick={() => onElegir(o.clave)}
            className={`touch press flex items-start gap-2 rounded-xl border-2 px-3.5 py-2.5 text-left ${
              elegida ? "border-azure bg-azure-soft" : "border-input bg-card"
            }`}
          >
            {/* El hueco de la palomita existe siempre, elegida o no: si
             * apareciera al elegir, el texto brincaría de lugar y el dedo
             * perdería el chip que acaba de tocar. */}
            <span className="mt-0.5 grid size-4 shrink-0 place-items-center">
              {elegida && <Check className="size-4 text-azure" strokeWidth={3} />}
            </span>
            <span className="min-w-0">
              <span
                className={`block text-sm leading-snug font-bold ${
                  elegida ? "text-navy" : "text-foreground"
                }`}
              >
                {o.etiqueta}
              </span>
              {o.nota && (
                <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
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
