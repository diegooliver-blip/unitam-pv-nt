import { useId } from "react";
import { cintaPorSku, HEX_DE_COLOR, trazosDeCinta, type CintaDePartida } from "@/lib/cintas";

/* LA CINTA REFLEJANTE SOBRE LA FOTO DE LA PRENDA (2026-10-28).
 *
 * Una banda con el rayado del material retrorreflectante, un brillo que la
 * recorre y la costura punteada en los dos bordes. Va en la misma caja de
 * coordenadas que los bordados (% de la foto), así que se mueve con la lente.
 *
 * LO QUE ESTE DIBUJO NO ES: el lugar exacto. No hay medidas de rodilla, sisa ni
 * bolsas por modelo; el trazo sale de una silueta proporcional por clase
 * (`trazosDeCinta`) y quien lo muestre dice «trazo aproximado». */

const GRUESO = 2.4; // % del alto de la caja: una banda visible, no una medida

function Banda({
  id,
  x1,
  y1,
  x2,
  y2,
  colores,
}: {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  colores: readonly string[];
}) {
  const largo = Math.hypot(x2 - x1, y2 - y1);
  const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  const base = HEX_DE_COLOR[colores[0] ?? "PLATA"] ?? HEX_DE_COLOR["PLATA"]!;
  const franja = colores[1] ? (HEX_DE_COLOR[colores[1]] ?? base) : null;
  return (
    <g transform={`translate(${x1} ${y1}) rotate(${ang})`} className="cinta-banda">
      <rect x={0} y={-GRUESO / 2} width={largo} height={GRUESO} fill={base} rx={0.2} />
      {franja && <rect x={0} y={-GRUESO / 6} width={largo} height={GRUESO / 3} fill={franja} />}
      <rect
        x={0}
        y={-GRUESO / 2}
        width={largo}
        height={GRUESO}
        fill={`url(#${id}-rayado)`}
        opacity={0.35}
      />
      <rect
        x={0}
        y={-GRUESO / 2}
        width={largo}
        height={GRUESO}
        fill={`url(#${id}-brillo)`}
        style={{ mixBlendMode: "screen" }}
      />
      {[-GRUESO / 2 + 0.25, GRUESO / 2 - 0.25].map((y) => (
        <line
          key={y}
          x1={0.3}
          x2={largo - 0.3}
          y1={y}
          y2={y}
          stroke="rgba(0,0,0,0.45)"
          strokeWidth={0.12}
          strokeDasharray="0.5 0.35"
        />
      ))}
    </g>
  );
}

export function CintaEnLaPrenda({
  cintas,
  clase,
  vista,
  className,
}: {
  cintas: readonly CintaDePartida[];
  clase: string;
  vista: string;
  className?: string;
}) {
  const trazos = cintas.flatMap((c) =>
    trazosDeCinta(c.sku, clase, vista).map((t) => ({
      ...t,
      sku: c.sku,
      colores: cintaPorSku(c.sku)?.colores ?? [],
    })),
  );
  const id = `cinta${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (trazos.length === 0) return null;
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={className ?? "pointer-events-none absolute inset-0 size-full"}
      style={{ filter: "drop-shadow(0 0.4px 0.6px rgba(0,0,0,0.45))" }}
      data-testid="cinta-en-la-prenda"
      aria-hidden
    >
      <defs>
        <pattern id={`${id}-rayado`} width={1.2} height={1.2} patternUnits="userSpaceOnUse">
          <path d="M0 1.2 L1.2 0" stroke="#fff" strokeWidth={0.3} />
        </pattern>
        <linearGradient id={`${id}-brillo`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity={0} />
          <stop offset="0.45" stopColor="#fff" stopOpacity={0} />
          <stop offset="0.5" stopColor="#fff" stopOpacity={0.7} />
          <stop offset="0.55" stopColor="#fff" stopOpacity={0} />
          <stop offset="1" stopColor="#fff" stopOpacity={0} />
          <animate attributeName="x1" values="-1;1" dur="3.2s" repeatCount="indefinite" />
          <animate attributeName="x2" values="0;2" dur="3.2s" repeatCount="indefinite" />
        </linearGradient>
      </defs>
      {trazos.map((t, i) => (
        <Banda
          key={`${t.sku}-${i}`}
          id={id}
          x1={t.x1}
          y1={t.y1}
          x2={t.forma === "h" ? t.x2 : t.x2}
          y2={t.forma === "h" ? t.y1 : t.y2}
          colores={t.colores}
        />
      ))}
    </svg>
  );
}
