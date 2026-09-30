/* Espera · una aguja que cose un hilo en bucle, con el texto de la etapa.
 *
 * role="status": el lector de pantalla anuncia la etapa cuando cambia. Con
 * movimiento reducido la aguja se queda quieta a medio hilo y el texto sigue. */

const CAMINO = "M10 40 C 60 10, 110 60, 160 30 S 210 30, 210 30";

function Aguja() {
  return (
    <>
      <path d="M-16 -1.6 L10 -1 L16 0 L10 1 L-16 1.6 Z" fill="var(--tela-navy)" />
      <ellipse cx="-12.5" cy="0" rx="2" ry="0.7" fill="var(--tela-fondo)" />
    </>
  );
}

export function Espera({ etapa, detalle }: { etapa: string; detalle?: string }) {
  return (
    <div className="tela-espera" role="status" aria-live="polite">
      <svg viewBox="0 0 220 64" aria-hidden="true">
        <path className="tela-espera__rastro" d={CAMINO} />
        <path className="tela-espera__hilo" d={CAMINO} />
        <g className="tela-espera__aguja">
          <Aguja />
          <animateMotion
            dur="2.4s"
            repeatCount="indefinite"
            rotate="auto"
            keyPoints="0;1;0"
            keyTimes="0;0.5;1"
            calcMode="spline"
            keySplines="0.76 0 0.24 1;0.76 0 0.24 1"
            path={CAMINO}
          />
        </g>
        <g className="tela-espera__aguja-quieta" transform="translate(110 36) rotate(-20)">
          <Aguja />
        </g>
      </svg>
      <span className="tela-espera__texto">{etapa}</span>
      {detalle && <span className="tela-espera__detalle">{detalle}</span>}
    </div>
  );
}
