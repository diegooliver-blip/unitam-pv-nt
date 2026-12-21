import { useState } from "react";
import type { Partida } from "@/lib/calculo";
import type { FuenteDeExistencias } from "@/lib/personalizacion/personalizar-piezas";
import { PersonalizarPieza } from "./PersonalizarPieza";
import "./personalizar-pieza.css";

/* El ÚNICO punto de montaje de «Personalizar pieza» en la hoja del pedido
 * (comentario 17): un botón por partida que abre la ventana. `onBordado` abre
 * el estudio que la hoja ya tiene, sobre el grupo recién apartado. */
export function BotonPersonalizarPieza({
  partida,
  onBordado,
  existencia,
}: {
  partida: Partida;
  /** La existencia viva de la prenda; sin ella la ventana dice «sin verificar». */
  existencia?: FuenteDeExistencias | undefined;
  onBordado?: (partidaId: string) => void;
}) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button
        type="button"
        className="pieza-boton"
        data-testid="hoja-personalizar-pieza"
        onClick={() => setAbierta(true)}
      >
        Personalizar pieza
      </button>
      {abierta && (
        <PersonalizarPieza
          partida={partida}
          onCerrar={() => setAbierta(false)}
          {...(existencia ? { existencia } : {})}
          {...(onBordado
            ? {
                onBordado: (id: string) => {
                  setAbierta(false);
                  onBordado(id);
                },
              }
            : {})}
        />
      )}
    </>
  );
}
