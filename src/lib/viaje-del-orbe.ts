/* EL VIAJE DEL ORBE · la aritmética del vuelo, sin el DOM que lo dispara.
 *
 * QUÉ RESUELVE. En el umbral (la pantalla en reposo de la tablet) el orbe de
 * RENO flota en el centro; al tocar, el MISMO elemento del DOM viaja hasta el
 * hueco que la bienvenida le tiene reservado. Ese viaje es un FLIP: se mide
 * dónde está (`a`) y dónde tiene que quedar (`b`), y se anima la diferencia.
 * Este módulo es la mitad que se puede razonar: de dos cajas medidas a los
 * fotogramas que `element.animate()` espera recibir.
 *
 * POR QUÉ VIVE FUERA DEL COMPONENTE. Mientras la cuenta estuvo dentro del
 * `useEffect`, la única forma de saber si el orbe aterrizaba centrado era
 * mirarlo en una tablet. El aterrizaje —el fotograma final— es lo único del
 * viaje que NO puede fallar nunca: si la traslación no deja el centro del orbe
 * exactamente sobre el centro del destino, el orbe se posa torcido y la
 * bienvenida arranca con una pieza fuera de su sitio. Eso se comprueba con
 * números, no con el ojo, y para comprobarlo con números tiene que poder
 * correr en Node.
 *
 * MÓDULO PURO. No conoce `DOMRect`, ni `window`, ni React: recibe cuatro
 * números por caja y devuelve cadenas de CSS. Quien lo llama es el que sabe
 * que existe un navegador. Determinista: la misma entrada da siempre la misma
 * salida, sin reloj ni azar.
 */

/** Los cuatro números de un rectángulo medido, en píxeles de viewport. Son
 *  exactamente los campos que un `DOMRect` ya trae, copiados a un objeto
 *  plano a propósito: así este módulo se puede probar sin un navegador y la
 *  prueba no tiene que construir un `DOMRect` falso. */
export type Caja = {
  left: number;
  top: number;
  width: number;
  height: number;
};

/** Un fotograma tal cual lo consume `element.animate()`: nada que traducir
 *  entre este módulo y la Web Animations API. */
export type Fotograma = {
  transform: string;
  offset: number;
};

/* LOS FACTORES DEL ARCO, con nombre y no sueltos en la fórmula.
 *
 * Una recta entre dos puntos es un traslado, no un vuelo: se ve mecánica
 * aunque la curva de tiempo sea suave. El punto intermedio empuja el recorrido
 * a la derecha y un poco hacia arriba —hacia donde está entrando la
 * bienvenida—, así que el orbe parece ADELANTARSE y abrir la siguiente
 * pantalla en vez de ser arrastrado hasta ella.
 *
 * Los dos empujones fijos en píxeles (`ADELANTO_X`, `ALTURA_DEL_ARCO`) son lo
 * que garantiza que el arco exista aunque origen y destino queden casi
 * alineados: un arco proporcional al recorrido se aplanaría justo en los
 * casos donde más se nota que el orbe "se arrastró". */
const MOMENTO_DEL_ARCO = 0.45;
/** Cuánto del camino horizontal lleva recorrido el orbe en el punto alto. Es
 *  menos de la mitad a propósito: el tramo largo se hace al final, ya con el
 *  arco resuelto. */
const AVANCE_X_EN_EL_ARCO = 0.34;
/** El adelanto hacia la derecha, en píxeles, que saca el recorrido de la
 *  recta. */
const ADELANTO_X = 104;

/* Y CUÁNTO DE ESE ADELANTO CABE, cuando la pantalla es chica.
 *
 * `ADELANTO_X` en píxeles fijos se pensó contra un monitor de mostrador. En un
 * teléfono de 390 px de ancho, 104 px de desvío hacia la derecha sacan medio
 * orbe fuera de la pantalla a mitad del vuelo: el arco deja de leerse como un
 * arco y se lee como un error de posicionamiento.
 *
 * El tope se pone contra el RECORRIDO y no contra el ancho de la pantalla,
 * porque este módulo no sabe —ni debe saber— qué tan grande es la pantalla: solo
 * conoce dos cajas. Y funciona igual de bien, porque el recorrido es corto justo
 * cuando la pantalla es chica. Un tercio del camino es el límite a partir del
 * cual el desvío deja de ser un gesto y empieza a ser un rodeo. */
const TOPE_DEL_ADELANTO = 1 / 3;
/** En vertical el punto alto sí va a mitad de camino: el arco lo da la
 *  subida de abajo, no un desfase del avance. */
const AVANCE_Y_EN_EL_ARCO = 0.5;
/** Cuánto sube el orbe por encima de la recta, en píxeles. Negativo porque en
 *  coordenadas de pantalla arriba es menos. */
const ALTURA_DEL_ARCO = -40;
/** La escala se queda atrás respecto de la posición: en el punto alto solo
 *  lleva recorrido el 30 % del cambio de tamaño. El orbe encoge sobre todo al
 *  final, que es cuando se acomoda en su hueco; si encogiera parejo, se vería
 *  alejarse en vez de llegar. */
const AVANCE_ESCALA_EN_EL_ARCO = 0.3;

/** Un número que no se puede dibujar (un `NaN` o un `Infinity` colado desde
 *  una caja sin medir) no se propaga a la cadena de transform: ahí dentro
 *  envenena el fotograma entero y el navegador descarta la animación sin
 *  decir por qué. Se sustituye por el valor neutro —0 para una traslación, 1
 *  para una escala— que equivale a "no te muevas", que es lo correcto cuando
 *  no se sabe a dónde. */
function dibujable(valor: number, neutro: number): number {
  return Number.isFinite(valor) ? valor : neutro;
}

/** El centro de una caja, que es contra lo que se mide el viaje: así el
 *  recorrido no depende de en qué esquina empiece cada una. */
function centroDe(caja: Caja): { x: number; y: number } {
  return { x: caja.left + caja.width / 2, y: caja.top + caja.height / 2 };
}

/** La única forma de escribir un transform en este módulo, para que los tres
 *  fotogramas salgan con la misma forma y una prueba pueda leerlos todos con
 *  la misma regla. */
function transform(x: number, y: number, escala: number): string {
  return `translate3d(${dibujable(x, 0)}px, ${dibujable(y, 0)}px, 0) scale(${dibujable(escala, 1)})`;
}

/** Los tres fotogramas del vuelo del orbe, de la caja donde está (`a`) a la
 *  caja donde tiene que quedar (`b`). Listos para `element.animate()`.
 *
 *  El primero es la identidad —el viaje arranca donde el orbe ya está, sin un
 *  salto de un frame—, el último deja su centro exactamente sobre el centro
 *  del destino y a la escala del destino, y el de en medio es el que hace que
 *  esto sea un vuelo y no un traslado. */
export function viajeDelOrbe(a: Caja, b: Caja): Fotograma[] {
  const origen = centroDe(a);
  const destino = centroDe(b);

  const dx = destino.x - origen.x;
  const dy = destino.y - origen.y;

  /* UNA SOLA ESCALA porque el orbe es cuadrado: medir también el alto daría
   * un segundo número que en la práctica es el mismo, y en cuanto los dos se
   * separaran por un redondeo el orbe llegaría ovalado. Una caja sin ancho no
   * tiene proporción que calcular: se queda a su tamaño en vez de producir un
   * `Infinity` o un `NaN` que el navegador no sabría animar. */
  const k = a.width > 0 && Number.isFinite(a.width) ? b.width / a.width : 1;

  /* El adelanto del arco, recortado al tercio del camino. En un viaje corto
   * —pantalla chica— el desvío encoge con él; en uno largo se queda en los
   * 104 px de siempre y el vuelo se ve igual que en el monitor. */
  const recorrido = Math.hypot(dx, dy);
  const adelanto = Math.min(ADELANTO_X, recorrido * TOPE_DEL_ADELANTO);

  return [
    { transform: transform(0, 0, 1), offset: 0 },
    {
      transform: transform(
        dx * AVANCE_X_EN_EL_ARCO + adelanto,
        dy * AVANCE_Y_EN_EL_ARCO + ALTURA_DEL_ARCO,
        1 + (k - 1) * AVANCE_ESCALA_EN_EL_ARCO,
      ),
      offset: MOMENTO_DEL_ARCO,
    },
    { transform: transform(dx, dy, k), offset: 1 },
  ];
}
