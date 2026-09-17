import { useEffect, useRef } from "react";
import { Mic } from "lucide-react";
import { formatoTelefono } from "@/lib/momentos";

/* P3 · El texto libre que no se puede evitar.
 *
 * POR QUÉ HAY TAN POCOS DE ESTOS.
 *
 * Teclear en una tablet, de pie, con el cliente enfrente, es lo más lento que
 * hace una vendedora. Todo lo que se pueda contestar tocando se contesta
 * tocando; aquí solo quedan el nombre y el teléfono, que nadie puede adivinar.
 * Por eso este campo trae Enter que avanza y dictado: son las dos maneras de
 * salir de él sin levantar la vista.
 *
 * POR QUÉ EL TELÉFONO SE VE AGRUPADO.
 *
 * Diez dígitos seguidos no se pueden releer en voz alta sin perderse, y el
 * teléfono es el dato que se dicta de ida y de vuelta para confirmarlo. Se
 * agrupa 3-3-4 al escribirlo, con cifras tabulares para que al corregir un
 * dígito no se muevan los demás. Lo que sale hacia arriba son los dígitos
 * limpios: el formato es para el ojo, no para el pedido.
 */

export function CampoTexto({
  valor,
  onCambio,
  onAvanzar,
  marcador,
  variante = "texto",
  autoFoco = false,
  onDictar,
  dictando = false,
  etiqueta,
}: {
  valor: string;
  /** En `telefono` llegan solo los dígitos, sin espacios ni guiones. */
  onCambio: (valor: string) => void;
  /** Enter. La tecla con la que se sale del campo sin buscar un botón. */
  onAvanzar?: () => void;
  marcador?: string;
  variante?: "texto" | "telefono";
  autoFoco?: boolean;
  /** Sin esto no se pinta el micrófono: un botón de dictado que no dicta es
   * peor que no tenerlo. */
  onDictar?: () => void;
  dictando?: boolean;
  etiqueta?: string;
}) {
  const caja = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFoco) caja.current?.focus();
  }, [autoFoco]);

  const esTelefono = variante === "telefono";

  return (
    <div className="flex items-start gap-2">
      <input
        ref={caja}
        type="text"
        aria-label={etiqueta}
        inputMode={esTelefono ? "tel" : "text"}
        autoComplete={esTelefono ? "tel-national" : "off"}
        autoCapitalize={esTelefono ? "off" : "words"}
        placeholder={marcador}
        value={esTelefono ? formatoTelefono(valor) : valor}
        onChange={(ev) =>
          onCambio(esTelefono ? ev.target.value.replace(/\D/g, "").slice(0, 10) : ev.target.value)
        }
        onKeyDown={(ev) => {
          if (ev.key === "Enter" && onAvanzar) {
            ev.preventDefault();
            onAvanzar();
          }
        }}
        className={`h-14 min-w-0 flex-1 rounded-xl border-2 border-input bg-card px-3.5 text-lg font-semibold text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground/70 focus:border-azure ${
          esTelefono ? "tracking-[0.06em] tabular-nums" : ""
        }`}
      />

      {onDictar && (
        <button
          type="button"
          aria-pressed={dictando}
          aria-label={dictando ? "Dejar de escuchar" : "Dictar"}
          onClick={onDictar}
          className={`touch press grid shrink-0 place-items-center rounded-xl border-2 ${
            dictando
              ? "pulse-ring border-azure bg-azure-soft text-azure"
              : "border-input bg-card text-muted-foreground"
          }`}
        >
          <Mic className="size-5" strokeWidth={2.2} />
        </button>
      )}
    </div>
  );
}
