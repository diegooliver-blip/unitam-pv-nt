import { useEffect, useRef } from "react";
import { Delete } from "lucide-react";
import { formatoTelefono } from "@/lib/momentos";

/* EL TECLADO DE DIEZ DÍGITOS. Se pica, no se escribe.
 *
 * POR QUÉ NO ALCANZABA CON UN `<input inputmode="tel">`.
 *
 * En la tablet de mostrador, un campo de texto abre el teclado del sistema, y
 * el teclado del sistema se come la mitad inferior de la pantalla —justo donde
 * está la hoja del pedido—. La vendedora teclea a ciegas sobre su propio
 * documento, y cuando termina tiene que buscar el botón "Seguir" que el
 * teclado estaba tapando. Son tres estorbos por dato: el que tapa, el que
 * obliga a mirar dos sitios, y el toque de más al final.
 *
 * Un teclado propio no tapa nada porque es parte de la pantalla, sus teclas
 * miden lo que debe medir una tecla de dedo (64 px, no 24), y sobre todo
 * SABE CUÁNDO TERMINÓ: a los diez dígitos avanza solo. Ese es el toque que se
 * ahorra, y es el que más se nota porque se ahorra en cada pedido.
 *
 * POR QUÉ NO AVANZA SOLO EN TODO.
 *
 * Porque solo aquí el sistema sabe de verdad que el dato está completo: diez
 * dígitos es diez dígitos. Un nombre no tiene largo correcto, así que ahí el
 * "Seguir" sí gana su lugar —adivinar cuándo terminó de escribirse un nombre
 * es cómo se pierden los apellidos—.
 *
 * SIEMPRE QUEDA LA OTRA RUTA, Y ES EL PROPIO VISOR.
 *
 * Lo que se ve arriba no es una etiqueta: es un `<input>` de verdad. Se puede
 * enfocar, dictar, pegar y teclear con un teclado físico -los mostradores con
 * teclado conectado existen-, y los lectores de pantalla encuentran un campo
 * con su nombre, no un parrafo. Lo unico que se le quito es `inputMode`: con
 * `none`, tocarlo NO levanta el teclado del sistema, que es justo lo que este
 * componente vino a evitar. Una sola ruta visible, dos formas de recorrerla.
 */

const TECLAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "borrar"] as const;

export function TecladoNumerico({
  valor,
  onCambio,
  /** Cuántos dígitos son "completo". Al llegar NO se avanza (C44). */
  largo = 10,
  onEnter,
  etiqueta,
  marcador = "833 123 4567",
  /** Cómo se lee lo tecleado mientras se teclea. */
  formato = formatoTelefono,
  tecladoFisico = false,
}: {
  valor: string;
  onCambio: (v: string) => void;
  largo?: number;
  /** Enter / «Siguiente» del teclado físico: el mismo gesto que «Seguir». */
  onEnter?: () => void;
  /** Cómo se llama el campo para quien no ve la pantalla. */
  etiqueta?: string;
  /** El ejemplo que se lee mientras está vacío. */
  marcador?: string;
  formato?: (v: string) => string;
  /** v46 · hallazgo 9: el teclado físico escribe aunque no se haya tocado el
   *  campo (laptop del mostrador). Sólo para un teclado que es la pregunta
   *  única en pantalla (el WhatsApp del alta). */
  tecladoFisico?: boolean;
}) {
  const digitos = valor.replace(/\D/g, "").slice(0, largo);

  /* El avance automático se dispara UNA vez por llegada al largo, no en cada
   * render: sin esta guarda, corregir un dígito y volver a completarlo
   * dispararía el avance dos veces y se saltaría la pregunta siguiente.
   *
   * Y si el campo ABRE ya completo —se volvió a él con atrás o tocando su
   * renglón— no avanza solo: avanzar es para quien acaba de teclear el último
   * dígito. Sin esto, atrás hasta el WhatsApp rebotaba en el acto. */
  /* C44 (Diego, 2026-12-21): SOLO «CONTINUAR» AVANZA. Sustituye el avance
   * solo a los diez dígitos: el teclado ya no sabe salir de su turno. El
   * número se queda a la vista, en grande y agrupado, hasta que la persona
   * toca «Seguir» o la tecla Enter/«Siguiente» (`onEnter`). */

  const campo = useRef<HTMLInputElement>(null);
  const ultimo = useRef({ digitos, onCambio });
  ultimo.current = { digitos, onCambio };
  useEffect(() => {
    if (!tecladoFisico) return;
    /* Enfoca el campo al abrir (inputMode="none": no levanta el teclado del
     * sistema en la tablet) y, si el foco anda en otro lado que no sea un
     * campo editable, recoge los dígitos y el borrar del teclado físico. */
    campo.current?.focus({ preventScroll: true });
    function alTeclear(ev: KeyboardEvent) {
      if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const activo = document.activeElement as HTMLElement | null;
      if (activo === campo.current) return;
      if (
        activo &&
        (activo.isContentEditable ||
          activo.tagName === "TEXTAREA" ||
          activo.tagName === "SELECT" ||
          (activo.tagName === "INPUT" &&
            !["button", "checkbox", "radio"].includes((activo as HTMLInputElement).type)))
      )
        return;
      const { digitos: d, onCambio: cambiar } = ultimo.current;
      if (/^[0-9]$/.test(ev.key)) {
        ev.preventDefault();
        if (d.length < largo) cambiar(d + ev.key);
        campo.current?.focus({ preventScroll: true });
      } else if (ev.key === "Backspace") {
        ev.preventDefault();
        cambiar(d.slice(0, -1));
        campo.current?.focus({ preventScroll: true });
      }
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [tecladoFisico, largo]);

  function teclear(t: string) {
    if (t === "borrar") {
      onCambio(digitos.slice(0, -1));
      return;
    }
    if (digitos.length >= largo) return;
    onCambio(digitos + t);
  }

  return (
    <div>
      {/* LO TECLEADO, EN GRANDE. Es lo que el cliente alcanza a leer desde su
       * lado del mostrador para confirmar que su número quedó bien, que es
       * justo el dato que más caro cuesta equivocar: sin WhatsApp correcto no
       * hay cómo mandarle el logotipo a autorizar. */}
      <input
        ref={campo}
        type="tel"
        /* `none` es la pieza clave: el campo es real para dictar, pegar y
         * teclear, pero tocarlo no levanta el teclado del sistema. */
        inputMode="none"
        autoComplete="tel"
        aria-label={etiqueta}
        placeholder={marcador}
        value={digitos.length > 0 ? formato(digitos) : ""}
        enterKeyHint="next"
        data-testid="teclado-visor"
        onChange={(ev) => onCambio(ev.target.value.replace(/\D/g, "").slice(0, largo))}
        onKeyDown={(ev) => {
          if (ev.key !== "Enter" || !onEnter) return;
          ev.preventDefault();
          onEnter();
        }}
        className="min-h-16 w-full rounded-xl bg-muted px-4 text-center font-display text-4xl font-semibold tracking-wider text-foreground tabular-nums placeholder:text-2xl placeholder:font-normal placeholder:text-muted-foreground"
      />

      {/* Los huecos que faltan, a la vista. Dice cuánto falta sin escribir
       * "faltan 4 dígitos" en ningún lado. */}
      <div className="mt-2 flex justify-center gap-1.5" aria-hidden>
        {Array.from({ length: largo }, (_, i) => (
          <span
            key={i}
            className={`h-1 w-4 rounded-full transition-colors duration-200 ${
              i < digitos.length ? "bg-azure" : "bg-input"
            }`}
          />
        ))}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {TECLAS.map((t, i) =>
          t === "" ? (
            <span key={`hueco-${i}`} />
          ) : (
            <button
              key={t}
              type="button"
              onClick={() => teclear(t)}
              aria-label={t === "borrar" ? "Borrar el último dígito" : t}
              className={`press grid h-16 place-items-center rounded-xl border text-2xl font-semibold tabular-nums ${
                t === "borrar"
                  ? "border-border bg-muted text-muted-foreground"
                  : "border-input bg-card text-foreground active:bg-azure-soft"
              }`}
            >
              {t === "borrar" ? <Delete className="size-6" strokeWidth={2} /> : t}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
