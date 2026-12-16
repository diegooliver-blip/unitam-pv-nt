/* EL CARRUSEL DEL CATÁLOGO · la lógica pura (Diego, 2026-12-16: «una prenda
 * única al centro y si arrastro hacia la izquierda se va cambiando la
 * siguiente y la siguiente, y regresando a la derecha, rotativo»).
 *
 * La posición es un número CONTINUO y sin tope, en unidades de prenda: 0 es la
 * primera, 1 la segunda, -1 la última (da la vuelta). La pantalla
 * (`CarruselDePrendas.tsx`) sólo pinta lo que sale de aquí.
 * Reglas: `evals/datos/reglas-carrusel.ts`. */

export type VistaDelCatalogo = "carrusel" | "cuadricula";
export const LLAVE_DE_LA_VISTA = "unitam:catalogo-vista";
export const VISTA_POR_OMISION: VistaDelCatalogo = "carrusel";

/** Lo guardado en el navegador → la vista. Lo que no se entiende es la de omisión. */
export function vistaGuardada(valor: string | null | undefined): VistaDelCatalogo {
  return valor === "cuadricula" || valor === "carrusel" ? valor : VISTA_POR_OMISION;
}

/** El índice real (0…n-1) de una posición sin tope: -1 es la última. */
export function indiceCircular(posicion: number, n: number): number {
  if (!(n > 0)) return 0;
  const i = Math.round(posicion) % n;
  /* `+ 0`: -608 % 608 es -0, y un índice es 0. */
  return i < 0 ? i + n : i + 0;
}

/** La posición sin tope más cercana a `desde` que cae en el índice `hasta`:
 *  de la última a la primera es UN paso adelante, no n-1 atrás. */
export function caminoCorto(desde: number, hasta: number, n: number): number {
  if (!(n > 0)) return 0;
  const aqui = Math.round(desde);
  let salto = (indiceCircular(hasta, n) - indiceCircular(aqui, n)) % n;
  if (salto > n / 2) salto -= n;
  if (salto < -n / 2) salto += n;
  return aqui + salto;
}

/** Cuánto sigue la prenda después de soltarla, en ms de su velocidad. */
export const INERCIA_MS = 300;
/** Tope de prendas que salta un solo arrastre, por rápido que sea. */
export const SALTO_MAXIMO = 8;
/** Velocidad mínima (prendas/ms) para que un toque corto y rápido cambie de prenda. */
export const VELOCIDAD_DE_GESTO = 0.0007;

/** DÓNDE SE ASIENTA al soltar: la prenda más cercana a donde la inercia la
 *  llevaría. Un gesto corto pero decidido avanza una; uno rápido salta varias
 *  (con tope); uno lento regresa a la más cercana. Con una sola prenda no hay
 *  a dónde ir. `velocidad` en prendas/ms, positiva hacia la siguiente. */
export function destinoConInercia(
  posicion: number,
  velocidad: number,
  origen: number,
  n: number,
): number {
  const salida = Math.round(origen);
  if (n <= 1) return salida;
  const empuje = Math.max(-SALTO_MAXIMO, Math.min(SALTO_MAXIMO, velocidad * INERCIA_MS));
  let destino = Math.round(posicion + empuje);
  /* El gesto corto: sólo si no viene de regreso (arrastrar atrás y soltar
   * hacia adelante vuelve a la de salida, no brinca a la siguiente). */
  const deRegreso = Math.sign(posicion - salida) === -Math.sign(velocidad);
  if (destino === salida && Math.abs(velocidad) >= VELOCIDAD_DE_GESTO && !deRegreso) {
    destino = salida + Math.sign(velocidad);
  }
  /* El gesto manda: soltar con velocidad clara hacia un lado nunca asienta
   * del lado contrario de donde se soltó. */
  if (velocidad >= VELOCIDAD_DE_GESTO && destino < posicion) destino = Math.ceil(posicion);
  if (velocidad <= -VELOCIDAD_DE_GESTO && destino > posicion) destino = Math.floor(posicion);
  const tope = salida + SALTO_MAXIMO;
  const piso = salida - SALTO_MAXIMO;
  return Math.max(piso, Math.min(tope, destino));
}

/* EL RESORTE: amortiguado al punto crítico (llega sin rebotar ni pasarse de
 * forma visible). Rigidez en 1/s², amortiguación en 1/s. */
export const RIGIDEZ = 190;
export const AMORTIGUACION = 2 * Math.sqrt(RIGIDEZ);
const SUBPASO_MS = 4;

export type EstadoDelResorte = { x: number; v: number; reposo: boolean };

/** Un cuadro del resorte hacia `objetivo`. `v` en prendas/s. Se integra en
 *  subpasos cortos para que un cuadro largo (pestaña dormida) no lo dispare. */
export function pasoDeResorte(
  x: number,
  v: number,
  objetivo: number,
  dtMs: number,
): EstadoDelResorte {
  let quedan = Math.max(0, Math.min(dtMs, 64));
  while (quedan > 0) {
    const h = Math.min(SUBPASO_MS, quedan) / 1000;
    v += (-RIGIDEZ * (x - objetivo) - AMORTIGUACION * v) * h;
    x += v * h;
    quedan -= SUBPASO_MS;
  }
  if (Math.abs(x - objetivo) < 0.0015 && Math.abs(v) < 0.02) {
    return { x: objetivo, v: 0, reposo: true };
  }
  return { x, v, reposo: false };
}

/** Las prendas montadas a cada lado del centro. */
export const RADIO = 3;

/** Los lugares montados alrededor del centro, sin repetir prenda: con 608 son
 *  7; con 2 son 2; con 1, sólo el centro. */
export function ventana(n: number, radio = RADIO): number[] {
  if (n <= 0) return [];
  const atras = Math.min(radio, Math.floor((n - 1) / 2));
  const adelante = Math.min(radio, Math.ceil((n - 1) / 2));
  const lugares: number[] = [];
  for (let k = -atras; k <= adelante; k++) lugares.push(k);
  return lugares;
}

const ESCALAS = [1, 0.64, 0.48, 0.38];
const OPACIDADES = [1, 0.62, 0.28, 0];

function entre(tabla: readonly number[], d: number): number {
  const a = Math.min(tabla.length - 1, Math.floor(d));
  const b = Math.min(tabla.length - 1, a + 1);
  return tabla[a]! + (tabla[b]! - tabla[a]!) * Math.min(1, d - a);
}

export type Lugar = {
  /** Desplazamiento horizontal desde el centro, en px. */
  x: number;
  escala: number;
  opacidad: number;
  /** 1 en el centro, 0 desde la primera vecina: la sombra del protagonista. */
  foco: number;
  capa: number;
};

/** DÓNDE SE PINTA una prenda a `d` lugares del centro (con decimales mientras
 *  se arrastra). `paso` es lo que separa el centro de su vecina, y es también
 *  lo que hay que arrastrar para cambiar de prenda: el centro sigue al dedo
 *  1:1. Las de más allá se van juntando y apagando (profundidad). */
export function lugarDelSlot(d: number, paso: number, pasoLejano: number): Lugar {
  const lejos = Math.abs(d);
  const x = Math.sign(d) * (Math.min(lejos, 1) * paso + Math.max(lejos - 1, 0) * pasoLejano);
  return {
    x,
    escala: entre(ESCALAS, lejos),
    opacidad: entre(OPACIDADES, lejos),
    foco: Math.max(0, 1 - lejos),
    capa: 10 - Math.min(9, Math.round(lejos)),
  };
}

/** Las medidas del escenario: el ancho de la prenda del centro (la foto es
 *  3:4 y manda el alto) y los dos pasos. */
export function medidasDelEscenario(ancho: number, alto: number) {
  const centro = Math.max(120, Math.min(alto * 0.8, ancho * 0.44));
  return { centro, paso: centro * 0.88, pasoLejano: centro * 0.6 };
}
