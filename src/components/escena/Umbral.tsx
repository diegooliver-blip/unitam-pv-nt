import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { OrbeReno } from "@/components/escena/OrbeReno";
import { reducido } from "@/lib/motion";
import { viajeDelOrbe } from "@/lib/viaje-del-orbe";

/* EL UMBRAL · la pantalla en la que la tablet descansa entre un cliente y otro.
 *
 * QUÉ ES. Blanco, y el orbe flotando en el centro. Nada más: ni logo, ni
 * título, ni un botón. Al tocar en cualquier parte, el orbe VIAJA hasta su
 * lugar en la bienvenida y el resto de la pantalla entra detrás de él.
 *
 * POR QUÉ ES UNA PANTALLA Y NO UN ADORNO. En el mostrador, la tablet pasa más
 * tiempo esperando que capturando. Lo que se ve en ese rato es lo primero que
 * el cliente ve de UNITAM, y hoy sería una pantalla de formulario en reposo.
 * Un orbe respirando sobre blanco dice, sin una palabra, que hay alguien del
 * otro lado. El toque que lo despierta es el saludo.
 *
 * LA REGLA QUE MANDA SOBRE TODO ESTE ARCHIVO: EL ORBE NO SE DESMONTA.
 *
 * Lo natural sería pintar un orbe aquí y otro en la bienvenida, y cruzar de uno
 * a otro con un fundido. Eso se ve como un CORTE de edición: dos tomas pegadas.
 * Lo que se pidió es un plano continuo, y para que lo sea tiene que ser el
 * MISMO elemento del DOM el que sale del centro y llega a su sitio.
 *
 * Por eso el viaje es un FLIP y no una transición declarativa: en el momento
 * del toque se mide dónde está el orbe (`a`) y dónde tiene que quedar (`b`,
 * el hueco que la bienvenida ya reservó), y se anima la diferencia. La
 * bienvenida ya está montada y medida debajo —oculta con `visibility`, que
 * esconde sin quitar el espacio—, así que el destino es una medida real y no
 * un número a ojo que se rompa en la primera pantalla de otro tamaño.
 *
 * `visibility: hidden` y no `opacity: 0`: lo segundo deja el contenido
 * clickeable para un lector de pantalla y para una prueba automática, que
 * tocarían un botón que el cliente no puede ver.
 */

/** Lo que dura el viaje. Lo comparte quien revela la bienvenida detrás, para
 * que las dos cosas estén contadas desde el mismo reloj. */
export const VIAJE_MS = 1150;

/** Cuánto tarda la bienvenida en empezar a aparecer, contado desde el toque.
 * No es cero a propósito: si entra junto con el orbe, el ojo no sabe a quién
 * seguir. El orbe se lleva el primer tercio del viaje solo. */
export const REVELA_MS = 420;

/* EL TAMAÑO DEL ORBE EN REPOSO, y por qué no es un número.
 *
 * Es lo único que hay en pantalla: tiene que medirse contra la pantalla. Con
 * una constante en píxeles, el mismo orbe que llena una tablet de 10 pulgadas
 * se queda en una canica en el monitor de 27 del mostrador.
 *
 * `vmin` y no `vw` porque la tablet se usa en las dos orientaciones y el orbe
 * no puede desbordarse al girarla. El tope de 380 px existe porque a partir de
 * ahí el orbe deja de leerse como una presencia y empieza a leerse como un
 * fondo.
 *
 * Y EL PISO DE 240 PX NO ES ESTÉTICO, ES DE DIRECCIÓN. El hueco al que el orbe
 * viaja mide 208 px. Sin piso, en un teléfono de 390 px `40vmin` daba 156 y el
 * orbe LLEGABA MÁS GRANDE DE LO QUE SALIÓ: en vez de acomodarse en su sitio,
 * crecía al aterrizar, que es exactamente la lectura contraria. El piso queda
 * por encima de 208 para que el viaje siempre encoja.
 *
 * El recorrido no depende de esto: se mide la caja real en el momento del
 * toque, así que este número puede cambiar sin tocar una línea de la
 * animación. */
const TAM = "clamp(240px, 40vmin, 380px)";

/* ANTES DE PINTAR, NO DESPUÉS.
 *
 * El viaje tiene que quedar montado en el mismo commit en que se suelta la
 * flotación. Con `useEffect` el navegador puede llegar a pintar un fotograma
 * intermedio —el orbe de vuelta en el centro, quieto— y eso se ve como un tic
 * justo en el instante que más se mira. `useLayoutEffect` corre antes del
 * pintado y cierra esa rendija.
 *
 * En el servidor no hay nada que medir y React avisa de ello, así que allá se
 * usa el otro. Se decide una vez, al cargar el módulo: el orden de los hooks
 * no cambia dentro de un mismo entorno, que es lo único que React exige. */
const useEfectoDeVuelo = typeof document === "undefined" ? useEffect : useLayoutEffect;

export type EstadoUmbral = "esperando" | "viajando" | "fin";

export function Umbral({
  estado,
  destino,
  onTocar,
  onLlegar,
}: {
  estado: EstadoUmbral;
  /** El hueco que la bienvenida reservó para el orbe. Es el destino del viaje. */
  destino: React.RefObject<HTMLElement | null>;
  onTocar: () => void;
  onLlegar: () => void;
}) {
  const vuela = useRef<HTMLDivElement>(null);
  /* DÓNDE ESTABA EL ORBE EN EL INSTANTE DEL TOQUE.
   *
   * La flotación lo tiene desplazado hasta 14 px de lado y 18 de alto respecto
   * de su sitio. Al tocar, esa clase se va y el orbe vuelve al centro; si el
   * viaje arrancara desde la identidad, el primer fotograma sería justo ese
   * regreso —un brinco— y después ya sí el vuelo.
   *
   * Por eso el desplazamiento se lee AQUÍ, en el manejador del toque, que corre
   * antes de que React vuelva a pintar, y se usa como primer fotograma. El
   * recorrido se sigue calculando contra la caja en reposo, que es la correcta:
   * los tres fotogramas son transformaciones absolutas de la misma caja. */
  const partida = useRef({ x: 0, y: 0 });

  function tocar() {
    const orbe = vuela.current;
    if (orbe) {
      const m = new DOMMatrixReadOnly(getComputedStyle(orbe).transform);
      partida.current = { x: m.m41, y: m.m42 };
    }
    onTocar();
  }
  /* La pista se muestra tarde y bajito. El encargo dice "solo el orbe", y eso
   * se respeta durante los primeros segundos: quien llega ve el orbe y nada
   * más. Pero una pantalla que no dice qué hacer es una pantalla donde alguien
   * se queda parado, así que a los 2.6 s aparece la única línea que hay. */
  const [pista, setPista] = useState(false);

  useEffect(() => {
    if (estado !== "esperando") return;
    const t = window.setTimeout(() => setPista(true), 2600);
    return () => window.clearTimeout(t);
  }, [estado]);

  /* EL VIAJE. Corre una sola vez, cuando el estado pasa a "viajando". */
  useEfectoDeVuelo(() => {
    if (estado !== "viajando") return;
    const orbe = vuela.current;
    const meta = destino.current;

    /* MOVIMIENTO REDUCIDO: SE SALTA EL VIAJE, NO LA PANTALLA.
     *
     * El umbral sigue estando —quien pidió que no lo muevan también merece la
     * pantalla en reposo, y el toque para entrar es el mismo—; lo que no ocurre
     * es el orbe cruzando 400 px de pantalla.
     *
     * Y no basta con apagarlo en CSS: la hoja ya pone `transform: none
     * !important` sobre este elemento, e `!important` gana a una animación de
     * la Web Animations API. Sin este corte, el viaje seguiría existiendo —
     * invisible— y la bienvenida tardaría 1.15 s en aparecer sin que nada
     * explicara la espera. */
    if (reducido()) {
      onLlegar();
      return;
    }

    /* Sin destino medible no se inventa un recorrido: se llega de inmediato.
     * Pasa si la bienvenida todavía no montó, y es preferible una llegada seca
     * a un orbe volando hacia unas coordenadas equivocadas. */
    if (!orbe || !meta) {
      onLlegar();
      return;
    }

    const a = orbe.getBoundingClientRect();
    const b = meta.getBoundingClientRect();
    if (!a.width || !b.width) {
      onLlegar();
      return;
    }

    /* EL RECORRIDO NO SE CALCULA AQUÍ. De centro a centro, con su arco y su
     * escala rezagada, lo resuelve `viajeDelOrbe` en `@/lib/viaje-del-orbe`:
     * es aritmética pura sobre cuatro números por caja, y ahí sí se puede
     * comprobar en Node que el orbe aterriza centrado —lo único de este viaje
     * que no puede fallar nunca—. Este efecto se queda con lo que de verdad
     * necesita el DOM: medir, animar y avisar cuando llegó. */
    const fotogramas = viajeDelOrbe(
      { left: a.left, top: a.top, width: a.width, height: a.height },
      { left: b.left, top: b.top, width: b.width, height: b.height },
    );

    /* El primer fotograma se reescribe con el punto donde el orbe estaba de
     * verdad cuando lo tocaron. El módulo lo devuelve en la identidad —que es
     * lo correcto para él: no sabe nada de una flotación que solo existe en la
     * pantalla de espera— y aquí se le suma lo único que él no puede saber. */
    const salida = fotogramas[0];
    if (salida) {
      fotogramas[0] = {
        ...salida,
        transform: `translate3d(${partida.current.x}px, ${partida.current.y}px, 0) scale(1)`,
      };
    }

    const animacion = orbe.animate(fotogramas, {
      duration: VIAJE_MS,
      /* Sale despacio, cruza rápido y se asienta sin rebotar. El rebote haría
       * ver el orbe como un objeto que cae; aquí se está POSANDO. */
      easing: "cubic-bezier(.62,.02,.18,1)",
      fill: "forwards",
    });

    animacion.addEventListener("finish", onLlegar, { once: true });
    return () => animacion.cancel();
  }, [estado, destino, onLlegar]);

  if (estado === "fin") return null;

  return (
    <>
      {/* LA SUPERFICIE QUE ESCUCHA EL TOQUE. Es un botón de verdad y no un div
       * con onClick: así responde al Enter y al espacio, se anuncia con su
       * nombre y entra en el orden de tabulación sin que haya que simular
       * ninguna de las tres cosas. Se va en cuanto arranca el viaje. */}
      {estado === "esperando" && (
        <button
          type="button"
          onClick={tocar}
          aria-label="Toca para empezar el pedido"
          className="umbral-puerta fixed inset-0 z-40 cursor-pointer"
        />
      )}

      {/* LA CAPA DEL ORBE. Fija y sin eventos: el toque lo recibe la superficie
       * de abajo, incluso justo encima del orbe. Centrada por rejilla para no
       * depender de ningún cálculo: el centro de la pantalla es el centro de la
       * pantalla en cualquier tablet. */}
      <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center">
        {/* `grid` y no un div a secas: un bloque normal arrastra la altura de
         * renglón —24 px— y mide 7 px más alto que el orbe que contiene. El
         * FLIP mide ESTA caja, así que esos 7 px se convierten en 3.5 de
         * error y el orbe aterriza alto, con un saltito en el relevo con el
         * hueco. Mismo motivo que el `inline-grid` del hueco. */}
        <div ref={vuela} className={`grid ${estado === "esperando" ? "umbral-flota" : ""}`}>
          {/* `pulso` cambia al arrancar el viaje y suelta la onda que ya sabe
           * hacer el orbe: el toque se ve respondido en el mismo frame, antes
           * de que el orbe se haya movido un píxel. */}
          <OrbeReno tam={TAM} pulso={estado} />
        </div>
      </div>

      {estado === "esperando" && (
        <p
          className={`pointer-events-none fixed inset-x-0 bottom-[14vh] z-50 text-center text-[12px] font-semibold tracking-[0.28em] text-[var(--escena-tenue)] uppercase transition-opacity duration-[1200ms] ${
            pista ? "umbral-pista opacity-100" : "opacity-0"
          }`}
        >
          Toca la pantalla
        </p>
      )}
    </>
  );
}
