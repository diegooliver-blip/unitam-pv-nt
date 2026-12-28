import { esFotoProvisional } from "@/lib/fotos";

/* «Foto de referencia» (Diego, 2026-12-28): la imagen es PROVISIONAL —otro color del mismo modelo
 * o el dibujo que enseña el ERP— y no la foto de esta prenda. Placeholder honesto: se ve siempre
 * que la imagen sea provisional, discreta, en la esquina de abajo. El contenedor de la foto debe
 * ser `position: relative` o `absolute`. Colores sólo de tokens.css. */
export function MarcaFotoReferencia({
  modelo,
  chica = false,
}: {
  modelo: string | undefined | null;
  chica?: boolean;
}) {
  if (!modelo || !esFotoProvisional(modelo)) return null;
  return (
    <span
      data-testid="foto-de-referencia"
      title="Imagen provisional: no es la foto de este color ni de este modelo exacto."
      style={{
        position: "absolute",
        left: chica ? 4 : 8,
        bottom: chica ? 4 : 8,
        zIndex: 2,
        padding: chica ? "1px 5px" : "2px 8px",
        borderRadius: 999,
        fontSize: chica ? "0.62rem" : "0.72rem",
        lineHeight: 1.4,
        fontWeight: 600,
        color: "var(--tela-texto-2)",
        background: "color-mix(in oklab, var(--tela-fondo) 88%, transparent)",
        border: "1px solid color-mix(in oklab, var(--tela-navy) 18%, transparent)",
        pointerEvents: "none",
        whiteSpace: "nowrap",
      }}
    >
      Foto de referencia
    </span>
  );
}
