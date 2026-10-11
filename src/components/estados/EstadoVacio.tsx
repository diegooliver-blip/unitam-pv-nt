/* ESTADO VACÍO · lo que se ve cuando una lista, una búsqueda o una sección no
 * tiene nada que mostrar.
 *
 * Un hueco en blanco deja a quien atiende preguntándose si algo se borró o si
 * la tablet se trabó. Este bloque dice tres cosas: QUÉ está vacío (titulo),
 * POR QUÉ o QUÉ HACER (detalle) y, si aplica, el toque que lo resuelve
 * (accion). El molde salió del carrito vacío de CarritoHoja.tsx.
 *
 *  · `compacto`: renglón dentro de una lista o un desplegable (sin icono grande).
 *  · normal: bloque centrado para una sección o pantalla completa.
 *
 * role="status": el lector de pantalla lo anuncia cuando aparece tras una
 * búsqueda. Estilos en src/styles-estados.css (.estado-vacio). */

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Inbox } from "lucide-react";

export function EstadoVacio({
  titulo,
  detalle,
  icono: Icono = Inbox,
  accion,
  compacto = false,
  className = "",
  testId,
}: {
  titulo: ReactNode;
  detalle?: ReactNode;
  icono?: LucideIcon | null;
  accion?: { texto: string; onClick: () => void };
  compacto?: boolean;
  className?: string;
  testId?: string;
}) {
  return (
    <div
      role="status"
      data-testid={testId}
      className={`estado-vacio ${compacto ? "estado-vacio--compacto" : ""} ${className}`}
    >
      {Icono && !compacto && (
        <span className="estado-vacio__icono" aria-hidden="true">
          <Icono className="size-6" strokeWidth={1.4} />
        </span>
      )}
      <p className="estado-vacio__titulo">{titulo}</p>
      {detalle && <p className="estado-vacio__detalle">{detalle}</p>}
      {accion && (
        <button type="button" onClick={accion.onClick} className="estado-vacio__accion">
          {accion.texto}
        </button>
      )}
    </div>
  );
}
