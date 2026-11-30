import type { ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";

/* «MÁS OPCIONES» (v44 · P6 · estudio limpio, Diego 30-nov-2026: «Que se recorte
 * la cantidad de botones, opciones, leyendas, dentro del estudio de bordado»).
 *
 * Lo ocasional del estudio —técnica, nota para el taller, mismo logotipo en
 * todas, acercar la prenda, la letra del texto, el catálogo de hilos— vive
 * plegado aquí, a UN toque. Es un `<details>`: lo de adentro sigue montado (no
 * pierde lo capturado) y se abre con teclado. Ícono siempre con su etiqueta.
 * Nunca guarda un aviso de costo ni un toque de la cadena de evidencia. */
export function MasOpciones({
  testid,
  resumen,
  children,
  className = "",
  abierto,
  etiqueta = "Más opciones",
}: {
  testid: string;
  /** Lo que se despliega, si no es el «Más opciones» de siempre. */
  etiqueta?: string;
  /** Lo que ya está elegido adentro, en una palabra (p. ej. «Bordado dry action»). */
  resumen?: string | null;
  children: ReactNode;
  className?: string;
  abierto?: boolean;
}) {
  return (
    <details className={`mas-opciones ${className}`} data-testid={testid} open={abierto}>
      <summary className="mas-opciones__cabeza press" data-testid={`${testid}-abrir`}>
        <SlidersHorizontal aria-hidden className="mas-opciones__ico" />
        <span>{etiqueta}</span>
        {resumen ? <span className="mas-opciones__resumen">{resumen}</span> : null}
      </summary>
      <div className="mas-opciones__cuerpo">{children}</div>
    </details>
  );
}
