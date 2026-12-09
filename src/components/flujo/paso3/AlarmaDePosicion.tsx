import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";
import {
  olvidarPosicionesConfirmadas,
  posicionPocoUsada,
  posicionYaConfirmada,
  recordarPosicionConfirmada,
  type VeredictoDePosicion,
} from "@/lib/bordado/posicion-poco-usada";
import "./alarma-de-posicion.css";

/* LA ALARMA DE POSICIÓN POCO USADA (Diego, 9-dic-2026: «agrega una alarma de
 * revisar posición en dado caso de que una posición sea una posición poco
 * usada, para evitar errores y confirmar 2 veces»).
 *
 * Un FRENO EXTRA, no uno de los 6 taps de la cadena legal: no se fusiona con
 * ninguno ni los sustituye. Al escoger (logotipo o texto) una posición que
 * `posicionPocoUsada` marca, la acción NO corre: se enseña el aviso con el
 * nombre de la posición y dos botones explícitos. «Sí, es esta posición» la
 * corre; «Cambiar posición» la descarta y deja abierto lo que estaba (el menú
 * de posiciones). Nada queda elegido por omisión y Escape = «Cambiar».
 *
 * Confirmada una vez para esa partida + SKU + posición, no vuelve a preguntar
 * mientras el pedido siga en pantalla (mover y regresar no repite): la memoria
 * vive en `posicion-poco-usada.ts` (`recordarPosicionConfirmada`).
 *
 * `darPorBuena(clave)` es para lo que la pantalla ofrece RESALTADO como
 * recomendado (las 3 al soltar): escogerla no pregunta y queda recordada. */

export { olvidarPosicionesConfirmadas };

type Pendiente = {
  clave: string;
  nombre: string;
  veredicto: VeredictoDePosicion;
  seguir: () => void;
};

/** `prenda` identifica la prenda del pedido (p. ej. `${partida.id}:${sku}`).
 *  `conAlarma(clave, nombre, seguir)` corre `seguir` de inmediato si la
 *  posición no es poco usada o ya se confirmó; si no, abre la alarma.
 *  `alarma` es el nodo que hay que pintar. */
export function useAlarmaDePosicion(prenda: string, sku: string) {
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  const conAlarma = useCallback(
    (clave: string, nombre: string, seguir: () => void) => {
      if (posicionYaConfirmada(prenda, sku, clave)) return seguir();
      const veredicto = posicionPocoUsada(sku, clave);
      if (!veredicto.pocoUsada) return seguir();
      setPendiente({ clave, nombre, veredicto, seguir });
    },
    [prenda, sku],
  );
  const alarma: ReactNode = pendiente ? (
    <AlarmaDePosicion
      clave={pendiente.clave}
      nombre={pendiente.nombre}
      veredicto={pendiente.veredicto}
      onConfirmar={() => {
        recordarPosicionConfirmada(prenda, sku, pendiente.clave);
        setPendiente(null);
        pendiente.seguir();
      }}
      onCambiar={() => setPendiente(null)}
    />
  ) : null;
  const darPorBuena = useCallback(
    (clave: string) => {
      if (!posicionPocoUsada(sku, clave, { resaltada: true }).pocoUsada)
        recordarPosicionConfirmada(prenda, sku, clave);
    },
    [prenda, sku],
  );
  return { conAlarma, darPorBuena, alarma };
}

export function AlarmaDePosicion({
  clave,
  nombre,
  veredicto,
  onConfirmar,
  onCambiar,
}: {
  clave: string;
  nombre: string;
  veredicto: VeredictoDePosicion;
  onConfirmar: () => void;
  onCambiar: () => void;
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onCambiar();
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [onCambiar]);
  return (
    <SobreLaPantalla>
      <div className="alarma-posicion__velo" data-testid="alarma-posicion-velo">
        <div
          className="alarma-posicion"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="alarma-posicion-titulo"
          aria-describedby="alarma-posicion-motivo"
          data-testid="alarma-posicion"
          data-clave={clave}
          data-nivel={veredicto.nivel}
        >
          <h3 id="alarma-posicion-titulo" className="alarma-posicion__titulo">
            <AlertTriangle className="size-5 shrink-0" aria-hidden />
            Posición poco usada: revísala
          </h3>
          <p className="alarma-posicion__nombre" data-testid="alarma-posicion-nombre">
            {nombre || "Sin descripción en el ERP"}
            <small>Clave {clave}</small>
          </p>
          <p id="alarma-posicion-motivo" className="alarma-posicion__motivo">
            {veredicto.motivo} ¿Es la posición que pidió el cliente?
          </p>
          <div className="alarma-posicion__botones">
            <button
              type="button"
              className="press"
              data-accion="cambiar"
              data-testid="alarma-posicion-cambiar"
              onClick={onCambiar}
            >
              Cambiar posición
            </button>
            <button
              type="button"
              className="press"
              data-accion="confirmar"
              data-testid="alarma-posicion-confirmar"
              onClick={onConfirmar}
            >
              Sí, es esta posición
            </button>
          </div>
        </div>
      </div>
    </SobreLaPantalla>
  );
}
