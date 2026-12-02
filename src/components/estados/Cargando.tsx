/* ESTADOS DE CARGA · tres tamaños, según cuánto tarda y cuánto ocupa.
 *
 *  · <Girando />      el círculo solo, para dentro de un botón o junto a un texto.
 *  · <CargandoEnLinea texto="…" />  círculo + texto, para un renglón que espera
 *                     al ERP (compras anteriores, catálogo de CP, búsquedas).
 *  · <Esqueleto renglones={n} />    la silueta de lo que viene, para una lista
 *                     o tarjeta cuyo tamaño ya se conoce: la pantalla no brinca
 *                     cuando llega el dato.
 *
 * Para una espera larga con etapas (buscar cliente, compilar el logotipo) sigue
 * existiendo <Espera> de components/tela: la aguja que cose.
 *
 * Un botón que espera no necesita nada de aquí: basta `aria-busy={true}` y
 * styles-estados.css le pone el círculo y le quita el toque.
 *
 * Con movimiento reducido el círculo y el brillo se quedan quietos; el texto
 * sigue diciendo que se está cargando. */

import type { CSSProperties } from "react";

export function Girando({ className = "" }: { className?: string }) {
  return <span className={`girando ${className}`} aria-hidden="true" />;
}

export function CargandoEnLinea({ texto, className = "" }: { texto: string; className?: string }) {
  return (
    <p role="status" aria-live="polite" className={`cargando-en-linea ${className}`}>
      <Girando />
      <span>{texto}</span>
    </p>
  );
}

export function Esqueleto({
  renglones = 3,
  etiqueta = "Cargando…",
  className = "",
}: {
  renglones?: number;
  etiqueta?: string;
  className?: string;
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={`esqueleto ${className}`}>
      <span className="sr-only">{etiqueta}</span>
      {Array.from({ length: renglones }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="esqueleto__renglon"
          /* El último renglón más corto: así se lee como texto y no como barras. */
          style={{ width: i === renglones - 1 && renglones > 1 ? "62%" : "100%" }}
        />
      ))}
    </div>
  );
}

/** Rejilla de tarjetas que aún no llegan (catálogo de prendas): la huella de
 *  la tarjeta real —foto 3:4 y dos líneas— para que nada brinque al llegar. */
export function EsqueletoRejilla({
  tarjetas = 8,
  etiqueta = "Cargando prendas…",
  className = "",
  medida,
}: {
  tarjetas?: number;
  etiqueta?: string;
  className?: string;
  /** La medida EXACTA de la rejilla que viene (columnas, alto de tarjeta y
   *  hueco en px). Con ella el esqueleto ocupa al píxel lo que ocupará el
   *  catálogo: al llegar las prendas no se mueve nada. */
  medida?: { cols: number; alto: number; hueco: number };
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`esqueleto-rejilla ${medida ? "esqueleto-rejilla--medida" : ""} ${className}`}
      style={
        medida
          ? ({
              "--cols": medida.cols,
              "--alto-tarjeta": `${medida.alto}px`,
              "--hueco-rejilla": `${medida.hueco}px`,
            } as CSSProperties)
          : undefined
      }
    >
      <span className="sr-only">{etiqueta}</span>
      {Array.from({ length: tarjetas }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="esqueleto-rejilla__tarjeta"
          style={{ "--i": i } as CSSProperties}
        >
          <span className="esqueleto-rejilla__foto" />
          <span className="esqueleto-rejilla__linea" />
          <span className="esqueleto-rejilla__linea" />
        </span>
      ))}
    </div>
  );
}
