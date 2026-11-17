/* Separar el logotipo del fondo · el oficio central del producto.
 *
 * `mascaraDeImagen` (en `logo-imagen.ts`) hace esta misma pregunta con un
 * criterio GLOBAL: promedia el color de las cuatro esquinas y marca como
 * fondo todo píxel que se le parezca. Funciona con un PNG limpio sobre
 * blanco y falla de dos maneras con un logo "complicado":
 *
 *  - Un fondo con degradado o sombra no es un solo color: el promedio de
 *    esquinas no representa al resto del fondo, el contorno rodea toda la
 *    imagen y la medida en centímetros sale inflada.
 *  - Un logotipo con blanco adentro —una letra hueca, un círculo blanco—
 *    se perfora: ese blanco se parece al fondo blanco de afuera y el
 *    criterio por color global no distingue "el mismo blanco de siempre" de
 *    "un blanco que quedó atrapado adentro del logotipo".
 *
 * LA IDEA CENTRAL DE ESTE MÓDULO: en vez de preguntar "¿de qué color es el
 * fondo?" (una pregunta global, la que revienta arriba), se pregunta "¿a qué
 * colores se puede LLEGAR CAMINANDO desde el marco de la imagen?" (una
 * pregunta de conexión). Es una inundación (flood fill) que arranca en las
 * cuatro orillas y avanza mientras el vecino se parezca al píxel del que se
 * viene. Un degradado suave se recorre entero, paso a paso, aunque la punta
 * final sea muy distinta del borde de arranque. Y el blanco que quedó
 * atrapado adentro del logotipo NUNCA es alcanzado —no está conectado al
 * marco—, así que no se perfora, esté del color que esté.
 *
 * El color de esquinas de `logo-imagen.ts` no desaparece: se conserva como
 * ÚLTIMO RECURSO, para cuando la inundación misma no distingue nada (un
 * arte que llega pintado hasta las cuatro orillas).
 *
 * MÓDULO PURO. Sin canvas, sin DOM, sin `document`: recibe los bytes ya
 * leídos, con la misma forma que `ImageData`, para poder correr en Node,
 * que es donde viven las pruebas.
 */

/* ── 1. Los tipos del contrato ────────────────────────────────────────────── */

export type Rgb = { r: number; g: number; b: number };

/** true = es logotipo; false = es fondo. Una entrada por píxel, fila por fila. */
export type Mascara = boolean[];

/** Cómo se decidió la máscara, para poder contarlo en la bitácora. */
export type MetodoDeSeparacion = "alfa" | "inundacion-desde-el-borde" | "color-de-esquinas";

export type Separacion = {
  mascara: Mascara;
  metodo: MetodoDeSeparacion;
  /** Qué tan seguro está el sistema, de 0 a 1. Alimenta la confianza global. */
  confianza: number;
  /** Lo que no cuadró y hay que decir en voz alta. Puede venir vacío. */
  dudas: { id: string; que: string }[];
};

type Duda = { id: string; que: string };

/* ── 2. Un solo criterio de "se parece", para los tres métodos ───────────── */

/** Distancia euclidiana en RGB. La misma regla que usa el ERP para
 *  emparejar hilos (`distanciaRgb` en `logo-compilador.ts`): un solo
 *  criterio de "se parece" en todo el producto, no uno distinto por sitio. */
function distancia(a: Rgb, b: Rgb): number {
  return Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2);
}

/** Cuánto se puede alejar un píxel del color del fondo y seguir contándose como
 *  fondo, cuando se compara contra UN color de referencia. Es la tolerancia que
 *  ya usaba `mascaraDeImagen` (`TOLERANCIA_FONDO` en `logo-imagen.ts`): no se
 *  inventa un número nuevo, se reutiliza el que ya está calibrado. La usan el
 *  método de color de esquinas y el criterio de estructura. */
export const TOLERANCIA_FONDO = 42;

/** Y ESTA ES OTRA PREGUNTA, aunque las dos se llamen "tolerancia".
 *
 * Al caminar, lo que se pregunta no es "¿se parecen estos dos colores?" sino
 * "¿esta es la misma superficie que sigue?". Son cosas distintas y usar el
 * mismo 42 para las dos tenía una consecuencia concreta y fea:
 *
 * Un círculo azul sobre fondo verde, reescalado al lienzo de trabajo, sale con
 * el borde suavizado —una rampa de dos o tres píxeles entre el verde y el
 * azul—. Con 42 por paso, la inundación se subía por esa rampa y se comía el
 * logotipo entero: el sistema terminaba diciendo "no se encontró fondo que
 * quitar" sobre una imagen que era, literalmente, un logotipo sobre un fondo.
 *
 * El número que separa los dos casos sale de la física de cada uno: el borde
 * suavizado de una figura salta unas decenas por píxel, porque atraviesa toda
 * la diferencia entre dos colores en dos o tres pasos; un degradado de fondo de
 * verdad cambia de una a cinco unidades por píxel, porque reparte esa misma
 * diferencia a lo largo de cientos. Doce cae holgado entre los dos.
 *
 * Que sea más chica NO hace la inundación más tímida con los degradados —esos
 * los sigue recorriendo enteros, paso a pasito—; lo que hace es que deje de
 * saltar bardas. */
const TOLERANCIA_POR_PASO = 12;

/* ── 3. Alfa: si el arte ya viene recortado, no hay nada que adivinar ────── */

/** Qué fracción de píxeles tiene que traer algo de transparencia para
 *  confiar en el canal alfa. Uno o dos píxeles semitransparentes por
 *  compresión del archivo no cuentan como "ya viene recortado": hace falta
 *  que sea una fracción real del arte. */
const FRACCION_ALFA_SIGNIFICATIVA = 0.02;

function fraccionConAlfa(data: Uint8ClampedArray, total: number): number {
  if (total === 0) return 0;
  let conAlfa = 0;
  for (let p = 0; p < total; p += 1) {
    if ((data[p * 4 + 3] ?? 255) < 250) conAlfa += 1;
  }
  return conAlfa / total;
}

function separacionPorAlfa(data: Uint8ClampedArray, ancho: number, alto: number): Separacion {
  const total = ancho * alto;
  const mascara: Mascara = new Array(total);
  for (let p = 0; p < total; p += 1) mascara[p] = (data[p * 4 + 3] ?? 0) > 128;

  const { confianza, dudas } = evaluarComun(mascara, ancho, alto, 0.95);
  return { mascara, metodo: "alfa", confianza, dudas };
}

/* ── 4. La inundación desde el borde: el método que arregla el caso real ─── */

/** Marca como fondo todo lo que se puede alcanzar CAMINANDO desde el marco
 *  de la imagen, comparando siempre contra el vecino desde el que se llegó
 *  —nunca contra un color semilla global—. Es lo que hace que un degradado
 *  se recorra entero (cada paso es chico) y que una orilla dura del
 *  logotipo detenga la inundación en seco (el salto de color es grande).
 *
 *  Pila explícita con índice, NUNCA recursión ni `Array.shift()`: una
 *  imagen de 350×350 son 122 500 píxeles, y eso desborda la pila de
 *  llamadas o vuelve cuadrático el vaciado de una cola con `shift`. */
/** Cuánto tiene que cambiar el color alrededor de un píxel para decir que ahí
 *  pasa un borde. Se reusa `TOLERANCIA_FONDO`, que es la distancia ya calibrada
 *  a la que dos colores dejan de ser el mismo: no se inventa un número más. */
const HAY_UN_BORDE = TOLERANCIA_FONDO;

/** ¿ESTE PÍXEL ESTÁ SOBRE EL FILO DE UNA FIGURA?
 *
 * Es la guarda que tapa la fuga por la que la inundación se colaba dentro de
 * los logotipos redondos, y la fuga es geométrica, no de calibración.
 *
 * En la fila TANGENTE a un círculo, el filo sube menos de un píxel a lo largo
 * de quince: la mezcla entre el fondo y la figura se reparte sobre esos quince
 * píxeles, así que cada paso horizontal cambia apenas unas siete unidades —por
 * debajo de cualquier tolerancia razonable— y la inundación entraba caminando
 * de lado, por el cuello más delgado de la figura. Una vez dentro, ya no hay
 * filo que la detenga: se comía el logotipo entero. Bajar la tolerancia a menos
 * de siete no es opción: un degradado de fondo de verdad cambia de una a cinco
 * unidades por píxel y quedaría a un pelo de bloquearse también.
 *
 * Lo que distingue los dos casos no es cuánto cambia el color en la dirección
 * en la que uno avanza, sino si ALREDEDOR de ese píxel hay un salto. En la fila
 * tangente el píxel cambia siete a los lados pero tiene ciento dos arriba o
 * abajo: está sobre el filo, aunque uno llegue caminando de lado. En medio de
 * un degradado no hay salto en ninguna dirección.
 *
 * El costo es un halo de un píxel de fondo pegado al logotipo, que agranda el
 * recuadro en dos píxeles de cada lado —menos de una décima de centímetro— y
 * siempre hacia el lado seguro: de más, nunca de menos.
 *
 * ESE COSTO YA NO SE PAGA. La guarda se queda —quitarla vuelve a comerse los
 * logotipos redondos, ver la prueba que lo cubre—, pero el halo que deja se
 * quita después, en `limpiarHaloDeBorde`. Ver esa función para el porqué de
 * separar "avanzar" de "limpiar" en vez de intentar resolver las dos preguntas
 * en un solo criterio. */
function estaEnUnBorde(data: Uint8ClampedArray, ancho: number, alto: number, i: number): boolean {
  const x = i % ancho;
  const y = (i - x) / ancho;
  const r = data[i * 4] ?? 0;
  const g = data[i * 4 + 1] ?? 0;
  const b = data[i * 4 + 2] ?? 0;

  const salta = (j: number): boolean => {
    const dr = (data[j * 4] ?? 0) - r;
    const dg = (data[j * 4 + 1] ?? 0) - g;
    const db = (data[j * 4 + 2] ?? 0) - b;
    return Math.sqrt(dr * dr + dg * dg + db * db) > HAY_UN_BORDE;
  };

  if (x > 0 && salta(i - 1)) return true;
  if (x < ancho - 1 && salta(i + 1)) return true;
  if (y > 0 && salta(i - ancho)) return true;
  if (y < alto - 1 && salta(i + ancho)) return true;
  return false;
}

function inundarDesdeElBorde(
  data: Uint8ClampedArray,
  ancho: number,
  alto: number,
  tolerancia: number,
): Uint8Array {
  const total = ancho * alto;
  const esFondo = new Uint8Array(total);
  const cola = new Int32Array(total);
  let cabeza = 0;
  let tamano = 0;

  /* Un píxel cae aquí cuando SÍ se parece al vecino del que se viene —pasó la
   * comparación de `tolerancia`— pero `estaEnUnBorde` lo detuvo de todos
   * modos. Es la lista de candidatos para `limpiarHaloDeBorde`: nunca incluye
   * un píxel que se rechazó por color, solo los que se rechazaron por estar
   * sobre un filo. Esa distinción es la que evita que la limpieza se coma el
   * logotipo: ver `limpiarHaloDeBorde`. */
  const bloqueadoPorFilo = new Uint8Array(total);

  const encolar = (i: number) => {
    if (esFondo[i]) return;
    esFondo[i] = 1;
    cola[tamano] = i;
    tamano += 1;
  };

  // La semilla es el marco completo: las cuatro orillas, de un jalón.
  for (let x = 0; x < ancho; x += 1) {
    encolar(x);
    encolar((alto - 1) * ancho + x);
  }
  for (let y = 0; y < alto; y += 1) {
    encolar(y * ancho);
    encolar(y * ancho + ancho - 1);
  }

  while (cabeza < tamano) {
    const i = cola[cabeza] ?? 0;
    cabeza += 1;
    const x = i % ancho;
    const y = (i - x) / ancho;
    const r0 = data[i * 4] ?? 0;
    const g0 = data[i * 4 + 1] ?? 0;
    const b0 = data[i * 4 + 2] ?? 0;

    const revisar = (j: number) => {
      if (esFondo[j]) return;
      const dr = (data[j * 4] ?? 0) - r0;
      const dg = (data[j * 4 + 1] ?? 0) - g0;
      const db = (data[j * 4 + 2] ?? 0) - b0;
      // Contra el VECINO del que se viene, no contra un color fijo: así el
      // degradado se recorre entero y una orilla dura detiene el avance.
      if (Math.sqrt(dr * dr + dg * dg + db * db) > tolerancia) return;
      // Y NUNCA SE CRUZA POR ENCIMA DE UN BORDE. Ver `estaEnUnBorde`. Se
      // recuerda por qué se detuvo —color aceptado, filo de por medio— para
      // que la limpieza de después sepa que este SÍ es candidato.
      if (estaEnUnBorde(data, ancho, alto, j)) {
        bloqueadoPorFilo[j] = 1;
        return;
      }
      encolar(j);
    };

    if (x > 0) revisar(i - 1);
    if (x < ancho - 1) revisar(i + 1);
    if (y > 0) revisar(i - ancho);
    if (y < alto - 1) revisar(i + ancho);
  }

  limpiarHaloDeBorde(data, ancho, alto, esFondo, bloqueadoPorFilo);

  return esFondo;
}

/** LA LIMPIEZA DE DESPUÉS: le devuelve al fondo lo que es claramente del fondo.
 *
 * `estaEnUnBorde` avanza por FILAS Y COLUMNAS a la vez —necesita mirar los
 * cuatro vecinos de cada candidato para distinguir "cambia despacio, es
 * degradado" de "cambia de golpe alrededor, es filo"—, así que no puede negar
 * el paso solo en la dirección en la que la inundación viene caminando. El
 * efecto colateral es parejo en las cuatro direcciones: el anillo de un píxel
 * que queda pegado al logotipo, EN TODO SU CONTORNO, con el color del fondo
 * intacto —porque nunca se comparó su color contra el logotipo, se comparó
 * contra el fondo del que sí forma parte—.
 *
 * Por eso esto se resuelve APARTE y AL FINAL, no cambiando `estaEnUnBorde`:
 *
 *  - Cambiar el criterio de avance para que "cruce" en este caso es exactamente
 *    reabrir la fuga tangencial que la guarda existe para tapar (ver el
 *    historial arriba de `estaEnUnBorde`): la inundación volvería a colarse
 *    de lado por el cuello de un círculo.
 *  - Preguntar DESPUÉS "¿de qué color es esto, de verdad?" es una pregunta
 *    distinta a "¿se puede llegar caminando hasta aquí?", y se puede contestar
 *    sin tocar la guarda: se mira si el candidato bloqueado quedó pegado a un
 *    píxel que SÍ es fondo y si su color es, con la tolerancia de siempre
 *    (`TOLERANCIA_FONDO`, la de comparar UN color contra UNA referencia, no la
 *    de encadenar pasos), el mismo. Si lo es, sobraba: se regresa al fondo.
 *
 * NUNCA TOCA UN PÍXEL QUE NO ESTÉ EN `bloqueadoPorFilo`. Esa lista solo tiene
 * píxeles que la inundación SÍ quería tomar —pasaron la comparación de color
 * contra el frente— y que están, por construcción, pegados a la orilla de lo
 * que ya es fondo: nunca es una pieza suelta en medio del logotipo. Por eso la
 * limpieza no puede "comerse" una figura completa aunque se repita en cadena
 * hacia las esquinas: cada paso nuevo sigue exigiendo el mismo pegue a un
 * fondo ya confirmado y el mismo parecido de color, y la cadena se acaba en
 * cuanto el color deja de parecerse —justo donde empieza el logotipo de
 * verdad—. */
function limpiarHaloDeBorde(
  data: Uint8ClampedArray,
  ancho: number,
  alto: number,
  esFondo: Uint8Array,
  bloqueadoPorFilo: Uint8Array,
): void {
  const total = ancho * alto;
  const cola = new Int32Array(total);
  let cabeza = 0;
  let tamano = 0;
  const enCola = new Uint8Array(total);

  const proponer = (i: number) => {
    if (esFondo[i] || !bloqueadoPorFilo[i] || enCola[i]) return;
    enCola[i] = 1;
    cola[tamano] = i;
    tamano += 1;
  };

  for (let i = 0; i < total; i += 1) proponer(i);

  while (cabeza < tamano) {
    const i = cola[cabeza] ?? 0;
    cabeza += 1;
    enCola[i] = 0;
    if (esFondo[i]) continue; // ya lo resolvió un vecino en esta misma pasada.

    const x = i % ancho;
    const y = (i - x) / ancho;
    const r = data[i * 4] ?? 0;
    const g = data[i * 4 + 1] ?? 0;
    const b = data[i * 4 + 2] ?? 0;

    let esFondoTambien = false;
    const comparar = (j: number) => {
      if (esFondoTambien || !esFondo[j]) return;
      const dr = (data[j * 4] ?? 0) - r;
      const dg = (data[j * 4 + 1] ?? 0) - g;
      const db = (data[j * 4 + 2] ?? 0) - b;
      if (Math.sqrt(dr * dr + dg * dg + db * db) <= TOLERANCIA_FONDO) esFondoTambien = true;
    };
    if (x > 0) comparar(i - 1);
    if (x < ancho - 1) comparar(i + 1);
    if (y > 0) comparar(i - ancho);
    if (y < alto - 1) comparar(i + ancho);

    if (!esFondoTambien) continue;

    esFondo[i] = 1;
    // Se acaba de convertir en fondo: sus vecinos bloqueados por filo pueden
    // ahora calificar contra ESTE píxel, aunque antes no tuvieran ninguno
    // confirmado al lado. Así el anillo se resuelve completo en las esquinas.
    if (x > 0) proponer(i - 1);
    if (x < ancho - 1) proponer(i + 1);
    if (y > 0) proponer(i - ancho);
    if (y < alto - 1) proponer(i + ancho);
  }
}

/** Si la inundación de verdad no distingue nada —apenas se movió del marco
 *  hacia adentro por los cuatro lados—, es que el arte llega pintado hasta
 *  la orilla y no hay fondo que separar por conexión. Se mira la fila y la
 *  columna JUNTO al marco (no el marco mismo: el marco siempre arranca
 *  marcado como fondo, sea cual sea su color, porque es la semilla). */
function tocaLasCuatroOrillasPorDentro(esFondo: Uint8Array, ancho: number, alto: number): boolean {
  if (ancho < 3 || alto < 3) return false;
  let arriba = false;
  let abajo = false;
  let izquierda = false;
  let derecha = false;
  for (let x = 0; x < ancho; x += 1) {
    if (!esFondo[ancho + x]) arriba = true;
    if (!esFondo[(alto - 2) * ancho + x]) abajo = true;
  }
  for (let y = 0; y < alto; y += 1) {
    if (!esFondo[y * ancho + 1]) izquierda = true;
    if (!esFondo[y * ancho + (ancho - 2)]) derecha = true;
  }
  return arriba && abajo && izquierda && derecha;
}

function separacionPorInundacion(data: Uint8ClampedArray, ancho: number, alto: number): Separacion {
  const total = ancho * alto;
  const esFondo = inundarDesdeElBorde(data, ancho, alto, TOLERANCIA_POR_PASO);

  let fondoCount = 0;
  for (let i = 0; i < total; i += 1) if (esFondo[i]) fondoCount += 1;
  const fondoProporcion = total > 0 ? fondoCount / total : 0;

  /* La inundación no aportó nada: apenas cubrió el marco y el arte llega
   * pintado hasta las cuatro orillas. Ahí no hay conexión que seguir, y el
   * último recurso —el color de esquinas de siempre— es mejor que nada. */
  if (fondoProporcion < 0.02 && tocaLasCuatroOrillasPorDentro(esFondo, ancho, alto)) {
    return separacionPorEsquinas(data, ancho, alto);
  }

  const mascara: Mascara = new Array(total);
  for (let i = 0; i < total; i += 1) mascara[i] = !esFondo[i];

  const comun = evaluarComun(mascara, ancho, alto, 0.9);
  const confianza = comun.confianza;
  const dudas: Duda[] = [...comun.dudas];

  /* LA INUNDACIÓN SE COMIÓ LA IMAGEN ENTERA. Y hay DOS casos distintos ahí
   * debajo, que se ven idénticos desde la inundación y se resuelven al revés.
   *
   * SE MIDE LO QUE SOBRÓ, NO LO QUE SE COMIÓ. Primero, lo que NO es este caso:
   * una PALABRA en medio de una hoja blanca inunda más del 92 % —el blanco es
   * casi toda la imagen— y sin embargo deja letras. Ahí hay logotipo y hay
   * fondo: es el caso normal del mostrador. Por eso la puerta mira lo que
   * sobró (`SOBRO_NADA`), no la proporción inundada; mirar la proporción
   * confundía los dos y rompía el bueno.
   *
   * Y cuando de verdad no sobró nada, la pregunta que los separa es si la
   * imagen tiene ALGO dibujado:
   *
   *   · ARTE A SANGRE. Tres bandas de color que llenan el encuadre, la foto de
   *     un logotipo que el cliente ya recortó. Inunda entero porque la
   *     inundación arranca sobre el propio arte, no sobre un margen. Devolver
   *     la máscara vacía aquí deja cero píxeles de logotipo, el contorno sale
   *     con menos de tres puntos y la pantalla termina en "No se pudo
   *     preparar" — la peor respuesta posible para un arte que estaba
   *     perfecto y solo venía sin margen. Se toma la imagen completa como el
   *     logotipo y el encaje se encarga de llevarlo al aro.
   *   · LIENZO VACÍO. Un solo tono de punta a punta, un escaneo velado. Ahí no
   *     hay logotipo que tomar, y se dice.
   *
   * Los dos bajan la confianza: en el primero porque puede que el arte sí
   * traía un margen que debía recortarse, en el segundo porque no hay nada.
   * Ninguno pasa en silencio. */
  if (fondoProporcion > 1 - SOBRO_NADA && tieneEstructura(data, ancho, alto)) {
    for (let i = 0; i < total; i += 1) mascara[i] = true;
    return {
      mascara,
      metodo: "inundacion-desde-el-borde",
      confianza: Math.min(confianza, 0.45),
      /* Las dudas del análisis común se DESCARTAN, no se suman: se calcularon
       * sobre la máscara de la inundación, que acabamos de reemplazar, y decían
       * cosas como "casi no se distingue el logotipo" justo sobre una imagen
       * que acabamos de declarar logotipo de orilla a orilla. Dos avisos que se
       * desmienten entre sí, y a la vendedora no le toca arbitrar. */
      dudas: [
        {
          id: "sin-fondo-que-quitar",
          que: "No se encontró fondo que quitar: el arte llega pintado hasta las cuatro orillas, así que se tomó la imagen completa como el logotipo. Si traía un margen que debía recortarse, hay que revisarlo.",
        },
      ],
    };
  }

  if (fondoProporcion > 1 - SOBRO_NADA) {
    return {
      mascara,
      metodo: "inundacion-desde-el-borde",
      confianza: Math.min(confianza, 0.3),
      dudas: [
        {
          id: "fondo-no-se-distingue",
          que: "No se pudo separar el logotipo del fondo: la imagen entera es de un solo tono, sin nada dibujado que se distinga. Conviene revisar el archivo antes de continuar.",
        },
      ],
    };
  }

  return { mascara, metodo: "inundacion-desde-el-borde", confianza, dudas };
}

/** Cuánto puede sobrar y seguir contando como "no sobró nada". Medio por
 *  ciento: por debajo de eso lo que queda son píxeles sueltos del antialiasing
 *  de las orillas, no una figura. */
const SOBRO_NADA = 0.005;

/** Cuánta diferencia de color hace falta para decir que la imagen tiene algo
 *  adentro. Es la misma tolerancia con la que se decide si dos píxeles son el
 *  mismo fondo: con una más fina, el ruido de un JPG contaría como estructura y
 *  un lienzo vacío pasaría por arte. */
const CONTRASTE_MINIMO = TOLERANCIA_FONDO;

/** ¿HAY ALGO DENTRO DE ESTA IMAGEN, O ES UN LIENZO VACÍO?
 *
 * Es la pregunta que separa un arte a sangre —que llena el encuadre y sí es un
 * logotipo— de una hoja velada, que para la inundación se ven igual: las dos se
 * comen enteras.
 *
 * Se contesta con el rango de color: se recorre la imagen guardando el mínimo y
 * el máximo de cada canal, y si el ancho de ese rango pasa la tolerancia, hay
 * dos colores distinguibles y por lo tanto algo dibujado. Un lienzo de un solo
 * tono da rango cero por definición.
 *
 * No se cuentan colores ni se agrupan regiones a propósito: eso costaría otro
 * recorrido y una tabla, y no contestaría mejor ESTA pregunta. Los píxeles
 * transparentes no se miran: su color es basura. */
function tieneEstructura(data: Uint8ClampedArray, ancho: number, alto: number): boolean {
  let minR = 255;
  let maxR = 0;
  let minG = 255;
  let maxG = 0;
  let minB = 255;
  let maxB = 0;

  for (let p = 0; p < ancho * alto; p += 1) {
    const i = p * 4;
    if ((data[i + 3] ?? 255) < 128) continue;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
    if (g < minG) minG = g;
    if (g > maxG) maxG = g;
    if (b < minB) minB = b;
    if (b > maxB) maxB = b;
  }

  return Math.max(maxR - minR, maxG - minG, maxB - minB) > CONTRASTE_MINIMO;
}

/* ── 5. Color de esquinas: el criterio de siempre, como último recurso ───── */

/** El color de las cuatro esquinas, que es la mejor apuesta de cuál es el
 *  fondo cuando ni la transparencia ni la inundación dicen nada. Mismo
 *  criterio que `colorDeEsquinas` en `logo-imagen.ts`. */
function colorDeEsquinas(data: Uint8ClampedArray, ancho: number, alto: number): Rgb {
  const esquinas = [
    0,
    (ancho - 1) * 4,
    (alto - 1) * ancho * 4,
    ((alto - 1) * ancho + ancho - 1) * 4,
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  for (const i of esquinas) {
    r += data[i] ?? 0;
    g += data[i + 1] ?? 0;
    b += data[i + 2] ?? 0;
  }
  return { r: r / 4, g: g / 4, b: b / 4 };
}

function separacionPorEsquinas(data: Uint8ClampedArray, ancho: number, alto: number): Separacion {
  const total = ancho * alto;
  const fondo = colorDeEsquinas(data, ancho, alto);
  const mascara: Mascara = new Array(total);
  for (let p = 0; p < total; p += 1) {
    const i = p * 4;
    const color = { r: data[i] ?? 0, g: data[i + 1] ?? 0, b: data[i + 2] ?? 0 };
    mascara[p] = distancia(color, fondo) > TOLERANCIA_FONDO;
  }

  const comun = evaluarComun(mascara, ancho, alto, 0.55);
  const dudas: Duda[] = [
    ...comun.dudas,
    {
      id: "separado-por-color-de-esquinas",
      que: "No se pudo separar el fondo siguiendo su forma: se usó el color de las esquinas, el método de siempre. Si el fondo tiene sombra o degradado la medida puede salir más grande de lo real; conviene revisarla a simple vista.",
    },
  ];

  return { mascara, metodo: "color-de-esquinas", confianza: comun.confianza, dudas };
}

/* ── 6. Qué tan segura está la máscara, en los tres métodos por igual ────── */

/** Cuenta las piezas sueltas del logotipo (8 vecinos), con pila explícita e
 *  índice —no recursión— por la misma razón que la inundación: una imagen
 *  de trabajo tiene hasta 122 500 píxeles. */
function contarIslas(mascara: Mascara, ancho: number, alto: number): number {
  const total = ancho * alto;
  const visto = new Uint8Array(total);
  const pila = new Int32Array(total);
  let islas = 0;

  for (let inicio = 0; inicio < total; inicio += 1) {
    if (!mascara[inicio] || visto[inicio]) continue;
    islas += 1;
    let tope = 0;
    pila[tope] = inicio;
    tope += 1;
    visto[inicio] = 1;

    while (tope > 0) {
      tope -= 1;
      const i = pila[tope] ?? 0;
      const x = i % ancho;
      const y = (i - x) / ancho;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= ancho || ny >= alto) continue;
          const j = ny * ancho + nx;
          if (!visto[j] && mascara[j]) {
            visto[j] = 1;
            pila[tope] = j;
            tope += 1;
          }
        }
      }
    }
  }

  return islas;
}

/** El logotipo toca las cuatro orillas de la imagen: probablemente viene
 *  cortado, y lo que se mida no es el logotipo completo. */
function tocaLasCuatroOrillas(mascara: Mascara, ancho: number, alto: number): boolean {
  let arriba = false;
  let abajo = false;
  let izquierda = false;
  let derecha = false;
  for (let x = 0; x < ancho; x += 1) {
    if (mascara[x]) arriba = true;
    if (mascara[(alto - 1) * ancho + x]) abajo = true;
  }
  for (let y = 0; y < alto; y += 1) {
    if (mascara[y * ancho]) izquierda = true;
    if (mascara[y * ancho + (ancho - 1)]) derecha = true;
  }
  return arriba && abajo && izquierda && derecha;
}

/** Cuánto merece confiarse una máscara ya hecha, y por qué no más. Es el
 *  mismo criterio para los tres métodos: lo que cambia entre ellos es el
 *  punto de partida (`base`), no la manera de dudar. */
/** Cuánto hay que haberle quitado a la imagen para poder decir que se separó
 *  un fondo. Por debajo de una quinta parte, lo que se quitó fue una franja. */
const SE_QUITO_ALGO = 0.2;

/** A partir de cuánto se considera que lo que quedó marcado abarca la imagen
 *  entera. Cuatro quintas partes: por encima de eso va de una orilla a la otra
 *  y ya no es "una figura en su sitio". */
const CAJA_ABARCA_TODO = 0.8;

/** Qué parte de la imagen abarca el recuadro de lo que quedó marcado, de 0 a 1.
 *  Cero cuando no quedó nada. */
function cajaCubre(mascara: Mascara, ancho: number, alto: number): number {
  let minX = ancho;
  let maxX = -1;
  let minY = alto;
  let maxY = -1;

  for (let y = 0; y < alto; y += 1) {
    for (let x = 0; x < ancho; x += 1) {
      if (!mascara[y * ancho + x]) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < 0) return 0;
  return ((maxX - minX + 1) * (maxY - minY + 1)) / (ancho * alto);
}

function evaluarComun(
  mascara: Mascara,
  ancho: number,
  alto: number,
  base: number,
): { confianza: number; dudas: Duda[] } {
  const total = ancho * alto;
  let logo = 0;
  for (let i = 0; i < total; i += 1) if (mascara[i]) logo += 1;
  const proporcion = total > 0 ? logo / total : 0;

  const dudas: Duda[] = [];
  let confianza = base;

  if (proporcion < 0.01) {
    confianza -= 0.4;
    dudas.push({
      id: "logotipo-casi-invisible",
      que: "Casi no se distingue el logotipo en la imagen: puede venir muy chico o muy parecido al fondo. Conviene revisarlo antes de continuar.",
    });
  }

  /* ¿SE QUITÓ UN FONDO, O NADA MÁS UNA ORILLA?
   *
   * Una separación de verdad quita una REGIÓN: el blanco alrededor de una
   * marca, el cielo detrás de un logotipo. Cuando lo que quedó marcado abarca
   * casi toda la imagen Y lo que se quitó es una franja, no se separó nada: la
   * inundación avanzó unos píxeles desde el marco y se detuvo.
   *
   * Es lo que pasa con una fotografía, y el daño es concreto: el sistema
   * entregaba el lienzo entero como si fuera el logotipo, con la medida del
   * lienzo —"20.1 × 15.7 cm"— y la marcaba como ajuste AUTOMÁTICO. No se
   * equivocaba midiendo: se equivocaba creyendo que había un logotipo.
   *
   * POR QUÉ SE MIRAN LAS DOS COSAS Y NO UNA.
   *
   * Solo "el recuadro abarca casi todo" marcaría una PALABRA con poco margen,
   * que es un caso perfectamente bueno: ahí el recuadro es ancho pero se quitó
   * el 85 % de la imagen, porque entre letra y letra hay hoja. Y solo "se quitó
   * poco" marcaría una marca chiquita en una esquina de un arte grande. Juntas
   * describen una sola situación y no se confunden con nada.
   *
   * Un intento anterior usaba en su lugar qué tan LLENO estaba el recuadro, y
   * dejaba un hueco entre umbrales por el que esta misma foto se coló: llenado
   * 0.91 —demasiado para "está repartido"— con 87 % marcado —poco para "quedó
   * casi todo"—. Un criterio con agujeros es peor que ninguno, porque parece
   * que vigila. */
  if (cajaCubre(mascara, ancho, alto) > CAJA_ABARCA_TODO && 1 - proporcion < SE_QUITO_ALGO) {
    confianza -= 0.35;
    dudas.push({
      id: "no-se-separo-nada",
      que: "Lo único que se le quitó a la imagen fue la orilla: no se encontró un fondo de verdad que separar. Suele pasar con fotografías; conviene recortar el logotipo a mano antes de continuar.",
    });
  }

  if (contarIslas(mascara, ancho, alto) > 20) {
    confianza -= 0.2;
    dudas.push({
      id: "muchas-piezas-sueltas",
      que: "El logotipo salió en muchos pedazos sueltos: puede ser polvo o ruido de la foto, no el logotipo real. Conviene revisar el arte.",
    });
  }

  return { confianza: Math.max(0, Math.min(1, confianza)), dudas };
}

/* ── 7. El botón: separar el logotipo del fondo, de un jalón ─────────────── */

/** Separa el logotipo del fondo.
 *
 * En este orden, y el orden importa:
 *  1. Alfa: si el arte ya trae transparencia de verdad, se usa y se acabó.
 *  2. Inundación desde el borde: el método nuevo. Todo lo que se alcanza
 *     caminando desde el marco es fondo; lo demás es logotipo, esté del
 *     color que esté —así no se perfora un blanco que quedó adentro.
 *  3. Color de esquinas: el criterio de siempre, solo cuando la inundación
 *     no aportó nada. */
export function separarDelFondo(datos: {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}): Separacion {
  const { data, width: ancho, height: alto } = datos;
  const total = ancho * alto;

  if (total === 0) {
    return {
      mascara: [],
      metodo: "color-de-esquinas",
      confianza: 0,
      dudas: [{ id: "imagen-vacia", que: "La imagen no tiene nada que revisar." }],
    };
  }

  if (fraccionConAlfa(data, total) >= FRACCION_ALFA_SIGNIFICATIVA) {
    return separacionPorAlfa(data, ancho, alto);
  }

  return separacionPorInundacion(data, ancho, alto);
}
