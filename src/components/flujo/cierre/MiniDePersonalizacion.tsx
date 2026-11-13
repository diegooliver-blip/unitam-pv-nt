import { TextoEnLaPrenda } from "@/components/erp/TextoEnLaPrenda";
import type { TextoBordado } from "@/lib/bordado";

/* LA MINIATURA DEL TEXTO EN EL CIERRE (Diego, 2026-10-28; retomado 2026-11-14).
 *
 * Mismo tamaño y mismo marco que la mini foto del logotipo
 * (`.hoja-logo__mini`): el texto se dibuja con su letra, renglones y color
 * (`TextoEnLaPrenda`, el mismo dibujo del estudio). Lo que dice y la posición
 * van en el nombre accesible y en el título. Las cintas siguen en pausa. */

export function MiniDeTexto({ texto, posicion }: { texto: TextoBordado; posicion: string | null }) {
  const t = texto.texto.trim();
  return (
    <span
      className="hoja-logo__mini hoja-mini--texto"
      title={[`Texto «${t}»`, posicion].filter(Boolean).join(" · ")}
      data-testid="hoja-texto-mini"
      role="img"
      aria-label={`Texto «${t}»${posicion ? `, ${posicion}` : ""}`}
      style={{ display: "inline-flex", alignItems: "center", padding: 4 }}
    >
      <TextoEnLaPrenda texto={texto} relieve="suave" />
    </span>
  );
}
