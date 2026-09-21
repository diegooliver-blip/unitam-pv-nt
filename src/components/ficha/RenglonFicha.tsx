import type { EstadoDeHueco, Hueco } from "@/lib/momentos";
import { useLlaveDeCambio } from "@/lib/motion";

/* Un renglón de la ficha.
 *
 * POR QUÉ ES UN BOTÓN Y NO UNA NAVEGACIÓN.
 *
 * En el ERP actual, corregir el teléfono de un cliente cuesta salir de la
 * pantalla de captura, buscar al cliente, entrar a su ficha, corregir, guardar
 * y volver a empezar el pedido. Por eso nadie corrige: se deja mal y se avisa
 * por WhatsApp "a ver si llega". Aquí tocar el renglón devuelve el dato a la
 * pregunta viva, en la misma pantalla. Corregir no cuesta más que capturar.
 *
 * POR QUÉ EL ESTADO SE DIBUJA Y NO SOLO SE COLOREA.
 *
 * El mostrador tiene lámpara de techo, la tablet está acostada y quien la ve
 * de reojo es la compañera que va pasando. Un color a un metro es una mancha;
 * una silueta se reconoce. Por eso cada estado tiene una marca con forma
 * distinta —hueca y punteada, anillo con centro, palomita, triángulo— y el
 * color solo la confirma.
 */

/** La geometría del renglón. Vive aquí y la importa `Propuesta`, porque lo que
 * la voz propone tiene que caer EXACTAMENTE donde va a quedar guardado: si la
 * propuesta se pinta con otras medidas, deja de parecer el mismo documento y
 * vuelve a ser un formulario que pregunta aparte. */
export const REJILLA_RENGLON =
  "grid grid-cols-[1.125rem_minmax(5.5rem,8.5rem)_minmax(0,1fr)] items-start gap-x-3";

/** Las cuatro siluetas. Ninguna se distingue de otra solo por el color. */
export function MarcaDeEstado({ estado }: { estado: EstadoDeHueco }) {
  return (
    <svg
      viewBox="0 0 18 18"
      className="mt-[3px] size-[18px] shrink-0"
      aria-hidden
      focusable="false"
    >
      {estado === "pendiente" && (
        <circle
          cx="9"
          cy="9"
          r="6.4"
          fill="none"
          stroke="var(--muted-foreground)"
          strokeWidth="1.6"
          strokeDasharray="3 3"
          opacity="0.8"
        />
      )}
      {estado === "propuesto" && (
        <>
          <circle cx="9" cy="9" r="6.4" fill="none" stroke="var(--azure)" strokeWidth="2" />
          <circle cx="9" cy="9" r="2.6" fill="var(--azure)" />
        </>
      )}
      {estado === "confirmado" && (
        <path
          d="M3.2 9.4 7.3 13.4 14.8 5"
          fill="none"
          stroke="var(--success)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {estado === "aviso" && (
        <>
          <path
            d="M9 2.4 16.4 15.4H1.6Z"
            fill="none"
            stroke="var(--warning-foreground)"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M9 7.1v3.7"
            stroke="var(--warning-foreground)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="9" cy="13.1" r="0.95" fill="var(--warning-foreground)" />
        </>
      )}
    </svg>
  );
}

export function RenglonFicha({
  hueco,
  onEditar,
  vivo = false,
  atenuado = false,
}: {
  hueco: Hueco;
  onEditar?: ((id: string) => void) | undefined;
  /** Es el renglón que se está preguntando ahora mismo. */
  vivo?: boolean;
  /** Hay otra pregunta viva: este renglón se retira, no se apaga. */
  atenuado?: boolean;
}) {
  const esAviso = hueco.estado === "aviso";

  /* La llave cambia solo cuando cambia EL VALOR (de vacío a lleno, o de un
   * valor a otro). Se usa como `key`: React desmonta y vuelve a montar la
   * fila, y es ese remontaje —no una clase puesta a mano— el que dispara la
   * animación de tinta. Así un re-render por cualquier otro motivo (tocar
   * OTRO renglón, por ejemplo) nunca la repite. */
  const llave = useLlaveDeCambio(hueco.valor);
  /* El primer montaje no es una escritura: es el documento que ya traía ese
   * dato (sucursal detectada, pedido retomado desde otra pantalla). Solo a
   * partir del primer cambio visto EN VIVO se pinta como si la tinta cayera
   * en ese instante. */
  const seEscribe = llave > 0;

  const cuerpo = (
    <div key={llave} className={`${REJILLA_RENGLON} ${seEscribe ? "tinta-fila" : ""}`}>
      <MarcaDeEstado estado={hueco.estado} />

      <span className="text-[13px] leading-6 text-muted-foreground">{hueco.titulo}</span>

      <span className="min-w-0">
        {hueco.valor ? (
          <span
            /* MONO SOLO DONDE HAY COLUMNAS QUE CUADRAR. Esto pintaba TODO
             * valor en Geist Mono 14: el RFC y el folio, si, pero tambien el
             * nombre del cliente, la direccion y la sucursal. Monoespaciado
             * sobre un nombre propio es el disfraz tecnico: cuesta ancho,
             * rompe el ritmo de lectura y no gana nada, porque un nombre no
             * tiene columnas que alinear. Los numeros ya van tabulares en todo
             * el sistema, que es lo que de verdad los mantiene quietos. */
            className={`block text-[14px] leading-6 font-semibold tabular-nums ${
              seEscribe ? "tinta " : ""
            }${
              hueco.estado === "propuesto"
                ? "w-fit border-b-2 border-dotted border-azure text-foreground"
                : "text-foreground"
            }`}
          >
            {hueco.valor}
          </span>
        ) : (
          /* El hueco de una ficha de papel: un renglón en blanco que se ve
           * desde lejos. Vacío no es lo mismo que ausente. */
          <span className="flex h-6 items-end">
            <span className="block h-[0.9rem] w-24 border-b-2 border-dashed border-input bg-brand-50" />
            <span className="sr-only">Sin capturar</span>
          </span>
        )}

        {hueco.detalle && (
          <span
            className={`mt-0.5 block max-w-[46ch] text-[13px] leading-snug ${
              esAviso ? "text-warning-foreground" : "text-muted-foreground"
            }`}
          >
            {hueco.detalle}
          </span>
        )}
      </span>
    </div>
  );

  const clases = [
    "block w-full px-4 py-2.5 text-left",
    vivo ? "bg-azure-soft" : "",
    atenuado && !vivo ? "opacity-65" : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (!onEditar) return <div className={clases}>{cuerpo}</div>;

  return (
    <button
      type="button"
      onClick={() => onEditar(hueco.id)}
      aria-label={`${hueco.titulo}: ${hueco.valor ?? "sin capturar"}. Tocar para corregir`}
      className={`press rounded-md hover:bg-secondary ${clases}`}
    >
      {cuerpo}
    </button>
  );
}
