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
