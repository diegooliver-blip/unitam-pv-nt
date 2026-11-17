/* Interior lleno: dentro del logotipo no se recorta nada (Diego, 2026-10-26).
 *
 * «La marcación de los puntos sólo son para los bordes; dentro del logo no
 * debe tomar en cuenta nada; sólo debe recortar el logo como va, identificar
 * los bordes del logotipo bien y recortarlo bien; ignora todo lo de adentro
 * del logotipo, eso ya es del logotipo.»
 *
 * LA REGLA. Fondo es SÓLO lo transparente que se alcanza desde la orilla del
 * lienzo caminando por transparente (vecindad 4: una diagonal de tinta ya
 * cierra). Todo transparente que no se alcanza —el hueco de la O, las letras
 * blancas de NIVEA, el anillo blanco de Target, la mitad azul del dominó
 * rodeada de blanco— vuelve a ser tinta, con sus píxeles ORIGINALES.
 *
 * Sustituye la regla vieja de «contraformas abiertas» (`abrirContraformas`):
 * ésta corre al final y lo que aquélla abrió adentro vuelve a cerrarse.
 *
 * Lo que NO cambia: la orilla exterior (el alfa sigue binario y la silueta
 * exterior es la misma), los logotipos abiertos (lo que se conecta con el
 * fondo de afuera sigue siendo fondo) y la caja: la caja de la tinta la
 * marca la silueta exterior, y llenar adentro no la mueve. */

import type { Mascara } from "@/lib/mascara";

export type InteriorLleno = {
  mascara: Mascara;
  /** Píxeles que estaban transparentes encerrados y volvieron a tinta. */
  llenados: number;
  /** Índices llenados, para tomar su color del recorte original. */
  indices: Int32Array;
};

/** Puerta máxima que se considera cerrada, en fracción del lado mayor: un
 *  pasillo de fondo más angosto que 2 × esto (la raya blanca que une las X de
 *  OXXO con la orilla, la rendija entre el oso de Bimbo y su contorno) no
 *  conecta el interior con el fondo de afuera. Lo abierto de verdad (el óvalo
 *  de Chili's, el espacio entre palabras) sigue siendo fondo. Diego, 2026-10-26. */
export const PUERTA_CERRADA = 0.01;

/** Fracción de píxeles con el color del fondo a partir de la cual un cuarto
 *  cerrado sólo por una puerta se decide FONDO entero (ver `esColorDelFondo`). */
export const FRACCION_FONDO_EMPAREDADO = 0.9;

/** Color del fondo de un arte de fondo liso: la media de lo que no es tinta en
 *  el marco del lienzo (2 px). Devuelve el predicado «tiene ese color» (suma de
 *  diferencias por canal < `tol`); lo transparente cuenta como fondo. `null`
 *  si el marco no deja muestra. */
export function predicadoColorDelFondo(
  img: { data: Uint8ClampedArray; width: number; height: number },
  mascara: Mascara,
  tol = 45,
): ((i: number) => boolean) | null {
  const { width: w, height: h, data } = img;
  let r = 0;
  let g = 0;
  let b = 0;
  let k = 0;
  const tomar = (i: number) => {
    if (mascara[i] || data[i * 4 + 3]! < 128) return;
    r += data[i * 4]!;
    g += data[i * 4 + 1]!;
    b += data[i * 4 + 2]!;
    k++;
  };
  for (let d = 0; d < 2; d++) {
    for (let x = 0; x < w; x++) {
      tomar(d * w + x);
      tomar((h - 1 - d) * w + x);
    }
    for (let y = 0; y < h; y++) {
      tomar(y * w + d);
      tomar(y * w + w - 1 - d);
    }
  }
  const transparente = (i: number) => data[i * 4 + 3]! < 128;
  if (k < 20) return transparente;
  const R = r / k;
  const G = g / k;
  const B = b / k;
  return (i) =>
    transparente(i) ||
    Math.abs(data[i * 4]! - R) + Math.abs(data[i * 4 + 1]! - G) + Math.abs(data[i * 4 + 2]! - B) <
      tol;
}

/** ¿La pieza es una FRANJA PASANTE? (2026-11-13, tercera vuelta del Burger
 *  King). La franja de fondo emparedada entre dos masas de tinta (los panes)
 *  se abre al fondo por DOS puertas en extremos opuestos: entra por un lado y
 *  sale por el otro. Una contraforma con rendija (la O con un hueco de
 *  antialias, un anillo con una rendija de 3 px) tiene UNA sola puerta: ésa
 *  no es fondo emparedado y se llena (Diego, 2026-10-26: contraformas quedan).
 *  Puertas = grupos (vecindad 8, con 2 px de holgura) de píxeles de la pieza
 *  que tocan el fondo alcanzado; pasante = hay dos grupos separados por al
 *  menos la mitad del lado mayor de la pieza. */
export const SEPARACION_DE_PUERTAS = 0.5;
export function esFranjaPasante(
  pieza: readonly number[],
  ancho: number,
  afuera: Uint8Array,
  mascara: Mascara,
): boolean {
  const n = afuera.length;
  const borde: number[] = [];
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -1;
  let y1 = -1;
  for (const i of pieza) {
    const x = i % ancho;
    const y = (i - x) / ancho;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    const toca = (j: number) => j >= 0 && j < n && afuera[j] && !mascara[j];
    if (
      (x > 0 && toca(i - 1)) ||
      (x < ancho - 1 && toca(i + 1)) ||
      toca(i - ancho) ||
      toca(i + ancho)
    )
      borde.push(i);
  }
  if (borde.length < 2) return false;
  /* Agrupa los píxeles de puerta (distancia de tablero ≤ 2 = un grupo). */
  const grupo = new Int32Array(borde.length).fill(-1);
  const centros: { x: number; y: number }[] = [];
  for (let s = 0; s < borde.length; s++) {
    if (grupo[s]! >= 0) continue;
    const g = centros.length;
    grupo[s] = g;
    const pila = [s];
    let sx = 0;
    let sy = 0;
    let k = 0;
    while (pila.length) {
      const a = pila.pop()!;
      const ax = borde[a]! % ancho;
      const ay = (borde[a]! - ax) / ancho;
      sx += ax;
      sy += ay;
      k++;
      for (let b = 0; b < borde.length; b++) {
        if (grupo[b]! >= 0) continue;
        const bx = borde[b]! % ancho;
        const by = (borde[b]! - bx) / ancho;
        if (Math.abs(bx - ax) <= 2 && Math.abs(by - ay) <= 2) {
          grupo[b] = g;
          pila.push(b);
        }
      }
    }
    centros.push({ x: sx / k, y: sy / k });
  }
  const lado = Math.max(x1 - x0 + 1, y1 - y0 + 1);
  for (let a = 0; a < centros.length; a++)
    for (let b = a + 1; b < centros.length; b++) {
      const d = Math.max(
        Math.abs(centros[a]!.x - centros[b]!.x),
        Math.abs(centros[a]!.y - centros[b]!.y),
      );
      if (d >= SEPARACION_DE_PUERTAS * lado) return true;
    }
  return false;
}

/** ¿La puerta es ANCHA PARA SU CUARTO? (2026-11-16, escudo con flama y
 *  rociador). La puerta se mide contra el lienzo (`PUERTA_CERRADA`), pero un
 *  cuarto chico con una puerta casi de su tamaño no es un cuarto: es la
 *  muesca de una letra abierta (las dos bocas de la «S» de un rótulo grueso,
 *  ~60 px con puerta de ~15) y llenarla pinta de blanco lo que en el arte es
 *  fondo. Un interior de verdad tiene la puerta chica frente a su tamaño: el
 *  relleno de un escudo que la flama rompe (~400 px, puerta ≤ 18), el oso de
 *  Bimbo, la O con una rendija de antialias. Puerta = píxeles de la pieza que
 *  tocan el fondo alcanzado; lado = lado mayor de la caja de la pieza. */
export const PUERTA_RELATIVA_MAXIMA = 0.15;
export const CUARTO_CHICO = 0.12;
export function puertaAnchaParaElCuarto(
  pieza: readonly number[],
  ancho: number,
  afuera: Uint8Array,
  mascara: Mascara,
): boolean {
  const n = afuera.length;
  let puerta = 0;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -1;
  let y1 = -1;
  const toca = (j: number) => j >= 0 && j < n && afuera[j] === 1 && !mascara[j];
  for (const i of pieza) {
    const x = i % ancho;
    const y = (i - x) / ancho;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (
      (x > 0 && toca(i - 1)) ||
      (x < ancho - 1 && toca(i + 1)) ||
      toca(i - ancho) ||
      toca(i + ancho)
    )
      puerta++;
  }
  const lado = Math.max(x1 - x0 + 1, y1 - y0 + 1);
  /* Sólo un cuarto CHICO frente al lienzo: en uno grande la puerta se
   * sobremide (el fondo alcanzado bordea pasillos largos, como la franja
   * blanca entre los dos contornos del escudo) y el relleno se perdía. */
  const lienzo = Math.max(ancho, n / ancho);
  return lado < CUARTO_CHICO * lienzo && puerta > PUERTA_RELATIVA_MAXIMA * lado;
}

/** Llena todo lo transparente que no se alcanza desde la orilla del lienzo
 *  por un paso más ancho que la puerta (`PUERTA_CERRADA`). Una máscara sin
 *  tinta se devuelve igual (no hay logotipo que encierre nada). */
export function conInteriorLleno(
  mascara: Mascara,
  ancho: number,
  alto: number,
  /** Si se da, sólo se llena el píxel encerrado que pase (p. ej. opaco en el archivo). */
  sePuedeLlenar?: (i: number) => boolean,
  puerta: number = PUERTA_CERRADA,
  /** `false` en una foto con fondo de textura (tela): ahí un pasillo angosto
   *  sí es fondo, y sólo se llena lo encerrado del todo. */
  conPuertas = true,
  /** Sólo con fondo LISO (Diego, 2026-11-13, Burger King): ¿el píxel tiene el
   *  color del fondo del archivo? Un cuarto que sólo cierra una puerta y es
   *  casi todo color de fondo es FONDO emparedado por el logotipo (la franja
   *  blanca entre los panes), y se va ENTERO. Lo encerrado del todo (la
   *  contraforma de la B, la R, la G) no pasa por aquí: se llena siempre. */
  esColorDelFondo?: (i: number) => boolean,
): InteriorLleno {
  const n = ancho * alto;
  const r = Math.max(2, Math.round(puerta * Math.max(ancho, alto)));
  const cola = new Int32Array(n);
  let cab = 0;
  let fin = 0;

  /* 1 · Distancia (tablero, 8 vecinos) de cada píxel a la tinta, topada en r+1. */
  const tope = r + 1;
  const dist = new Uint16Array(n).fill(tope);
  let hayTinta = false;
  for (let i = 0; i < n; i++)
    if (mascara[i]) {
      hayTinta = true;
      dist[i] = 0;
      cola[fin++] = i;
    }
  if (!hayTinta) return { mascara: mascara.slice(), llenados: 0, indices: new Int32Array(0) };
  while (cab < fin) {
    const i = cola[cab++]!;
    const d = dist[i]! + 1;
    if (d >= tope) continue;
    const x = i % ancho;
    const y = (i - x) / ancho;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx;
        const Y = y + dy;
        if (X < 0 || Y < 0 || X >= ancho || Y >= alto) continue;
        const j = Y * ancho + X;
        if (dist[j]! > d) {
          dist[j] = d;
          cola[fin++] = j;
        }
      }
  }

  /* 2 · El fondo «ancho»: transparente a más de r de la tinta, conectado con la
   *     orilla del lienzo por píxeles igual de lejos (vecindad 4). */
  const afuera = new Uint8Array(n);
  cab = 0;
  fin = 0;
  const sembrarAncho = (i: number) => {
    if (!mascara[i] && !afuera[i] && dist[i]! > r) {
      afuera[i] = 1;
      cola[fin++] = i;
    }
  };
  for (let x = 0; x < ancho; x++) {
    sembrarAncho(x);
    sembrarAncho((alto - 1) * ancho + x);
  }
  for (let y = 0; y < alto; y++) {
    sembrarAncho(y * ancho);
    sembrarAncho(y * ancho + ancho - 1);
  }
  while (cab < fin) {
    const i = cola[cab++]!;
    const x = i % ancho;
    if (x > 0) sembrarAncho(i - 1);
    if (x < ancho - 1) sembrarAncho(i + 1);
    if (i >= ancho) sembrarAncho(i - ancho);
    if (i < n - ancho) sembrarAncho(i + ancho);
  }

  /* 3 · Desde ese fondo (y desde la orilla, por si el margen es menor que r) se
   *     avanza r pasos por transparente: alcanza la orilla de la tinta, pero no
   *     cruza un pasillo más largo que la puerta. */
  const paso = new Uint16Array(n);
  cab = 0;
  fin = 0;
  for (let i = 0; i < n; i++) if (afuera[i]) cola[fin++] = i;
  const sembrarOrilla = (i: number) => {
    if (!mascara[i] && !afuera[i]) {
      afuera[i] = 1;
      paso[i] = 1;
      cola[fin++] = i;
    }
  };
  for (let x = 0; x < ancho; x++) {
    sembrarOrilla(x);
    sembrarOrilla((alto - 1) * ancho + x);
  }
  for (let y = 0; y < alto; y++) {
    sembrarOrilla(y * ancho);
    sembrarOrilla(y * ancho + ancho - 1);
  }
  while (cab < fin) {
    const i = cola[cab++]!;
    const p = paso[i]! + 1;
    if (p > r) continue;
    const x = i % ancho;
    const vecinos = [
      x > 0 ? i - 1 : -1,
      x < ancho - 1 ? i + 1 : -1,
      i >= ancho ? i - ancho : -1,
      i < n - ancho ? i + ancho : -1,
    ];
    for (const j of vecinos)
      if (j >= 0 && !mascara[j] && !afuera[j]) {
        afuera[j] = 1;
        paso[j] = p;
        cola[fin++] = j;
      }
  }

  /* 4 · Lo encerrado del todo (sin tocar el fondo ni por una rendija) se llena
   *     siempre. Lo que sólo cierra una puerta se llena si es un CUARTO: si tiene
   *     algún píxel a más de r de la tinta. La rendija entre dos letras (todo
   *     a menos de r de la tinta) sigue siendo fondo. */
  const abierto = new Uint8Array(n);
  cab = 0;
  fin = 0;
  const sembrarAbierto = (i: number) => {
    if (!mascara[i] && !abierto[i]) {
      abierto[i] = 1;
      cola[fin++] = i;
    }
  };
  for (let x = 0; x < ancho; x++) {
    sembrarAbierto(x);
    sembrarAbierto((alto - 1) * ancho + x);
  }
  for (let y = 0; y < alto; y++) {
    sembrarAbierto(y * ancho);
    sembrarAbierto(y * ancho + ancho - 1);
  }
  while (cab < fin) {
    const i = cola[cab++]!;
    const x = i % ancho;
    if (x > 0) sembrarAbierto(i - 1);
    if (x < ancho - 1) sembrarAbierto(i + 1);
    if (i >= ancho) sembrarAbierto(i - ancho);
    if (i < n - ancho) sembrarAbierto(i + ancho);
  }
  const visto = new Uint8Array(n);
  const salida: Mascara = mascara.slice();
  const llenos: number[] = [];
  for (let s0 = 0; s0 < n; s0++) {
    if (mascara[s0] || afuera[s0] || visto[s0]) continue;
    /* Una pieza de lo no alcanzado (vecindad 4). */
    const pieza: number[] = [];
    let esCuarto = false;
    let encerrada = true;
    visto[s0] = 1;
    cab = 0;
    fin = 0;
    cola[fin++] = s0;
    while (cab < fin) {
      const i = cola[cab++]!;
      pieza.push(i);
      if (dist[i]! > r) esCuarto = true;
      if (abierto[i]) encerrada = false;
      const x = i % ancho;
      const vecinos = [
        x > 0 ? i - 1 : -1,
        x < ancho - 1 ? i + 1 : -1,
        i >= ancho ? i - ancho : -1,
        i < n - ancho ? i + ancho : -1,
      ];
      for (const j of vecinos)
        if (j >= 0 && !mascara[j] && !afuera[j] && !visto[j]) {
          visto[j] = 1;
          cola[fin++] = j;
        }
    }
    if (!encerrada && !(conPuertas && esCuarto)) continue;
    if (!encerrada && puertaAnchaParaElCuarto(pieza, ancho, afuera, mascara)) continue;
    if (!encerrada && esColorDelFondo) {
      /* Se mide en el NÚCLEO de la pieza (a ≥ 4 px de la tinta): el halo del
       * JPEG y el antialias pegados a las letras no son del fondo ni del logo. */
      let deFondo = 0;
      let medidos = 0;
      for (const i of pieza)
        if (dist[i]! >= 4) {
          medidos++;
          if (esColorDelFondo(i)) deFondo++;
        }
      if (
        medidos > 0 &&
        deFondo >= FRACCION_FONDO_EMPAREDADO * medidos &&
        esFranjaPasante(pieza, ancho, afuera, mascara)
      )
        continue;
    }
    for (const i of pieza)
      if (!sePuedeLlenar || sePuedeLlenar(i)) {
        salida[i] = true;
        llenos.push(i);
      }
  }
  return { mascara: salida, llenados: llenos.length, indices: Int32Array.from(llenos) };
}

/** ¿El fondo que rodea al logotipo es liso (arte digital, papel) o tiene
 *  textura (la tela de una prenda)? ASPEREZA del marco del recorte (el 4 % de
 *  cada orilla): diferencia media de luz entre píxeles vecinos que no son
 *  tinta. Un degradado o una sombra suave no suben la aspereza; el tejido sí.
 *  Liso ⇒ las puertas angostas cierran; con textura la tela entre dos
 *  renglones no es del logotipo. */
export const ASPEREZA_DE_FONDO_LISO = 3;
export function fondoEsLiso(
  img: { data: Uint8ClampedArray; width: number; height: number },
  mascara: Mascara,
): boolean {
  const { width: w, height: h, data } = img;
  const bx = Math.max(2, Math.round(w * 0.04));
  const by = Math.max(2, Math.round(h * 0.04));
  const luz = (i: number) =>
    0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!;
  const paso = Math.max(1, Math.floor((w * h) / 40000));
  let k = 0;
  let suma = 0;
  for (let i = 0; i < w * h; i += paso) {
    const x = i % w;
    const y = (i - x) / w;
    if (x >= bx && x < w - bx && y >= by && y < h - by) continue;
    if (x < 2 || y < 2 || x + 2 >= w || y + 2 >= h) continue;
    /* Lejos de la tinta (2 px): el antialias de la orilla de un trazo no es
     * textura (el anillo punteado de Converse toca el marco). */
    let cerca = false;
    for (let d = -2; d <= 2 && !cerca; d++) if (mascara[i + d] || mascara[i + d * w]) cerca = true;
    if (cerca) continue;
    const l = luz(i);
    suma += (Math.abs(l - luz(i + 1)) + Math.abs(l - luz(i + w))) / 2;
    k++;
  }
  if (k < 50) return true;
  const aspereza = suma / k;
  return aspereza < ASPEREZA_DE_FONDO_LISO;
}

/** Contraformas de LETRAS: el hueco de una letra es fondo (Diego, 2026-11-16).
 *
 * «Lo de los huecos de la A y R, resuélvelo, aunque yo lo haya dicho, tal vez
 * tú lo entendiste mal o yo me expliqué mal, pero no tiene sentido dejar eso;
 * déjalo de tal manera que recorte todo perfecto y mantenga el logotipo
 * completo y con calidad HD.» SUSTITUYE la parte de contraformas de la regla
 * del 2026-10-26: `conInteriorLleno` volvía tinta (blanca) el hueco de la A,
 * la R, la O, el 8…, y sobre tela oscura se bordaba un parche blanco.
 *
 * Se abre (vuelve a transparente) una pieza que `conInteriorLleno` llenó si:
 *   · su letra —el componente de tinta (vecindad 8, antes de llenar) que más
 *     la rodea— está en un RENGLÓN: ≥ `LETRAS_POR_RENGLON` componentes de
 *     altura parecida, centrados en la misma fila y seguidos (hueco entre cajas
 *     ≤ la altura de la letra), cada uno compacto (ancho ≤ 2.5 × alto);
 *   · la letra toca el fondo de afuera (no está dentro de un disco blanco que
 *     sí es diseño, p. ej. el texto dentro de un sello);
 *   · el hueco es chico frente a su letra (≤ `HUECO_MAXIMO_DE_LETRA` de su caja);
 *   · el hueco es del color del fondo (≥ `FRACCION_FONDO_DEL_HUECO`).
 * 2026-11-17: también es letra un componente ancho de letras que se tocan
 * pegado a un renglón de su misma altura; la basura encerrada del color del
 * fondo (marca de agua) se va con el hueco; y un hueco con boca angosta al
 * exterior (`BOCA_MAXIMA`) se juzga igual que uno tragado.
 * Lo que NO cambia: el blanco interior de un componente grande y único (el
 * relleno de un escudo, el rociador dentro de la flama, un anillo, letras
 * blancas caladas en una placa: la placa es UN componente sin renglón). */
export const LETRAS_POR_RENGLON = 3;
export const HUECO_MAXIMO_DE_LETRA = 0.6;
export const FRACCION_FONDO_DEL_HUECO = 0.8;
/** Tolerancia (suma por canal) para «del color del fondo» al buscar huecos
 *  que la separación se tragó; la misma de `predicadoColorDelFondo`. */
export const TOLERANCIA_COLOR_DEL_FONDO = 45;
/** Fracción del perímetro de un hueco tragado que debe tocar su letra. */
export const RODEO_DE_LA_LETRA = 0.85;
/** Boca angosta (2026-11-17, «e» de pepsi): una pieza del color del fondo que
 *  la separación dejó como tinta y que toca el fondo de afuera por ≤ esta
 *  fracción de su borde se juzga como hueco de letra. Un contorno blanco toca
 *  el fondo por media orilla (~0.5) y no entra. */
export const BOCA_MAXIMA = 0.12;
/** Letras pegadas (2026-11-17, «CO» de logoejemplo): un componente hasta este
 *  múltiplo de su alto de ancho cuenta como letra si se pega a un renglón de
 *  su misma altura. */
export const ANCHO_DE_LETRAS_PEGADAS = 8;
export function conContraformasDeLetrasAbiertas(
  antesDeLlenar: Mascara,
  llenoDelInterior: InteriorLleno,
  img: { data: Uint8ClampedArray; width: number; height: number },
): InteriorLleno & { abiertos: number } {
  const { width: w, height: h, data } = img;
  const n = w * h;
  let antes = antesDeLlenar;
  let interior = llenoDelInterior;
  /* El color del fondo: la media de lo que no es tinta en el marco (2 px). */
  let fr = 0;
  let fg = 0;
  let fb = 0;
  let fk = 0;
  for (let i = 0; i < n; i++) {
    const x = i % w;
    const y = (i - x) / w;
    if (x >= 2 && y >= 2 && x < w - 2 && y < h - 2) continue;
    if (antes[i] || data[i * 4 + 3]! < 128) continue;
    fr += data[i * 4]!;
    fg += data[i * 4 + 1]!;
    fb += data[i * 4 + 2]!;
    fk++;
  }
  if (fk < 20) return { ...interior, abiertos: 0 };
  fr /= fk;
  fg /= fk;
  fb /= fk;
  /* 0 · Huecos que la SEPARACIÓN ya se tragó (2026-11-16, barrido de los 50
   * logotipos de la carpeta de entrenamiento). La inundación desde la orilla
   * marca tinta todo lo que no alcanza, así que el hueco de una «o» delgada o
   * el aire entre dos letras que se tocan (arte chico, JPG) llega como tinta y
   * `conInteriorLleno` nunca lo ve: quedaba una mancha blanca opaca dentro de
   * «your» o entre la A y la N. Una pieza de tinta (vecindad 4) del color del
   * fondo que no toca nada transparente se trata como llenada: se le aplican
   * las mismas pruebas de hueco de letra (y una más: su letra la rodea casi
   * toda), y si no las pasa se queda opaca, igual que antes. */
  const delColorDelFondo = (i: number) =>
    Math.abs(data[i * 4]! - fr) +
      Math.abs(data[i * 4 + 1]! - fg) +
      Math.abs(data[i * 4 + 2]! - fb) <
    TOLERANCIA_COLOR_DEL_FONDO;
  const tragado = new Uint8Array(n);
  {
    const marca = new Uint8Array(n);
    const pila = new Int32Array(n);
    for (let s = 0; s < n; s++) {
      if (!antes[s] || marca[s] || !delColorDelFondo(s)) continue;
      const pieza: number[] = [];
      let tocaTransparente = false;
      let contactoAfuera = 0;
      let contactoTotal = 0;
      let tope = 0;
      marca[s] = 1;
      pila[tope++] = s;
      while (tope) {
        const i = pila[--tope]!;
        pieza.push(i);
        const x = i % w;
        const y = (i - x) / w;
        const vec = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
        for (const j of vec) {
          if (j < 0 || j >= n) {
            tocaTransparente = true;
            contactoAfuera++;
            contactoTotal++;
          } else if (!antes[j]) {
            tocaTransparente = true;
            contactoAfuera++;
            contactoTotal++;
          } else if (!delColorDelFondo(j)) contactoTotal++;
          else if (!marca[j]) {
            marca[j] = 1;
            pila[tope++] = j;
          }
        }
      }
      /* Boca angosta: el ojo de la «e» que sale al exterior por una rendija
       * que la separación cerró a medias está conectado al fondo de afuera;
       * se juzga como hueco de letra (y si no lo es, se queda como estaba). */
      if (!tocaTransparente) for (const i of pieza) tragado[i] = 1;
      else if (contactoAfuera <= BOCA_MAXIMA * contactoTotal) for (const i of pieza) tragado[i] = 2;
    }
  }
  let hayTragados = false;
  for (let i = 0; i < n && !hayTragados; i++) if (tragado[i]) hayTragados = true;
  if (hayTragados) {
    const sinTragados: Mascara = antes.slice();
    const indices: number[] = Array.from(interior.indices);
    for (let i = 0; i < n; i++)
      if (tragado[i]) {
        sinTragados[i] = false;
        indices.push(i);
      }
    antes = sinTragados;
    interior = { ...interior, indices: Int32Array.from(indices), llenados: indices.length };
  }
  if (interior.llenados === 0) return { ...interior, abiertos: 0 };
  /* 1 · Componentes de tinta (vecindad 8) de la máscara antes de llenar. */
  const etiqueta = new Int32Array(n).fill(-1);
  const cajas: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    r: number;
    g: number;
    b: number;
    k: number;
  }[] = [];
  const cola = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (!antes[s] || etiqueta[s]! >= 0) continue;
    const id = cajas.length;
    const c = { x0: w, y0: h, x1: -1, y1: -1, r: 0, g: 0, b: 0, k: 0 };
    let cab = 0;
    let fin = 0;
    etiqueta[s] = id;
    cola[fin++] = s;
    while (cab < fin) {
      const i = cola[cab++]!;
      const x = i % w;
      const y = (i - x) / w;
      c.r += data[i * 4]!;
      c.g += data[i * 4 + 1]!;
      c.b += data[i * 4 + 2]!;
      c.k++;
      if (x < c.x0) c.x0 = x;
      if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y;
      if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx;
          const Y = y + dy;
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const j = Y * w + X;
          if (antes[j] && etiqueta[j]! < 0) {
            etiqueta[j] = id;
            cola[fin++] = j;
          }
        }
    }
    cajas.push(c);
  }
  /* 2 · Renglones: unión de componentes vecinos de altura parecida. */
  const alto = (k: number) => cajas[k]!.y1 - cajas[k]!.y0 + 1;
  const ancho = (k: number) => cajas[k]!.x1 - cajas[k]!.x0 + 1;
  const compacto = (k: number) => alto(k) >= 6 && ancho(k) <= 2.5 * alto(k);
  const padre = cajas.map((_, k) => k);
  const raiz = (k: number): number => (padre[k] === k ? k : (padre[k] = raiz(padre[k]!)));
  const orden = cajas.map((_, k) => k).filter(compacto);
  orden.sort((a, b) => cajas[a]!.x0 - cajas[b]!.x0);
  for (let p = 0; p < orden.length; p++) {
    const a = orden[p]!;
    const A = cajas[a]!;
    const ha = alto(a);
    for (let q = p + 1; q < orden.length; q++) {
      const b = orden[q]!;
      const B = cajas[b]!;
      const hb = alto(b);
      if (B.x0 - A.x1 > 0.6 * Math.min(ha, hb)) continue;
      /* Las letras de un renglón van UNA TRAS OTRA: cajas que se enciman de
       * lado (las dos alas del contorno de un escudo y la flama que va entre
       * ellas) no son renglón. La cursiva se encima poco: ≤ 25 %. */
      if (A.x1 - B.x0 > 0.25 * Math.min(ancho(a), ancho(b))) continue;
      const razon = hb / ha;
      if (razon < 0.65 || razon > 1 / 0.65) continue;
      /* Misma línea de base o misma línea de altura (la «p» baja, la «b»
       * sube, pero comparten una de las dos): la flama entre las alas de un
       * escudo no comparte ninguna. */
      const m = 0.15 * Math.min(ha, hb);
      if (Math.abs(A.y0 - B.y0) > m && Math.abs(A.y1 - B.y1) > m) continue;
      padre[raiz(a)] = raiz(b);
    }
  }
  const tamRenglon = new Map<number, number>();
  for (const k of orden) tamRenglon.set(raiz(k), (tamRenglon.get(raiz(k)) ?? 0) + 1);
  /* Letras pegadas (la C y la O que se tocan): un componente ancho cuenta
   * como letra si va pegado, uno tras otro, a una letra de un renglón y tiene
   * su MISMA altura (línea de base y de altura): un renglón de altura pareja. */
  const pegadas = new Set<number>();
  for (let k = 0; k < cajas.length; k++) {
    if (compacto(k) || alto(k) < 6 || ancho(k) > ANCHO_DE_LETRAS_PEGADAS * alto(k)) continue;
    const K = cajas[k]!;
    const hk = alto(k);
    for (const b of orden) {
      if ((tamRenglon.get(raiz(b)) ?? 0) < LETRAS_POR_RENGLON) continue;
      const B = cajas[b]!;
      const hb = alto(b);
      const hueco = Math.max(B.x0 - K.x1, K.x0 - B.x1);
      if (hueco > 0.6 * Math.min(hk, hb)) continue;
      if (hueco < -0.25 * ancho(b)) continue;
      const m = 0.15 * Math.min(hk, hb);
      if (Math.abs(K.y0 - B.y0) > m || Math.abs(K.y1 - B.y1) > m) continue;
      pegadas.add(k);
      break;
    }
  }
  const esLetra = (k: number) =>
    pegadas.has(k) || (compacto(k) && (tamRenglon.get(raiz(k)) ?? 0) >= LETRAS_POR_RENGLON);

  /* 3 · Lo transparente al final, para saber si la letra toca el fondo de afuera. */
  const lleno = new Uint8Array(n);
  for (const i of interior.indices) lleno[i] = 1;
  const tocaAfuera = new Uint8Array(cajas.length);
  for (let i = 0; i < n; i++) {
    if (antes[i] || lleno[i]) continue;
    const x = i % w;
    const vec = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
    for (const j of vec) if (j >= 0 && j < n && antes[j]) tocaAfuera[etiqueta[j]!] = 1;
  }

  /* 4 · Piezas llenadas (vecindad 4) y su letra. */
  const salida: Mascara = interior.mascara.slice();
  const visto = new Uint8Array(n);
  let abiertos = 0;
  for (const s of interior.indices) {
    if (visto[s]) continue;
    const pieza: number[] = [];
    const votos = new Map<number, number>();
    let cab = 0;
    let fin = 0;
    visto[s] = 1;
    cola[fin++] = s;
    while (cab < fin) {
      const i = cola[cab++]!;
      pieza.push(i);
      const x = i % w;
      const vec = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
      for (const j of vec) {
        if (j < 0 || j >= n) continue;
        if (antes[j]) votos.set(etiqueta[j]!, (votos.get(etiqueta[j]!) ?? 0) + 1);
        else if (lleno[j] && !visto[j]) {
          visto[j] = 1;
          cola[fin++] = j;
        }
      }
    }
    let letra = -1;
    let mejor = 0;
    for (const [k, v] of votos)
      if (v > mejor) {
        mejor = v;
        letra = k;
      }
    if (letra < 0 || !esLetra(letra) || !tocaAfuera[letra]) continue;
    const L = cajas[letra]!;
    const lr = L.r / L.k;
    const lg = L.g / L.k;
    const lb = L.b / L.k;
    /* Basura dentro del hueco (la marca de agua que cruza la «A» de NAME):
     * componentes que no son la letra, no tocan el fondo de afuera, caben en
     * la caja de la letra, no son más grandes que un hueco y son más del
     * color del fondo que de la letra. No votan contra el rodeo y se van con
     * el hueco. Un punto del color de la letra sí es diseño y se queda. */
    const basura = new Set<number>();
    for (const k of votos.keys()) {
      if (k === letra || tocaAfuera[k]) continue;
      const K = cajas[k]!;
      if (K.x0 < L.x0 || K.x1 > L.x1 || K.y0 < L.y0 || K.y1 > L.y1) continue;
      if (K.k > HUECO_MAXIMO_DE_LETRA * alto(letra) * ancho(letra)) continue;
      const kr = K.r / K.k;
      const kg = K.g / K.k;
      const kb = K.b / K.k;
      const aFondo = Math.abs(kr - fr) + Math.abs(kg - fg) + Math.abs(kb - fb);
      const aLetra = Math.abs(kr - lr) + Math.abs(kg - lg) + Math.abs(kb - lb);
      if (aFondo < aLetra) basura.add(k);
    }
    /* Un hueco tragado por la separación se abre sólo si su letra lo rodea
     * casi toda: la ola blanca entre el rojo y el azul de un globo, o el
     * blanco entre dos piezas de un escudo, no es el hueco de UNA letra. */
    /* Con boca angosta, además, cabe en la caja de su letra: el contorno
     * blanco de unas letras sobre el cocodrilo de Lacoste rodea varias y sale
     * de la caja de cualquiera; el ojo de la «e» no. */
    let conBoca = false;
    for (const i of pieza) if (tragado[i] === 2) conBoca = true;
    if (conBoca)
      for (const i of pieza) {
        const x = i % w;
        const y = (i - x) / w;
        if (x < L.x0 || x > L.x1 || y < L.y0 || y > L.y1) {
          conBoca = false;
          break;
        }
      }
    if (conBoca === false && pieza.some((i) => tragado[i] === 2)) continue;
    if (tragado[pieza[0]!]) {
      let total = 0;
      for (const [k, v] of votos) if (!basura.has(k)) total += v;
      if (mejor < RODEO_DE_LA_LETRA * total) continue;
    }
    if (pieza.length > HUECO_MAXIMO_DE_LETRA * alto(letra) * ancho(letra)) continue;
    /* Del color del fondo: cada píxel más cerca del fondo que de su letra
     * (el antialias de un hueco angosto, a medio camino, cuenta del lado
     * que le toca), y casi el fondo en el núcleo. */
    if (Math.abs(lr - fr) + Math.abs(lg - fg) + Math.abs(lb - fb) < 90) continue;
    let deFondo = 0;
    for (const i of pieza) {
      const r = data[i * 4]!;
      const g = data[i * 4 + 1]!;
      const b = data[i * 4 + 2]!;
      const aFondo = Math.abs(r - fr) + Math.abs(g - fg) + Math.abs(b - fb);
      const aLetra = Math.abs(r - lr) + Math.abs(g - lg) + Math.abs(b - lb);
      if (aFondo < aLetra) deFondo++;
    }
    if (deFondo < FRACCION_FONDO_DEL_HUECO * pieza.length) continue;
    for (const i of pieza) salida[i] = false;
    abiertos += pieza.length;
    for (const k of basura) {
      const K = cajas[k]!;
      for (let y = K.y0; y <= K.y1; y++)
        for (let x = K.x0; x <= K.x1; x++) {
          const i = y * w + x;
          if (etiqueta[i] === k && salida[i]) {
            salida[i] = false;
            abiertos++;
          }
        }
    }
  }
  if (!abiertos) return { ...interior, abiertos: 0 };
  const indices = Int32Array.from(Array.from(interior.indices).filter((i) => salida[i]));
  return { mascara: salida, llenados: indices.length, indices, abiertos };
}
