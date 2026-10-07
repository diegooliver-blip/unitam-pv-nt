/* De píxeles a contornos · el trazo.
 *
 * QUÉ HACE Y QUÉ NO. Entra un PNG ya recortado (el `01-recorte` del pipeline)
 * como bytes RGBA, y sale geometría: una lista de contornos por color, todavía
 * en píxeles. **Aquí no hay milímetros.** El escalado al lienzo, la limpieza,
 * la simplificación y el SVG final son de `post-proceso.ts`; separar las dos
 * cosas es lo que permite probar el trazo sin arrastrar la política de bordado.
 *
 * LOS COLORES NO SE DECIDEN AQUÍ. `colorthief.ts` es un puerto exacto del motor
 * de color del propio ERP (`ImageColorDetector.cs` + `Mmcq`). La paleta sale de
 * ahí y se le IMPONE a imagetracer (`options.pal`), para que los colores del
 * vector sean los mismos que el ERP habría elegido sobre la misma imagen. Si el
 * vectorizador eligiera su propia paleta, el mapa de hilos del vector y el del
 * ERP dirían cosas distintas sobre el mismo logotipo.
 *
 * DOS TRAMPAS DEL PAQUETE, YA DESACTIVADAS:
 *
 *  · `colorquantcycles` vale 3 por omisión y a partir de la segunda vuelta
 *    PROMEDIA la paleta que se le impuso. Con 3 la paleta deja de ser la del
 *    ERP sin avisar. Aquí va en 1.
 *  · `pathomit` vale 8 por omisión y tira, en silencio, toda ruta con menos de
 *    ocho puntos. Eso es borrar formas del cliente sin decirlo. Aquí va en 0 y
 *    la limpieza de ruido se hace después, con área real en mm² y reportando
 *    pieza por pieza qué se quitó.
 */

import ImageTracer, { type ColorRgba, type SegmentoTrazado } from "imagetracerjs";
import { paletaColorThief, COLOR_COUNT_DEL_ERP, QUALITY_DEL_ERP } from "@/lib/colorthief";
import {
  aLab,
  agruparTonos,
  DELTA_E_MISMO_HILO,
  DELTA_E_OTRO_COLOR,
  DELTA_E_OTRO_HILO_DEL_LOGO,
  deltaE2000Lab,
  fundirMezclas,
} from "@/lib/hilos-mapa";
import { distanciaRgb, type Rgb } from "@/lib/logo-compilador";
import { mascaraDe } from "@/lib/logo-trazo";
import type { Mascara } from "@/lib/mascara";
import {
  PARAMETROS_VTRACER,
  trazarConVtracer,
  type ParametrosVtracer,
} from "@/lib/vector/trazar-vtracer";
import { estadoDelVtracer } from "@/lib/vector/vtracer-motor";
import { factorDeSupermuestreo, supermuestrearYAplanar } from "@/lib/vector/supermuestreo";

/* ── 1. Los tipos ────────────────────────────────────────────────────────── */

export type Punto = { x: number; y: number };

/** Un contorno cerrado, en píxeles de la imagen de entrada. `hueco` distingue
 *  el agujero de la letra O de su borde exterior: los dos viajan en la misma
 *  capa y se resuelven con `fill-rule="evenodd"`. */
export type Contorno = {
  puntos: readonly Punto[];
  hueco: boolean;
};

export type CapaTrazada = {
  rgb: Rgb;
  hex: string;
  contornos: readonly Contorno[];
  /** Píxeles de la imagen que cayeron en este color. Es lo que decide si una
   *  pieza es un fragmento de uno o dos píxeles. */
  pixeles: number;
};

export type Trazo = {
  anchoPx: number;
  altoPx: number;
  /** La paleta tal como la devolvió el motor del ERP, ya sin repetidos. */
  paleta: readonly Rgb[];
  capas: readonly CapaTrazada[];
  k: number;
  /** Qué parte de los píxeles muestreados aporta cada color, en el orden de la
   *  paleta. Es la curva sobre la que se buscó el codo; se guarda para poder
   *  explicar por qué salió ese `k`. */
  aporte: readonly number[];
  /** Los colores que el motor propuso y no entraron al vector, con su motivo. */
  descartes: readonly DescarteDeColor[];
  /** Cómo se decidieron los colores, en una línea. */
  motivoDeColor: string;
  /** QUÉ MOTOR TRAZÓ. `vtracer` es la ruta base; `imagetracerjs-respaldo` sólo
   *  entra si el WASM de vtracer no cargó o falló, y entonces
   *  `motivoDelRespaldo` dice por qué. Nunca en silencio. */
  motor: MotorDelTrazo;
  motivoDelRespaldo?: string;
  /** El motor con sus parámetros, en una línea (p. ej. «vtracer 1.0.0-alpha.4
   *  (cutout, polygon)»). */
  motorDetalle: string;
  /** PRODUCTO (b): la imagen que se trazó, ya aplanada a la paleta de hilos
   *  (cada píxel es un color de `paleta` o transparente). `null` cuando no
   *  hubo paleta. Es la entrada exacta del trazador, no un recálculo. */
  aplanado: { data: Uint8ClampedArray; width: number; height: number } | null;
};

export type MotorDelTrazo = "vtracer" | "imagetracerjs-respaldo";

/* ── 2. El codo ──────────────────────────────────────────────────────────── */

/** Un logotipo de bordado es arte plano: rara vez pasa de ocho hilos, y por
 *  debajo de dos no hay logotipo que trazar.
 *
 *  Ocho no es casualidad: es el mismo número que `colores-para-advertir` de
 *  `datos-reales/negocio/bordabilidad.json`, el umbral a partir del cual el
 *  cambio de hilo domina el costo. Con el tope aquí, el compilador nunca
 *  produce un arte que cruce ese umbral por su cuenta. */
export const K_MINIMO = 2;
export const K_MAXIMO = 8;

/** EL UMBRAL CON NOMBRE. Un color que aporta menos de esta parte de los píxeles
 *  muestreados ya no es un color del logotipo: es el borde suavizado entre dos
 *  colores que sí lo son. Tres por ciento sobre la imagen recortada es, a 8 cm
 *  de ancho, una región de unos 19 mm²: por encima de eso una mancha se ve a
 *  simple vista, por debajo es orilla. */
export const GANANCIA_MINIMA_DEL_CODO = 0.03;

/** LOS TONOS SE AGRUPAN ANTES DEL UMBRAL (lógica v2). La paleta de ColorThief
 *  (255 cajas) parte un mismo hilo fotografiado en decenas de tonos de <3 %
 *  cada uno, y el umbral los tiraba todos: un bordado de 4 colores salía de 1.
 *  Por eso, antes de medir la ganancia, los tonos a menos de este ΔE (CIE76)
 *  se suman en un grupo (`agruparTonos`) y las mezclas de borde se funden con
 *  sus padres (`fundirMezclas`). k = grupos que pesan, no cajas. Reutiliza el
 *  umbral de «mismo cono» del mapa de hilos para que vector y hilos cuenten
 *  igual. */
export const DELTA_E_GRUPO_DEL_CODO = DELTA_E_MISMO_HILO;

/** EL COLOR DEL FONDO QUE SE QUITÓ (lógica v4). Promedio RGB de los píxeles
 *  que la máscara manda al fondo (`false`) y que son visibles (alfa ≥
 *  `ALFA_MINIMA_DEL_FONDO_REAL`): un píxel transparente no tiene color, y en
 *  el recorte final valen (0,0,0). Se mide sobre la imagen de ANTES del
 *  recorte al contorno, que es la que todavía tiene el fondo. `null` si no
 *  hay fondo visible (la imagen ya venía con alfa). */
export function colorDelFondoQuitado(
  imagen: { data: Uint8ClampedArray | readonly number[]; width: number; height: number },
  mascara: readonly boolean[],
): Rgb | null {
  const { data } = imagen;
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let p = 0; p < imagen.width * imagen.height; p += 1) {
    if (mascara[p] !== false) continue;
    if ((data[p * 4 + 3] ?? 255) < ALFA_MINIMA_DEL_FONDO_REAL) continue;
    r += data[p * 4] ?? 0;
    g += data[p * 4 + 1] ?? 0;
    b += data[p * 4 + 2] ?? 0;
    n += 1;
  }
  return n > 0 ? { r: r / n, g: g / n, b: b / n } : null;
}
/** Alfa mínima para que un píxel de fondo cuente en `colorDelFondoQuitado`:
 *  medio opaco. Por debajo es transparencia, no color. */
export const ALFA_MINIMA_DEL_FONDO_REAL = 128;

const aHex = (c: Rgb): string =>
  `#${[c.r, c.g, c.b]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/** Dos cajas de MMCQ pueden promediar el mismo color, y el ERP las deja
 *  repetidas a propósito (`paletaColorThief` no limpia nada). Para trazar sí
 *  estorban: dos capas idénticas serían dos `<g>` con el mismo `data-hex` y el
 *  mismo hilo. Se conserva la PRIMERA aparición, así que el orden del ERP se
 *  respeta. */
function sinRepetidos(
  colores: readonly { color: Rgb; poblacion: number }[],
): { color: Rgb; poblacion: number }[] {
  const vistos = new Map<string, { color: Rgb; poblacion: number }>();
  for (const c of colores) {
    const llave = aHex(c.color);
    const ya = vistos.get(llave);
    if (ya) ya.poblacion += c.poblacion;
    else vistos.set(llave, { color: c.color, poblacion: c.poblacion });
  }
  return [...vistos.values()];
}

export type DescarteDeColor = {
  color: Rgb;
  aporte: number;
  /** "poco": aporta menos del umbral del codo. "mezcla": es la orilla
   *  suavizada entre otros dos colores (antialias), no un color del arte.
   *  "repetido": tras afinarlo, quedó igual a otro. "tope": pasó de K_MAXIMO. */
  motivo: "poco" | "mezcla" | "repetido" | "tope";
};

export type EleccionDeK = {
  k: number;
  paleta: readonly Rgb[];
  /** Aporte de cada color que devolvió el motor del ERP, en su orden. */
  aporte: readonly number[];
  /** Los que no entraron, y por qué. Nada se descarta sin decirlo. */
  descartes: readonly DescarteDeColor[];
  motivo: string;
};

/** Un color que cubre esto de sus píxeles con vecinos del mismo color es una
 *  región de verdad; por debajo, casi todo es orilla. */
const NUCLEO_MINIMO_DE_UNA_REGION = 0.3;

const distanciaASegmento = (c: Rgb, a: Rgb, b: Rgb): { d: number; t: number } => {
  const ab = [b.r - a.r, b.g - a.g, b.b - a.b];
  const ac = [c.r - a.r, c.g - a.g, c.b - a.b];
  const l2 = ab[0]! ** 2 + ab[1]! ** 2 + ab[2]! ** 2;
  const t = l2 === 0 ? 0 : (ac[0]! * ab[0]! + ac[1]! * ab[1]! + ac[2]! * ab[2]!) / l2;
  const q = { r: a.r + t * ab[0]!, g: a.g + t * ab[1]!, b: a.b + t * ab[2]! };
  return { d: distanciaRgb(c, q), t };
};

/** EL COLOR DE UNA REGIÓN ES EL DE SU NÚCLEO, NO EL DE SU ORILLA.
 *
 * MMCQ promedia cajas del cubo de color, y una caja junta el azul marino de
 * la letra con el gris de su orilla suavizada: el "azul" de la paleta sale
 * deslavado (#677080 en vez de #18243f en «unitam»). Aquí cada color se afina
 * con los píxeles que tienen sus ocho vecinos del mismo color —el cuerpo de la
 * letra, no su filo—. Dos vueltas bastan. */
function afinarAlNucleo(
  datos: Uint8ClampedArray | readonly number[],
  ancho: number,
  alto: number,
  iniciales: readonly Rgb[],
  mascara: Mascara | undefined,
): { colores: Rgb[]; nucleo: number[]; asignados: number[]; idx: Int8Array } {
  const total = ancho * alto;
  const idx = new Int8Array(total);
  let colores = [...iniciales];
  let nucleo = colores.map(() => 0);
  let asignados = colores.map(() => 0);
  for (let vuelta = 0; vuelta < 2; vuelta += 1) {
    asignados = colores.map(() => 0);
    const todos = colores.map(() => [0, 0, 0]);
    for (let p = 0; p < total; p += 1) {
      if ((mascara && mascara[p] === false) || (datos[p * 4 + 3] ?? 255) < 128) {
        idx[p] = -1;
        continue;
      }
      const px: Rgb = { r: datos[p * 4] ?? 0, g: datos[p * 4 + 1] ?? 0, b: datos[p * 4 + 2] ?? 0 };
      let mejor = 0;
      let mejorD = Number.POSITIVE_INFINITY;
      for (let c = 0; c < colores.length; c += 1) {
        const d = distanciaRgb(px, colores[c]!);
        if (d < mejorD) {
          mejorD = d;
          mejor = c;
        }
      }
      idx[p] = mejor;
      asignados[mejor]! += 1;
      todos[mejor]![0]! += px.r;
      todos[mejor]![1]! += px.g;
      todos[mejor]![2]! += px.b;
    }
    const suma = colores.map(() => [0, 0, 0]);
    nucleo = colores.map(() => 0);
    for (let y = 1; y < alto - 1; y += 1)
      for (let x = 1; x < ancho - 1; x += 1) {
        const p = y * ancho + x;
        const c = idx[p]!;
        if (c < 0) continue;
        let igual = true;
        for (let dy = -1; dy <= 1 && igual; dy += 1)
          for (let dx = -1; dx <= 1; dx += 1)
            if (idx[p + dy * ancho + dx] !== c) {
              igual = false;
              break;
            }
        if (!igual) continue;
        nucleo[c]! += 1;
        suma[c]![0]! += datos[p * 4] ?? 0;
        suma[c]![1]! += datos[p * 4 + 1] ?? 0;
        suma[c]![2]! += datos[p * 4 + 2] ?? 0;
      }
    /* Una raya de dos píxeles no tiene núcleo: ningún píxel suyo tiene sus
     * ocho vecinos del mismo color. Ahí vale el promedio de lo que se le
     * asignó, que en una raya nítida es exactamente su color. */
    colores = colores.map((c, i) =>
      nucleo[i]! >= 12
        ? {
            r: Math.round(suma[i]![0]! / nucleo[i]!),
            g: Math.round(suma[i]![1]! / nucleo[i]!),
            b: Math.round(suma[i]![2]! / nucleo[i]!),
          }
        : asignados[i]! > 0
          ? {
              r: Math.round(todos[i]![0]! / asignados[i]!),
              g: Math.round(todos[i]![1]! / asignados[i]!),
              b: Math.round(todos[i]![2]! / asignados[i]!),
            }
          : c,
    );
  }
  return { colores, nucleo, asignados, idx };
}

/** I6 · DOS COLORES QUE EL OJO NO SEPARA SON UN HILO (lógica v19). Tras las
 *  reglas RGB de `elegirK`, los colores que quedan se agrupan por enlace
 *  COMPLETO a ΔE00 ≤ este umbral (el mismo `agruparEnClusters` del mapa de
 *  hilos, con la métrica del mapa y no la euclidiana RGB). 10 es
 *  `DELTA_E_OTRO_COLOR` de `hilos-mapa.ts`: debajo de eso el producto ya dice
 *  «es el mismo color». No se sube a 20 (el de los hilos): en el vector fundir
 *  dos colores borra la frontera entre dos regiones, y un azul marino sobre
 *  negro dejaría de verse. Calibración (86 casos): exacto 69 → 72, de más
 *  10 → 6, de menos 7 → 8. */
export const DELTA_E00_MISMO_COLOR_DEL_VECTOR = DELTA_E_OTRO_COLOR;

/** I6 · UN COLOR SIN CUERPO NO ES UN HILO. Peso de un color = sus píxeles de
 *  núcleo (los ocho vecinos del mismo color: sin la orilla ni el antialias)
 *  sobre el núcleo de todos. Por debajo de esta parte, y si además su núcleo
 *  es menos de la mitad de lo que se le asignó (es casi todo orilla), se
 *  funde en el color vivo más cercano por ΔE00. Una raya fina pero nítida
 *  (núcleo ≥ la mitad de lo suyo, o asignado ≥ `GANANCIA_MINIMA_DEL_CODO`)
 *  no se toca, ni un color sin pariente a ΔE00 ≤ 20. En calibración no movió
 *  ningún caso (es red de seguridad); sin el requisito de pariente borraba
 *  una raya fina de otro color y rompía `reglas-vector-basico`. */
export const PESO_MINIMO_DEL_NUCLEO = 0.02;

function reduccionPerceptual(
  vivos: readonly number[],
  afinado: { colores: Rgb[]; nucleo: number[]; asignados: number[] },
  fuera: Set<number>,
  descartar: (i: number, motivo: DescarteDeColor["motivo"]) => void,
  deltaE00: number,
  pesoMinimo: number,
): void {
  let quedan = [...vivos];
  if (quedan.length < 2) return;
  if (deltaE00 > 0) {
    /* Enlace COMPLETO, como `agruparEnClusters`, pero sobre índices: el
     * dominante de cada grupo es el de más núcleo y los demás salen como
     * «repetido». */
    const labs = quedan.map((i) => aLab(afinado.colores[i]!));
    let grupos = quedan.map((_, k) => [k]);
    const lejania = (a: number[], b: number[]) => {
      let m = 0;
      for (const x of a) for (const y of b) m = Math.max(m, deltaE2000Lab(labs[x]!, labs[y]!));
      return m;
    };
    for (;;) {
      let mejor = Infinity;
      let a = -1;
      let b = -1;
      for (let x = 0; x < grupos.length; x += 1)
        for (let y = x + 1; y < grupos.length; y += 1) {
          const d = lejania(grupos[x]!, grupos[y]!);
          if (d < mejor) [mejor, a, b] = [d, x, y];
        }
      if (a < 0 || mejor > deltaE00) break;
      grupos[a] = [...grupos[a]!, ...grupos[b]!];
      grupos = grupos.filter((_, k) => k !== b);
    }
    for (const g of grupos) {
      if (g.length < 2) continue;
      const idx = g.map((k) => quedan[k]!);
      const dominante = idx.reduce((x, y) =>
        afinado.nucleo[y]! > afinado.nucleo[x]! ||
        (afinado.nucleo[y]! === afinado.nucleo[x]! && afinado.asignados[y]! > afinado.asignados[x]!)
          ? y
          : x,
      );
      for (const i of idx)
        if (i !== dominante) {
          fuera.add(i);
          descartar(i, "repetido");
        }
    }
    quedan = quedan.filter((i) => !fuera.has(i));
  }
  if (pesoMinimo > 0 && quedan.length >= 2) {
    const totalNucleo = quedan.reduce((s, i) => s + afinado.nucleo[i]!, 0) || 1;
    const totalAsignado = quedan.reduce((s, i) => s + afinado.asignados[i]!, 0) || 1;
    const porPeso = [...quedan].sort((a, b) => afinado.nucleo[a]! - afinado.nucleo[b]!);
    for (const i of porPeso) {
      if (quedan.length - [...quedan].filter((j) => fuera.has(j)).length < 2) break;
      const peso = afinado.nucleo[i]! / totalNucleo;
      const casiTodoOrilla = afinado.nucleo[i]! < 0.5 * afinado.asignados[i]!;
      const chico = afinado.asignados[i]! / totalAsignado < GANANCIA_MINIMA_DEL_CODO;
      if (peso >= pesoMinimo || !casiTodoOrilla || !chico) continue;
      /* Sólo si tiene pariente: un color vivo a ΔE00 ≤ 20 (el umbral de «otro
       * hilo» del logotipo). Una raya fina de OTRO color es forma del cliente
       * y se queda (`reglas-vector-basico`: el trazo delgado no se borra). */
      const pariente = quedan.some(
        (j) =>
          j !== i &&
          !fuera.has(j) &&
          deltaE2000Lab(aLab(afinado.colores[i]!), aLab(afinado.colores[j]!)) <=
            DELTA_E_OTRO_HILO_DEL_LOGO,
      );
      if (!pariente) continue;
      fuera.add(i);
      descartar(i, "poco");
    }
  }
}

/** Cuántos colores tiene de verdad este logotipo, y cuáles.
 *
 * LOS CANDIDATOS Y SU ORDEN SALEN DEL MOTOR DEL ERP. Lo que se decide aquí:
 *
 *  1. QUÉ ENTRA: todo color que aporte al menos `GANANCIA_MINIMA_DEL_CODO`,
 *     esté donde esté en la lista. Antes se cortaba en el PRIMER color bajo el
 *     umbral, pero el orden del ERP es por conteo × volumen, no por población
 *     (`logo-imagen.ts` lo documenta): en una foto del escudo el azul —60 % del
 *     arte— venía séptimo, detrás de uno de 0.7 %, y el vector salía sin azul.
 *  2. DE QUÉ COLOR: el del núcleo de su región (`afinarAlNucleo`).
 *  3. QUÉ SE VA: un color con poco núcleo que cae en la recta entre otros dos
 *     es la orilla suavizada entre ellos, no un hilo; y dos que quedaron
 *     iguales tras afinarse son uno. Cada descarte queda en `descartes`.
 *
 * DESVIACIÓN DECLARADA: con esto la paleta del VECTOR ya no es la del ERP. La
 * sugerencia de hilos que ve mostrador sigue saliendo del motor del ERP sin
 * tocar (`paletaDelErp` en `logo-imagen.ts`); aquí se decide de qué color se
 * rellena cada región del vector, y ahí lo que manda es que sea el color del
 * logotipo. */
export function elegirK(
  datos: Uint8ClampedArray | readonly number[],
  ancho: number,
  alto: number,
  opciones: {
    mascara?: Mascara;
    fondoReal?: Rgb | null;
    /** Sólo para medir (laboratorio I6): umbrales de `reduccionPerceptual`
     *  distintos de los con nombre. `deltaE00: 0` la apaga. */
    reduccion?: { deltaE00?: number; pesoMinimo?: number };
  } = {},
): EleccionDeK {
  /* LA MÁSCARA, A SABIENDAS. El ERP le pasa a ColorThief el bitmap COMPLETO
   * (`AccionesLogotipos.cs:3481-3484`): el fondo compite como hilo. Cuando la
   * persona ya decidió quitar el fondo, ese fondo no es arte; `colorthief.ts`
   * dejó `soloLogotipo` para este caso. */
  const cuantizados = paletaColorThief(datos, ancho, alto, {
    colorCount: COLOR_COUNT_DEL_ERP,
    quality: QUALITY_DEL_ERP,
    ignoreWhite: false,
    ...(opciones.mascara ? { soloLogotipo: mascaraDe(ancho, alto, opciones.mascara) } : {}),
  });

  const crudos = sinRepetidos(cuantizados);
  /* El fondo (lo que la máscara quitó) cuenta como extremo de una mezcla: la
   * orilla entre la letra y el fondo quitado también es un tono intermedio. */
  let fondo: Rgb | null = null;
  /* EL FONDO REAL (lógica v4). Cuando la imagen llega ya recortada sin fondo
   * (`ajustarAlContorno`), lo de fuera de la máscara es transparente con RGB
   * (0,0,0): promediarlo da NEGRO y el halo hacia el papel no tiene padre. Por
   * eso quien quitó el fondo pasa aquí su color medido antes del recorte
   * (`colorDelFondoQuitado`). Sin él, el promedio de siempre. */
  if (opciones.mascara && opciones.fondoReal) fondo = { ...opciones.fondoReal };
  else if (opciones.mascara) {
    let fr = 0;
    let fg = 0;
    let fb = 0;
    let fn = 0;
    for (let p = 0; p < ancho * alto; p += 1) {
      if (opciones.mascara[p] !== false) continue;
      fr += datos[p * 4] ?? 0;
      fg += datos[p * 4 + 1] ?? 0;
      fb += datos[p * 4 + 2] ?? 0;
      fn += 1;
    }
    if (fn > 0) fondo = { r: fr / fn, g: fg / fn, b: fb / fn };
  }
  /* 0 · Tonos → grupos, y fuera las mezclas de borde, ANTES del umbral. El
   * fondo entra a `fundirMezclas` como padre virtual (nunca es mezcla: pesa
   * más que todos) y sale al final con lo que se haya fundido en él. */
  const tonos = agruparTonos(crudos, DELTA_E_GRUPO_DEL_CODO);
  const fondoVirtual = fondo
    ? { color: fondo, poblacion: Number.MAX_SAFE_INTEGER, tonosFundidos: 0 }
    : null;
  const unicos = fundirMezclas(fondoVirtual ? [...tonos, fondoVirtual] : tonos)
    .filter((t) => t.color !== fondo)
    .map((t) => ({ color: t.color, poblacion: t.poblacion }));
  if (unicos.length === 0) {
    return {
      k: 0,
      paleta: [],
      aporte: [],
      descartes: [],
      motivo: "La imagen no tiene ningún píxel que mirar.",
    };
  }

  const total = unicos.reduce((s, c) => s + c.poblacion, 0) || 1;
  const aporte = unicos.map((c) => c.poblacion / total);
  const descartes: DescarteDeColor[] = [];

  /* 1 · Qué entra. Con el fondo quitado un logotipo puede ser de UN color; con
   * el fondo puesto, el fondo es uno de ellos y el mínimo son dos. */
  const minimo = Math.min(opciones.mascara ? 1 : K_MINIMO, unicos.length);
  let elegidos = unicos.map((_, i) => i).filter((i) => aporte[i]! >= GANANCIA_MINIMA_DEL_CODO);
  const porAporte = unicos.map((_, i) => i).sort((a, b) => aporte[b]! - aporte[a]!);
  for (const i of porAporte) {
    if (elegidos.length >= minimo) break;
    if (!elegidos.includes(i)) elegidos.push(i);
  }
  if (elegidos.length > K_MAXIMO) {
    const quedan = new Set(porAporte.filter((i) => elegidos.includes(i)).slice(0, K_MAXIMO));
    for (const i of elegidos)
      if (!quedan.has(i))
        descartes.push({ color: unicos[i]!.color, aporte: aporte[i]!, motivo: "tope" });
    elegidos = elegidos.filter((i) => quedan.has(i));
  }
  elegidos.sort((a, b) => a - b); // el orden del ERP
  for (let i = 0; i < unicos.length; i += 1)
    if (!elegidos.includes(i) && aporte[i]! < GANANCIA_MINIMA_DEL_CODO)
      descartes.push({ color: unicos[i]!.color, aporte: aporte[i]!, motivo: "poco" });

  /* 2 · De qué color. */
  const afinado = afinarAlNucleo(
    datos,
    ancho,
    alto,
    elegidos.map((i) => unicos[i]!.color),
    opciones.mascara,
  );

  /* 3 · Qué se va. El fondo (calculado arriba) sigue contando como extremo. */
  const vivos = afinado.colores.map((_, i) => i);
  const fuera = new Set<number>();
  // Repetidos: gana el de más núcleo.
  for (const a of vivos)
    for (const b of vivos) {
      if (a >= b || fuera.has(a) || fuera.has(b)) continue;
      if (distanciaRgb(afinado.colores[a]!, afinado.colores[b]!) < 24) {
        const pierde = afinado.nucleo[a]! >= afinado.nucleo[b]! ? b : a;
        fuera.add(pierde);
        descartes.push({
          color: afinado.colores[pierde]!,
          aporte: aporte[elegidos[pierde]!]!,
          motivo: "repetido",
        });
      }
    }
  /* Variaciones de un mismo color: un tono que aparece salpicado DENTRO de la
   * región de otro parecido —el rojo que el JPEG corrió a otro rojo en bloques
   * de 8×8— es el mismo hilo. Se funde si al menos 70 % de su orilla toca a ese
   * otro color y están a menos de 60 de distancia. Un punto rojo sobre azul no
   * se toca: están lejos. */
  {
    const toca = afinado.colores.map(() => afinado.colores.map(() => 0));
    const orilla = afinado.colores.map(() => 0);
    const { idx } = afinado;
    for (let y = 0; y < alto; y += 1)
      for (let x = 0; x < ancho; x += 1) {
        const p = y * ancho + x;
        const c = idx[p]!;
        if (c < 0) continue;
        for (const q of [x > 0 ? p - 1 : -1, x < ancho - 1 ? p + 1 : -1, p - ancho, p + ancho]) {
          if (q < 0 || q >= ancho * alto) continue;
          const d = idx[q]!;
          if (d === c) continue;
          orilla[c]! += 1;
          if (d >= 0) toca[c]![d]! += 1;
        }
      }
    const porTamano = [...vivos].sort((a, b) => afinado.asignados[a]! - afinado.asignados[b]!);
    for (const c of porTamano) {
      if (fuera.has(c) || orilla[c]! === 0) continue;
      for (const d of vivos) {
        if (d === c || fuera.has(d) || afinado.asignados[d]! <= afinado.asignados[c]!) continue;
        if (distanciaRgb(afinado.colores[c]!, afinado.colores[d]!) >= 60) continue;
        if (toca[c]![d]! / orilla[c]! < 0.7) continue;
        fuera.add(c);
        descartes.push({
          color: afinado.colores[c]!,
          aporte: aporte[elegidos[c]!]!,
          motivo: "repetido",
        });
        break;
      }
    }
  }
  // Mezclas: poco núcleo y en la recta entre otros dos (o entre otro y el fondo).
  const fraccionDeNucleo = (i: number) => afinado.nucleo[i]! / Math.max(1, afinado.asignados[i]!);
  const porNucleo = [...vivos].sort((a, b) => fraccionDeNucleo(a) - fraccionDeNucleo(b));
  for (const c of porNucleo) {
    if (fuera.has(c) || fraccionDeNucleo(c) >= NUCLEO_MINIMO_DE_UNA_REGION) continue;
    const quedan = vivos.filter((i) => i !== c && !fuera.has(i));
    if (quedan.length === 0) continue;
    const extremos: Rgb[] = [...quedan.map((i) => afinado.colores[i]!), ...(fondo ? [fondo] : [])];
    let esMezcla = false;
    for (let a = 0; a < extremos.length && !esMezcla; a += 1)
      for (let b = a + 1; b < extremos.length && !esMezcla; b += 1) {
        const { d, t } = distanciaASegmento(afinado.colores[c]!, extremos[a]!, extremos[b]!);
        /* Un color casi sin núcleo (menos de 10 %) es orilla aunque quede
         * pegado a uno de los extremos: la rampa del antialias empieza ahí. */
        const margen = fraccionDeNucleo(c) < 0.1 ? 0.02 : 0.08;
        if (
          t > margen &&
          t < 1 - margen &&
          d < 14 + 0.08 * distanciaRgb(extremos[a]!, extremos[b]!)
        )
          esMezcla = true;
      }
    if (esMezcla) {
      fuera.add(c);
      descartes.push({
        color: afinado.colores[c]!,
        aporte: aporte[elegidos[c]!]!,
        motivo: "mezcla",
      });
    }
  }

  /* Orilla sin padre (lógica v8). Desde la v4 los tonos se agrupan antes del
   * umbral, y el anillo que el JPEG o el reescalado dejan alrededor de un color
   * —más oscuro que él, así que no cae en la recta hacia nadie— suma en un
   * grupo más del 3 % que antes, partido en cajas, nunca alcanzaba. Un color
   * casi sin núcleo que sobrevive a las mezclas y queda a menos de 60 de otro
   * con más píxeles es ese anillo: el mismo hilo. */
  for (const c of porNucleo) {
    if (fuera.has(c) || fraccionDeNucleo(c) >= NUCLEO_MINIMO_DE_UNA_REGION) continue;
    const tienePadre = vivos.some(
      (d) =>
        d !== c &&
        !fuera.has(d) &&
        afinado.asignados[d]! > afinado.asignados[c]! &&
        distanciaRgb(afinado.colores[c]!, afinado.colores[d]!) < 60,
    );
    if (!tienePadre) continue;
    fuera.add(c);
    descartes.push({
      color: afinado.colores[c]!,
      aporte: aporte[elegidos[c]!]!,
      motivo: "repetido",
    });
  }

  /* 4 · Reducción perceptual (lógica v19, I6). */
  reduccionPerceptual(
    vivos.filter((i) => !fuera.has(i)),
    afinado,
    fuera,
    (i, motivo) =>
      descartes.push({ color: afinado.colores[i]!, aporte: aporte[elegidos[i]!]!, motivo }),
    opciones.reduccion?.deltaE00 ?? DELTA_E00_MISMO_COLOR_DEL_VECTOR,
    opciones.reduccion?.pesoMinimo ?? PESO_MINIMO_DEL_NUCLEO,
  );
  const paleta = vivos.filter((i) => !fuera.has(i)).map((i) => afinado.colores[i]!);
  const mezclas = descartes.filter((d) => d.motivo === "mezcla").length;
  const motivo =
    `El motor de color del ERP propuso ${crudos.length} color(es), agrupados en ${unicos.length} tono(s); ` +
    `${elegidos.length} aportan al menos ` +
    `${(GANANCIA_MINIMA_DEL_CODO * 100).toFixed(0)} % del arte` +
    (mezclas
      ? `, y ${mezclas} de ésos eran la orilla suavizada entre otros dos (no se bordan)`
      : "") +
    `. Quedan ${paleta.length}, cada uno con el color del cuerpo de su región.`;

  return { k: paleta.length, paleta, aporte, descartes, motivo };
}

/* ── 3. Colores planos ───────────────────────────────────────────────────── */

/** Reasigna cada píxel a su color de la paleta. **Sin difuminado y sin
 *  antialiasing**: un píxel sale exactamente igual a uno de los colores de la
 *  paleta o sale transparente, nunca a medio camino. Eso es lo que convierte la
 *  foto en arte plano y lo que hace que el trazo no produzca halos.
 *
 * La distancia es `distanciaRgb`, la misma euclidiana que usa el ERP para
 * emparejar hilos: un solo criterio de "se parece" en todo el producto.
 *
 * Lo que la máscara marca como fondo sale con alfa 0. Si no hay máscara, todo
 * es logotipo. */
export function aplanarAPaleta(
  datos: Uint8ClampedArray | readonly number[],
  ancho: number,
  alto: number,
  paleta: readonly Rgb[],
  opciones: { mascara?: Mascara } = {},
): { data: Uint8ClampedArray; pixelesPorColor: number[]; transparentes: number } {
  const total = ancho * alto;
  const salida = new Uint8ClampedArray(total * 4);
  const pixelesPorColor = paleta.map(() => 0);
  let transparentes = 0;

  for (let p = 0; p < total; p += 1) {
    const i = p * 4;
    const esFondo = opciones.mascara ? opciones.mascara[p] === false : false;
    const alfa = datos[i + 3] ?? 255;

    if (esFondo || alfa < 128 || paleta.length === 0) {
      salida[i] = 0;
      salida[i + 1] = 0;
      salida[i + 2] = 0;
      salida[i + 3] = 0;
      transparentes += 1;
      continue;
    }

    const pixel: Rgb = { r: datos[i] ?? 0, g: datos[i + 1] ?? 0, b: datos[i + 2] ?? 0 };
    let mejor = 0;
    let mejorD = Number.POSITIVE_INFINITY;
    for (let c = 0; c < paleta.length; c += 1) {
      const color = paleta[c];
      if (!color) continue;
      const d = distanciaRgb(pixel, color);
      if (d < mejorD) {
        mejorD = d;
        mejor = c;
      }
    }
    const elegido = paleta[mejor];
    if (!elegido) continue;
    salida[i] = elegido.r;
    salida[i + 1] = elegido.g;
    salida[i + 2] = elegido.b;
    salida[i + 3] = 255;
    pixelesPorColor[mejor] = (pixelesPorColor[mejor] ?? 0) + 1;
  }

  quitarRebabas(datos, ancho, alto, paleta, salida, pixelesPorColor);
  return { data: salida, pixelesPorColor, transparentes };
}

/** SIN REBABAS. En la orilla entre dos colores, el antialias deja píxeles a
 *  medio camino, y el más cercano de la paleta puede ser un TERCER color: una
 *  raya de rojo de un píxel entre el oro y el azul del escudo. Eso no es arte,
 *  es una rebaba, y bordada es un hilo más. Un píxel de orilla cuyo color cae
 *  en la recta entre dos colores que tiene de vecinos —y que no es ninguno de
 *  los dos— se reasigna al más cercano de esos dos. Lo que no es mezcla de sus
 *  vecinos (una raya roja de verdad entre blanco y blanco) no se toca. */
function quitarRebabas(
  datos: Uint8ClampedArray | readonly number[],
  ancho: number,
  alto: number,
  paleta: readonly Rgb[],
  salida: Uint8ClampedArray,
  pixelesPorColor: number[],
): void {
  if (paleta.length < 3) return;
  const total = ancho * alto;
  const idx = new Int8Array(total).fill(-1);
  const llave = (i: number) =>
    (salida[i * 4]! << 16) | (salida[i * 4 + 1]! << 8) | salida[i * 4 + 2]!;
  const indice = new Map(paleta.map((c, i) => [(c.r << 16) | (c.g << 8) | c.b, i] as const));
  for (let p = 0; p < total; p += 1) if (salida[p * 4 + 3]) idx[p] = indice.get(llave(p)) ?? -1;
  const cambios: [number, number][] = [];
  for (let y = 1; y < alto - 1; y += 1)
    for (let x = 1; x < ancho - 1; x += 1) {
      const p = y * ancho + x;
      const propio = idx[p]!;
      if (propio < 0) continue;
      const vecinos = new Set<number>();
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const v = idx[p + dy * ancho + dx]!;
          if (v >= 0 && v !== propio) vecinos.add(v);
        }
      if (vecinos.size < 2) continue;
      const px: Rgb = { r: datos[p * 4] ?? 0, g: datos[p * 4 + 1] ?? 0, b: datos[p * 4 + 2] ?? 0 };
      const lista = [...vecinos];
      let mejor = -1;
      let mejorD = 20;
      for (let a = 0; a < lista.length; a += 1)
        for (let b = a + 1; b < lista.length; b += 1) {
          const A = paleta[lista[a]!]!;
          const Bc = paleta[lista[b]!]!;
          const ab = [Bc.r - A.r, Bc.g - A.g, Bc.b - A.b];
          const l2 = ab[0]! ** 2 + ab[1]! ** 2 + ab[2]! ** 2;
          if (l2 === 0) continue;
          const t = ((px.r - A.r) * ab[0]! + (px.g - A.g) * ab[1]! + (px.b - A.b) * ab[2]!) / l2;
          if (t <= 0 || t >= 1) continue;
          const d = distanciaRgb(px, {
            r: A.r + t * ab[0]!,
            g: A.g + t * ab[1]!,
            b: A.b + t * ab[2]!,
          });
          if (d < mejorD) {
            mejorD = d;
            mejor = t < 0.5 ? lista[a]! : lista[b]!;
          }
        }
      if (mejor >= 0) cambios.push([p, mejor]);
    }
  for (const [p, c] of cambios) {
    const color = paleta[c]!;
    pixelesPorColor[idx[p]!] = (pixelesPorColor[idx[p]!] ?? 0) - 1;
    pixelesPorColor[c] = (pixelesPorColor[c] ?? 0) + 1;
    salida[p * 4] = color.r;
    salida[p * 4 + 1] = color.g;
    salida[p * 4 + 2] = color.b;
  }
}

/* ── 4. El trazo ─────────────────────────────────────────────────────────── */

/** Cuántos puntos se sacan de cada curva cuadrática al aplanarla a polilínea.
 *
 * POR QUÉ SE APLANAN. La simplificación de `post-proceso.ts` es
 * Ramer-Douglas-Peucker con tolerancia EN MILÍMETROS, y RDP trabaja sobre
 * polilíneas. Mantener las cuadráticas obligaría a una tolerancia en píxeles,
 * que es justo lo que no queremos: el número que importa es "0.15 mm sobre la
 * tela", no "medio píxel de una foto de celular". Cuatro muestras por curva
 * dejan margen de sobra para que RDP decida; lo que sobre, RDP lo quita. */
export const MUESTRAS_POR_CURVA = 4;

function puntosDeSegmentos(segmentos: readonly SegmentoTrazado[]): Punto[] {
  const puntos: Punto[] = [];
  for (const s of segmentos) {
    puntos.push({ x: s.x1, y: s.y1 });
    if (s.type === "Q") {
      for (let i = 1; i < MUESTRAS_POR_CURVA; i += 1) {
        const t = i / MUESTRAS_POR_CURVA;
        const u = 1 - t;
        puntos.push({
          x: u * u * s.x1 + 2 * u * t * s.x2 + t * t * s.x3,
          y: u * u * s.y1 + 2 * u * t * s.y2 + t * t * s.y3,
        });
      }
    }
  }
  return puntos;
}

/** LOS UMBRALES DE VTRACER VAN EN PÍXELES DE LA IMAGEN QUE TRAZA. Se midieron
 *  sobre la foto agrandada ×`sobremuestreo` (×2): `lengthThreshold` 4 son 2 px
 *  de la foto. Sobre la foto agrandada ×f el mismo número sería 4/f px de la
 *  foto, y vtracer seguiría cada ondita del antialias: nodos de más. Aquí se
 *  llevan a la escala nueva para que signifiquen lo mismo en la foto. */
export function umbralesAEscala(
  f: number,
  p: ParametrosVtracer,
): Pick<ParametrosVtracer, "lengthThreshold"> {
  const k = f / Math.max(1, p.sobremuestreo);
  return { lengthThreshold: p.lengthThreshold * k * ESCALA_DE_LARGO };
}
/** Ajuste medido sobre `reglas-vector-vtracer` (ver el reporte del eval). */
export const ESCALA_DE_LARGO = 1;

export type OpcionesDeTrazado = {
  mascara?: Mascara;
  /** El color del fondo que se quitó, medido ANTES del recorte (lógica v4,
   *  `colorDelFondoQuitado`). Las mezclas logo↔fondo se funden en él. */
  fondoReal?: Rgb | null;
  /** Fuerza el número de colores en vez de buscar el codo. */
  k?: number;
  /** Parámetros de vtracer distintos de `PARAMETROS_VTRACER` (para medir). */
  vtracer?: Partial<ParametrosVtracer>;
  /** Fuerza el respaldo (para medir el antes/después). Se marca igual. */
  soloRespaldo?: boolean;
  /** `true` traza con `supermuestreo.ts`. APAGADO POR OMISIÓN — MEDIDO el
   *  2026-09-29 en `reglas-vector-trazo-fiel`, CON y SIN en la misma ventana:
   *  SIN gana en texto limpio (bordado-sans IoU 0.961 contra 0.945) y en el
   *  degradado de 120 px (0.824 contra 0.791; nodos 186 contra 374). Sólo el
   *  escudo mejora (Hausdorff 2.25 → 1.03). No se enciende hasta ganar. */
  supermuestreo?: boolean;
};

/** El trazo completo: elegir k, aplanar a esos colores, y sacar los contornos.
 *
 * `datos` viene en RGBA por renglones, igual que `ImageData.data`. El módulo es
 * puro: no toca canvas ni DOM, así que corre igual en el navegador y en las
 * pruebas. */
export function trazar(
  datos: Uint8ClampedArray | readonly number[],
  ancho: number,
  alto: number,
  opciones: OpcionesDeTrazado = {},
): Trazo {
  const eleccion = elegirK(datos, ancho, alto, opciones);
  const k =
    opciones.k === undefined
      ? eleccion.k
      : Math.max(0, Math.min(opciones.k, eleccion.paleta.length || eleccion.k));
  const paleta = eleccion.paleta.slice(0, k);

  if (paleta.length === 0 || ancho === 0 || alto === 0) {
    return {
      anchoPx: ancho,
      altoPx: alto,
      paleta: [],
      capas: [],
      k: 0,
      aporte: eleccion.aporte,
      descartes: eleccion.descartes,
      motivoDeColor: eleccion.motivo,
      motor: "vtracer",
      motorDetalle: "sin trazar: no hubo colores",
      aplanado: null,
    };
  }

  const plano = aplanarAPaleta(datos, ancho, alto, paleta, opciones);
  const aplanado = { data: plano.data, width: ancho, height: alto };
  const comun = {
    anchoPx: ancho,
    altoPx: alto,
    paleta,
    k: paleta.length,
    aporte: eleccion.aporte,
    descartes: eleccion.descartes,
    motivoDeColor: eleccion.motivo,
    aplanado,
  };

  /* LA RUTA BASE ES VTRACER, sobre la imagen ya aplanada. Si su WASM no está
   * cargado o falla, se traza con imagetracerjs y el trazo lo declara. */
  let motivoDelRespaldo: string;
  if (opciones.soloRespaldo) {
    motivoDelRespaldo = "Se pidió el respaldo a propósito (medición).";
  } else {
    try {
      /* SÚPER-MUESTREO (`supermuestreo.ts`): vtracer traza la foto agrandada
       * ×f con bilineal y aplanada DESPUÉS, no el aplanado agrandado por
       * vecino. La orilla queda en el 50 % real del antialias, no en la
       * rejilla de la foto. `sobremuestreo` de vtracer va en 1: ya está. */
      const f =
        opciones.supermuestreo !== true ||
        /* Quien fija el ×N por vecino de vtracer está midiendo ESE trazo
         * (`reglas-vector-vtracer`): se le respeta, sin súper-muestreo. */
        opciones.vtracer?.sobremuestreo !== undefined
          ? 1
          : factorDeSupermuestreo(ancho, alto, datos, opciones.mascara);
      const sm =
        f > 1 ? supermuestrearYAplanar(datos, ancho, alto, paleta, f, opciones.mascara) : null;
      const vt = sm
        ? trazarConVtracer(sm.data, sm.ancho, sm.alto, paleta, sm.pixelesPorColor, {
            ...opciones.vtracer,
            ...umbralesAEscala(sm.factor, { ...PARAMETROS_VTRACER, ...opciones.vtracer }),
            sobremuestreo: 1,
          })
        : trazarConVtracer(
            plano.data,
            ancho,
            alto,
            paleta,
            plano.pixelesPorColor,
            opciones.vtracer,
          );
      if (vt && sm) {
        const k2 = sm.factor * sm.factor;
        const capas = vt.capas.map((c) => ({
          ...c,
          pixeles: c.pixeles / k2,
          contornos: c.contornos.map((o) => ({
            ...o,
            puntos: o.puntos.map((q) => ({ x: q.x / sm.factor, y: q.y / sm.factor })),
          })),
        }));
        return {
          ...comun,
          capas,
          motor: "vtracer",
          motorDetalle: `${vt.motor}; súper-muestreo bilineal ×${sm.factor}${sm.mediana ? ` con mediana 3×3 (grano ${sm.ruido.toFixed(1)})` : ""}, ${sm.ms.toFixed(0)} ms`,
        };
      }
      if (vt) return { ...comun, capas: vt.capas, motor: "vtracer", motorDetalle: vt.motor };
      motivoDelRespaldo = estadoDelVtracer().motivo;
    } catch (e) {
      motivoDelRespaldo = `vtracer falló al trazar: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  /* La paleta que ve imagetracer lleva, al final, el hueco: el color
   * transparente. Como cada píxel ya vale EXACTAMENTE uno de estos colores, la
   * asignación del paquete es exacta y no reinterpreta nada. */
  const pal: ColorRgba[] = paleta.map((c) => ({ r: c.r, g: c.g, b: c.b, a: 255 }));
  const indiceDelHueco = plano.transparentes > 0 ? pal.length : -1;
  if (indiceDelHueco >= 0) pal.push({ r: 0, g: 0, b: 0, a: 0 });

  const td = ImageTracer.imagedataToTracedata(
    { data: plano.data, width: ancho, height: alto },
    {
      pal,
      colorquantcycles: 1,
      pathomit: 0,
      mincolorratio: 0,
      blurradius: 0,
      ltres: 1,
      qtres: 1,
      rightangleenhance: true,
      linefilter: false,
      layering: 0,
    },
  );

  const capas: CapaTrazada[] = [];
  for (let c = 0; c < paleta.length; c += 1) {
    const color = paleta[c];
    const rutas = td.layers[c];
    if (!color || !rutas) continue;
    const contornos: Contorno[] = rutas.map((r) => ({
      puntos: puntosDeSegmentos(r.segments),
      hueco: r.isholepath === true,
    }));
    capas.push({
      rgb: color,
      hex: aHex(color),
      /* DOS PUNTOS, NO TRES. Un píxel suelto sale de imagetracer como un anillo
       * degenerado de dos puntos y área cero. La tentación es tirarlo aquí; se
       * resistió a propósito: eso sería una limpieza silenciosa, y la limpieza
       * de este compilador tiene que dejar acta. Viaja hasta
       * `post-proceso.limpiarRuido`, que lo quita como "mota" Y LO REPORTA. Lo
       * único que no pasa es un contorno de un solo punto, que no es una forma
       * ni con la definición más generosa. */
      contornos: contornos.filter((x) => x.puntos.length >= 2),
      pixeles: plano.pixelesPorColor[c] ?? 0,
    });
  }

  return {
    ...comun,
    capas,
    motor: "imagetracerjs-respaldo",
    motivoDelRespaldo,
    motorDetalle: `imagetracerjs (respaldo): ${motivoDelRespaldo}`,
  };
}

/* ── 5. El SVG en píxeles ────────────────────────────────────────────────── */

/** Una capa `<g>` por color, todavía en píxeles. **No es el entregable**: sirve
 *  para ver el trazo crudo antes de la limpieza y del escalado. El SVG que se
 *  entrega lo arma `post-proceso.ts`, en milímetros. */
export function svgEnPixeles(trazo: Trazo): string {
  const cuerpo = trazo.capas
    .map((capa, i) => {
      const d = capa.contornos
        .map((c) => `M ${c.puntos.map((p) => `${p.x} ${p.y}`).join(" L ")} Z`)
        .join(" ");
      return `<g id="color-${i + 1}" data-hex="${capa.hex}"><path fill="${capa.hex}" fill-rule="evenodd" d="${d}"/></g>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${trazo.anchoPx}" height="${trazo.altoPx}" viewBox="0 0 ${trazo.anchoPx} ${trazo.altoPx}">${cuerpo}</svg>`;
}
