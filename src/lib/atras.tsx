import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";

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
  /** Retrocede un paso donde toque. Recibe el evento del toque, si lo hay,
   *  para el candado del doble toque. */
  volver: (toque?: unknown) => void;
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

  const volver = useCallback((toque?: unknown) => {
    /* CANDADO (v44 · P4, H7 medido: un doble toque retrocedía DOS nodos). */
    if (esToqueRepetido(toque)) return;
    /* Un atrás que se queda en el mismo nodo (cancelar una pregunta, un
     * sub-paso sin número propio) no deja la marca puesta para el avance de
     * después: se olvida sola. */
    retrocediendo = true;
    const vez = ++vecesAtras;
    window.setTimeout(() => {
      if (vez === vecesAtras) retrocediendo = false;
    }, 1000);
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
        /* La centinela lleva el nodo vivo y la pila: una recarga la rehidrata. */
        h.pushState(
          {
            ...estado,
            [INDICE]: indice + 1,
            [CENTINELA]: true,
            [NODO]: pila.at(-1)?.id ?? null,
            [PILA]: pila,
          },
          "",
        );
      } catch {
        /* Un navegador que no deja escribir el historial: queda solo la flecha. */
      }
    }
    rehidratarPila();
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

/* ── LA PILA EXPLÍCITA DE NODOS (v44 · P4, Diego 2026-11-30) ─────────────────
 *
 * «Que me regrese al paso inmediato de atrás.» Los niveles de arriba saben
 * CÓMO retroceder dentro de cada pantalla; la pila dice DÓNDE se ha estado.
 * Un nodo es lo que la persona ve: el paso marcado (`useMarcarPaso`) más su
 * sub-nodo (`useSubNodo`: el turno del alta, la página del catálogo, la hoja
 * de la prenda) o la capa del carrito. Avanzar empuja un nodo; atrás saca
 * exactamente uno. Un salto hacia un nodo ya visitado (el hilo del pedido,
 * una alarma que regresa) recorta la pila hasta él: el siguiente atrás no
 * reabre lo que quedó adelante.
 *
 * Vive en la sesión: en `sessionStorage` y en el `history.state` de la
 * centinela, así que una recarga a media captura la rehidrata. El historial
 * sigue teniendo UNA centinela, no una entrada por nodo: el «adelante» del
 * navegador no puede rehacer un paso (reabriría estados que ya no existen) y
 * el gesto de Safari en iPad haría deslizar instantáneas viejas de la misma
 * URL. Cada pop del navegador pasa por `volver()` —el mismo de la flecha y del
 * «Atrás» de la pantalla— y la centinela se repone. */

export type NodoNav = { id: string; etiqueta: string };

/** CANDADO DEL DOBLE TOQUE. El segundo toque de un doble toque es el mismo
 *  gesto, no otro paso: el navegador lo cuenta en `detail` (2, 3…). Un reloj
 *  no servía: el paso se pinta en milisegundos y el segundo toque ya llegaba
 *  con el nodo nuevo (medido: catálogo → factura → correo); y un reloj largo
 *  se comía dos toques deliberados seguidos. Un paso por toque, sin saltos. */
export function esToqueRepetido(toque: unknown): boolean {
  const d = (toque as { detail?: unknown } | null | undefined)?.detail;
  return typeof d === "number" && d > 1;
}

const NODO = "__unitamNodo";
const PILA = "__unitamPila";
const LLAVE_PILA = "unitam:pila-atras";
/** Un toque más rápido que esto tras otro atrás no retrocede otra vez. */
const TOPE = 60;

let pila: NodoNav[] = [];
let rehidratada = false;
let retrocediendo = false;
let vecesAtras = 0;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

const esCapa = (n: NodoNav | undefined) => !!n && /·(carrito|hoja)$/.test(n.id);

function esNodo(x: unknown): x is NodoNav {
  const n = x as NodoNav | null;
  return !!n && typeof n.id === "string" && typeof n.etiqueta === "string";
}

function rehidratarPila(): void {
  if (rehidratada || typeof window === "undefined") return;
  rehidratada = true;
  try {
    const delHistorial = (window.history.state as Record<string, unknown> | null)?.[PILA];
    const crudo: unknown = Array.isArray(delHistorial)
      ? delHistorial
      : JSON.parse(window.sessionStorage.getItem(LLAVE_PILA) ?? "[]");
    if (Array.isArray(crudo)) pila = crudo.filter(esNodo).slice(-TOPE);
  } catch {
    pila = [];
  }
}

function guardarPila(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(LLAVE_PILA, JSON.stringify(pila));
  } catch {
    /* sin storage: la pila vive lo que viva la página */
  }
  try {
    const h = window.history;
    const estado = (h.state ?? {}) as Record<string, unknown>;
    /* Sólo se reescribe la centinela (replace, nunca push): fuera del flujo de
     * "/" no hay centinela y el historial no se toca. */
    if (estado[CENTINELA])
      h.replaceState({ ...estado, [NODO]: pila.at(-1)?.id ?? null, [PILA]: pila }, "");
  } catch {
    /* historial de solo lectura */
  }
  avisar();
}

/** La ruta la llama cada vez que cambia lo que se ve. */
export function fijarNodo(n: NodoNav): void {
  rehidratarPila();
  const tope = pila.at(-1);
  if (tope?.id === n.id) {
    if (tope.etiqueta !== n.etiqueta) {
      pila = [...pila.slice(0, -1), n];
      guardarPila();
    }
    return;
  }
  const ya = pila.findIndex((x) => x.id === n.id);
  /* Regresar (o saltar) a un nodo ya visitado recorta la pila hasta él.
   * Atrás hacia un nodo que no se pisó al avanzar (del cierre se entra al
   * estudio por 4.3; su 4.2 no estaba en la pila): sale el tope y entra él.
   * Una capa (carrito, hoja de la prenda) que se cerró al avanzar tampoco se
   * queda: atrás no reabre un carrito que ya se dejó atrás. */
  if (ya >= 0) pila = pila.slice(0, ya + 1);
  else if (retrocediendo || esCapa(tope)) pila = [...pila.slice(0, -1), n];
  else pila = [...pila, n].slice(-TOPE);
  retrocediendo = false;
  guardarPila();
}

/** Pedido nuevo (bienvenida limpia o «Siguiente cliente»): la pila se vacía. */
export function vaciarPila(): void {
  rehidratada = true;
  pila = [];
  retrocediendo = false;
  guardarPila();
}

function suscribir(f: () => void) {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}
const leerPila = () => pila;
const SIN_PILA: NodoNav[] = [];

/** La pila viva (para quien pinte «Atrás · destino» o la depure). */
export function usePilaAtras(): NodoNav[] {
  return useSyncExternalStore(suscribir, leerPila, () => SIN_PILA);
}

/** A dónde lleva el atrás: el nodo de abajo del tope. Sin él (primer nodo)
 *  no se muestra «Atrás». */
export function useDestinoAtras(): { visible: boolean; etiqueta: string | null } {
  const p = usePilaAtras();
  const previo = p.length > 1 ? p[p.length - 2] : undefined;
  return { visible: previo !== undefined, etiqueta: previo?.etiqueta ?? null };
}

/* EL SUB-NODO de una pantalla con pasos que comparten número (los turnos del
 * alta son todos «2», las páginas del catálogo son todas «3»). Lo lee la ruta
 * para armar el id del nodo; el último que se monta gana, como la marca. */
let subNodo: { id: number; sub: string } | null = null;
let siguienteSub = 0;
const leerSubNodo = () => subNodo?.sub ?? "";
export function useSubNodo(sub: string | null): void {
  useEffect(() => {
    if (!sub) return;
    const id = ++siguienteSub;
    subNodo = { id, sub };
    avisar();
    return () => {
      if (subNodo?.id !== id) return;
      subNodo = null;
      avisar();
    };
  }, [sub]);
}
export function useSubNodoVivo(): string {
  return useSyncExternalStore(suscribir, leerSubNodo, () => "");
}

/* NAVEGAR A UN PASO DESDE FUERA (la herramienta `navegar` de RENO). No mueve
 * la pantalla por su cuenta: lo pide a la ruta, que usa los mismos caminos del
 * hilo, y el nodo nuevo entra a la pila como cualquier avance. */
export const NAVEGAR_A = "unitam:navegar-a";
export type PasoNavegable = "bienvenida" | "cliente" | "prendas" | "bordado" | "cerrar";
export function pedirNavegacion(paso: PasoNavegable): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<PasoNavegable>(NAVEGAR_A, { detail: paso }));
}
