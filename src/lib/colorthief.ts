import { distanciaRgb, hilosDePaleta, type Hilo, type Rgb } from "@/lib/logo-compilador";
import type { Mascara } from "@/lib/logo-trazo";

/* ColorThief · el detector de color del ERP, portado clavo con clavo.
 *
 * POR QUÉ TIENE QUE SER IDÉNTICO Y NO PARECIDO. De esta paleta salen los hilos
 * que se piden a bordado. Un hilo distinto no es un matiz: es una prenda
 * bordada del color equivocado, que se descose o se repone. Mientras el ERP y
 * esta plataforma convivan, la misma imagen tiene que proponer exactamente los
 * mismos hilos en los dos lados; si proponemos otros, quien atiende no sabe cuál
 * de los dos sistemas mintió y termina eligiendo a ojo, que es justo lo que
 * veníamos a quitar.
 *
 * QUÉ HACE EL ERP, literal (`ImageColorDetector.cs:29-40`):
 *   if (image.Width > 1200 || image.Height > 1200) image = ScaleImage(image, 700, 700);
 *   colorThief.GetPalette(image, colorCount: 255, quality: 10, ignoreWhite: false)
 *     .Distinct().Take(N)
 *     .Select(x => ColorHilo.FindClosestColorByRGB(x.Color.R, x.Color.G, x.Color.B))
 *     .GroupBy(x => x.RGB).Select(x => x.First())
 *
 * La librería es `ksemenenko.ColorThief 1.1.1.4` (`Unitam.Utils/packages.config`),
 * el puerto .NET del ColorThief de Lokesh Dhakar: cuantización por corte de
 * mediana modificado (MMCQ) de Leptonica. El algoritmo es público; lo que se
 * porta aquí son sus decisiones exactas, incluidas las rarezas que cambian el
 * resultado y que un reimplementador "limpio" arreglaría sin querer:
 *
 *   1. El mínimo/máximo de la caja inicial usa `else if` (`Mmcq.VboxFromPixels`),
 *      así que la caja puede quedar más chica que los datos. Está así en el
 *      original de JavaScript y así se queda.
 *   2. `GetColorMap` hace `--colorCount` antes de cuantizar: pedir 255 cuantiza
 *      a 254 (`ColorThief.cs`, `GetColorMap`).
 *   3. El promedio de cada caja es el CENTRO del cubo de 5 bits, no el color
 *      real: un rojo puro (255,0,0) sale como rgb(252,4,4).
 *   4. La paleta NO sale ordenada por población: sale por `conteo × volumen`
 *      descendente (`Mmcq.Quantize` termina ordenando con `ComparatorProduct` y
 *      luego `pq.Reverse()`). Un color minoritario que ocupe una caja grande le
 *      gana al mayoritario que quedó en una caja de un solo cubo. Es contrario
 *      a la intuición y es lo que el ERP hace hoy.
 *   5. `.Distinct()` sobre `List<QuantizedColor>` NO deduplica: `QuantizedColor`
 *      es una clase sin `Equals`/`GetHashCode` propios, así que compara por
 *      referencia y la llamada es un no-op. La paleta puede traer el mismo color
 *      repetido decenas de veces, y esos repetidos se llevan lugares del
 *      `Take(N)`. Quien deduplica de verdad es el `GroupBy(x => x.RGB)` final,
 *      y lo hace sobre el HILO, no sobre el color detectado.
 *
 * ESTE MÓDULO ES PURO. Sin canvas, sin DOM, sin red: recibe los píxeles ya
 * leídos. Así se prueba sin navegador, que es como se comprueba que coincide.
 *
 * LO ÚNICO QUE NO SE PUDO IGUALAR AL 100 %, declarado y no escondido:
 *
 *   · PENDIENTE DE CONFIRMAR · el orden de los EMPATES. `List<T>.Sort` de .NET
 *     es introsort y NO es estable; `Array.prototype.sort` de JavaScript sí lo
 *     es. Cuando varias cajas empatan en `conteo × volumen` —cosa que pasa
 *     siempre, porque las cajas fantasma empatan todas en cero— el orden
 *     relativo entre ellas puede salir distinto. En la práctica casi no muerde:
 *     las cajas empatadas en cero promedian todas el MISMO color (una sola
 *     variante en los casos probados, tres en el peor), así que el color que
 *     sale en cada posición es el mismo aunque el orden interno cambie. Se
 *     cierra el día que se pueda comparar contra el ERP con imágenes reales.
 *   · PENDIENTE DE CONFIRMAR · el remuestreo bicúbico previo, cuando la imagen
 *     pasa de 1200 px. Ver `tamanoParaDetectar`.
 *
 * LA DISTANCIA no se repite aquí: `ColorHilo.RGBDistance` (`ColorHilo.cs:71-76`)
 * es euclidiana en RGB crudo y ya está en `logo-compilador.ts` como
 * `distanciaRgb`; `FindClosestColorByRGB` (`ColorHilo.cs:56-59`) es
 * `hiloMasCercano`, y el `Take + GroupBy` final es `hilosDePaleta`.
 */

/* ── 1. Las tres constantes del ERP ──────────────────────────────────────── */

/** Los tres parámetros de la llamada del ERP. No son ajustables: son los que
 *  están escritos en `ImageColorDetector.cs:35`. */
export const COLOR_COUNT_DEL_ERP = 255;
export const QUALITY_DEL_ERP = 10;
export const IGNORE_WHITE_DEL_ERP = false;

/* ── 2. El reescalado previo ─────────────────────────────────────────────── */

/** Arriba de esto el ERP encoge antes de detectar (`ImageColorDetector.cs:30`). */
export const LIMITE_ANTES_DE_ESCALAR = 1200;
/** El lado al que cabe (`ImageColorDetector.cs:32`). */
export const LADO_AL_ESCALAR = 700;

/** `ScaleImage` · a qué tamaño hay que traer la imagen antes de detectar color.
 *
 * Réplica exacta de `ImageColorDetector.cs:50-77`: el factor es el menor de
 * `700/ancho` y `700/alto`, y el destino se **trunca**, no se redondea
 * (`(int)(sourceWidth * nPercent)`). Truncar o redondear cambia el tamaño en un
 * píxel y con él el muestreo de `quality`, así que importa.
 *
 * OJO: `logo-imagen.ts` tiene `ladoParaPaleta`, que hace lo mismo pero con
 * `Math.round`. Esta es la versión fiel; aquella no se toca desde aquí.
 *
 * El remuestreo en sí NO se hace aquí (este módulo no toca píxeles nuevos).
 * Quien llame debe reescalar a este tamaño con interpolación bicúbica de alta
 * calidad, que es lo que pide `InterpolationMode.HighQualityBicubic`
 * (`ImageColorDetector.cs:72`).
 *
 * PENDIENTE DE CONFIRMAR: el bicúbico de GDI+ y el de un canvas de navegador no
 * producen los mismos píxeles. Para imágenes de más de 1200 px la coincidencia
 * con el ERP es aproximada, no exacta, y no depende de este módulo. */
export function tamanoParaDetectar(
  ancho: number,
  alto: number,
): { ancho: number; alto: number; seEscala: boolean } {
  if (ancho <= LIMITE_ANTES_DE_ESCALAR && alto <= LIMITE_ANTES_DE_ESCALAR) {
    return { ancho, alto, seEscala: false };
  }
  /* El ERP hace toda esta cuenta en `float` de 32 bits, no en doble
   * (`ImageColorDetector.cs:55-69`), y luego TRUNCA. Con `double` el resultado
   * cambia en un píxel en casos como 1201 × 10, y ese píxel corre el muestreo
   * de `quality`. `Math.fround` es exactamente ese redondeo a 32 bits. */
  const porAncho = Math.fround(LADO_AL_ESCALAR / ancho);
  const porAlto = Math.fround(LADO_AL_ESCALAR / alto);
  const factor = porAlto < porAncho ? porAlto : porAncho;
  return {
    ancho: Math.trunc(Math.fround(ancho * factor)),
    alto: Math.trunc(Math.fround(alto * factor)),
    seEscala: true,
  };
}

/* ── 3. Las constantes de MMCQ ───────────────────────────────────────────── */

/** Bits por canal del espacio reducido: 5 → 32 niveles. `Mmcq.Sigbits`. */
const SIGBITS = 5;
/** Cuánto se corre cada canal para reducirlo. `Mmcq.Rshift` = 8 − 5 = 3. */
const RSHIFT = 8 - SIGBITS;
/** Para volver de índice de cubo a valor de 0-255. `Mmcq.Mult` = 1 << 3 = 8. */
const MULT = 1 << RSHIFT;
/** 32³ celdas de histograma. `Mmcq.Histosize`. */
const HISTOSIZE = 1 << (3 * SIGBITS);
/** 32 posiciones por eje. `Mmcq.VboxLength`. */
const VBOX_LENGTH = 1 << SIGBITS;
/** Qué parte de las cajas se genera en la primera vuelta (por población).
 *  `Mmcq.FractByPopulation`. */
const FRACT_BY_POPULATION = 0.75;
/** Tope de vueltas de cada pasada. `Mmcq.MaxIterations`. */
const MAX_ITERATIONS = 1000;
/** RGBA: cuatro bytes por píxel. `ColorThief.ColorDepth`. */
const PROFUNDIDAD_COLOR = 4;

/** `Mmcq.GetColorIndex` · dónde vive un color de 5 bits en el histograma. */
export const indiceDeColor = (r: number, g: number, b: number): number =>
  (r << (2 * SIGBITS)) + (g << SIGBITS) + b;

/* ── 4. Aritmética de C#, que no es la de JavaScript ─────────────────────── */

/** División entera de C#: trunca hacia cero. */
const divEntera = (a: number, b: number): number => Math.trunc(a / b);

/** `Convert.ToInt32(double)` · redondeo al par ("del banquero"), no el de
 *  `Math.round`. Aparece en `DoCut` (`i - 1 - left / 2.0`) y en `VBox.Avg`.
 *  Con 2.5 da 2 y con 3.5 da 4; `Math.round` daría 3 y 4. */
export function aEnteroDeCSharp(v: number): number {
  const piso = Math.floor(v);
  const resto = v - piso;
  if (resto > 0.5) return piso + 1;
  if (resto < 0.5) return piso;
  return piso % 2 === 0 ? piso : piso + 1;
}

/** `(byte)entero` de C# sin `checked`: se queda con los 8 bits bajos.
 *  `CMap.FromRgb` castea así, y sí llega a desbordarse: una caja vacía puede
 *  promediar 256, que sale como 0. */
const aByte = (v: number): number => ((Math.trunc(v) % 256) + 256) % 256;

/* ── 5. El muestreo de píxeles ───────────────────────────────────────────── */

export type OpcionesPaleta = {
  /** Lo que el ERP manda como `colorCount`. Por omisión 255. */
  colorCount?: number;
  /** Uno de cada `quality` píxeles. Por omisión 10. */
  quality?: number;
  /** Si los casi-blancos se descartan. El ERP manda `false`. */
  ignoreWhite?: boolean;
  /** NO ES DEL ERP. El ERP le pasa el bitmap completo del `pictureEdit`
   *  (`AccionesLogotipos.cs:3481-3484`): no hay máscara, el fondo compite como
   *  hilo. Esto existe sólo para el día que se decida a sabiendas limitar la
   *  paleta al logotipo; con esto puesto la paleta YA NO coincide con el ERP.
   *  Filtra en el mismo punto que el alfa y el blanco, así que no mueve las
   *  posiciones que `quality` muestrea. */
  soloLogotipo?: Mascara;
};

/** `GetIntFromPixel` + `ConvertPixels` · los píxeles que MMCQ va a ver.
 *
 * DOS DETALLES QUE CAMBIAN EL RESULTADO:
 *
 *  · EL ORDEN ES POR COLUMNAS. `GetIntFromPixel` recorre `x` por fuera y `y`
 *    por dentro (`ColorThief.Desktop.v45/ColorThief.cs`), así que el píxel
 *    número `i` del muestreo es el de la columna `i / alto`, renglón `i % alto`.
 *    Un `ImageData` de navegador viene por renglones. Con `quality: 10` eso
 *    decide qué píxeles se miran y cuáles no.
 *  · EL ALFA SE FILTRA SIEMPRE: `a >= 125`, independientemente de `ignoreWhite`.
 *    Y el descarte de blancos es `r > 250 && g > 250 && b > 250`, estrictamente
 *    mayor, sobre los tres canales a la vez.
 *
 * Recibe `datos` en RGBA por renglones, tal como lo entrega un `ImageData`. */
function muestrearPixeles(
  datos: Uint8ClampedArray | readonly number[],
  ancho: number,
  alto: number,
  quality: number,
  ignoreWhite: boolean,
  soloLogotipo?: Mascara,
): number[][] {
  if (ancho <= 0 || alto <= 0) return [];
  // `if (quality < 1) quality = DefaultQuality;` en `GetPixelsFast`.
  const paso = quality < 1 ? QUALITY_DEL_ERP : Math.trunc(quality);
  const total = ancho * alto;
  if (datos.length !== total * PROFUNDIDAD_COLOR) {
    throw new Error(
      `Los píxeles no cuadran con el tamaño: ${datos.length} bytes para ${ancho} × ${alto}.`,
    );
  }

  const muestra: number[][] = [];
  for (let i = 0; i < total; i += paso) {
    const x = divEntera(i, alto);
    const y = i % alto;
    const indice = y * ancho + x;
    const p = indice * PROFUNDIDAD_COLOR;
    const r = datos[p] ?? 0;
    const g = datos[p + 1] ?? 0;
    const b = datos[p + 2] ?? 0;
    const a = datos[p + 3] ?? 0;
    if (a >= 125 && !(ignoreWhite && r > 250 && g > 250 && b > 250)) {
      if (soloLogotipo && !soloLogotipo.tinta(indice)) continue;
      muestra.push([r, g, b]);
    }
  }
  return muestra;
}

/* ── 6. La caja (VBox) ───────────────────────────────────────────────────── */

/** Una caja en el espacio RGB de 5 bits. `VBox.cs`.
 *
 * El conteo, el volumen y el promedio se calculan una vez y se guardan, igual
 * que allá: una caja recién clonada nace sin nada guardado, y por eso `DoCut`
 * puede moverle los bordes al clon sin ensuciar el cálculo. */
class Caja {
  r1: number;
  r2: number;
  g1: number;
  g2: number;
  b1: number;
  b2: number;
  private readonly histo: Int32Array;
  private conteo: number | null = null;
  private volumen: number | null = null;
  private promedio: Rgb | null = null;

  constructor(
    r1: number,
    r2: number,
    g1: number,
    g2: number,
    b1: number,
    b2: number,
    histo: Int32Array,
  ) {
    this.r1 = r1;
    this.r2 = r2;
    this.g1 = g1;
    this.g2 = g2;
    this.b1 = b1;
    this.b2 = b2;
    this.histo = histo;
  }

  /** `VBox.Volume`. Puede salir cero o negativo cuando la caja quedó vacía
   *  (`r1 > r2`), y así se usa en la comparación: no se corrige. */
  volumenDe(): number {
    if (this.volumen === null) {
      this.volumen = (this.r2 - this.r1 + 1) * (this.g2 - this.g1 + 1) * (this.b2 - this.b1 + 1);
    }
    return this.volumen;
  }

  /** `VBox.Count` · cuántos píxeles muestreados caen dentro. */
  conteoDe(): number {
    if (this.conteo === null) {
      let n = 0;
      for (let i = this.r1; i <= this.r2; i += 1) {
        for (let j = this.g1; j <= this.g2; j += 1) {
          for (let k = this.b1; k <= this.b2; k += 1) {
            n += this.histo[indiceDeColor(i, j, k)] ?? 0;
          }
        }
      }
      this.conteo = n;
    }
    return this.conteo;
  }

  /** `VBox.Clone`. Comparte el histograma y no hereda nada calculado. */
  copia(): Caja {
    return new Caja(this.r1, this.r2, this.g1, this.g2, this.b1, this.b2, this.histo);
  }

  /** `VBox.Avg` · el color que representa la caja.
   *
   * NO es el color de ningún píxel: es el centro de masa de los CUBOS, con
   * `(i + 0.5) * 8`. Por eso un rojo puro sale rgb(252,4,4) y nunca rgb(255,0,0).
   * La división final es entera (`rsum / ntot` con enteros en C#).
   *
   * Sin píxeles dentro, el ERP cae a la rama de respaldo y puede devolver 256,
   * que al castear a `byte` se vuelve 0. Se replica: esas cajas fantasma existen
   * en la paleta real y se llevan lugares del `Take(N)`. */
  promedioDe(): Rgb {
    if (this.promedio === null) {
      let ntot = 0;
      let rsum = 0;
      let gsum = 0;
      let bsum = 0;
      for (let i = this.r1; i <= this.r2; i += 1) {
        for (let j = this.g1; j <= this.g2; j += 1) {
          for (let k = this.b1; k <= this.b2; k += 1) {
            const hval = this.histo[indiceDeColor(i, j, k)] ?? 0;
            ntot += hval;
            rsum += aEnteroDeCSharp(hval * (i + 0.5) * MULT);
            gsum += aEnteroDeCSharp(hval * (j + 0.5) * MULT);
            bsum += aEnteroDeCSharp(hval * (k + 0.5) * MULT);
          }
        }
      }
      this.promedio =
        ntot > 0
          ? {
              r: aByte(Math.abs(divEntera(rsum, ntot))),
              g: aByte(Math.abs(divEntera(gsum, ntot))),
              b: aByte(Math.abs(divEntera(bsum, ntot))),
            }
          : {
              r: aByte(Math.abs(divEntera(MULT * (this.r1 + this.r2 + 1), 2))),
              g: aByte(Math.abs(divEntera(MULT * (this.g1 + this.g2 + 1), 2))),
              b: aByte(Math.abs(divEntera(MULT * (this.b1 + this.b2 + 1), 2))),
            };
    }
    return this.promedio;
  }
}

/** `VBoxCountComparer` · ascendente por población. */
const porConteo = (a: Caja, b: Caja): number => {
  const x = a.conteoDe();
  const y = b.conteoDe();
  return x < y ? -1 : x > y ? 1 : 0;
};

/** `VBoxComparer` · ascendente por población × volumen. Este es el que manda en
 *  el orden final de la paleta. */
const porProducto = (a: Caja, b: Caja): number => {
  const x = a.conteoDe() * a.volumenDe();
  const y = b.conteoDe() * b.volumenDe();
  return x < y ? -1 : x > y ? 1 : 0;
};

/* ── 7. El corte por la mediana ──────────────────────────────────────────── */

/** `Mmcq.GetHisto`. Cada canal se recorta a 5 bits con `>> 3` —desplazamiento,
 *  no redondeo: 255 y 248 caen en el mismo cubo—. */
function histograma(pixeles: readonly number[][]): Int32Array {
  const histo = new Int32Array(HISTOSIZE);
  for (const pixel of pixeles) {
    const r = (pixel[0] ?? 0) >> RSHIFT;
    const g = (pixel[1] ?? 0) >> RSHIFT;
    const b = (pixel[2] ?? 0) >> RSHIFT;
    const celda = indiceDeColor(r, g, b);
    histo[celda] = (histo[celda] ?? 0) + 1;
  }
  return histo;
}

/** `Mmcq.VboxFromPixels` · la caja que envuelve todo.
 *
 * LA RAREZA: los `else if`. Si un píxel baja el mínimo, ya no puede subir el
 * máximo en esa misma vuelta, así que la caja inicial puede quedar más apretada
 * que los datos. Está igual en el ColorThief original de JavaScript. Arreglarlo
 * daría otra paleta, así que se deja. */
function cajaInicial(pixeles: readonly number[][], histo: Int32Array): Caja {
  let rmin = 1000000;
  let rmax = 0;
  let gmin = 1000000;
  let gmax = 0;
  let bmin = 1000000;
  let bmax = 0;

  for (const pixel of pixeles) {
    const r = (pixel[0] ?? 0) >> RSHIFT;
    const g = (pixel[1] ?? 0) >> RSHIFT;
    const b = (pixel[2] ?? 0) >> RSHIFT;

    if (r < rmin) rmin = r;
    else if (r > rmax) rmax = r;

    if (g < gmin) gmin = g;
    else if (g > gmax) gmax = g;

    if (b < bmin) bmin = b;
    else if (b > bmax) bmax = b;
  }

  return new Caja(rmin, rmax, gmin, gmax, bmin, bmax, histo);
}

/** `Mmcq.DoCut` · dónde parte el eje elegido.
 *
 * Busca la primera posición cuya suma acumulada pasa la mitad del total (con
 * `total / 2` en división entera), y de ahí se mueve hacia el lado más ancho.
 * Los dos redondeos son distintos y los dos importan: `right / 2` es división
 * entera, y `i - 1 - left / 2.0` pasa por `Convert.ToInt32`, que redondea al par. */
function cortar(
  eje: "r" | "g" | "b",
  caja: Caja,
  sumaParcial: readonly number[],
  sumaRestante: readonly number[],
  total: number,
): [Caja, Caja] {
  const desde = eje === "r" ? caja.r1 : eje === "g" ? caja.g1 : caja.b1;
  const hasta = eje === "r" ? caja.r2 : eje === "g" ? caja.g2 : caja.b2;

  for (let i = desde; i <= hasta; i += 1) {
    if ((sumaParcial[i] ?? -1) > divEntera(total, 2)) {
      const caja1 = caja.copia();
      const caja2 = caja.copia();

      const izquierda = i - desde;
      const derecha = hasta - i;

      let d2 =
        izquierda <= derecha
          ? Math.min(hasta - 1, Math.abs(i + divEntera(derecha, 2)))
          : Math.max(desde, Math.abs(aEnteroDeCSharp(i - 1 - izquierda / 2)));

      // Evitar cajas de conteo cero. El ERP no acota el avance; aquí se acota a
      // la longitud del eje para no salirse del arreglo, que allá sería una
      // excepción y aquí sería leer `undefined` en silencio.
      while ((d2 < 0 || (sumaParcial[d2] ?? -1) <= 0) && d2 < VBOX_LENGTH - 1) d2 += 1;
      let restante = sumaRestante[d2] ?? 0;
      while (restante === 0 && d2 > 0 && (sumaParcial[d2 - 1] ?? -1) > 0) {
        d2 -= 1;
        restante = sumaRestante[d2] ?? 0;
      }

      if (eje === "r") {
        caja1.r2 = d2;
        caja2.r1 = d2 + 1;
      } else if (eje === "g") {
        caja1.g2 = d2;
        caja2.g1 = d2 + 1;
      } else {
        caja1.b2 = d2;
        caja2.b1 = d2 + 1;
      }

      return [caja1, caja2];
    }
  }

  throw new Error("La caja de color no se puede cortar.");
}

/** `Mmcq.MedianCutApply` · parte la caja por su eje más largo.
 *
 * Con un solo píxel dentro devuelve una copia y nada más: la caja vuelve a la
 * cola tal cual, sin que el conteo de colores avance. Es la razón por la que el
 * tope de 1000 vueltas existe. */
function cortePorMediana(histo: Int32Array, caja: Caja): [Caja, Caja | null] | null {
  if (caja.conteoDe() === 0) return null;
  if (caja.conteoDe() === 1) return [caja.copia(), null];

  const anchoR = caja.r2 - caja.r1 + 1;
  const anchoG = caja.g2 - caja.g1 + 1;
  const anchoB = caja.b2 - caja.b1 + 1;
  const mayor = Math.max(anchoR, anchoG, anchoB);

  // −1 significa "no calculado", que no es lo mismo que 0.
  const sumaParcial = new Array<number>(VBOX_LENGTH).fill(-1);
  const sumaRestante = new Array<number>(VBOX_LENGTH).fill(-1);
  let total = 0;

  if (mayor === anchoR) {
    for (let i = caja.r1; i <= caja.r2; i += 1) {
      let suma = 0;
      for (let j = caja.g1; j <= caja.g2; j += 1) {
        for (let k = caja.b1; k <= caja.b2; k += 1) suma += histo[indiceDeColor(i, j, k)] ?? 0;
      }
      total += suma;
      sumaParcial[i] = total;
    }
  } else if (mayor === anchoG) {
    for (let i = caja.g1; i <= caja.g2; i += 1) {
      let suma = 0;
      for (let j = caja.r1; j <= caja.r2; j += 1) {
        for (let k = caja.b1; k <= caja.b2; k += 1) suma += histo[indiceDeColor(j, i, k)] ?? 0;
      }
      total += suma;
      sumaParcial[i] = total;
    }
  } else {
    for (let i = caja.b1; i <= caja.b2; i += 1) {
      let suma = 0;
      for (let j = caja.r1; j <= caja.r2; j += 1) {
        for (let k = caja.g1; k <= caja.g2; k += 1) suma += histo[indiceDeColor(j, k, i)] ?? 0;
      }
      total += suma;
      sumaParcial[i] = total;
    }
  }

  for (let i = 0; i < VBOX_LENGTH; i += 1) {
    if (sumaParcial[i] !== -1) sumaRestante[i] = total - (sumaParcial[i] ?? 0);
  }

  const eje: "r" | "g" | "b" = mayor === anchoR ? "r" : mayor === anchoG ? "g" : "b";
  return cortar(eje, caja, sumaParcial, sumaRestante, total);
}

/** `Mmcq.Iter` · corta la caja más grande de la cola hasta llegar al objetivo.
 *
 * La cola se mantiene ORDENADA ASCENDENTE y se trabaja siempre por el final,
 * que es la más grande según el comparador que se le pase. `ncolores` empieza en
 * 1 y sólo sube cuando el corte produjo dos cajas, así que en la segunda pasada
 * el objetivo es relativo a lo que ya había. */
function iterar(
  cola: Caja[],
  comparador: (a: Caja, b: Caja) => number,
  objetivo: number,
  histo: Int32Array,
): void {
  let ncolores = 1;
  let niters = 0;

  while (niters < MAX_ITERATIONS) {
    const caja = cola[cola.length - 1];
    if (!caja) return;

    if (caja.conteoDe() === 0) {
      cola.sort(comparador);
      niters += 1;
      continue;
    }

    cola.pop();

    const partes = cortePorMediana(histo, caja);
    if (!partes || !partes[0]) throw new Error("La caja no quedó definida; no debería pasar.");
    cola.push(partes[0]);
    if (partes[1]) {
      cola.push(partes[1]);
      ncolores += 1;
    }
    cola.sort(comparador);

    if (ncolores >= objetivo) return;
    // `if (niters++ > MaxIterations) return;` — compara ANTES de incrementar.
    const antes = niters;
    niters += 1;
    if (antes > MAX_ITERATIONS) return;
  }
}

/** `Mmcq.Quantize` · las cajas finales, ya en el orden de la paleta.
 *
 * Dos vueltas: la primera reparte el 75 % de las cajas por población, la segunda
 * completa por población × volumen. Al final se invierte la cola, y por eso la
 * paleta queda ordenada por población × volumen DESCENDENTE.
 *
 * Devuelve null en los mismos casos que el ERP (`maxColores` fuera de 2..256 o
 * sin píxeles), y allá eso se traduce en paleta vacía. */
function cuantizar(pixeles: readonly number[][], maxColores: number): Caja[] | null {
  if (pixeles.length === 0 || maxColores < 2 || maxColores > 256) return null;

  const histo = histograma(pixeles);
  const cola: Caja[] = [cajaInicial(pixeles, histo)];

  // `Math.Ceiling` para que se comporte igual que el original de JavaScript.
  const objetivo = Math.ceil(FRACT_BY_POPULATION * maxColores);
  iterar(cola, porConteo, objetivo, histo);

  cola.sort(porProducto);
  iterar(cola, porProducto, maxColores - cola.length, histo);

  cola.reverse();
  return cola;
}

/* ── 8. La paleta ────────────────────────────────────────────────────────── */

export type ColorCuantizado = {
  color: Rgb;
  /** Cuántos píxeles MUESTREADOS cayeron en esa caja. Con `quality: 10` es una
   *  décima parte de los píxeles reales, no el conteo verdadero. */
  poblacion: number;
};

/** LA FUNCIÓN PRINCIPAL · `ColorThief.GetPalette`.
 *
 * Recibe los píxeles ya leídos, en RGBA por renglones (lo que entrega
 * `ImageData.data`), y devuelve la paleta tal cual la ve el ERP: ordenada por
 * población × volumen descendente, con repetidos y con cajas fantasma incluidas.
 * No se limpia nada: limpiarla sería dejar de coincidir.
 *
 * `colorCount` se decrementa adentro, igual que `GetColorMap`: pedir 255
 * cuantiza a 254. */
export function paletaColorThief(
  datos: Uint8ClampedArray | readonly number[],
  ancho: number,
  alto: number,
  opciones: OpcionesPaleta = {},
): ColorCuantizado[] {
  const colorCount = opciones.colorCount ?? COLOR_COUNT_DEL_ERP;
  const quality = opciones.quality ?? QUALITY_DEL_ERP;
  const ignoreWhite = opciones.ignoreWhite ?? IGNORE_WHITE_DEL_ERP;

  const muestra = muestrearPixeles(datos, ancho, alto, quality, ignoreWhite, opciones.soloLogotipo);

  // `if (colorCount > 0) --colorCount;`
  const maxColores = colorCount > 0 ? colorCount - 1 : colorCount;

  const cajas = cuantizar(muestra, maxColores);
  if (!cajas) return [];
  return cajas.map((c) => ({ color: c.promedioDe(), poblacion: c.conteoDe() }));
}

/** `ImageColorDetector.GetColorPalette` hasta antes de resolver hilos.
 *
 * Los tres parámetros son los del ERP y no se pueden cambiar desde aquí: esa es
 * la gracia. `.Distinct()` no aparece porque en el ERP es un no-op —compara por
 * referencia—, y omitirlo da exactamente la misma lista.
 *
 * Devuelve los `cuantos` primeros colores, que es lo que el `Take(N)` alcanza. */
export function paletaDelErp(
  datos: Uint8ClampedArray | readonly number[],
  ancho: number,
  alto: number,
  cuantos: number,
): Rgb[] {
  return paletaColorThief(datos, ancho, alto, {
    colorCount: COLOR_COUNT_DEL_ERP,
    quality: QUALITY_DEL_ERP,
    ignoreWhite: IGNORE_WHITE_DEL_ERP,
  })
    .slice(0, Math.max(0, Math.trunc(cuantos)))
    .map((c) => c.color);
}

/** `ImageColorDetector.GetColorPalette` completo: de píxeles a hilos.
 *
 * El `Take(N) → FindClosestColorByRGB → GroupBy(RGB) → First` del ERP ya está
 * en `hilosDePaleta`, así que aquí sólo se encadena. Con el catálogo vacío
 * devuelve lista vacía y quien llame tiene que decirlo en voz alta: nunca se
 * inventa un hilo. */
export function hilosDelErp(
  datos: Uint8ClampedArray | readonly number[],
  ancho: number,
  alto: number,
  cuantos: number,
  catalogo: readonly Hilo[],
): Hilo[] {
  return hilosDePaleta(paletaDelErp(datos, ancho, alto, cuantos), cuantos, catalogo);
}

/** Cuánto se parecen dos paletas, para poder decir "coincide" con evidencia.
 *  Usa la misma distancia que el ERP (`distanciaRgb`), no una perceptual. */
export function paletasIguales(a: readonly Rgb[], b: readonly Rgb[], tolerancia = 0): boolean {
  if (a.length !== b.length) return false;
  return a.every((c, i) => {
    const otro = b[i];
    return otro !== undefined && distanciaRgb(c, otro) <= tolerancia;
  });
}
