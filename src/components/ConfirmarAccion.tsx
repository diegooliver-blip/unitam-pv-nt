import { useEffect, useId, useRef, type ReactNode } from "react";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";

/* RE-CONFIRMAR LO QUE NO SE DESHACE, Y NADA MÁS.
 *
 * Solo se pregunta antes de lo que destruye captura: descartar el pedido o
 * quitar una partida que ya trae bordado (el arte, las posiciones y lo que el
 * cliente vio). Cambiar de paso, de talla, de cantidad o de posición NO pasa
 * por aquí: eso se corrige con un toque, y preguntarlo enseña a contestar
 * «sí» sin leer.
 *
 * Las reglas de la caja, y por qué:
 *  · El TÍTULO dice la consecuencia («¿Descartar el pedido? Se perderán…»),
 *    nunca «¿Estás seguro?»: quien atiende tiene que poder decidir leyendo
 *    solo el título.
 *  · El foco entra en la acción SEGURA. Un Enter o un doble toque de más deja
 *    las cosas como estaban, no las borra.
 *  · Escape y el velo cancelan. El foco no se sale de la caja con Tab.
 *  · La acción destructiva va en rojo (`armazon-modal__perder`), la misma
 *    caja de «empezar de nuevo» que ya se conocía en mostrador.
 */
export function ConfirmarAccion({
  titulo,
  detalle,
  seguro = "Seguir aquí",
  destruir,
  onCancelar,
  onConfirmar,
  testId,
  seguroTestId,
  destruirTestId,
  alterna,
  destruye = true,
}: {
  titulo: string;
  detalle?: ReactNode;
  /** El botón que deja todo como está. Recibe el foco al abrir. */
  seguro?: string;
  /** El botón que destruye. Dice qué hace, no «Aceptar». */
  destruir: string;
  onCancelar: () => void;
  onConfirmar: () => void;
  /** Ganchos de prueba opcionales (la caja, el botón seguro y el que destruye). */
  testId?: string;
  seguroTestId?: string;
  destruirTestId?: string;
  /** Una tercera salida que no destruye (p. ej. «Agregar a lo que hay»). */
  alterna?: { texto: string; onClick: () => void; testId?: string };
  /** `false`: la acción principal no destruye y no va en rojo. */
  destruye?: boolean;
}) {
  const id = useId();
  const caja = useRef<HTMLDivElement>(null);
  const botonSeguro = useRef<HTMLButtonElement>(null);
  /* Al cerrar, el foco vuelve a donde estaba: sin esto se cae al <body> y en
   * la tablet con teclado el siguiente Tab empieza desde arriba. */
  const previo = useRef<Element | null>(null);
  const cancelar = useRef(onCancelar);
  cancelar.current = onCancelar;

  useEffect(() => {
    previo.current = document.activeElement;
    botonSeguro.current?.focus();
    return () => {
      if (previo.current instanceof HTMLElement) previo.current.focus();
    };
  }, []);

  function teclado(ev: React.KeyboardEvent) {
    if (ev.key === "Escape") {
      /* Que no llegue a la hoja de abajo (el carrito también cierra con
       * Escape): se cancela la pregunta, no todo. */
      ev.stopPropagation();
      ev.preventDefault();
      cancelar.current();
      return;
    }
    if (ev.key !== "Tab") return;
    const botones = caja.current?.querySelectorAll<HTMLElement>("button:not([disabled])");
    if (!botones || botones.length === 0) return;
    const primero = botones[0]!;
    const ultimo = botones[botones.length - 1]!;
    if (ev.shiftKey && document.activeElement === primero) {
      ev.preventDefault();
      ultimo.focus();
    } else if (!ev.shiftKey && document.activeElement === ultimo) {
      ev.preventDefault();
      primero.focus();
    }
  }

  return (
    <SobreLaPantalla>
      <div
        className="armazon-modal"
        onClick={(ev) => {
          ev.stopPropagation();
          if (ev.target === ev.currentTarget) cancelar.current();
        }}
        onKeyDown={teclado}
      >
        <div
          ref={caja}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={`${id}-titulo`}
          aria-describedby={detalle ? `${id}-detalle` : undefined}
          data-testid={testId}
          className="armazon-modal__hoja tela-tarjeta"
        >
          <h2 id={`${id}-titulo`} className="armazon-modal__pregunta">
            {titulo}
          </h2>
          {detalle && (
            <div id={`${id}-detalle`} className="armazon-modal__texto">
              {detalle}
            </div>
          )}
          <div className="armazon-modal__botones">
            <button
              ref={botonSeguro}
              type="button"
              onClick={() => cancelar.current()}
              data-testid={seguroTestId}
              data-atras-cancela=""
              className="tela-boton-hilo"
              data-variante="suave"
            >
              {seguro}
            </button>
            {alterna && (
              <button
                type="button"
                onClick={alterna.onClick}
                data-testid={alterna.testId}
                className="tela-boton-hilo"
              >
                {alterna.texto}
              </button>
            )}
            <button
              type="button"
              onClick={onConfirmar}
              data-testid={destruirTestId}
              className={`tela-boton-hilo${destruye ? " armazon-modal__perder" : ""}`}
            >
              {destruir}
            </button>
          </div>
        </div>
      </div>
    </SobreLaPantalla>
  );
}
