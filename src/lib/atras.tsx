import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";

/* ATRÁS DE VERDAD · un paso, no hasta el principio.
 *
 * EL DEFECTO QUE ESTO CIERRA. La flecha del encabezado solo conocía los dos
 * momentos del pedido —armar y cerrar—, así que desde cualquier punto de
 * "armar" regresaba a la bienvenida. Da igual que estuvieras eligiendo el
 * tamaño del bordado del cuarto logotipo: un toque y a la pantalla de entrada.
 * Reportado desde mostrador: "que me regrese un paso atrás, no hasta el
 * inicio".
 *
 * Nada se perdía —el pedido nunca se borró al regresar—, pero aterrizar en la
 * bienvenida se siente como empezar de cero, y quien atiende vuelve a hacer
 * clics que ya había hecho. El daño era real aunque el dato estuviera a salvo.
 *
 * CÓMO FUNCIONA. Cada pantalla que tiene pasos por dentro registra un NIVEL:
 * dice si puede retroceder y cómo. La flecha recorre los niveles del más
 * profundo al más superficial y usa el PRIMERO que pueda. Si ninguno puede
 * —ya estás en el primer paso del primer bloque— cae al fondo, que es el
 * comportamiento de siempre: cambiar de momento.
 *
 * POR QUÉ ASÍ Y NO UNA PILA DE HISTORIAL. Una pila grabaría cada toque, y
 * entonces "atrás" desharía también el haber abierto y cerrado un panel, o el
 * haber mirado otra talla. Lo que se pidió es retroceder en el PROCESO —la
 * escalera de pasos que la pantalla ya dibuja con sus números—, no deshacer
 * gestos. Preguntarle a cada nivel dónde está parado da exactamente eso, y
 * además nunca se desincroniza: no hay historial que mantener al día.
 *
 * LA PROFUNDIDAD SE DECLARA, NO SE DEDUCE DEL ORDEN DE MONTAJE, y esto costó
 * verlo: la primera versión asumía que registrarse después era estar más
 * adentro. Es cierto en el PRIMER render —el padre monta antes que el hijo—,
 * pero React corre los efectos de abajo hacia arriba, así que en cuanto algo
 * volvía a renderizar y los niveles se re-registraban, el arreglo quedaba al
 * revés y la flecha usaba el nivel más superficial.
 *
 * Medido en la tablet: estando en el paso 4 del bordado, atrás saltaba al
 * catálogo de prendas en vez de abrir el paso 3. Con un número explícito
 * —1 el bloque, 2 el modelado, 3 la entrevista— el orden ya no depende de
 * cuándo corrió cada efecto.
 */

export type NivelAtras = {
  /** Qué tan adentro está: el número más alto contesta primero. */
  profundidad: number;
  /** ¿Este nivel tiene a dónde retroceder sin salirse de su pantalla? */
  puede: () => boolean;
  /** Retrocede un paso. Solo se llama si `puede()` dijo que sí. */
  volver: () => void;
};

type Api = {
  registrar: (nivel: React.RefObject<NivelAtras>) => () => void;
  /** Retrocede un paso donde toque. Siempre hace algo. */
  volver: () => void;
};

const Ctx = createContext<Api | null>(null);

/** Lo arma quien pinta la flecha. `fondo` es lo que pasa cuando ya no hay
 *  pasos que deshacer adentro: el comportamiento de siempre. */
export function useRegistroAtras(fondo: () => void): Api {
  const niveles = useRef<React.RefObject<NivelAtras>[]>([]);
  /* El fondo se lee por referencia y no por dependencia: cambia en cada render
   * —es una función nueva cada vez— y no hay razón para volver a crear `volver`
   * por eso, ni para que los niveles se vuelvan a registrar en cascada. */
  const fondoRef = useRef(fondo);
  fondoRef.current = fondo;

  const registrar = useCallback((nivel: React.RefObject<NivelAtras>) => {
    niveles.current = [...niveles.current, nivel];
    return () => {
      niveles.current = niveles.current.filter((x) => x !== nivel);
    };
  }, []);

  const volver = useCallback(() => {
    /* UNA PREGUNTA ABIERTA ES LA CAPA DE MÁS ARRIBA (Diego, 2026-10-23: «que
     * me regrese inmediatamente al paso anterior»). Con la alarma de salir del
     * estudio o cualquier «¿seguro?» (`ConfirmarAccion`) en pantalla, el atrás
     * no la cerraba: volvía a pedir el nivel de abajo —la alarma se reabría
     * (atrás mudo), el carrito se cerraba debajo de la pregunta—. Atrás con una
     * pregunta abierta es contestar «seguir», lo mismo que Escape. */
    if (typeof document !== "undefined") {
      const cancelar = document.querySelector<HTMLButtonElement>(
        '[role="alertdialog"] [data-atras-cancela]',
      );
      if (cancelar) {
        cancelar.click();
        return;
      }
    }
    const vivos = niveles.current
      .map((r) => r.current)
      .filter((n): n is NivelAtras => n != null)
      .sort((a, b) => b.profundidad - a.profundidad);
    for (const n of vivos) {
      if (n.puede()) {
        n.volver();
        return;
      }
    }
    fondoRef.current();
  }, []);

  /* Estable: si esto fuera un objeto nuevo en cada render, el efecto que
   * registra los niveles se dispararía en cada uno —desregistrando y volviendo
   * a registrar todo el tiempo— y el arreglo terminaría en el orden en que
   * React vacía los efectos, que es de adentro hacia afuera. */
  return useMemo(() => ({ registrar, volver }), [registrar, volver]);
}

export const ProveedorAtras = Ctx.Provider;

/** Una pantalla con pasos por dentro dice aquí cómo retroceder en ellos.
 *
 *  El nivel se guarda en una ref que se refresca en cada render, así que
 *  cuando la flecha lo consulta ve el estado de AHORA y no el del render en
 *  que se registró. Sin esto, "atrás" retrocedería al paso en el que estabas
 *  cuando la pantalla se montó. */
export function useNivelAtras(nivel: NivelAtras): void {
  const api = useContext(Ctx);
  const ref = useRef(nivel);
  ref.current = nivel;
  useEffect(() => api?.registrar(ref), [api]);
}

/* EL ATRÁS DEL NAVEGADOR, REENVIADO A LA FLECHA.
 *
 * Había DOS atrás y no se hablaban. La flecha del encabezado retrocedía un
 * paso con los niveles de arriba; el botón atrás de la tablet usaba el
 * historial real, que solo tenía "/", y SALÍA de la app. Al volver, la página
 * recargaba en la bienvenida ofreciendo el borrador —y el proceso del arte no
 * viaja en el borrador—: «regresó al inicio y perdí la personalización».
 *
 * Una sola fuente de verdad: el ESTADO DEL FLUJO. El historial no guarda
 * pasos; tiene una sola entrada centinela encima de la de "/". Cuando el
 * navegador la saca (popstate), se pide `volver()` —lo mismo que la flecha—
 * y se vuelve a poner. Así el atrás del navegador nunca sale de la app, ni en
 * la bienvenida, donde el fondo no hace nada.
 *
 * La centinela copia el estado del router (su llave y su índice + 1): TanStack
 * calcula con ese índice si el pop fue atrás o adelante, y con la misma ruta
 * no cambia de pantalla. Solo la monta el flujo de "/": /logotipo, /subir y
 * /datos no la conocen. Al salir por el router, el listener se va con el
 * componente; al regresar, la centinela ya está y no se apila otra. */
const CENTINELA = "__unitamAtras";
const INDICE = "__TSR_index";

export function useAtrasDelNavegador(volver: () => void): void {
  const volverRef = useRef(volver);
  volverRef.current = volver;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const h = window.history;
    function ponerCentinela() {
      const estado = (h.state ?? {}) as Record<string, unknown>;
      if (estado[CENTINELA]) return;
      const indice = typeof estado[INDICE] === "number" ? estado[INDICE] : 0;
      try {
        h.pushState({ ...estado, [INDICE]: indice + 1, [CENTINELA]: true }, "");
      } catch {
        /* Un navegador que no deja escribir el historial: queda solo la flecha. */
      }
    }
    function alPop() {
      const estado = (h.state ?? {}) as Record<string, unknown>;
      /* Adelante hacia la centinela no es un paso del flujo. */
      if (estado[CENTINELA]) return;
      volverRef.current();
      ponerCentinela();
    }
    ponerCentinela();
    window.addEventListener("popstate", alPop);
    return () => window.removeEventListener("popstate", alPop);
  }, []);
}
