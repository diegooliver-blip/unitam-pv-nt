import { useEffect, useRef } from "react";
import { MapPin } from "lucide-react";
import type { Partida } from "@/lib/calculo";
import type { PosicionVacia } from "@/lib/posiciones-vacias";
import { nombreDePosicion } from "@/lib/mapa-de-posiciones";

/* POSICIÓN MARCADA SIN LOGOTIPO (Diego, 2026-10-24): «si identifica que el
 * cliente marcó una posición pero NO le asignó un logo, que le pregunte
 * primero en una mini ventana: "Hola, tu pedido de la camisa modelo XXXX
 * indica que lleva posición en el pecho izquierdo, ¿se lo quieres asignar?"
 * Sí → se ajusta; No → se ignora».
 *
 * Se pregunta al tocar «Generar» (Paso3Bordado), una posición a la vez. «Sí»
 * le pone el logotipo que ya lleva esa prenda (el primero que tenga arte);
 * «No» quita la posición vacía, que de todos modos no se cobraba ni viajaba. */

export function PosicionSinLogotipo({
  partida,
  vacia,
  hayLogotipo,
  onSi,
  onNo,
}: {
  partida: Partida;
  vacia: PosicionVacia;
  hayLogotipo: boolean;
  onSi: () => void;
  onNo: () => void;
}) {
  const si = useRef<HTMLButtonElement>(null);
  useEffect(() => si.current?.focus(), [vacia.clave, vacia.sku]);
  const prenda = partida.descripcion?.trim().toLowerCase() || "prenda";
  const lugar = nombreDePosicion(vacia.clave, vacia.sku).toLowerCase();
  return (
    <div className="posicion-sin-logo__velo" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="posicion-sin-logo-titulo"
        className="posicion-sin-logo"
        data-testid="posicion-sin-logotipo"
        data-clave={vacia.clave}
      >
        <span className="posicion-sin-logo__icono" aria-hidden>
          <MapPin className="size-5" />
        </span>
        <p id="posicion-sin-logo-titulo" className="posicion-sin-logo__texto">
          Hola, tu pedido de la <b>{prenda}</b> modelo <b>{partida.modelo}</b> indica que lleva
          posición en el <b>{lugar}</b>.{" "}
          {hayLogotipo
            ? "¿Se lo quieres asignar?"
            : "Todavía no hay un logotipo para ponerle. ¿La quitamos?"}
        </p>
        <div className="posicion-sin-logo__botones">
          <button
            type="button"
            onClick={onNo}
            data-variante="suave"
            className="tela-boton-hilo"
            data-testid="posicion-sin-logotipo-no"
          >
            {hayLogotipo ? "No" : "Quitar la posición"}
          </button>
          {hayLogotipo && (
            <button
              ref={si}
              type="button"
              onClick={onSi}
              data-tono="azure"
              className="tela-boton-hilo"
              data-testid="posicion-sin-logotipo-si"
            >
              Sí
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
