import {
  distanciaRgb,
  hiloMasCercano,
  leerRgb,
  HILOS_SUGERIDOS_MAX,
  type Hilo,
  type Rgb,
} from "@/lib/logo-compilador";
import type { ColorCuantizado } from "@/lib/colorthief";
import { CATALOGO_PARA_BUSCAR, cveColorDelErp } from "@/lib/catalogo-hilos";

/* El mapa de hilos por área.
 *
 * LA REGLA QUE ORDENA ESTE ARCHIVO: un bordado no tiene un color. Tiene un mapa
 * de áreas, y cada área lleva una clave de hilo del catálogo de UNITAM.
 *
 * QUÉ ES NUEVO Y QUÉ ES DEL ERP, porque la diferencia importa para el área de
 * diseño:
 *
 *  - Del ERP: la paleta (ColorThief con sus tres constantes), el tope de 12
 *    hilos, y la forma en que se guardan: `pvcatlogohil (cve_sucursal,
 *    cve_logo, cve_color, num)`, una LISTA NUMERADA. Su emparejamiento por
 *    distancia euclidiana en RGB crudo ya NO propone: se calcula y se anota
 *    como `claveErp` cuando difiere (ver abajo).
 *  - Nuestro: el área. El ERP no guarda a qué parte del dibujo va cada hilo —no
 *    existe esa tabla—. El mapa por área es la función que pidió Diego (R50,
 *    R51), y por eso no se está replicando nada aquí: se está agregando.
 *
 * CONSECUENCIA DE DISEÑO. El mapa es nuestro, pero lo que viaja al NT sigue
 * siendo la lista numerada. `hilosParaElNt()` la deriva del mapa por orden de
 * primera aparición. Si el mapa se perdiera, el pedido no se rompe: se degrada
 * a lo que el ERP siempre supo.
 *
 * POR QUÉ LA CONFIANZA NO SE CALCULA EN RGB. El ERP propone con RGB crudo y se
 * equivoca —propuso naranja 1254 donde el logo llevaba rojo 1018 (R19)—. Si
 * copiáramos también su medida de "qué tan cerca quedó", copiaríamos el error
 * completo: la distancia RGB no sabe que se equivocó.
 *
 * POR QUÉ TAMPOCO SE ELIGE EN RGB (cambio del 2026-09-27). Sobre 60 logotipos
 * reales de producción, el 27 % de los tonos caía en otro hilo al elegir en un
 * espacio perceptual en vez de RGB crudo: la paridad con el ERP era paridad con
 * su error. Ahora la propuesta y la confianza salen de ΔE00 (`deltaE2000`), y
 * la elección del ERP queda anotada en el área (`claveErp`) cuando no coincide,
 * para que se pueda auditar contra el sistema actual.
 */

/* ── 1. Agrupar los tonos del arte ───────────────────────────────────────── */

/** Dos colores que difieren menos que esto son EL MISMO hilo.
 *
 *  Está en ΔE (CIE76), no en RGB, y ahí está la diferencia. El rojo de un
 *  logotipo no es un rojo: son treinta rojos que el JPG y el antialiasing
 *  fabricaron, y en RGB crudo esos treinta quedan lejos entre sí aunque el ojo
 *  vea uno solo. Agrupando en RGB, un logotipo de Netflix —que es rojo y ya—
 *  salía con ocho hilos. Ninguna máquina borda ocho rojos.
 *
 *  ΔE 10 es el umbral de "otro color" para efectos de hilo: por debajo, la
 *  máquina montaría el mismo cono. */
export const DELTA_E_MISMO_HILO = 10;

/** Un tono que ocupa menos que esto del dibujo no es un color del logotipo:
 *  es el borde donde dos colores se tocan.
 *
 *  Sin este filtro, cada frontera del arte se convertía en un hilo. El 2 % es
 *  deliberadamente generoso: un detalle de verdad —un acento, una coma de un
 *  logotipo— pasa de sobra; una línea de antialiasing de un pixel, no. */
export const MINIMO_DEL_DIBUJO = 0.02;

export type TonoDelArte = {
  /** El color representativo del grupo: el más poblado, no el promedio. Promediar
   *  un grupo inventa un color que no está en el arte. */
  color: Rgb;
  /** Píxeles muestreados que cayeron en este grupo. */
  poblacion: number;
  /** Cuántos colores de la paleta original se fundieron aquí. */
  tonosFundidos: number;
};

/** Agrupa la paleta cruda en tonos. Conserva el orden del ERP —población ×
 *  volumen descendente—, así que el primer tono sigue siendo el dominante. */
export function agruparTonos(
  paleta: readonly ColorCuantizado[],
  deltaE = DELTA_E_MISMO_HILO,
): TonoDelArte[] {
  const grupos: TonoDelArte[] = [];
  for (const c of paleta) {
    const cerca = grupos.find((g) => distanciaPerceptual(g.color, c.color) <= deltaE);
    if (cerca) {
      cerca.poblacion += c.poblacion;
      cerca.tonosFundidos += 1;
      continue;
    }
    grupos.push({ color: c.color, poblacion: c.poblacion, tonosFundidos: 1 });
  }
  return grupos;
}

/** Tan cerca del fondo que es fondo, no logotipo.
 *
 *  El recorte deja un halo: los píxeles donde el color del dibujo se degrada
 *  hacia el papel. Están lo bastante lejos del blanco para pasar el recorte y lo
 *  bastante cerca para que el catálogo los empareje con un hilo blanco. Así
 *  salía "Blanco 1005" como si el logotipo llevara un hilo blanco que nadie
 *  pidió. */
export const DELTA_E_ES_FONDO = 22;

/** Quita los tonos que son el fondo o su halo.
 *
 *  Nunca deja el arte sin colores: si todo cayera —un logotipo del color del
 *  papel— se conserva lo que haya, porque callar sería peor. */
export function sinElFondo(
  tonos: readonly TonoDelArte[],
  fondo: Rgb | null,
  deltaE = DELTA_E_ES_FONDO,
): TonoDelArte[] {
  if (!fondo) return [...tonos];
  const quedan = tonos.filter((t) => distanciaPerceptual(t.color, fondo) > deltaE);
  return quedan.length > 0 ? quedan : [...tonos];
}

/** Se queda con los tonos que de verdad se ven, y tira los bordes.
 *
 *  Nunca devuelve vacío: si todo quedara por debajo del mínimo —un degradado
 *  puro, por ejemplo— se conserva el dominante, porque un logotipo sin ningún
 *  color no existe. */
export function tonosQueImportan(
  tonos: readonly TonoDelArte[],
  minimo = MINIMO_DEL_DIBUJO,
): TonoDelArte[] {
  const total = tonos.reduce((a, t) => a + t.poblacion, 0);
  if (total === 0 || tonos.length === 0) return [...tonos];
  const grandes = tonos.filter((t) => t.poblacion / total >= minimo);
  if (grandes.length === 0) return [tonos[0]!];
  /* EL ACENTO DE COLOR (2026-10-26). Desde que el recorte conserva todo lo de
   * adentro del logotipo (Diego), el blanco interior pesa en el total y un
   * acento saturado de verdad —la estrella roja de Heineken: 1.3 % de la
   * tinta— caía debajo del 2 %. Un tono saturado (croma Lab ≥ 40) de al menos
   * 0.5 % y a ΔE00 > 20 de todo lo que ya quedó es un color del logotipo, no
   * un borde: el antialiasing es mezcla de dos vecinos y casi nunca tan
   * saturado ni tan lejos de ambos. */
  const quedan = [...grandes];
  for (const t of tonos) {
    if (quedan.includes(t) || t.poblacion / total < ACENTO_MINIMO) continue;
    const [, a, b] = aLab(t.color);
    if (Math.hypot(a, b) < CROMA_DEL_ACENTO) continue;
    const lab = aLab(t.color);
    if (quedan.every((q) => deltaE2000Lab(lab, aLab(q.color)) > DELTA_E_OTRO_HILO_DEL_LOGO))
      quedan.push(t);
  }
  return tonos.filter((t) => quedan.includes(t));
}

/** Un acento saturado entra aunque pese menos que `MINIMO_DEL_DIBUJO`. */
export const ACENTO_MINIMO = 0.005;
export const CROMA_DEL_ACENTO = 40;
/** Dos tonos saturados (croma ≥ `CROMA_DEL_ACENTO` × 0.75) cuyo tono difiere
 *  más que esto son dos hilos aunque su ΔE00 sea chico: el naranja y el rojo
 *  del 7-Eleven difieren 16°; un rojo y su sombra, 4°. */
export const TONO_DISTINTO_GRADOS = 12;

/** Qué tan cerca de la mezcla de otros dos tiene que quedar un tono para ser
 *  esa mezcla, en ΔE00.
 *
 *  DE DÓNDE SALE: del error de la propia paleta, no de los logotipos. ColorThief
 *  reporta el CENTRO del cubo de 5 bits (`colorthief.ts`, rareza 3), así que un
 *  píxel que cae justo sobre la mezcla puede salir hasta ±4 por canal de ella.
 *  Medido sobre una rejilla de todo el cubo RGB, esa peor esquina da ΔE00 2.1
 *  en la mediana y 4.0 en el percentil 90. 3 queda entre las dos: más chico,
 *  la mitad de las mezclas reales se escaparía por puro redondeo de la paleta;
 *  más grande, empieza a tragarse colores que de verdad están entre otros dos. */
export const DELTA_E_MEZCLA = 3;

/** Una mezcla ocupa, a lo más, la mitad de cada uno de los dos colores que la
 *  forman.
 *
 *  DE DÓNDE SALE: de la geometría, no de los logotipos. El antialiasing es una
 *  franja de 1-2 px a lo largo de la frontera; su área, como mucho, es ese
 *  ancho por el perímetro del color. Un trazo de grosor g tiene un área de
 *  ≈ perímetro × g / 2, así que la franja es ≤ 4 / g de él: con trazos de 8 px o
 *  más al tamaño del ERP (700 px), no pasa de la mitad. Un tono que pesa más
 *  que eso NO es la franja entre dos colores: es un paso de un degradado o un
 *  color de verdad, y se queda. Sin este tope, en los 60 logotipos reales se
 *  fundían sombreados enteros (un dorado del 21 % de la tinta). */
export const MEZCLA_MAXIMA_DEL_PADRE = 0.5;

/** La mezcla más cercana de A y B al color c: el punto del segmento A→B (en
 *  sRGB de 8 bits, que es donde el navegador y el JPG mezclan el antialiasing)
 *  con menor ΔE00. Se proyecta en RGB y se afina alrededor en pasos de 1 %. */
function distanciaAMezcla(c: Rgb, a: Rgb, b: Rgb): number {
  const ab = [b.r - a.r, b.g - a.g, b.b - a.b] as const;
  const largo2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  if (largo2 === 0) return deltaE2000(c, a);
  const t0 = ((c.r - a.r) * ab[0] + (c.g - a.g) * ab[1] + (c.b - a.b) * ab[2]) / largo2;
  const lab = aLab(c);
  let mejor = Infinity;
  for (let k = -10; k <= 10; k += 1) {
    const t = Math.min(1, Math.max(0, t0 + k / 100));
    const mezcla = { r: a.r + ab[0] * t, g: a.g + ab[1] * t, b: a.b + ab[2] * t };
    mejor = Math.min(mejor, deltaE2000Lab(lab, aLab(mezcla)));
  }
  return mejor;
}

/** El antialiasing entre dos colores NO es un tercer color.
 *
 *  Donde el rojo toca al azul, el arte trae una franja de morados que no pidió
 *  nadie. En 60 logotipos reales de producción, el 19 % de los tonos que
 *  sobrevivían a la agrupación eran eso: la mezcla de otros dos más poblados. Y
 *  cada uno pedía su hilo.
 *
 *  REGLA: un tono que queda a menos de `DELTA_E_MEZCLA` de alguna mezcla de dos
 *  tonos que lo doblan en población (`MEZCLA_MAXIMA_DEL_PADRE`) se suma al más
 *  cercano de los dos. El más poblado nunca es mezcla. El orden de salida es el
 *  de entrada (el del ERP).
 *
 *  LO QUE PUEDE SALIR MAL, dicho: un color real y chico que cae entre otros dos
 *  —un naranja de acento entre un rojo y un amarillo grandes— se funde también.
 *  Lo que lo protege es que la trabajadora ve el mapa entero y lo corrige a
 *  mano; lo que no se hace es dejar que cada franja de antialiasing pida un
 *  cono. */
export function fundirMezclas(
  tonos: readonly TonoDelArte[],
  deltaE = DELTA_E_MEZCLA,
): TonoDelArte[] {
  const copia = tonos.map((t) => ({ ...t }));
  const orden = copia
    .map((t, i) => ({ t, i }))
    .sort((x, y) => y.t.poblacion - x.t.poblacion || x.i - y.i);
  const fundidos = new Set<number>();
  const quedan: TonoDelArte[] = [];
  for (const { t, i } of orden) {
    const padres = quedan.filter((p) => t.poblacion <= p.poblacion * MEZCLA_MAXIMA_DEL_PADRE);
    let padre: TonoDelArte | null = null;
    for (let x = 0; x < padres.length && !padre; x += 1) {
      for (let y = x + 1; y < padres.length; y += 1) {
        const a = padres[x]!;
        const b = padres[y]!;
        if (distanciaAMezcla(t.color, a.color, b.color) <= deltaE) {
          padre = deltaE2000(t.color, a.color) <= deltaE2000(t.color, b.color) ? a : b;
          break;
        }
      }
    }
    if (padre) {
      padre.poblacion += t.poblacion;
      padre.tonosFundidos += t.tonosFundidos;
      fundidos.add(i);
      continue;
    }
    quedan.push(t);
  }
  return copia.filter((_, i) => !fundidos.has(i));
}

/** Qué tan lejos, en ΔE00, tienen que estar dos tonos del MISMO logotipo para
 *  ser dos hilos y no uno.
 *
 *  DE DÓNDE SALE: calibrado en el banco del laboratorio (58 casos sintéticos,
 *  digitales a sangre y de baja resolución con número de colores verdadero,
 *  cada uno con 6 variaciones tipo WhatsApp: brillo ±25 %, JPEG q40–85,
 *  desenfoque), con enlace completo. Barrido 12/16/20/25: 20 dio el número
 *  exacto en 50/58 (antes 36/58; error absoluto 9 contra 51) y el mismo número
 *  que la base en 312/348 variaciones (antes 188/348). El banco sólo acota por
 *  abajo —sus colores están lejos entre sí, y 25 apenas gana un caso más—, así
 *  que no se sube de 20: ahí ya se juntan el azul marino y el morado de un
 *  degradado real. Bitácora 2026-10-05, lógica v16. */
export const DELTA_E_OTRO_HILO_DEL_LOGO = 20;

/** LOS TONOS SE AGRUPAN ANTES DE BUSCAR HILO, no después.
 *
 *  Antes cada tono tomaba el hilo MÁS CERCANO del catálogo, sin margen, y dos
 *  tonos contaban como uno sólo si caían en el mismo hilo. Un degradado o un
 *  cambio de brillo cruza la frontera entre dos hilos vecinos (azules 1240 /
 *  1043 / 1054, amarillos 1108 / 1104 / 1124), y el número de hilos saltaba de
 *  una foto a otra del mismo logotipo. Ahora el número lo decide el propio
 *  logotipo: tonos a ΔE00 ≤ `deltaE` entre todos ellos (enlace completo) son UN
 *  cluster, y el cluster —con el color de su tono
 *  más poblado— toma un hilo. Sale ordenado por población. */
export function agruparEnClusters(
  tonos: readonly TonoDelArte[],
  deltaE = DELTA_E_OTRO_HILO_DEL_LOGO,
): TonoDelArte[] {
  const labs = tonos.map((t) => aLab(t.color));
  let grupos = tonos.map((_, i) => [i]);
  /* Enlace COMPLETO: dos grupos se unen sólo si su par MÁS LEJANO queda a
   * ΔE00 ≤ deltaE. El enlace simple encadenaba los tonos intermedios de una foto
   * real y fundía un logotipo de seis colores en dos. */
  const saturado = labs.map(([, a, b]) => Math.hypot(a, b) >= CROMA_DEL_ACENTO * 0.75);
  const tono = labs.map(([, a, b]) => (Math.atan2(b, a) * 180) / Math.PI);
  const otroTono = (i: number, j: number) => {
    if (!saturado[i] || !saturado[j]) return false;
    const d = Math.abs(tono[i]! - tono[j]!) % 360;
    return Math.min(d, 360 - d) > TONO_DISTINTO_GRADOS;
  };
  const lejania = (a: number[], b: number[]) => {
    let m = 0;
    for (const i of a)
      for (const j of b) {
        if (otroTono(i, j)) return Infinity;
        m = Math.max(m, deltaE2000Lab(labs[i]!, labs[j]!));
      }
    return m;
  };
  for (;;) {
    let mejor = Infinity;
    let a = -1;
    let b = -1;
    for (let i = 0; i < grupos.length; i += 1)
      for (let j = i + 1; j < grupos.length; j += 1) {
        const d = lejania(grupos[i]!, grupos[j]!);
        if (d < mejor) [mejor, a, b] = [d, i, j];
      }
    if (a < 0 || mejor > deltaE) break;
    grupos[a] = [...grupos[a]!, ...grupos[b]!];
    grupos = grupos.filter((_, k) => k !== b);
  }
  return grupos
    .map((g) => {
      const dominante = g.reduce((x, y) => (tonos[y]!.poblacion > tonos[x]!.poblacion ? y : x));
      return {
        color: tonos[dominante]!.color,
        poblacion: g.reduce((s, i) => s + tonos[i]!.poblacion, 0),
        tonosFundidos: g.reduce((s, i) => s + tonos[i]!.tonosFundidos, 0),
      };
    })
    .sort((x, y) => y.poblacion - x.poblacion);
}

/* ── 2. Qué tan seguro está el sistema ───────────────────────────────────── */

export type Lab = readonly [number, number, number];

/** sRGB → Lab D65. Solo para medir distancia perceptual; el color que se dibuja
 *  sigue saliendo del RGB del catálogo. */
export function aLab(c: Rgb): Lab {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [lin(c.r), lin(c.g), lin(c.b)];
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** CIE76. Se queda para AGRUPAR tonos y quitar el fondo: `DELTA_E_MISMO_HILO`
 *  y `DELTA_E_ES_FONDO` están medidos en esta escala. Para elegir el hilo y
 *  medir la confianza se usa `deltaE2000`. */
export function distanciaPerceptual(a: Rgb, b: Rgb): number {
  const [l1, a1, b1] = aLab(a);
  const [l2, a2, b2] = aLab(b);
  return Math.sqrt((l1 - l2) ** 2 + (a1 - a2) ** 2 + (b1 - b2) ** 2);
}

/** CIEDE2000 (kL = kC = kH = 1), sobre Lab.
 *
 *  POR QUÉ NO CIE76 PARA ELEGIR EL HILO. CIE76 exagera las diferencias en los
 *  colores saturados y las subestima en neutros y azules; con un catálogo de
 *  pocos hilos eso cambia CUÁL gana. ΔE00 corrige justo eso (pesos de croma y
 *  de matiz, y la rotación de la zona azul).
 *
 *  Literal de Sharma, Wu y Dalal, «The CIEDE2000 Color-Difference Formula:
 *  Implementation Notes, Supplementary Test Data, and Mathematical
 *  Observations», Color Res. Appl. 30 (2005), ec. 1-22, incluidas las ramas del
 *  promedio de matiz. Sus pares de prueba están en `evals/datos/reglas-v33.ts`. */
export function deltaE2000Lab(p: Lab, q: Lab, kL = 1, kC = 1, kH = 1): number {
  const [L1, a1, b1] = p;
  const [L2, a2, b2] = q;
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cm7 = ((C1 + C2) / 2) ** 7;
  const G = 0.5 * (1 - Math.sqrt(Cm7 / (Cm7 + 25 ** 7)));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const matiz = (b: number, a: number) => {
    if (a === 0 && b === 0) return 0;
    const h = Math.atan2(b, a) / rad;
    return h < 0 ? h + 360 : h;
  };
  const h1p = matiz(b1, a1p);
  const h2p = matiz(b2, a2p);

  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad);

  const Lpm = (L1 + L2) / 2;
  const Cpm = (C1p + C2p) / 2;
  let hpm = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hpm = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) hpm = (h1p + h2p + 360) / 2;
    else hpm = (h1p + h2p - 360) / 2;
  }
  const T =
    1 -
    0.17 * Math.cos((hpm - 30) * rad) +
    0.24 * Math.cos(2 * hpm * rad) +
    0.32 * Math.cos((3 * hpm + 6) * rad) -
    0.2 * Math.cos((4 * hpm - 63) * rad);
  const dTheta = 30 * Math.exp(-(((hpm - 275) / 25) ** 2));
  const Cpm7 = Cpm ** 7;
  const RC = 2 * Math.sqrt(Cpm7 / (Cpm7 + 25 ** 7));
  const SL = 1 + (0.015 * (Lpm - 50) ** 2) / Math.sqrt(20 + (Lpm - 50) ** 2);
  const SC = 1 + 0.045 * Cpm;
  const SH = 1 + 0.015 * Cpm * T;
  const RT = -Math.sin(2 * dTheta * rad) * RC;
  const l = dLp / (kL * SL);
  const c = dCp / (kC * SC);
  const h = dHp / (kH * SH);
  return Math.sqrt(l * l + c * c + h * h + RT * c * h);
}

/** ΔE00 entre dos colores RGB. */
export const deltaE2000 = (a: Rgb, b: Rgb): number => deltaE2000Lab(aLab(a), aLab(b));

/** Las dos fronteras de la confianza, en ΔE00.
 *
 *  DE DÓNDE SALEN, sin adornarlo: NO están calibradas contra correcciones reales
 *  de sucursal, porque todavía no hay ninguna —no existe el RGB de `pvcatcolor`
 *  y todo se propone contra un muestrario de prueba—.
 *
 *   · 2 · alrededor de dos diferencias apenas perceptibles: en ΔE00 una JND
 *     ronda 1 (para eso se escaló la fórmula), y 2 es el orden de las
 *     tolerancias de aceptación que se usan en textil. Debajo, sobre tela, nadie
 *     lo nota.
 *   · 10 · la frontera, en la escala de uso común para ΔE00, entre «se nota a
 *     simple vista pero es el mismo color» (2-10) y «es otro color» (11 en
 *     adelante). Es una escala orientativa, no una medición. Se eligió la más
 *     estricta que se puede defender sin datos: conservar el 12 de CIE76
 *     habría callado revisiones, porque ΔE00 comprime las diferencias grandes
 *     entre colores saturados.
 *
 *  PENDIENTE DE CALIBRAR contra `areasCorregidasAMano`: cuando la sucursal
 *  corrija hilos sobre el catálogo real, el umbral bueno es el ΔE00 a partir del
 *  cual una persona cambia la propuesta. No se mueve antes, ni a ojo. */
export const DELTA_E_IMPERCEPTIBLE = 2;
/** Arriba de esto ya es otro color, y el área se manda a revisión. */
export const DELTA_E_OTRO_COLOR = 10;

export type Confianza = "alta" | "media" | "baja";

/** Recibe un ΔE00. */
export function confianzaDe(deltaE: number): Confianza {
  if (deltaE <= DELTA_E_IMPERCEPTIBLE) return "alta";
  if (deltaE <= DELTA_E_OTRO_COLOR) return "media";
  return "baja";
}

export const requiereRevision = (c: Confianza): boolean => c === "baja";

/** El hilo más cercano EN ΔE00. Con el catálogo vacío, null: no se inventa.
 *
 *  YA NO ES LA REGLA DEL ERP, y se hace a sabiendas: el ERP elige por RGB crudo
 *  (`hiloMasCercano`, `ColorHilo.FindClosestColorByRGB`) y así propuso naranja
 *  1254 donde iba rojo 1018 (R19). Su elección se sigue calculando y queda en
 *  el área como `claveErp` cuando difiere, para que se pueda auditar. */
/** Pesos de ΔE00 para ELEGIR hilo (no para medir la confianza). Con 1:1:1 el
 *  rojo #ff1134 empataba con ORANGE 1119 (10.9) y le ganaba a FOXY RED (11.1),
 *  y el azul marino caía en GRAPE: en el catálogo emparejable los hilos quedan
 *  lejos (ΔE00 8–11), y a esa distancia la claridad pesa tanto como el matiz.
 *  En textil la práctica es restarle peso a la claridad (CIEDE2000 2:1:1); aquí
 *  además se le da más al matiz, que es lo que el cliente ve: rojo→rojo, marino
 *  →marino. Medido sobre la carpeta demo (`_dbg3`). */
export const PESOS_ELEGIR_HILO = { kL: 1.5, kC: 1, kH: 0.7 } as const;
/** Por debajo de este croma Lab el color es casi neutro (blanco con sombra de
 *  una puntada, gris, negro): ahí manda la claridad y se elige con la ΔE00
 *  estándar. Con los pesos de matiz, el blanco sombreado de un bordado real
 *  salía gris (foto 03 del entrenamiento, 2026-10-26). */
export const CROMA_NEUTRO = 15;
/** Un color CLARO (L > 60) con poco croma es un blanco teñido por la luz o la
 *  tela (las puntadas blancas azuladas de la foto 03): también se elige con la
 *  ΔE00 estándar. Los marinos oscuros (croma ~30–40, L < 30) siguen con los
 *  pesos de matiz. */
export const CROMA_BLANCO_TENIDO = 35;

export function hiloMasCercanoPerceptual(color: Rgb, catalogo: readonly Hilo[]): Hilo | null {
  const lab = aLab(color);
  const croma = Math.hypot(lab[1], lab[2]);
  const neutro = croma < CROMA_NEUTRO || (lab[0] > 60 && croma < CROMA_BLANCO_TENIDO);
  let mejor: Hilo | null = null;
  let mejorD = Infinity;
  for (const h of catalogo) {
    const rgb = leerRgb(h.rgb);
    if (!rgb) continue;
    const { kL, kC, kH } = neutro ? { kL: 1, kC: 1, kH: 1 } : PESOS_ELEGIR_HILO;
    const d = deltaE2000Lab(lab, aLab(rgb), kL, kC, kH);
    if (d < mejorD) {
      mejorD = d;
      mejor = h;
    }
  }
  return mejor;
}

/* ── 3. La sugerencia ────────────────────────────────────────────────────── */

export type Sugerencia = {
  /** El color tal como está en el arte. */
  colorDelArte: Rgb;
  /** El hilo que propone el sistema: el más cercano en ΔE00. `null` cuando el
   *  catálogo está vacío: ahí no se inventa nada. */
  hilo: Hilo | null;
  /** El que propondría el ERP con su regla (RGB crudo). Se guarda para
   *  auditar; no se usa para proponer. */
  hiloErp: Hilo | null;
  /** ΔE00 entre el color del arte y el hilo propuesto. */
  deltaE: number;
  confianza: Confianza;
  poblacion: number;
};

/** ESTE COMENTARIO TAMBIÉN DECÍA «cero filas», Y YA NO ES CIERTO.
 *
 *  `colores-hilo.json` trae 301 filas desde el 2026-09-15 (carta física IRIS).
 *  Lo que no trae es el VALOR DE COLOR, y sin él la sugerencia automática no
 *  puede correr sobre el catálogo real: eso es lo que sigue saliendo de un
 *  catálogo de prueba, no la búsqueda manual.
 *
 *  Quien use claves de prueba tiene que decirlo en pantalla; esta constante es
 *  el texto. */
export const MOTIVO_CATALOGO_DEMO =
  "El catálogo real de hilos de UNITAM no está cargado. Estas claves son de un catálogo de prueba y no se pueden mandar a producción.";

/** Una sugerencia por tono, nunca una sola por logotipo.
 *
 * Contra lo que hace hoy el ERP, que propone UN color y obliga a buscar el resto
 * a mano, uno por uno. */
export function sugerirHilos(
  tonos: readonly TonoDelArte[],
  catalogo: readonly Hilo[],
  cuantos = HILOS_SUGERIDOS_MAX,
): Sugerencia[] {
  const n = Math.min(Math.max(1, Math.trunc(cuantos)), HILOS_SUGERIDOS_MAX);
  return tonos.slice(0, n).map((t) => {
    const hilo = hiloMasCercanoPerceptual(t.color, catalogo);
    const rgb = hilo ? leerRgb(hilo.rgb) : null;
    const deltaE = rgb ? deltaE2000(t.color, rgb) : Infinity;
    return {
      colorDelArte: t.color,
      hilo,
      hiloErp: hiloMasCercano(t.color, catalogo),
      deltaE,
      confianza: confianzaDe(deltaE),
      poblacion: t.poblacion,
    };
  });
}

/* ── 4. El mapa ──────────────────────────────────────────────────────────── */

/** "agregado": un hilo que la colaboradora sumó desde el catálogo sin que haya
 *  zona del arte detrás (id `extra-<clave>`, población 0). */
export type OrigenDelHilo = "sugerido" | "manual" | "agregado";

/** Un área del logotipo.
 *
 * QUÉ ES UN ÁREA, y por qué solo hay un modo: el logotipo se guarda como PNG
 * plano (`src/lib/logo-imagen.ts`, `src/lib/estudio-logo.ts` trabajan sobre
 * `ImageData`). No hay capas ni trazos que separar. Así que un área es una
 * REGIÓN DE COLOR de la cuantización: la trabajadora toca sobre el logo y se
 * selecciona el tono contiguo que hay debajo. No se construye un segundo modo
 * para un formato que la plataforma no maneja. */
export type AreaDelLogo = {
  /** Identificador estable del área dentro de este logotipo. */
  id: string;
  /** El color del arte que define esta área. */
  color: Rgb;
  /** Qué tanto del dibujo ocupa, para señalar las huérfanas en la vista previa. */
  poblacion: number;
  /** Clave del hilo asignado. `null` = huérfana. */
  hiloClave: string | null;
  hiloNombre: string | null;
  hiloRgb: string | null;
  origen: OrigenDelHilo;
  /** Solo tiene sentido cuando `origen` es "sugerido". */
  confianza: Confianza | null;
  deltaE: number | null;
  /** La clave que habría propuesto el ERP (RGB crudo) para el color de esta
   *  área, SOLO cuando difiere de la que propuso el sistema. Es del color, no
   *  de la asignación: sobrevive a una corrección a mano. */
  claveErp?: string;
  /** EL HILO QUE TRAÍA ANTES DE CAMBIARLO EN LA HOJA (5.1, Diego 2026-10-21).
   *  Sólo existe si en «Editar esta prenda» se escogió otro hilo del catálogo
   *  para esta área; es la marca que hace recolorear la imagen de ESA prenda
   *  (`hilo-por-prenda.ts`). Ausente = el arte se ve como se subió. */
  cambioEnHoja?: { clave: string | null; nombre: string | null; rgb: string | null };
};

export type MapaDeHilos = {
  areas: AreaDelLogo[];
  confirmado: boolean;
  /** Si las claves salieron de un catálogo de prueba. Viaja hasta el papel. */
  catalogoDemo: boolean;
};

export const mapaVacio = (): MapaDeHilos => ({ areas: [], confirmado: false, catalogoDemo: true });

/** Nace de lo automático. La herramienta manual lo corrige después; no lo
 *  reemplaza.
 *
 *  DOS TONOS QUE CAEN EN EL MISMO HILO SON UN ÁREA, NO DOS. Es la regla del
 *  propio ERP —`GroupBy(x => x.RGB).Select(x => x.First())` en
 *  `ImageColorDetector`— y es la que faltaba: sin ella, un logotipo de un solo
 *  color salía con ocho renglones que pedían ocho veces el mismo cono. Lo que
 *  se borda es un hilo; lo que se cuenta tiene que ser un hilo. */
export function mapaDesdeSugerencias(
  sugerencias: readonly Sugerencia[],
  catalogoDemo: boolean,
): MapaDeHilos {
  const porHilo = new Map<string, AreaDelLogo>();
  const sinHilo: AreaDelLogo[] = [];

  for (const s of sugerencias) {
    if (!s.hilo) {
      sinHilo.push({
        id: `area-${porHilo.size + sinHilo.length + 1}`,
        color: s.colorDelArte,
        poblacion: s.poblacion,
        hiloClave: null,
        hiloNombre: null,
        hiloRgb: null,
        origen: "sugerido",
        confianza: null,
        deltaE: null,
      });
      continue;
    }
    const ya = porHilo.get(s.hilo.clave);
    if (ya) {
      /* Se suma lo que ocupa y se conserva el color del tono DOMINANTE: es el
       * que la colaboradora va a reconocer al mirar el dibujo. */
      if (s.poblacion > ya.poblacion) {
        ya.color = s.colorDelArte;
        const erp = claveErpDe(s);
        if (erp) ya.claveErp = erp;
        else delete ya.claveErp;
      }
      ya.poblacion += s.poblacion;
      continue;
    }
    const claveErp = claveErpDe(s);
    porHilo.set(s.hilo.clave, {
      id: `area-${porHilo.size + sinHilo.length + 1}`,
      color: s.colorDelArte,
      poblacion: s.poblacion,
      hiloClave: s.hilo.clave,
      hiloNombre: s.hilo.nombre,
      hiloRgb: s.hilo.rgb,
      origen: "sugerido",
      confianza: s.confianza,
      deltaE: s.deltaE,
      ...(claveErp ? { claveErp } : {}),
    });
  }

  /* Del más presente al menos presente: el primero es el color del logotipo. */
  const areas = [...porHilo.values(), ...sinHilo].sort((a, b) => b.poblacion - a.poblacion);
  return {
    areas: areas.map((a, i) => ({ ...a, id: `area-${i + 1}` })),
    confirmado: false,
    catalogoDemo,
  };
}

/** La clave del ERP solo se anota cuando no coincide con la propuesta. */
const claveErpDe = (s: Sugerencia): string | undefined =>
  s.hiloErp && s.hiloErp.clave !== s.hilo?.clave ? s.hiloErp.clave : undefined;

/** Asigna un hilo A MANO a un área. Varias áreas pueden llevar el mismo hilo.
 *
 * Cualquier cambio tumba la confirmación: un mapa confirmado describe un estado
 * concreto, y heredar la firma de un estado anterior sería evidencia falsa —el
 * mismo criterio que la vista previa del bordado. */
export function asignarHilo(mapa: MapaDeHilos, areaId: string, hilo: Hilo): MapaDeHilos {
  return {
    ...mapa,
    confirmado: false,
    areas: mapa.areas.map((a) =>
      a.id === areaId
        ? {
            ...a,
            hiloClave: hilo.clave,
            hiloNombre: hilo.nombre,
            hiloRgb: hilo.rgb,
            origen: "manual" as const,
            confianza: null,
            deltaE: null,
          }
        : a,
    ),
  };
}

/** Un área agregada desde el catálogo no tiene zona en el arte. Se reconoce
 *  por el id además del origen: `asignarHilo` la pasa a "manual". */
const esAgregada = (a: AreaDelLogo): boolean =>
  a.origen === "agregado" || a.id.startsWith("extra-");

/** Agrega un hilo del catálogo al mapa SIN ZONA del arte: id `extra-<clave>`,
 *  población 0, origen "agregado". Si el hilo ya está en el mapa, devuelve el
 *  mismo mapa.
 *
 *  `color` es el RGB del hilo. Si el catálogo no lo trae (185 de 298 hilos IRIS
 *  hoy) va un gris neutro SOLO para cumplir el tipo: no es dato. Lo honesto es
 *  `hiloRgb`, que queda vacío tal cual viene, y es el que debe pintar la UI.
 *  Un área agregada no entra en `areaBajoElPunto`. */
export function agregarHilo(m: MapaDeHilos, h: Hilo): MapaDeHilos {
  if (m.areas.some((a) => a.hiloClave === h.clave)) return m;
  return {
    ...m,
    confirmado: false,
    areas: [
      ...m.areas,
      {
        id: `extra-${h.clave}`,
        color: leerRgb(h.rgb) ?? SIN_COLOR_DEL_CATALOGO,
        poblacion: 0,
        hiloClave: h.clave,
        hiloNombre: h.nombre,
        hiloRgb: h.rgb,
        origen: "agregado",
        confianza: null,
        deltaE: null,
      },
    ],
  };
}

/** Relleno de tipo para un hilo agregado sin RGB en el catálogo. No es dato. */
const SIN_COLOR_DEL_CATALOGO: Rgb = { r: 128, g: 128, b: 128 };

/** Quita un hilo del mapa. Las áreas agregadas con él se eliminan; las zonas
 *  reales del arte NO se borran: quedan huérfanas (sin hilo) para reasignar.
 *  Si el hilo no estaba, devuelve el mismo mapa. */
export function quitarHilo(m: MapaDeHilos, clave: string): MapaDeHilos {
  if (!m.areas.some((a) => a.hiloClave === clave)) return m;
  return {
    ...m,
    confirmado: false,
    areas: m.areas
      .filter((a) => !(a.hiloClave === clave && esAgregada(a)))
      .map((a) =>
        a.hiloClave === clave
          ? {
              ...a,
              hiloClave: null,
              hiloNombre: null,
              hiloRgb: null,
              confianza: null,
              deltaE: null,
            }
          : a,
      ),
  };
}

/** El gotero: el área del arte cuyo color queda más cerca, en ΔE00, del punto
 *  tocado. `null` si ninguna queda a `DELTA_E_ES_FONDO` o menos (se tocó el
 *  fondo o un tono que no es zona). Las áreas agregadas no tienen zona y no
 *  cuentan.
 *
 *  OJO: `DELTA_E_ES_FONDO` se midió en CIE76 y aquí se compara en ΔE00, que da
 *  números menores para la misma pareja: el umbral es más permisivo de lo que
 *  su nombre sugiere. Se reusa por instrucción; calibrar si molesta. */
export function areaBajoElPunto(m: MapaDeHilos, rgb: Rgb): AreaDelLogo | null {
  let mejor: AreaDelLogo | null = null;
  let mejorD = Infinity;
  for (const a of m.areas) {
    if (esAgregada(a)) continue;
    const d = deltaE2000(rgb, a.color);
    if (d < mejorD) {
      mejorD = d;
      mejor = a;
    }
  }
  return mejorD <= DELTA_E_ES_FONDO ? mejor : null;
}

/** Áreas visibles sin hilo. El mapa no se confirma mientras haya una. */
export const areasHuerfanas = (mapa: MapaDeHilos): AreaDelLogo[] =>
  mapa.areas.filter((a) => a.hiloClave == null);

export type FaltaEnElMapa = { id: string; que: string };

export function faltaParaConfirmar(mapa: MapaDeHilos): FaltaEnElMapa[] {
  const out: FaltaEnElMapa[] = [];
  if (mapa.areas.length === 0) {
    out.push({ id: "sin-areas", que: "Todavía no se leyeron los colores del logotipo." });
    return out;
  }
  const huerfanas = areasHuerfanas(mapa);
  if (huerfanas.length > 0) {
    out.push({
      id: "areas-sin-hilo",
      que:
        huerfanas.length === 1
          ? "Falta el hilo de un área del logotipo."
          : `Faltan los hilos de ${huerfanas.length} áreas del logotipo.`,
    });
  }
  const claves = new Set(mapa.areas.map((a) => a.hiloClave).filter((c): c is string => c != null));
  if (claves.size > HILOS_SUGERIDOS_MAX) {
    out.push({
      id: "muchos-hilos",
      que: `Un logotipo admite hasta ${HILOS_SUGERIDOS_MAX} colores de hilo. Van ${claves.size}.`,
    });
  }
  return out;
}

export const sePuedeConfirmar = (mapa: MapaDeHilos): boolean =>
  faltaParaConfirmar(mapa).length === 0;

/** UN tap para todo el conjunto, no uno por color.
 *
 * Confirmar el mapa NO confirma ni genera el bordado: los seis taps del flujo
 * con bordado siguen intactos y esto no es ninguno de ellos. */
export function confirmarMapa(mapa: MapaDeHilos): MapaDeHilos {
  if (!sePuedeConfirmar(mapa)) return mapa;
  return { ...mapa, confirmado: true };
}

/* ── 5. Deshacer ─────────────────────────────────────────────────────────── */

export type HistorialDeMapa = { pasos: MapaDeHilos[] };

export const historialNuevo = (inicial: MapaDeHilos): HistorialDeMapa => ({ pasos: [inicial] });

export const mapaActual = (h: HistorialDeMapa): MapaDeHilos => h.pasos[h.pasos.length - 1]!;

export const hayQueDeshacer = (h: HistorialDeMapa): boolean => h.pasos.length > 1;

/** Un paso por asignación, no por sesión. */
export const conPaso = (h: HistorialDeMapa, mapa: MapaDeHilos): HistorialDeMapa => ({
  pasos: [...h.pasos, mapa],
});

/** Devuelve el área a su estado previo —sugerido o vacío—, no la borra. */
export const deshacer = (h: HistorialDeMapa): HistorialDeMapa =>
  h.pasos.length > 1 ? { pasos: h.pasos.slice(0, -1) } : h;

/* ── 6. Buscar un hilo ───────────────────────────────────────────────────── */

const sinAcentos = (t: string): string =>
  t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

/** Busca en clave Y en nombre, por contención, igual que el ERP
 *  (`Spu_SolLogObtieneColoresHilo`: `cve_color like @cadterm or color like
 *  @cadterm`), y además tolera acentos y mayúsculas, que el ERP no.
 *
 *  Por eso "1018", "rojo" y "ROJO 10" caen en el mismo hilo: el nombre del hilo
 *  ES "Rojo 1018", así que el número vive en las dos columnas.
 *
 *  ALIAS. La carta IRIS está en inglés —FOXY RED, no "Rojo 1018"— pero la
 *  sucursal y el ERP dicen el color en español. Un hilo puede traer alias para
 *  que "rojo" encuentre lo que en la carta se llama RED. Los alias son una
 *  ayuda de búsqueda, no un dato del catálogo: no se muestran ni se mandan a
 *  producción.
 *
 *  Orden del ERP: por nombre, luego por clave. */
export function buscarHilo<T extends Hilo & { alias?: readonly string[] }>(
  catalogo: readonly T[],
  termino: string,
): T[] {
  const t = sinAcentos(termino);
  if (t === "") return [...catalogo].sort(ordenDelErp);
  return catalogo
    .filter(
      (h) =>
        sinAcentos(h.clave).includes(t) ||
        sinAcentos(h.nombre).includes(t) ||
        (h.alias ?? []).some((a) => sinAcentos(a).includes(t)),
    )
    .sort(ordenDelErp);
}

function ordenDelErp(a: Hilo, b: Hilo): number {
  return a.nombre.localeCompare(b.nombre, "es") || a.clave.localeCompare(b.clave, "es");
}

/** EL CATÁLOGO DEL ESTUDIO DE HILOS, tal cual lo lista sin buscar (mismos
 *  hilos, mismo orden). El texto bordado lo reutiliza: «los colores… literalmente
 *  igual que el estudio de hilos» (Diego, 24-nov vuelta 5). */
export const HILOS_DEL_ESTUDIO = buscarHilo(CATALOGO_PARA_BUSCAR, "");

/* ── 7. Lo que se lleva el NT ────────────────────────────────────────────── */

/** `clave` es la IRIS de la carta (la que lee la sucursal); `cveColor` es lo
 *  que el NT guarda en `pvcatlogohil.cve_color` (`Spu_SolLogInsertaHilos.sql`),
 *  `null` si el hilo no está en el volcado de pvcatcolor: se declara. */
export type HiloNumerado = {
  clave: string;
  cveColor: string | null;
  nombre: string;
  rgb: string;
  num: number;
};

/** El mapa por área es nuestro; `pvcatlogohil` sigue siendo una lista numerada.
 *  Se deriva por orden de primera aparición y sin repetir: dos áreas con el
 *  mismo hilo son un hilo, no dos. */
export function hilosParaElNt(mapa: MapaDeHilos): HiloNumerado[] {
  const vistos = new Map<string, HiloNumerado>();
  for (const a of mapa.areas) {
    if (a.hiloClave == null || vistos.has(a.hiloClave)) continue;
    vistos.set(a.hiloClave, {
      clave: a.hiloClave,
      cveColor: cveColorDelErp(a.hiloClave),
      nombre: a.hiloNombre ?? "",
      rgb: a.hiloRgb ?? "",
      num: vistos.size + 1,
    });
  }
  return [...vistos.values()];
}

/** Cuántas áreas corrigió una persona. Diseño necesita saber en qué confiar. */
export const areasCorregidasAMano = (mapa: MapaDeHilos): number =>
  mapa.areas.filter((a) => a.origen === "manual").length;

/** Desde qué parte de la tinta un área lejana se sube como pendiente.
 *
 *  5 %, y es una ELECCIÓN DECLARADA, no una medición. Por debajo, el área es un
 *  detalle —un contorno, un acento— cuyo hilo equivocado no cambia cómo se lee
 *  el logotipo; sigue en el mapa con su confianza «baja» a la vista, solo no
 *  suma al aviso de la ficha. Es 2.5 veces `MINIMO_DEL_DIBUJO` (lo que decide
 *  que un tono es color) para no avisar por lo mismo que apenas pasó ese filtro.
 *  PENDIENTE DE CALIBRAR contra `areasCorregidasAMano`, igual que la confianza. */
export const PORCION_MINIMA_PARA_REVISAR = 0.05;

/** Áreas cuya sugerencia quedó lejos del color del arte y que pesan en el
 *  dibujo (ver `PORCION_MINIMA_PARA_REVISAR`). */
export function areasARevisar(mapa: MapaDeHilos): AreaDelLogo[] {
  const total = mapa.areas.reduce((s, a) => s + a.poblacion, 0);
  return mapa.areas.filter(
    (a) =>
      a.origen === "sugerido" &&
      a.confianza != null &&
      requiereRevision(a.confianza) &&
      /* Sin poblaciones (una ficha rearmada) no se puede medir: se avisa. */
      (total === 0 || a.poblacion / total >= PORCION_MINIMA_PARA_REVISAR),
  );
}
