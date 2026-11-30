import { ArrowLeft } from "lucide-react";
import { esToqueRepetido, useDestinoAtras } from "@/lib/atras";

/* EL «ATRÁS» DE LA PANTALLA (v44 · P4, Diego 2026-11-30: «que me regrese al
 * paso inmediato de atrás»). Mismo lugar y misma etiqueta que antes; el
 * destino va al lado en letra menor («Atrás · Prendas») para que no confunda.
 * Sale de la pila explícita (`useDestinoAtras`, `src/lib/atras.tsx`); en el
 * primer nodo no hay a dónde regresar y el botón no se muestra.
 *
 * El nombre accesible sigue siendo «Atrás»: el destino es una pista visual y
 * va en `data-destino` para quien pruebe o depure. */
export function BotonAtras({
  onClick,
  tamano = "size-4",
  className = "tela-boton-hilo",
}: {
  onClick: () => void;
  tamano?: "size-4" | "size-5";
  className?: string;
}) {
  const { visible, etiqueta } = useDestinoAtras();
  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        /* El segundo toque de un doble toque no es otro paso (candado). */
        if (!esToqueRepetido(e)) onClick();
      }}
      data-variante="suave"
      className={className}
      aria-label="Atrás"
      data-destino={etiqueta ?? undefined}
    >
      <ArrowLeft className={tamano} aria-hidden />
      Atrás
      {etiqueta && " "}
      {etiqueta && (
        <small aria-hidden className="text-xs font-normal opacity-75">
          · {etiqueta}
        </small>
      )}
    </button>
  );
}
