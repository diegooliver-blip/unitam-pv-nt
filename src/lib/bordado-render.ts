/* Textura de puntada · que el cliente vea bordado, no una foto recortada.
 *
 * LO QUE SÍ SE PUEDE SOSTENER CON EL ARTE REAL DEL ERP. No hay un solo
 * formato: hay dos familias, comprobadas sobre muestras reales
 * (`urlArteLogo` en `src/lib/logos-norte-url.ts`). Parte del arte —p.ej.
 * `LN23686A`, 266×124, 29 tonos agrupados— viene de una FOTO del bordado ya
 * hecho, y por eso trae puntada visible, relieve y decenas de tonos aunque
 * el logotipo sea de dos colores planos. Otra parte —p.ej. `LN22114A`,
 * 1070×378, apenas 4 tonos— es arte VECTORIAL plano, recortado al píxel, sin
 * ninguna textura. Lo único que comparten las muestras es el envase: PNG con
 * alfa, fondo transparente, margen 0/0/0/0, resolución alta. La textura de
 * puntada NO es parte de ese contrato: no se puede asumir que "el arte del
 * ERP ya viene bordado".
 *
 * POR ESO EXISTE ESTE MÓDULO. Venga el arte plano o venga ya fotografiado
 * como bordado, el cliente tiene que firmar viendo CÓMO VA A QUEDAR BORDADO
 * —no su archivo recortado tal cual—. El dueño del producto lo dijo así:
 * "cuando termina no la muestra recortado el logo y con estilo de bordado".
 * Este módulo pinta esa textura NOSOTROS, encima del arte ya recortado
 * (venga con puntada real de fábrica o sin ella), para dar esa vista de
 * forma pareja sobre cualquier arte que entre.
 *
 * ES UNA VISTA, NO EL ARTE QUE SE MANDA. El archivo que viaja al ERP para
 * digitalizarse es otro, y lo procesa otra máquina con otro criterio (hilos
 * reales, puntada real, o ya trae su propia foto de bordado). Confundir esta
 * vista con el archivo de producción sería mandar a bordar una textura que
 * aquí nos inventamos nosotros.
 *
 * CÓMO SE LOGRA "SE VE COMO BORDADO" SIN INVENTAR COLOR NI SEGMENTAR REGIONES:
 *
 *  1. DIRECCIÓN. El hilo tiene que correr en una dirección consistente DENTRO
 *     de cada zona de color —no ruido isotrópico—. En vez de detectar zonas
 *     con un flood fill (caro, y esto tiene que correr en un recorrido sobre
 *     lienzos de 2400×1800), la dirección sale de un HASH del propio color del
 *     píxel: el mismo color siempre cae en la misma de ocho direcciones, así
 *     que una zona plana —el caso real, un logo de dos colores— sale con una
 *     sola diagonal consistente de punta a punta, gratis, sin recorrer la
 *     imagen dos veces ni guardar un mapa de regiones.
 *  2. RELIEVE. Sobre esa dirección se monta una onda coseno cuyo periodo es el
 *     ancho de puntada: cada ciclo tiene un lado que se aclara y un lado que
 *     se oscurece, como el cilindro de un hilo real visto de lado. Eso es lo
 *     que lee el ojo como "bordado" y no como "textura de papel".
 *  3. ALFA INTACTO. Donde el arte es transparente no se dibuja nada: se copia
 *     el píxel tal cual, alfa en cero. El fondo transparente del arte del ERP
 *     se queda transparente.
 *  4. COLOR BASE INTACTO. El relieve SUMA una misma cantidad a los tres
 *     canales de color —nunca los reescala ni los reemplaza—, y esa cantidad
 *     nunca pasa de `MARGEN_RELIEVE_MAXIMO`. Si este módulo corriera el tono
 *     de fondo de un logotipo, la detección de hilos de `logo-compilador.ts`
 *     —que empareja color contra el catálogo real— empezaría a proponer hilos
 *     que nadie pidió.
 *  5. DETERMINISTA. Nada de `Math.random()`: la dirección sale de un hash del
 *     color, la onda es una función matemática del píxel. La misma entrada da
 *     siempre la misma salida, porque un arte que se ve distinto cada vez que
 *     se abre es un arte que nadie puede comparar contra lo que firmó.
 *
 * MÓDULO PURO. Sin React, sin DOM, sin canvas, sin `document`: recibe los
 * bytes ya leídos, con la misma forma que `ImageData`, para poder correr en
 * Node —que es donde viven las pruebas— igual que `mascara.ts` y
 * `logo-trazo.ts`.
 *
 * RENDIMIENTO. Un solo recorrido sobre el arreglo, sin crear objetos por
 * píxel: nada de `{x, y}` ni cierres nuevos dentro del bucle. Los senos y
 * cosenos de las ocho direcciones se calculan UNA vez, fuera del bucle, y se
 * reutilizan por índice.
 */

/* ── 1. El contrato ────────────────────────────────────────────────────── */

export type OpcionesDePuntada = {
  /** Ancho de la puntada en píxeles del lienzo: el periodo de la onda de
   *  relieve. Chico se lee como hilo delgado; grande, como hilo grueso. */
  puntada?: number;
  /** Cuánto relieve: 0 = plano (sin textura), 1 = muy marcado. */
  relieve?: number;
};

/** Ancho de puntada por defecto, en píxeles. Calibrado a ojo sobre el arte
 *  real del ERP: bajo este valor el hilo se lee como grano fino, no como
 *  puntada. */
const ANCHO_PUNTADA_DEFECTO = 5;

/** Relieve por defecto: marcado pero sin quemar el color base. */
const RELIEVE_DEFECTO = 0.55;

/** Cuánto puede aclarar u oscurecer el relieve un canal de color, como
 *  máximo, con `relieve = 1`. Es el límite duro de la regla "no cambia los
 *  colores": ~18 % de la escala de 0 a 255, visible como relieve pero lejos
 *  de mover un color a otra familia de hilo. Se exporta porque las pruebas lo
 *  necesitan para comprobar el margen, igual que `mascara.ts` exporta
 *  `TOLERANCIA_FONDO`. */
export const MARGEN_RELIEVE_MAXIMO = 40;

/* ── 2. Ocho direcciones posibles, precalculadas una sola vez ────────────
 *
 * Una dirección de hilo tiene simetría de 180°: correr "a 45°" es lo mismo
 * que correr "a 225°". Por eso basta con cubrir de 0 a ~157.5° en ocho pasos
 * parejos —los ángulos de puntada de satín más comunes— en vez de las 360°
 * completas. */
const NUM_DIRECCIONES = 8;
const COS_DIRECCION: readonly number[] = Array.from({ length: NUM_DIRECCIONES }, (_, k) =>
  Math.cos((k * Math.PI) / NUM_DIRECCIONES),
);
const SIN_DIRECCION: readonly number[] = Array.from({ length: NUM_DIRECCIONES }, (_, k) =>
  Math.sin((k * Math.PI) / NUM_DIRECCIONES),
);

/** A qué dirección le toca correr el hilo, a partir del propio color del
 *  píxel. Es lo que reemplaza a un flood fill de regiones: dos píxeles del
 *  mismo color —toda una zona plana, el caso real de un logo de dos
 *  colores— caen siempre en el mismo cajón y por lo tanto en la misma
 *  dirección, sin tener que descubrir la forma de la zona. Se cuantiza a 16
 *  niveles por canal para que un antialias de un par de unidades no cambie
 *  la dirección a media zona. */
function direccionParaColor(r: number, g: number, b: number): number {
  const cajon = ((r >> 4) * 131 + (g >> 4) * 67 + (b >> 4) * 17) >>> 0;
  return cajon % NUM_DIRECCIONES;
}

function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

/* ── 3. La textura ─────────────────────────────────────────────────────── */

/** Devuelve los píxeles con textura de puntada aplicada, sin tocar la
 *  entrada. Ver la cabecera del archivo: esto es la VISTA para que el
 *  cliente firme, no el arte que se manda a digitalizar. */
export function texturaDePuntada(
  datos: { data: Uint8ClampedArray; width: number; height: number },
  opciones: OpcionesDePuntada = {},
): Uint8ClampedArray {
  const { data, width: ancho, height: alto } = datos;
  const puntada = limitar(opciones.puntada ?? ANCHO_PUNTADA_DEFECTO, 2, 64);
  const relieve = limitar(opciones.relieve ?? RELIEVE_DEFECTO, 0, 1);
  const amplitud = MARGEN_RELIEVE_MAXIMO * relieve;

  const total = ancho * alto;
  const salida = new Uint8ClampedArray(data.length);

  for (let p = 0; p < total; p += 1) {
    const i = p * 4;
    const alfa = data[i + 3] ?? 0;

    // RESPETA EL ALFA: nada que dibujar sobre un píxel transparente. Se
    // copia tal cual —incluido el alfa en cero— y se sigue de largo.
    if (alfa === 0) {
      salida[i] = data[i] ?? 0;
      salida[i + 1] = data[i + 1] ?? 0;
      salida[i + 2] = data[i + 2] ?? 0;
      salida[i + 3] = 0;
      continue;
    }

    const x = p % ancho;
    const y = (p - x) / ancho;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;

    const dir = direccionParaColor(r, g, b);
    const proyeccion = x * COS_DIRECCION[dir]! + y * SIN_DIRECCION[dir]!;

    // Posición dentro del ciclo de la puntada, siempre positiva (el módulo
    // de JS puede dar negativo con proyecciones negativas).
    let posicion = proyeccion % puntada;
    if (posicion < 0) posicion += puntada;

    // La onda coseno es el cilindro del hilo visto de lado: un lado se
    // aclara (+amplitud), el otro se oscurece (−amplitud), y el punto medio
    // del ciclo no altera nada.
    const onda = Math.cos((posicion / puntada) * Math.PI * 2);
    const delta = onda * amplitud;

    // Uint8ClampedArray ya recorta a [0, 255] al asignar: no hace falta
    // clampear el delta a mano.
    salida[i] = r + delta;
    salida[i + 1] = g + delta;
    salida[i + 2] = b + delta;
    salida[i + 3] = alfa;
  }

  return salida;
}
