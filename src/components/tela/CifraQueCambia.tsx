import type { ReactNode } from "react";
import { useLlaveDeCambio } from "@/lib/motion";

/* CifraQueCambia · el monto que acaba de cambiar se resalta un instante.
 *
 * Los montos NO se animan (DESIGN.md; D1 de Diego, 2026-10-20): el número
 * no rueda ni se mueve. Sólo un lavado azure detrás se enciende y se apaga
 * (`.acabado-resalta` en src/styles-acabado.css). La primera pintura no
 * resalta nada; con movimiento reducido tampoco. */
export function CifraQueCambia({
  valor,
  children,
  className = "",
}: {
  valor: unknown;
  children: ReactNode;
  className?: string;
}) {
  const llave = useLlaveDeCambio(valor);
  return (
    <span
      key={llave}
      className={`acabado-resalta ${className}`}
      data-cambio={llave > 0 ? "" : undefined}
    >
      {children}
    </span>
  );
}
