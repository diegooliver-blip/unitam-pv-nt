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

/** Llena todo lo transparente que no toca la orilla del lienzo. Una máscara
 *  sin tinta se devuelve igual (no hay logotipo que encierre nada). */
export function conInteriorLleno(
  mascara: Mascara,
  ancho: number,
  alto: number,
  /** Si se da, sólo se llena el píxel encerrado que pase (p. ej. opaco en el archivo). */
  sePuedeLlenar?: (i: number) => boolean,
): InteriorLleno {
  const n = ancho * alto;
  const afuera = new Uint8Array(n);
  const cola = new Int32Array(n);
  let cab = 0;
  let fin = 0;
  const sembrar = (i: number) => {
    if (!mascara[i] && !afuera[i]) {
      afuera[i] = 1;
      cola[fin++] = i;
    }
  };
  for (let x = 0; x < ancho; x++) {
    sembrar(x);
    sembrar((alto - 1) * ancho + x);
  }
  for (let y = 0; y < alto; y++) {
    sembrar(y * ancho);
    sembrar(y * ancho + ancho - 1);
  }
  while (cab < fin) {
    const i = cola[cab++]!;
    const x = i % ancho;
    if (x > 0) sembrar(i - 1);
    if (x < ancho - 1) sembrar(i + 1);
    if (i >= ancho) sembrar(i - ancho);
    if (i < n - ancho) sembrar(i + ancho);
  }
  const salida: Mascara = mascara.slice();
  const llenos: number[] = [];
  let hayTinta = false;
  for (let i = 0; i < n; i++) if (mascara[i]) hayTinta = true;
  if (hayTinta)
    for (let i = 0; i < n; i++)
      if (!mascara[i] && !afuera[i] && (!sePuedeLlenar || sePuedeLlenar(i))) {
        salida[i] = true;
        llenos.push(i);
      }
  return { mascara: salida, llenados: llenos.length, indices: Int32Array.from(llenos) };
}
