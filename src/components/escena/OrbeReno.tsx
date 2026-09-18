import { useEffect, useRef, useState } from "react";

/* EL ORBE · la presencia de RENO.
 *
 * POR QUÉ NO ES UNA CARA, Y POR QUÉ NO ES UN ÍCONO.
 *
 * Una cara dibujada promete una personalidad que el sistema no tiene: en
 * cuanto RENO conteste algo con torpeza, la cara se vuelve una burla. Un ícono
 * quieto es lo contrario del problema: no promete nada, pero tampoco está.
 *
 * Un orbe que respira sí está. Tres anillos girando a velocidades distintas y
 * un núcleo que late bastan para que la pantalla se sienta atendida, y cuando
 * el orbe cambia de ritmo —late más rápido al escuchar, suelta una onda al
 * decir algo nuevo— comunica estado sin una sola palabra ni un solo ícono de
 * estado más.
 *
 * LO QUE EL ORBE DICE, SIEMPRE ESTÁ ESCRITO TAMBIÉN. El orbe no es un canal de
 * información: es compañía. Que esté escuchando se lee en el botón del
 * micrófono; que acabe de decir algo se lee en la pregunta misma. Por eso todo
 * este componente es `aria-hidden` y bajo movimiento reducido se queda quieto
 * sin que se pierda nada.
 */

export type EstadoOrbe = "quieto" | "escuchando" | "pensando";

export function OrbeReno({
  estado = "quieto",
  /** Cambia cuando RENO dice algo nuevo: dispara la onda que sale del orbe. */
  pulso,
  tam = 72,
  className = "",
}: {
  estado?: EstadoOrbe;
  pulso?: unknown;
  /* Un numero se lee como pixeles; una cadena pasa tal cual a CSS. Lo segundo
   * existe por el umbral, donde el orbe es lo unico en pantalla y tiene que
   * medirse contra la pantalla -no contra una constante- para verse igual de
   * grande en una tablet de 10 pulgadas que en el monitor del mostrador. */
  tam?: number | string;
  className?: string;
}) {
  /* La onda se remonta con una llave, no con un temporizador: así la
   * animación siempre corre desde el frame cero, incluso si dos pulsos caen
   * seguidos. */
  const [onda, setOnda] = useState(0);
  const previo = useRef(pulso);
  useEffect(() => {
    if (previo.current === pulso) return;
    previo.current = pulso;
    setOnda((n) => n + 1);
  }, [pulso]);

  return (
    <span
      aria-hidden
      className={`relative inline-grid shrink-0 place-items-center ${
        estado === "escuchando" ? "orbe-escuchando" : ""
      } ${className}`}
      style={{ width: tam, height: tam }}
    >
      {/* La onda. Vive fuera del SVG para poder crecer más allá del orbe sin
       * recortarse contra su viewBox. */}
      {onda > 0 && (
        <span
          key={onda}
          className="orbe-onda pointer-events-none absolute inset-0 rounded-full"
          style={{ border: "1.5px solid color-mix(in oklab, var(--escena-azure) 70%, white)" }}
        />
      )}

      <svg viewBox="0 0 100 100" className="size-full overflow-visible">
        <defs>
          <radialGradient id="orbe-nucleo-g" cx="38%" cy="32%">
            <stop offset="0%" stopColor="#8fc4f0" />
            <stop offset="45%" stopColor="var(--escena-azure)" />
            <stop offset="100%" stopColor="var(--escena-navy)" />
          </radialGradient>
          <filter id="orbe-luz" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>

        {/* Halo: el orbe ilumina lo que tiene alrededor. Sin él se ve pegado
         * encima del fondo en vez de dentro de la escena. */}
        <circle
          cx="50"
          cy="50"
          r="30"
          fill="var(--escena-azure)"
          opacity="0.28"
          filter="url(#orbe-luz)"
        />

        {/* Dos anillos girando en sentidos opuestos. El dash abierto es lo que
         * hace visible el giro: un círculo completo girando se ve quieto. */}
        <circle
          className="orbe-anillo-a"
          cx="50"
          cy="50"
          r="44"
          fill="none"
          stroke="rgb(255 255 255 / 34%)"
          strokeWidth="1.25"
          strokeDasharray="52 24"
          strokeLinecap="round"
        />
        <circle
          className="orbe-anillo-b"
          cx="50"
          cy="50"
          r="37"
          fill="none"
          stroke="color-mix(in oklab, var(--escena-azure) 80%, white)"
          strokeWidth="1"
          strokeDasharray="14 40"
          strokeLinecap="round"
          opacity="0.85"
        />

        {/* El núcleo respira. */}
        <g className="orbe-nucleo" style={{ transformOrigin: "50px 50px" }}>
          <circle cx="50" cy="50" r="25" fill="url(#orbe-nucleo-g)" />
          {/* El brillo especular es lo que lo convierte en una esfera y no en
           * un disco. Va arriba a la izquierda, como la luz de la escena. */}
          <ellipse cx="41" cy="39" rx="9" ry="6.5" fill="rgb(255 255 255 / 42%)" />
        </g>
      </svg>
    </span>
  );
}
