import type { ReactNode } from "react";

/* Pregunta · la única pregunta grande del paso.
 *
 * Playfair (token --font-family-display) para la pregunta, Geist para la
 * ayuda. Las palabras entran escalonadas (55 ms entre una y otra); el texto
 * sigue siendo UN encabezado para el lector de pantalla. `id` sirve para
 * amarrar el grupo de opciones con aria-labelledby. */

export function Pregunta({
  texto,
  ayuda,
  como: Etiqueta = "h1",
  id,
}: {
  texto: string;
  ayuda?: ReactNode;
  como?: "h1" | "h2";
  id?: string;
}) {
  const palabras = texto.split(/\s+/).filter(Boolean);
  return (
    <div className="tela-pregunta" style={{ ["--palabras" as string]: palabras.length }}>
      <Etiqueta id={id} className="tela-pregunta__texto">
        {palabras.map((p, i) => (
          <span key={`${i}-${p}`}>
            <span className="tela-pregunta__palabra" style={{ ["--i" as string]: i }}>
              {p}
            </span>
            {i < palabras.length - 1 ? " " : null}
          </span>
        ))}
      </Etiqueta>
      {ayuda && <p className="tela-pregunta__ayuda">{ayuda}</p>}
    </div>
  );
}
