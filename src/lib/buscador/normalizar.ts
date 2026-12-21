/* EL NORMALIZADOR ÚNICO de la plataforma (buscador universal, 2026-12-21).
 * Toda comparación de texto que escribe el mostrador pasa por aquí. */

/** Texto listo para comparar: minúsculas y sin acentos. «bambu» encuentra
 *  «BAMBÚ» y «puno» encuentra «PUÑO» (en mostrador se teclea sin acento). */
export function paraComparar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** Lo mismo, carácter por carácter, guardando de qué posición del ORIGINAL
 *  salió cada letra: así un hallazgo en el texto normalizado se puede pintar
 *  sobre el texto con acentos. `mapa[i]` = posición original de la letra `i`;
 *  `mapa[plano.length]` = largo del original. */
export function paraCompararConMapa(s: string): { plano: string; mapa: number[] } {
  let plano = "";
  const mapa: number[] = [];
  let i = 0;
  for (const c of s) {
    const n = paraComparar(c);
    for (let k = 0; k < n.length; k++) mapa.push(i);
    plano += n;
    i += c.length;
  }
  mapa.push(s.length);
  return { plano, mapa };
}
