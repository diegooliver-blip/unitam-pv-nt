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
