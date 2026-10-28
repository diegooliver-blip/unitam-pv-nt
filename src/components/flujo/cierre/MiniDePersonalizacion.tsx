import { TextoEnLaPrenda } from "@/components/erp/TextoEnLaPrenda";
import type { TextoBordado } from "@/lib/bordado";
import { cintaPorSku, HEX_DE_COLOR, nombreDeCinta } from "@/lib/cintas";

/* LAS MINIATURAS DEL TEXTO Y DE LA CINTA EN EL CIERRE (Diego, 2026-10-28).
 *
 * Mismo tamaño y mismo marco que la mini foto del logotipo
 * (`.hoja-logo__mini`): el texto se dibuja con su letra, renglones y color
 * (`TextoEnLaPrenda`, el mismo dibujo del estudio) y la cinta como la banda
 * de su color con su rayado reflejante. La clave va en el título. */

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

export function MiniDeCinta({ sku }: { sku: string }) {
  const colores = cintaPorSku(sku)?.colores ?? [];
  const base = HEX_DE_COLOR[colores[0] ?? "PLATA"];
  const franja = colores[1] ? HEX_DE_COLOR[colores[1]] : null;
  return (
    <span
      className="hoja-logo__mini hoja-mini--cinta"
      title={`${sku} · ${nombreDeCinta(sku)}`}
      data-testid="hoja-cinta-mini"
      role="img"
      aria-label={`Cinta ${nombreDeCinta(sku)}, clave ${sku}`}
      style={{ display: "inline-flex", alignItems: "center", padding: 3 }}
    >
      <svg viewBox="0 0 40 24" className="block size-full" aria-hidden>
        <defs>
          <pattern id={`r-${sku}`} width={3} height={3} patternUnits="userSpaceOnUse">
            <path d="M0 3 L3 0" stroke="#fff" strokeWidth={0.6} />
          </pattern>
        </defs>
        <g transform="rotate(-12 20 12)">
          <rect x={-4} y={7} width={48} height={10} fill={base} />
          {franja && <rect x={-4} y={10.5} width={48} height={3} fill={franja} />}
          <rect x={-4} y={7} width={48} height={10} fill={`url(#r-${sku})`} opacity={0.4} />
          <line
            x1={-4}
            x2={44}
            y1={8}
            y2={8}
            stroke="rgba(0,0,0,.45)"
            strokeWidth={0.4}
            strokeDasharray="1.2 0.8"
          />
          <line
            x1={-4}
            x2={44}
            y1={16}
            y2={16}
            stroke="rgba(0,0,0,.45)"
            strokeWidth={0.4}
            strokeDasharray="1.2 0.8"
          />
        </g>
      </svg>
    </span>
  );
}
