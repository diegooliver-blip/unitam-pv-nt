import { PCT_POR_CM_FRENTE } from "@/lib/mapa-de-posiciones";

/* LAS GUÍAS DE LA PRENDA (pedido de Diego, 2026-10-06: «muestra SIEMPRE las
 * líneas y sub-líneas en las prendas para mejorar la exactitud de las
 * posiciones … de modo minimalista»).
 *
 * Son una regla sobre la foto, no parte del bordado:
 *   · dos líneas guía: el CENTRO de la prenda (x 50 %) y la línea del PECHO
 *     (y 31 %, la fila calibrada de «Pecho izquierdo/derecho» en el mapa);
 *   · sub-líneas punteadas cada 5 cm desde esas dos, a lo ancho y a lo alto;
 *   · marcas de 1 cm sobre las dos líneas guía (las de 5 cm, más largas).
 * La escala es la misma del bordado: `PCT_POR_CM_FRENTE` (1 cm = 15/13 % del
 * ancho de la foto 3:4). El lienzo mide 100 × 133.33 para que un cm valga lo
 * mismo a lo ancho y a lo alto.
 *
 * Viven DENTRO de la lente, así que se acercan con la foto al cuello; el trazo
 * no engorda (`non-scaling-stroke`). Color de tokens.css (navy de UNITAM) con
 * opacidad baja, `pointer-events: none` y `aria-hidden`: no tapan la prenda ni
 * el logotipo (van debajo de las marcas) y no se tocan. Sólo existen en esta
 * pantalla: el PDF y el arte que viaja al NT se componen en canvas
 * (`evidencia-preview.ts`, `paquete-arte/`) y no leen este DOM. */

const ALTO = (100 * 4) / 3;
const CM = PCT_POR_CM_FRENTE;
const CENTRO_X = 50;
const PECHO_Y = (31 / 100) * ALTO;
const SUB_CM = 5;

/** Posiciones a ±k·paso desde `origen`, dentro de [0, fin]. */
function desde(origen: number, paso: number, fin: number): number[] {
  const r: number[] = [];
  for (let v = origen % paso; v <= fin; v += paso) r.push(Math.round(v * 1000) / 1000);
  return r;
}

const SUB_X = desde(CENTRO_X, SUB_CM * CM, 100).filter((x) => Math.abs(x - CENTRO_X) > 0.01);
const SUB_Y = desde(PECHO_Y, SUB_CM * CM, ALTO).filter((y) => Math.abs(y - PECHO_Y) > 0.01);
const TICKS_X = desde(CENTRO_X, CM, 100);
const TICKS_Y = desde(PECHO_Y, CM, ALTO);
const esCinco = (v: number, o: number) => Math.abs(Math.round((v - o) / CM) % SUB_CM) === 0;

export function GuiasDeLaPrenda() {
  return (
    <svg
      data-testid="guias-de-la-prenda"
      aria-hidden
      viewBox={`0 0 100 ${ALTO}`}
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 size-full"
      style={{ color: "var(--color-unitam-navy)" }}
    >
      <g stroke="currentColor" fill="none" vectorEffect="non-scaling-stroke">
        <g strokeOpacity={0.1} strokeWidth={0.75} strokeDasharray="2 3">
          {SUB_X.map((x) => (
            <line key={`sx${x}`} x1={x} y1={0} x2={x} y2={ALTO} vectorEffect="non-scaling-stroke" />
          ))}
          {SUB_Y.map((y) => (
            <line key={`sy${y}`} x1={0} y1={y} x2={100} y2={y} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
        <g strokeOpacity={0.2} strokeWidth={1}>
          <line x1={CENTRO_X} y1={0} x2={CENTRO_X} y2={ALTO} vectorEffect="non-scaling-stroke" />
          <line x1={0} y1={PECHO_Y} x2={100} y2={PECHO_Y} vectorEffect="non-scaling-stroke" />
          {TICKS_X.map((x) => {
            const l = esCinco(x, CENTRO_X) ? 0.7 : 0.3;
            return (
              <line
                key={`tx${x}`}
                x1={x}
                y1={PECHO_Y - l}
                x2={x}
                y2={PECHO_Y + l}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
          {TICKS_Y.map((y) => {
            const l = esCinco(y, PECHO_Y) ? 0.7 : 0.3;
            return (
              <line
                key={`ty${y}`}
                x1={CENTRO_X - l}
                y1={y}
                x2={CENTRO_X + l}
                y2={y}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </g>
      </g>
    </svg>
  );
}
