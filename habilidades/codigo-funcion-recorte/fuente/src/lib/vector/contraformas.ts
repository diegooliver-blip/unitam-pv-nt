/* Contraformas: el hueco de la O es fondo, no tinta.
 *
 * EL DEFECTO. `separarDelFondo` (mascara.ts) inunda desde el marco y NO cruza
 * tinta, así que el centro de una O, de una A, de un 8 —la CONTRAFORMA— nunca
 * se alcanza y queda marcado como logotipo. Trazado, ese blanco sale como una
 * capa más, se funde con la letra y se pierde el detalle: «en las O no marca el
 * espacio del centro como blanco». Pero la inundación tiene razón en no
 * perforar a ciegas: letras BLANCAS sobre una placa roja o una estrella blanca
 * en un escudo también son claros encerrados, y ésos son DISEÑO.
 *
 * `separarDelFondo` NO llama esto (su contrato —«un blanco adentro no se
 * perfora»— lo fija `reglas-mascara.ts`); lo llama `sinHalo` (compilar.ts), la
 * puerta por la que pasa toda máscara antes de trazar.
 *
 * LA REGLA, medida en `evals/datos/reglas-vector-contraformas.ts` (30 casos):
 *
 *  Un claro encerrado es CONTRAFORMA (hueco, fuera de la máscara) cuando:
 *   (a) su color promedio se parece al fondo LOCAL —el del píxel de afuera más
 *       cercano, no un promedio global: con degradado o tela el fondo cambia
 *       de un lado a otro— con `TOLERANCIA_FONDO` (la misma de mascara.ts);
 *   (b) la PARED que lo encierra es de grosor PAREJO: la distancia de su filo
 *       hasta el fondo de afuera, cruzando tinta, no varía mucho alrededor
 *       (p90 ≤ PARED_PAREJA_FACTOR·p10 + PARED_PAREJA_HOLGURA; 1.8 y 1.5). Un trazo de
 *       letra o un aro rodea su hueco con el mismo grosor; una placa no: una
 *       letra blanca sobre placa tiene el filo de la placa a «m» por arriba y a
 *       «m + alto/2» por los costados, y una estrella tiene las puntas cerca de
 *       la orilla del escudo y los entrantes lejos;
 *   (c) la pared no es desproporcionada contra el claro: mediana de la pared ≤
 *       PARED_CONTRA_CLARO·r + PARED_CONTRA_CLARO_HOLGURA (3 y 2.5 px), con r el radio inscrito del claro. Es la
 *       guarda de la placa con margen generoso (pared pareja pero gruesa
 *       alrededor de un trazo blanco delgado) y de la estrella chica en un
 *       escudo grande.
 *  Si falla (b) o (c), es BLANCO DE DISEÑO y se queda dentro.
 *
 *  Lo que esta regla NO puede saber: un disco de color con un círculo blanco
 *  concéntrico se ve idéntico a un aro. Se trata como aro (hueco): en tela
 *  blanca es lo mismo, y en tela de color la compuerta de fidelidad lo ve. */

import { aLab } from "@/lib/hilos-mapa";
import { escalarLanczosPorPasos } from "@/lib/paquete-arte/escalado";
import { separarDelFondo, TOLERANCIA_FONDO, type Mascara, type Separacion } from "@/lib/mascara";

/** Pared pareja: p90 contra p10 del grosor. MEDIDO: las contraformas de Arial
 *  negrita dan 1.1–1.8 (la B y el 8 llegan a 1.8 por la barra del medio); la
 *  estrella en el escudo da 2.0 y la letra blanca en placa 1.3–2 con pared
 *  gruesa (la atrapa (c)). LÍMITE CONOCIDO: una romana de alto contraste
 *  (trazo grueso/fino ≥ 2) no pasa y su contraforma se queda como tinta: el
 *  comportamiento de antes, no uno peor. */
export const PARED_PAREJA_FACTOR = 1.8;
/** Píxeles de holgura: a 120 px de ancho un trazo mide 2-3 px y el grosor
 *  medido salta de uno en uno; sin holgura, 1 contra 3 se leería "dispar". */
export const PARED_PAREJA_HOLGURA = 1.5;
/** Pared contra radio del claro. MEDIDO: texto negrita da p50 ≤ 2·r a 520 px
 *  y ≤ 2·r + 2 a 120 px, pero el JPEG q30 con degradado siembra motas dentro
 *  del ojo chico de la B/R/e y el radio inscrito cae de 8 a 4 (p50 14 contra
 *  2·4 + 2.5): con 3 pasa (14.5). La letra blanca de la placa a 120 px da 12
 *  contra 3·2 + 2.5 = 8.5 y se queda; la estrella la detiene (b). */
export const PARED_CONTRA_CLARO = 3;
/** Píxeles de holgura de (c): a 120 px la contraforma mide r = 1 px. */
export const PARED_CONTRA_CLARO_HOLGURA = 2.5;
/** (b') LA SALIDA DE LAS SERIFAS. Una romana de alto contraste (Georgia) tiene
 *  la O gruesa a los lados y fina arriba: su pared da p90/p10 de 2.5 a 4 y (b)
 *  la rechazaba, dejando TODAS sus contraformas como tinta. Lo que sí comparte
 *  cualquier contraforma de letra —O, D, 0, el triángulo de la A, los ojos de
 *  B, R, P, a, e, 8— es la FORMA: compacta, casi convexa (solidez medida
 *  0.85–1.0). La estrella es lo contrario: cinco picos, solidez ~0.5. Así (b)
 *  queda como «pared pareja O forma de hueco», y la placa con letras blancas
 *  sigue deteniéndose en (c), no aquí: una «I» blanca también es convexa. */
export const SOLIDEZ_DE_CONTRAFORMA = 0.75;
/** Un claro de un solo píxel es ruido de la foto, no una contraforma. */
export const AREA_MINIMA_CONTRAFORMA = 2;
/** Qué tan parecido al fondo local tiene que ser un píxel para contar como
 *  claro (y como halo del hueco). Mismo valor que `PARECIDO_AL_FONDO` de
 *  `sinHalo`: un solo criterio de halo hacia afuera y hacia adentro. */
export const PARECIDO_AL_FONDO_LOCAL = 55;
/** El halo hacia adentro del hueco: mismo tope que `PROFUNDIDAD_DEL_HALO`. */
const PROFUNDIDAD_HALO_HUECO = 3;
/** Radio de la muestra del fondo local (5×5). */
const RADIO_FONDO = 2;
/** Salto de color (distancia RGB) entre 1 px dentro del claro y 2 px dentro de
 *  la tinta a partir del cual ese tramo del filo es DURO. */
export const SALTO_DURO = 200;
/** Fracción máxima del filo de una bahía que puede ser dura para sacarla. */
export const FILO_DURO_MAXIMO = 0.5;

type Imagen = { data: Uint8ClampedArray; width: number; height: number };

/** Distancia chaflán 3-4 (en píxeles) desde las semillas, y cuál semilla es la
 *  más cercana. Dos pasadas, O(N). */
function chaflan(
  semillas: Uint8Array,
  ancho: number,
  alto: number,
): { d: Float32Array; fuente: Int32Array } {
  const N = ancho * alto;
  const d = new Float32Array(N).fill(1e9);
  const fuente = new Int32Array(N).fill(-1);
  for (let p = 0; p < N; p += 1)
    if (semillas[p]) {
      d[p] = 0;
      fuente[p] = p;
    }
  const rel = (p: number, q: number, c: number) => {
    const v = d[q]! + c;
    if (v < d[p]!) {
      d[p] = v;
      fuente[p] = fuente[q]!;
    }
  };
  for (let y = 0; y < alto; y += 1)
    for (let x = 0; x < ancho; x += 1) {
      const p = y * ancho + x;
      if (x > 0) rel(p, p - 1, 3);
      if (y > 0) {
        rel(p, p - ancho, 3);
        if (x > 0) rel(p, p - ancho - 1, 4);
        if (x < ancho - 1) rel(p, p - ancho + 1, 4);
      }
    }
  for (let y = alto - 1; y >= 0; y -= 1)
    for (let x = ancho - 1; x >= 0; x -= 1) {
      const p = y * ancho + x;
      if (x < ancho - 1) rel(p, p + 1, 3);
      if (y < alto - 1) {
        rel(p, p + ancho, 3);
        if (x < ancho - 1) rel(p, p + ancho + 1, 4);
        if (x > 0) rel(p, p + ancho - 1, 4);
      }
    }
  for (let p = 0; p < N; p += 1) d[p] = d[p]! / 3;
  return { d, fuente };
}

/** El color del fondo LOCAL de cada píxel (r, g, b entrelazados): la mediana
 *  5×5 (sólo fondo) del píxel de afuera "limpio" más cercano. Limpio = a más
 *  de dos píxeles de la máscara, para no tomar como referencia el antialias de
 *  la propia letra. `null` si no hay fondo. */
export function fondoLocal(imagen: Imagen, mascara: Mascara): Float32Array | null {
  const { data, width: ancho, height: alto } = imagen;
  const N = ancho * alto;
  const fuera = new Uint8Array(N);
  let hayFuera = false;
  for (let p = 0; p < N; p += 1)
    if (mascara[p] !== true) {
      fuera[p] = 1;
      hayFuera = true;
    }
  if (!hayFuera) return null;
  const aTinta = chaflan(
    Uint8Array.from(fuera, (v) => 1 - v),
    ancho,
    alto,
  ).d;
  const limpio = new Uint8Array(N);
  let hayLimpio = false;
  for (let p = 0; p < N; p += 1)
    if (fuera[p] && aTinta[p]! > 2) {
      limpio[p] = 1;
      hayLimpio = true;
    }
  const { fuente } = chaflan(hayLimpio ? limpio : fuera, ancho, alto);
  const promedio = new Float32Array(N * 3);
  /* v2026-10-20 · VELOCIDAD, MISMOS BYTES. Antes: un `Map` por fuente y tres
   * `number[]` nuevos con `sort` por cada una —medido 1.0–2.4 s por llamada en
   * 918 × 268 y 1 200 × 500, y el pipeline lo llama 3–6 veces—. Ahora la
   * mediana de cada fuente se calcula UNA vez en búferes fijos con inserción
   * (misma definición: el elemento `len >> 1` del orden ascendente) y se
   * guarda en un arreglo tipado indexado por la fuente; y sólo para los
   * píxeles de la máscara, que son los únicos que leen `sinHalo`,
   * `criterioDeHalo`, `abrirContraformas` y `sinIslasDeFondo`. Mismo
   * resultado exacto; `evals/datos/reglas-vector-velocidad.ts` lo compara. */
  const lado = 2 * RADIO_FONDO + 1;
  const rs = new Uint8Array(lado * lado);
  const gs = new Uint8Array(lado * lado);
  const bs = new Uint8Array(lado * lado);
  const insertar = (v: Uint8Array, n: number, x: number) => {
    let i = n - 1;
    while (i >= 0 && v[i]! > x) {
      v[i + 1] = v[i]!;
      i -= 1;
    }
    v[i + 1] = x;
  };
  const hecho = new Uint8Array(N);
  const med = new Uint8Array(N * 3);
  for (let p = 0; p < N; p += 1) {
    /* Sólo se lee en píxeles de la máscara (halo, claros, islas): afuera queda
     * NaN —toda comparación con NaN es falsa— y no se calcula su mediana. */
    if (mascara[p] !== true) {
      promedio[p * 3] = NaN;
      promedio[p * 3 + 1] = NaN;
      promedio[p * 3 + 2] = NaN;
      continue;
    }
    const s = fuente[p]!;
    if (!hecho[s]) {
      hecho[s] = 1;
      const sx = s % ancho;
      const sy = (s - sx) / ancho;
      // MEDIANA 5×5 por canal, no promedio: la trama de la tela y el
      // anillo del JPEG son colas, y la mediana no se deja jalar por ellas.
      let n = 0;
      for (let dy = -RADIO_FONDO; dy <= RADIO_FONDO; dy += 1) {
        const y = sy + dy;
        if (y < 0 || y >= alto) continue;
        for (let dx = -RADIO_FONDO; dx <= RADIO_FONDO; dx += 1) {
          const x = sx + dx;
          if (x < 0 || x >= ancho) continue;
          const q = y * ancho + x;
          if (!fuera[q]) continue;
          insertar(rs, n, data[q * 4]!);
          insertar(gs, n, data[q * 4 + 1]!);
          insertar(bs, n, data[q * 4 + 2]!);
          n += 1;
        }
      }
      const m = n >> 1;
      med[s * 3] = rs[m]!;
      med[s * 3 + 1] = gs[m]!;
      med[s * 3 + 2] = bs[m]!;
    }
    promedio[p * 3] = med[s * 3]!;
    promedio[p * 3 + 1] = med[s * 3 + 1]!;
    promedio[p * 3 + 2] = med[s * 3 + 2]!;
  }
  return promedio;
}

export type ClaroEncerrado = {
  area: number;
  /** p10 / p50 / p90 del grosor de la pared, en px. */
  pared: [number, number, number];
  /** Radio inscrito del claro, en px. */
  radio: number;
  distanciaAlFondo: number;
  /** Área del claro contra la de su casco convexo (1 = convexo). */
  solidez: number;
  veredicto: "contraforma" | "blanco-de-diseno";
};

export type ContraformasAbiertas = {
  mascara: Mascara;
  /** Cada claro encerrado que se pareció al fondo, con su medida y veredicto:
   *  para reportar, no para decidir de nuevo. */
  claros: ClaroEncerrado[];
};

const cuantil = (v: number[], q: number) => v[Math.min(v.length - 1, Math.floor(q * v.length))]!;

const VECINOS = (p: number, ancho: number) => {
  const x = p % ancho;
  return [x > 0 ? p - 1 : -1, x < ancho - 1 ? p + 1 : -1, p - ancho, p + ancho];
};

/** Solidez = área / área del casco convexo. El casco se toma sobre los centros
 *  de píxel y se le suma medio perímetro + 1 (Pick) para contar en píxeles
 *  enteros; sin eso, un claro de 5 px a 120 de ancho saldría con solidez > 1. */
function solidezDe(piezas: number[], ancho: number): number {
  const pts = piezas.map((p) => [p % ancho, Math.floor(p / ancho)] as [number, number]);
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cruz = (o: number[], a: number[], b: number[]) =>
    (a[0]! - o[0]!) * (b[1]! - o[1]!) - (a[1]! - o[1]!) * (b[0]! - o[0]!);
  const inf: [number, number][] = [];
  for (const q of pts) {
    while (inf.length >= 2 && cruz(inf[inf.length - 2]!, inf[inf.length - 1]!, q) <= 0) inf.pop();
    inf.push(q);
  }
  const sup: [number, number][] = [];
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const q = pts[i]!;
    while (sup.length >= 2 && cruz(sup[sup.length - 2]!, sup[sup.length - 1]!, q) <= 0) sup.pop();
    sup.push(q);
  }
  const casco = inf.slice(0, -1).concat(sup.slice(0, -1));
  let area2 = 0;
  let perim = 0;
  for (let i = 0; i < casco.length; i += 1) {
    const a = casco[i]!;
    const b = casco[(i + 1) % casco.length]!;
    area2 += a[0] * b[1] - b[0] * a[1];
    perim += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const areaCasco = Math.abs(area2) / 2 + perim / 2 + 1;
  return Math.min(1, piezas.length / areaCasco);
}

/** Qué fracción de píxeles con transparencia hace que se confíe en el alfa:
 *  la misma `FRACCION_ALFA_SIGNIFICATIVA` (2 %) de mascara.ts. */
const FRACCION_ALFA = 0.02;
export function traeAlfa(imagen: Imagen): boolean {
  const { data } = imagen;
  const N = data.length >> 2;
  let n = 0;
  for (let p = 0; p < N; p += 1) if (data[p * 4 + 3]! < 250) n += 1;
  return N > 0 && n / N >= FRACCION_ALFA;
}

/** Abre las contraformas: los claros encerrados que son fondo salen de la
 *  máscara, con su halo hacia adentro; el blanco de diseño se queda. Ver la
 *  regla arriba. Pura, O(N); sólo quita píxeles, nunca agrega. */
export function abrirContraformas(imagen: Imagen, mascara: Mascara): ContraformasAbiertas {
  const { data, width: ancho, height: alto } = imagen;
  const N = ancho * alto;
  /* CON ALFA NO SE ADIVINA. Si el arte ya viene recortado, el canal alfa YA
   * dice qué es fondo: un claro OPACO encerrado (la gota blanca de la «a» de
   * UNITAM) es diseño por definición, y abrirlo es perder un blanco. Mismo
   * criterio que `separarDelFondo` para elegir el método «alfa». */
  if (traeAlfa(imagen)) return { mascara, claros: [] };
  const bg = fondoLocal(imagen, mascara);
  if (!bg) return { mascara, claros: [] };
  const distBg = (p: number) =>
    Math.hypot(
      data[p * 4]! - bg[p * 3]!,
      data[p * 4 + 1]! - bg[p * 3 + 1]!,
      data[p * 4 + 2]! - bg[p * 3 + 2]!,
    );

  const fuera = new Uint8Array(N);
  for (let p = 0; p < N; p += 1) if (mascara[p] !== true) fuera[p] = 1;
  const aFuera = chaflan(fuera, ancho, alto).d;
  const esHalo = criterioDeHalo(imagen, mascara, bg);
  const candidato = new Uint8Array(N);
  for (let p = 0; p < N; p += 1)
    if (!fuera[p] && distBg(p) <= PARECIDO_AL_FONDO_LOCAL) candidato[p] = 1;
  const aNoCandidato = chaflan(
    Uint8Array.from(candidato, (v) => 1 - v),
    ancho,
    alto,
  ).d;

  /* ISLAS: la tinta que no toca el fondo de afuera (el punto al centro de un
   * aro, el ® dentro de un círculo) vive DENTRO del claro; no es la pared que
   * lo encierra y su "distancia al fondo" mide el claro, no un trazo. */
  const tintaConSalida = new Uint8Array(N);
  {
    const cola: number[] = [];
    for (let p = 0; p < N; p += 1)
      if (
        !fuera[p] &&
        !candidato[p] &&
        VECINOS(p, ancho).some((q) => q < 0 || q >= N || fuera[q])
      ) {
        tintaConSalida[p] = 1;
        cola.push(p);
      }
    while (cola.length) {
      const p = cola.pop()!;
      for (const q of VECINOS(p, ancho))
        if (q >= 0 && q < N && !fuera[q] && !candidato[q] && !tintaConSalida[q]) {
          tintaConSalida[q] = 1;
          cola.push(q);
        }
    }
  }

  const salida = [...mascara];
  const claros: ClaroEncerrado[] = [];
  const dist = (a: number, b: number) =>
    Math.hypot(
      data[a * 4]! - data[b * 4]!,
      data[a * 4 + 1]! - data[b * 4 + 1]!,
      data[a * 4 + 2]! - data[b * 4 + 2]!,
    );
  /* BAHÍA DE FONDO NO ALCANZADA (v15). Un claro pegado al fondo de afuera,
   * parecido al fondo y más grueso que el halo, cuyo filo contra la tinta es
   * SUAVE: es el reflejo del papel brillante, no un blanco de diseño. */
  const bahia = (piezas: number[]) => {
    let dm = 0;
    let radio = 0;
    for (const p of piezas) {
      dm += distBg(p);
      radio = Math.max(radio, aNoCandidato[p]!);
    }
    dm /= piezas.length;
    if (radio <= PROFUNDIDAD_HALO_HUECO || dm > TOLERANCIA_FONDO) return;
    let filo = 0;
    let duro = 0;
    const dentro = (x: number, y: number) => x >= 0 && x < ancho && y >= 0 && y < alto;
    for (const p of piezas) {
      const x = p % ancho;
      const y = (p - x) / ancho;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        if (!dentro(x + dx, y + dy)) continue;
        const q = (y + dy) * ancho + x + dx;
        if (fuera[q] || candidato[q]) continue;
        if (!dentro(x - dx, y - dy) || !dentro(x + 2 * dx, y + 2 * dy)) continue;
        const j = dist((y - dy) * ancho + x - dx, (y + 2 * dy) * ancho + x + 2 * dx);
        filo += 1;
        if (j > SALTO_DURO) duro += 1;
      }
    }
    // MEDIDO (v15): 01 papel brillante 1–16 % duro; 06 blanco de diseño 72 %.
    if ((filo ? duro / filo : 1) > FILO_DURO_MAXIMO) return;
    for (const p of piezas) salida[p] = false;
  };
  const visto = new Uint8Array(N);
  const pila: number[] = [];
  for (let s = 0; s < N; s += 1) {
    if (!candidato[s] || visto[s]) continue;
    const piezas: number[] = [];
    const pared = new Set<number>();
    let tocaFuera = false;
    visto[s] = 1;
    pila.push(s);
    while (pila.length) {
      const p = pila.pop()!;
      piezas.push(p);
      for (const q of VECINOS(p, ancho)) {
        if (q < 0 || q >= N || fuera[q]) {
          tocaFuera = true;
          continue;
        }
        if (candidato[q]) {
          if (!visto[q]) {
            visto[q] = 1;
            pila.push(q);
          }
        } else if (tintaConSalida[q]) pared.add(q);
      }
    }
    // Pegado al fondo de afuera: halo (trabajo de `sinHalo`) o bahía de papel.
    if (tocaFuera) {
      if (piezas.length >= AREA_MINIMA_CONTRAFORMA) bahia(piezas);
      continue;
    }
    if (piezas.length < AREA_MINIMA_CONTRAFORMA || pared.size === 0) continue;

    let dm = 0;
    let radio = 0;
    for (const p of piezas) {
      dm += distBg(p);
      radio = Math.max(radio, aNoCandidato[p]!);
    }
    dm /= piezas.length;
    if (dm > TOLERANCIA_FONDO) continue;
    const g = [...pared].map((q) => aFuera[q]!).sort((a, b) => a - b);
    const p10 = cuantil(g, 0.1);
    const p50 = cuantil(g, 0.5);
    const p90 = cuantil(g, 0.9);
    const solidez = solidezDe(piezas, ancho);
    const pareja =
      p90 <= PARED_PAREJA_FACTOR * p10 + PARED_PAREJA_HOLGURA || solidez >= SOLIDEZ_DE_CONTRAFORMA;
    const proporcionada = p50 <= PARED_CONTRA_CLARO * radio + PARED_CONTRA_CLARO_HOLGURA;
    const esHueco = pareja && proporcionada;
    claros.push({
      area: piezas.length,
      pared: [p10, p50, p90],
      radio,
      distanciaAlFondo: dm,
      solidez,
      veredicto: esHueco ? "contraforma" : "blanco-de-diseno",
    });
    if (!esHueco) continue;

    // Fuera de la máscara, y su halo hacia adentro: el filo antialias del
    // hueco, con el mismo tope y parecido que `sinHalo` usa hacia afuera.
    for (const p of piezas) salida[p] = false;
    let frente = piezas;
    for (let paso = 0; paso < PROFUNDIDAD_HALO_HUECO && frente.length; paso += 1) {
      const sig: number[] = [];
      for (const p of frente)
        for (const q of VECINOS(p, ancho)) {
          if (q < 0 || q >= N || salida[q] !== true) continue;
          if (esHalo(q)) {
            salida[q] = false;
            sig.push(q);
          }
        }
      frente = sig;
    }
  }
  return { mascara: salida, claros };
}

/* ── Separar con ruido ───────────────────────────────────────────────────── */

/** RUIDO DEL FONDO, medido sobre el marco: la mediana del salto de color entre
 *  píxeles vecinos de la orilla. Digital o foto limpia: 0–3. Grano fuerte: >20,
 *  y entonces cada paso de la inundación de `separarDelFondo` (tope 12 por
 *  paso) "salta una barda" que es sólo ruido y se detiene en el marco. */
export function ruidoDelMarco(imagen: Imagen): number {
  const { data, width: ancho, height: alto } = imagen;
  const saltos: number[] = [];
  const d = (i: number, j: number) =>
    Math.hypot(
      data[i * 4]! - data[j * 4]!,
      data[i * 4 + 1]! - data[j * 4 + 1]!,
      data[i * 4 + 2]! - data[j * 4 + 2]!,
    );
  for (let x = 1; x < ancho; x += 1) {
    saltos.push(d(x, x - 1));
    saltos.push(d((alto - 1) * ancho + x, (alto - 1) * ancho + x - 1));
  }
  for (let y = 1; y < alto; y += 1) {
    saltos.push(d(y * ancho, (y - 1) * ancho));
    saltos.push(d(y * ancho + ancho - 1, (y - 1) * ancho + ancho - 1));
  }
  saltos.sort((a, b) => a - b);
  return saltos.length ? saltos[saltos.length >> 1]! : 0;
}

/** Por debajo de esto el marco es limpio y la imagen se separa TAL CUAL: las
 *  imágenes digitales y las fotos buenas no cambian ni un píxel. */
export const RUIDO_TOLERABLE = 6;
/** Tope de pasadas de mediana: tres 3×3 ya equivalen a un filtro de ~7 px, y
 *  más que eso empieza a redondear esquinas de letra a 120 px. */
const PASADAS_MAXIMAS = 3;

/** Mediana 3×3 por canal: quita el grano y CONSERVA el filo (una mediana no
 *  promedia a través de un borde). */
export function mediana3x3(imagen: Imagen): Imagen {
  const { data, width: ancho, height: alto } = imagen;
  const out = new Uint8ClampedArray(data.length);
  const v = new Array<number>(9);
  for (let y = 0; y < alto; y += 1)
    for (let x = 0; x < ancho; x += 1) {
      const i = (y * ancho + x) * 4;
      for (let k = 0; k < 3; k += 1) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy += 1)
          for (let dx = -1; dx <= 1; dx += 1) {
            const xx = Math.min(ancho - 1, Math.max(0, x + dx));
            const yy = Math.min(alto - 1, Math.max(0, y + dy));
            v[n++] = data[(yy * ancho + xx) * 4 + k]!;
          }
        v.sort((a, b) => a - b);
        out[i + k] = v[4]!;
      }
      out[i + 3] = data[i + 3]!;
    }
  return { data: out, width: ancho, height: alto };
}

/** `separarDelFondo`, pero la DECISIÓN de la inundación se toma sobre una copia
 *  sin grano cuando el marco trae ruido. El color que se traza sigue siendo el
 *  original: esto sólo devuelve la separación (máscara, método, dudas). Sin
 *  ruido es exactamente `separarDelFondo(imagen)`. */
export function separarDelFondoAunChica(imagen: Imagen): Separacion & { pasadasDeMediana: number } {
  const directa = separarDelFondoRobusto(imagen);
  /* IMAGEN CHICA (2026-11-17). A 104 × 113 px (ANGELA) el hueco entre dos
   * letras mide uno o dos píxeles y TODOS tocan tinta: la inundación no pisa
   * un píxel sobre un filo (`estaEnUnBorde` en mascara.ts), así que ese fondo,
   * conectado al exterior, salía como tinta. Se separa también sobre la imagen
   * ×SUPERMUESTREO (Lanczos): ahí el hueco tiene centro sin filo y la
   * inundación pasa. De esa separación sólo se toma lo que ABRE fondo; nunca
   * agrega tinta, y si la separación grande cambia de método (alfa, «sin
   * fondo que quitar»), no se usa. Sólo cambia imágenes de lado mayor menor
   * que LADO_DE_IMAGEN_CHICA: en los 50 logotipos de la carpeta, sólo ANGELA;
   * los otros 49 y las 7 fotos de validación salen idénticos. Medido: ×4 ya
   * abría el ala de ANGELA; ×3 no. Eval: reglas-recorte-imagen-chica.
   * SÓLO el recorte del pipeline (quitar-fondo) la usa. `compilar.ts` sigue
   * con `separarDelFondoRobusto` tal cual: ahí la máscara alimenta la
   * apertura de contraformas del vector, y con esta el «bordado-serif
   * (degradado)» de reglas-vector-trazo-fiel bajaba de 0.531 a 0.489. */
  const { width: W, height: H } = imagen;
  if (
    directa.metodo !== "inundacion-desde-el-borde" ||
    Math.max(W, H) >= LADO_DE_IMAGEN_CHICA ||
    Math.min(W, H) < 8
  )
    return directa;
  const k = SUPERMUESTREO;
  const escalada = escalarLanczosPorPasos(imagen, W * k, H * k);
  const grande = separarDelFondoRobusto(escalada);
  if (grande.metodo !== directa.metodo) return directa;
  /* Un píxel pasa a fondo si la inundación grande llegó a algún subpíxel de
   * su bloque Y su propio color está a menos de un filo (TOLERANCIA_FONDO) de
   * ese subpíxel: el centro de un hueco de 1–2 px cae entre subpíxeles (el
   * Lanczos lo afila), y el píxel de antialias de la letra, que sí es mezcla,
   * se queda tinta. */
  const g = escalada.data;
  const o = imagen.data;
  const mascara = directa.mascara.slice();
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const i = y * W + x;
      if (!mascara[i]) continue;
      buscar: for (let dy = 0; dy < k; dy += 1)
        for (let dx = 0; dx < k; dx += 1) {
          const j = (y * k + dy) * W * k + x * k + dx;
          if (grande.mascara[j]) continue;
          const d = Math.hypot(
            o[i * 4]! - g[j * 4]!,
            o[i * 4 + 1]! - g[j * 4 + 1]!,
            o[i * 4 + 2]! - g[j * 4 + 2]!,
          );
          if (d <= TOLERANCIA_FONDO) {
            mascara[i] = false;
            break buscar;
          }
        }
    }
  return { ...directa, mascara };
}

/** Lado mayor por debajo del cual la separación se decide también ×3. */
export const LADO_DE_IMAGEN_CHICA = 160;
const SUPERMUESTREO = 3;

export function separarDelFondoRobusto(imagen: Imagen): Separacion & { pasadasDeMediana: number } {
  let img = imagen;
  let pasadas = 0;
  while (pasadas < PASADAS_MAXIMAS && ruidoDelMarco(img) > RUIDO_TOLERABLE) {
    img = mediana3x3(img);
    pasadas += 1;
  }
  /* LETRA EN LA ORILLA. `separarDelFondo` siembra la inundación con el marco
   * COMPLETO, así que una letra que toca la orilla (la «E» de «DOBLE») se
   * vacía desde adentro y sale sólo en contorno. Aquí, si parte del marco no
   * se parece al fondo dominante del marco, se le pone a la imagen un marco
   * de 2 px de ese color dominante: la inundación arranca de ahí y sólo entra
   * a la orilla real por donde de verdad hay fondo. Luego se recorta. Y se
   * dice: tinta pegada a la orilla es un arte que pudo venir cortado. */
  /* v13: el marco postizo se pone con CUALQUIER tinta en la orilla, no sólo
   * arriba de `FRACCION_TINTA_EN_MARCO`. Con 0.19 % (SUPER COOL!: la punta de
   * la estrella toca la orilla) la inundación se sembraba en ese negro y se
   * comía el contorno negro entero, conectado: 77 % del negro salía fondo. El
   * umbral se queda sólo para AVISAR que el arte pudo venir cortado. */
  const toca = tintaEnElMarco(img);
  if (toca.fraccion === 0 || toca.fraccion >= 0.5) {
    return { ...separarDelFondo(img), pasadasDeMediana: pasadas };
  }
  const M = 2;
  const W = img.width + 2 * M;
  const H = img.height + 2 * M;
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const q = (y * W + x) * 4;
      const dentro = x >= M && y >= M && x < W - M && y < H - M;
      if (dentro) {
        const p = ((y - M) * img.width + (x - M)) * 4;
        d[q] = img.data[p]!;
        d[q + 1] = img.data[p + 1]!;
        d[q + 2] = img.data[p + 2]!;
        d[q + 3] = img.data[p + 3]!;
      } else {
        d[q] = toca.dominante[0];
        d[q + 1] = toca.dominante[1];
        d[q + 2] = toca.dominante[2];
        d[q + 3] = 255;
      }
    }
  const sep = separarDelFondo({ data: d, width: W, height: H });
  const mascara: Mascara = new Array(img.width * img.height);
  for (let y = 0; y < img.height; y += 1)
    for (let x = 0; x < img.width; x += 1)
      mascara[y * img.width + x] = sep.mascara[(y + M) * W + (x + M)] === true;
  return {
    ...sep,
    mascara,
    pasadasDeMediana: pasadas,
    dudas:
      toca.fraccion > FRACCION_TINTA_EN_MARCO
        ? [
            ...sep.dudas,
            {
              id: "tinta-toca-el-marco",
              que: "El logotipo toca la orilla de la imagen: puede venir cortado. Conviene volver a tomar la foto con margen alrededor.",
            },
          ]
        : sep.dudas,
  };
}

/** Qué fracción del marco puede no parecerse al fondo dominante y seguir
 *  siendo ruido (una mota, una esquina de sombra): medio por ciento. */
const FRACCION_TINTA_EN_MARCO = 0.005;

/** El color dominante del marco (mediana por canal) y qué fracción del marco
 *  queda a más de `TOLERANCIA_FONDO` de él. */
export function tintaEnElMarco(img: Imagen): {
  dominante: [number, number, number];
  fraccion: number;
} {
  const { data, width: ancho, height: alto } = img;
  const marco: number[] = [];
  for (let x = 0; x < ancho; x += 1) marco.push(x, (alto - 1) * ancho + x);
  for (let y = 1; y < alto - 1; y += 1) marco.push(y * ancho, y * ancho + ancho - 1);
  const med = (k: number) => {
    const v = marco.map((i) => data[i * 4 + k]!).sort((a, b) => a - b);
    return v[v.length >> 1] ?? 0;
  };
  const dominante: [number, number, number] = [med(0), med(1), med(2)];
  let fuera = 0;
  for (const i of marco)
    if (
      Math.hypot(
        data[i * 4]! - dominante[0],
        data[i * 4 + 1]! - dominante[1],
        data[i * 4 + 2]! - dominante[2],
      ) > TOLERANCIA_FONDO
    )
      fuera += 1;
  return { dominante, fraccion: marco.length ? fuera / marco.length : 0 };
}

/* ── Halo al 50 % ────────────────────────────────────────────────────────── */

/** EL CORTE AL 50 %. Un píxel de orilla es una mezcla de tinta y fondo en la
 *  proporción de su cobertura; es TINTA si más de la mitad lo cubre la letra,
 *  o sea si su color queda más cerca de la tinta que del fondo local. Un
 *  umbral fijo (55) dejaba como tinta píxeles cubiertos al 20 % sobre una letra
 *  oscura —el anillo que engorda cada letra un píxel— y se comía tinta clara.
 *
 *  Sin tinta a más de `PARECIDO_AL_FONDO_LOCAL` del fondo en la ventana, se
 *  usa el umbral fijo de siempre. */
export function criterioDeHalo(
  imagen: Imagen,
  mascara: Mascara,
  bg: Float32Array,
): (p: number) => boolean {
  const { data, width: ancho, height: alto } = imagen;
  const N = ancho * alto;
  const distBg = (p: number) =>
    Math.hypot(
      data[p * 4]! - bg[p * 3]!,
      data[p * 4 + 1]! - bg[p * 3 + 1]!,
      data[p * 4 + 2]! - bg[p * 3 + 2]!,
    );
  /* La tinta de referencia es la MÁS PURA a 2 px o menos: el píxel de la
   * máscara más lejano del fondo dentro de la ventana 5×5. A 120 px un trazo
   * mide 2-3 px y no tiene "centro firme": tomar el vecino más cercano lejos
   * del fondo era compararse contra otra mezcla, y el corte caía al ~25 %. */
  const db = new Float32Array(N);
  /* Fuera de la máscara `bg` es NaN (ver `fondoLocal`) y `db` también. */
  for (let p = 0; p < N; p += 1) db[p] = mascara[p] === true ? distBg(p) : NaN;
  return (p) => {
    const x0 = p % ancho;
    const y0 = (p - x0) / ancho;
    let ref = -1;
    let mejor = PARECIDO_AL_FONDO_LOCAL;
    for (let dy = -2; dy <= 2; dy += 1)
      for (let dx = -2; dx <= 2; dx += 1) {
        const x = x0 + dx;
        const y = y0 + dy;
        if (x < 0 || y < 0 || x >= ancho || y >= alto) continue;
        const q = y * ancho + x;
        if (mascara[q] === true && db[q]! > mejor) {
          mejor = db[q]!;
          ref = q;
        }
      }
    if (ref < 0) return db[p]! < PARECIDO_AL_FONDO_LOCAL;
    const di = Math.hypot(
      data[p * 4]! - data[ref * 4]!,
      data[p * 4 + 1]! - data[ref * 4 + 1]!,
      data[p * 4 + 2]! - data[ref * 4 + 2]!,
    );
    return db[p]! < di;
  };
}

/* ── Islas de fondo: el pliegue de la tela no es una tilde ──────────────── */

/** Qué tan grande puede ser una isla, contra toda la máscara, para que se
 *  pregunte si es fondo. Un pliegue o una sombra suelta son piezas chicas; la
 *  tinta principal (las letras, la placa) queda siempre fuera de la pregunta. */
export const ISLA_MAXIMA = 0.05;
/** Qué piezas definen «la tinta principal»: las que pasan del 5 % del total. */
const PIEZA_PRINCIPAL = 0.05;

/** Quita de la máscara las islas (8-conexas) que se parecen más al fondo
 *  local que a la tinta principal. Una arruga de la tela queda como pieza
 *  suelta junto a las letras y, trazada, sale como una tilde («OBRÁ808»).
 *  El punto de la i, la tilde de la ñ, un acento real, tienen el COLOR DE LA
 *  TINTA: están más cerca de la tinta que del fondo y se quedan. Sólo quita;
 *  con alfa no toca nada (el alfa ya decidió). */
export function sinIslasDeFondo(imagen: Imagen, mascara: Mascara): Mascara {
  if (traeAlfa(imagen)) return mascara;
  const { data, width: ancho, height: alto } = imagen;
  const N = ancho * alto;
  const bg = fondoLocal(imagen, mascara);
  if (!bg) return mascara;
  const etiqueta = new Int32Array(N).fill(-1);
  const piezas: number[][] = [];
  for (let s = 0; s < N; s += 1) {
    if (mascara[s] !== true || etiqueta[s] !== -1) continue;
    const px: number[] = [];
    const pila = [s];
    etiqueta[s] = piezas.length;
    while (pila.length) {
      const p = pila.pop()!;
      px.push(p);
      const x = p % ancho;
      const y = (p - x) / ancho;
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= ancho || yy >= alto) continue;
          const q = yy * ancho + xx;
          if (mascara[q] === true && etiqueta[q] === -1) {
            etiqueta[q] = piezas.length;
            pila.push(q);
          }
        }
    }
    piezas.push(px);
  }
  const total = piezas.reduce((n, k) => n + k.length, 0);
  if (piezas.length < 2 || total === 0) return mascara;
  const media = (px: number[], fuente: ArrayLike<number>, paso: number) => {
    const c = [0, 0, 0];
    for (const p of px) for (let k = 0; k < 3; k += 1) c[k]! += fuente[p * paso + k]!;
    return c.map((v) => v / px.length);
  };
  /* La tinta principal: el color de cada pieza grande, tomado sólo de sus
   * píxeles lejos del fondo (el centro del trazo, no el antialias). */
  const tintas: number[][] = [];
  for (const px of piezas) {
    if (px.length < PIEZA_PRINCIPAL * total) continue;
    const firmes = px.filter(
      (p) =>
        Math.hypot(
          data[p * 4]! - bg[p * 3]!,
          data[p * 4 + 1]! - bg[p * 3 + 1]!,
          data[p * 4 + 2]! - bg[p * 3 + 2]!,
        ) > PARECIDO_AL_FONDO_LOCAL,
    );
    if (firmes.length) tintas.push(media(firmes, data, 4));
  }
  if (!tintas.length) return mascara;
  const salida = [...mascara];
  for (const px of piezas) {
    if (px.length >= ISLA_MAXIMA * total) continue;
    const c = media(px, data, 4);
    const f = media(px, bg, 3);
    const aFondo = Math.hypot(c[0]! - f[0]!, c[1]! - f[1]!, c[2]! - f[2]!);
    const aTinta = Math.min(
      ...tintas.map((t) => Math.hypot(c[0]! - t[0]!, c[1]! - t[1]!, c[2]! - t[2]!)),
    );
    if (aFondo < aTinta) for (const p of px) salida[p] = false;
  }
  return salida;
}

/* ── Empaque en el marco (v17, cableada tras `sinRayaDeLaOrilla`) ─────────── *
 * v17b se rechazó en las fotos: su paso 2 quitaba toda tinta fina que tocara
 * el marco y se llevaba la punta de estrella de 07 (122 px) y una mota de 03
 * (3 px). v17c: el brillo además es LARGO (`LARGO_DEL_BRILLO`). Bitácora
 * 2026-10-05 (v17c).
 * Reemplaza a `sinEmpaquePegadoAlMarco` (RECHAZADA el 2026-10-05: decidía por
 * cuánto marco toca la tinta y borraba las puntas de un renglón que llega a la
 * orilla). Esta decide por CAUSA: de qué color es lo que toca el marco.
 * Juez: `evals/datos/reglas-vector-sobre-empaque.ts` (8 empaques, 9 controles). */

/** Un trazo de tinta es «fino» si no cabe en él un cuadrado de 2k + 1 px
 *  (apertura de radio k): los brillos del plástico (2–6 px) y el tallo (≤ 8 px)
 *  lo son; las astas de letra de los controles (≥ 13 px), no. */
export const RADIO_DEL_BRILLO = 4;
/** Largo mínimo (lado mayor de su caja, en fracción del lado menor del
 *  recorte) de un trazo fino que toca el marco para ser brillo (v17c). En el
 *  sintético los brillos miden ≥ 0.081 y las puntas cortadas y la pelusa de
 *  los controles K7–K9 ≤ 0.048; barrido: 0 fallas con 0.05–0.12, se toma
 *  el medio geométrico. */
export const LARGO_DEL_BRILLO = 0.08;
/** ΔE76 para que dos píxeles vecinos de tinta gruesa sean la misma región. */
export const DELTA_E_DE_REGION = 18;
/** ΔE76 a un color dominante del fondo del marco para que una región sea
 *  del color del empaque. */
export const DELTA_E_DEL_EMPAQUE = 20;
/** Fracción de los píxeles de fondo del marco que hace dominante a un color. */
export const PARTE_DOMINANTE_DEL_MARCO = 0.1;
/** Fracción de la orilla de una región contra lo quitado que la hace parte
 *  de ello (el texto de la etiqueta queda rodeado por ella). */
export const PARTE_RODEADA = 0.5;

/** EL EMPAQUE EN EL MARCO. Un logotipo fotografiado sobre un empaque (02:
 *  Svetia sobre una bolsa) deja tinta que no es el logotipo pegada al marco:
 *  brillos blancos finos, el empaque encerrado entre brillos y la placa (la
 *  inundación no entra) y la etiqueta. Se decide por color y forma, no por
 *  cuánto marco se toca:
 *   1. La tinta gruesa (apertura de radio `RADIO_DEL_BRILLO`) se parte en
 *      regiones de color (`DELTA_E_DE_REGION`). Si la mayor toca el marco
 *      (arte a sangre, logotipo cortado, foto llena), no se toca nada.
 *   2. Lo fino que toca el marco y es largo (`LARGO_DEL_BRILLO`) es brillo:
 *      fondo. La punta que el marco corta y la pelusa son cortas.
 *   3. Una región gruesa que toca el marco o un brillo quitado y es de un
 *      color dominante del fondo del marco (`DELTA_E_DEL_EMPAQUE`) es empaque.
 *   4. Una región gruesa que toca el marco y no es continuación del
 *      logotipo —no hay región que NO toque el marco, del mismo color y al
 *      menos de su tamaño (lo que el marco corta es menor que la pieza
 *      entera)— es empaque (la etiqueta). El renglón que llega a la orilla
 *      se queda: sus letras de en medio son del mismo color y tamaño.
 *   5. Lo encerrado por lo grueso quitado (el texto de la etiqueta) y lo fino
 *      que queda pegado a lo quitado (el tallo hacia la etiqueta) salen. */
export function sinEmpaqueEnElMarco(
  imagen: Imagen,
  mascara: Mascara,
  /** Sólo para la eval sintética (barrido de constantes). */
  ajuste: {
    radio?: number;
    region?: number;
    empaque?: number;
    largo?: number;
    /** Sólo diagnóstico: por píxel, el paso que lo quitó (2, 3, 4, 5). */
    traza?: {
      paso?: Uint8Array;
      regiones?: { n: number; c: number[]; toca: boolean }[];
      mayor?: number;
      fondos?: number[][];
      finasMarco?: { n: number; ext: number; frac: number; alarg: number }[];
    };
  } = {},
): Mascara {
  const k = ajuste.radio ?? RADIO_DEL_BRILLO;
  const tReg = ajuste.region ?? DELTA_E_DE_REGION;
  const tEmp = ajuste.empaque ?? DELTA_E_DEL_EMPAQUE;
  const W = imagen.width;
  const H = imagen.height;
  const N = W * H;
  const enMarco = (p: number) => {
    const x = p % W;
    const y = (p - x) / W;
    return x === 0 || y === 0 || x === W - 1 || y === H - 1;
  };
  const m = new Uint8Array(N);
  let tocaAlgo = false;
  for (let p = 0; p < N; p += 1) {
    m[p] = mascara[p] ? 1 : 0;
    if (m[p] && enMarco(p)) tocaAlgo = true;
  }
  if (!tocaAlgo) return mascara;
  const L = new Float32Array(N * 3);
  for (let p = 0; p < N; p += 1) {
    const [l, a, b] = aLab({
      r: imagen.data[p * 4]!,
      g: imagen.data[p * 4 + 1]!,
      b: imagen.data[p * 4 + 2]!,
    });
    L[p * 3] = l;
    L[p * 3 + 1] = a;
    L[p * 3 + 2] = b;
  }
  const dE = (p: number, c: readonly number[]) =>
    Math.hypot(L[p * 3]! - c[0]!, L[p * 3 + 1]! - c[1]!, L[p * 3 + 2]! - c[2]!);
  const deMismoColor = (a: readonly number[], b: readonly number[], t: number) =>
    Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!) < t;

  /* colores dominantes del fondo del marco (agrupación voraz) */
  const dominantes: { c: number[]; n: number }[] = [];
  let enFondoDelMarco = 0;
  for (let p = 0; p < N; p += 1) {
    if (m[p] || !enMarco(p)) continue;
    enFondoDelMarco += 1;
    const g = dominantes.find((d) => dE(p, d.c) < tEmp);
    if (g) {
      g.n += 1;
      for (let i = 0; i < 3; i += 1) g.c[i] = g.c[i]! + (L[p * 3 + i]! - g.c[i]!) / g.n;
    } else dominantes.push({ c: [L[p * 3]!, L[p * 3 + 1]!, L[p * 3 + 2]!], n: 1 });
  }
  const fondos = dominantes.filter((d) => d.n >= PARTE_DOMINANTE_DEL_MARCO * enFondoDelMarco);

  const vecinos = (q: number) => {
    const x = q % W;
    return [x > 0 ? q - 1 : -1, x < W - 1 ? q + 1 : -1, q - W, q + W];
  };
  /* regiones de color sobre una máscara (4-vecinos, ΔE a la media) */
  const regiones = (g: Uint8Array) => {
    const reg = new Int32Array(N).fill(-1);
    const R: { n: number; c: number[]; toca: boolean }[] = [];
    for (let s = 0; s < N; s += 1) {
      if (!g[s] || reg[s]! >= 0) continue;
      const id = R.length;
      const r = { n: 0, c: [L[s * 3]!, L[s * 3 + 1]!, L[s * 3 + 2]!], toca: false };
      R.push(r);
      reg[s] = id;
      const pila = [s];
      while (pila.length) {
        const q = pila.pop()!;
        r.n += 1;
        for (let i = 0; i < 3; i += 1) r.c[i] = r.c[i]! + (L[q * 3 + i]! - r.c[i]!) / r.n;
        if (enMarco(q)) r.toca = true;
        for (const v of vecinos(q)) {
          if (v < 0 || v >= N || !g[v] || reg[v]! >= 0) continue;
          if (dE(v, r.c) < tReg) {
            reg[v] = id;
            pila.push(v);
          }
        }
      }
    }
    return { reg, R };
  };

  /* 1. Lo grueso es lo que sobrevive a la apertura de radio k DENTRO DE SU
   *    PROPIO COLOR: el filo de un brillo blanco pegado al empaque encerrado
   *    sobrevive a la apertura de la forma (cabe el cuadrado si se mezcla con
   *    el empaque), no a la de su color. */
  const previo = regiones(morfologia(morfologia(m, W, H, k, true), W, H, k, false)).reg;
  const h = new Int32Array(N).fill(-1);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const i = previo[y * W + x]!;
      if (i < 0) continue;
      let igual = true;
      for (let d = Math.max(0, x - k); d <= Math.min(W - 1, x + k) && igual; d += 1)
        igual = previo[y * W + d] === i;
      if (igual) h[y * W + x] = i;
    }
  const centro = new Uint8Array(N);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const i = h[y * W + x]!;
      if (i < 0) continue;
      let igual = true;
      for (let d = Math.max(0, y - k); d <= Math.min(H - 1, y + k) && igual; d += 1)
        igual = h[d * W + x] === i;
      if (igual) centro[y * W + x] = 1;
    }
  const gruesa = morfologia(centro, W, H, k, false);
  const fina = new Uint8Array(N);
  for (let p = 0; p < N; p += 1) fina[p] = m[p] && !gruesa[p] ? 1 : 0;
  const { reg, R } = regiones(gruesa);
  let mayor = -1;
  for (let i = 0; i < R.length; i += 1) if (mayor < 0 || R[i]!.n > R[mayor]!.n) mayor = i;
  const tz = ajuste.traza;
  if (tz) {
    tz.regiones = R;
    tz.mayor = mayor;
    tz.fondos = fondos.map((d) => d.c);
    tz.paso = new Uint8Array(N);
  }
  if (mayor < 0 || R[mayor]!.toca) return mascara;

  const fuera = new Uint8Array(N);
  const finas = piezasDe(fina, W, H);
  /* 2. lo fino que toca el marco es brillo si es LARGO: un brillo cruza el
   *    empaque; una punta del logotipo que el marco corta sólo es fina en su
   *    último tramo, y una mota de pelusa mide unos px (v17c). */
  const largoMin = (ajuste.largo ?? LARGO_DEL_BRILLO) * Math.min(W, H);
  const extension = new Float64Array(finas.toca.length);
  {
    const bb = new Float64Array(finas.toca.length * 4).fill(NaN);
    for (let p = 0; p < N; p += 1) {
      if (!fina[p]) continue;
      const i = finas.lab[p]!;
      const x = p % W;
      const y = (p - x) / W;
      if (Number.isNaN(bb[i * 4]!)) bb.set([x, y, x, y], i * 4);
      else {
        bb[i * 4] = Math.min(bb[i * 4]!, x);
        bb[i * 4 + 1] = Math.min(bb[i * 4 + 1]!, y);
        bb[i * 4 + 2] = Math.max(bb[i * 4 + 2]!, x);
        bb[i * 4 + 3] = Math.max(bb[i * 4 + 3]!, y);
      }
    }
    for (let i = 0; i < extension.length; i += 1)
      extension[i] = Math.max(bb[i * 4 + 2]! - bb[i * 4]!, bb[i * 4 + 3]! - bb[i * 4 + 1]!) + 1;
  }
  for (let p = 0; p < N; p += 1)
    if (fina[p] && finas.toca[finas.lab[p]!] && extension[finas.lab[p]!]! >= largoMin) fuera[p] = 1;
  if (tz) {
    for (let p = 0; p < N; p += 1) if (fuera[p]) tz.paso![p] = 2;
    const bb = new Map<number, number[]>();
    for (let p = 0; p < N; p += 1) {
      if (!fina[p] || !finas.toca[finas.lab[p]!]) continue;
      const x = p % W;
      const y = (p - x) / W;
      const b = bb.get(finas.lab[p]!) ?? [x, y, x, y, 0];
      b[0] = Math.min(b[0]!, x);
      b[1] = Math.min(b[1]!, y);
      b[2] = Math.max(b[2]!, x);
      b[3] = Math.max(b[3]!, y);
      b[4]! += 1;
      bb.set(finas.lab[p]!, b);
    }
    tz.finasMarco = [...bb.values()].map((b) => {
      const ext = Math.max(b[2]! - b[0]!, b[3]! - b[1]!) + 1;
      return { n: b[4]!, ext, frac: ext / Math.min(W, H), alarg: (ext * ext) / b[4]! };
    });
  }
  /* 3 y 4, hasta que no cambie: lo pegado a lo ya quitado también se juzga
   * (el empaque encerrado entre un brillo, la placa y la etiqueta). */
  const quitada = new Uint8Array(R.length);
  for (let cambio = true; cambio;) {
    cambio = false;
    /* «pegada»: a k + 1 px o menos de lo quitado (la apertura deja del lado
     * grueso un filo del brillo de hasta k px). */
    const cerca = morfologia(fuera, W, H, k + 1, false);
    const pegada = new Uint8Array(R.length);
    for (let p = 0; p < N; p += 1) {
      const i = reg[p]!;
      if (i >= 0 && !quitada[i] && cerca[p]) pegada[i] = 1;
    }
    for (let i = 0; i < R.length; i += 1) {
      const r = R[i]!;
      if (quitada[i] || (!r.toca && !pegada[i])) continue;
      /* 3. de un color dominante del fondo del marco */
      let sale = fondos.some((d) => deMismoColor(r.c, d.c, tEmp));
      /* 4. lo que toca el marco y no es continuación del logotipo */
      if (!sale && r.toca)
        sale = !R.some((o) => !o.toca && o.n >= r.n && deMismoColor(o.c, r.c, tReg));
      if (sale) {
        quitada[i] = 1;
        cambio = true;
        if (tz) {
          const paso = fondos.some((d) => deMismoColor(r.c, d.c, tEmp)) ? 3 : 4;
          for (let p = 0; p < N; p += 1) if (reg[p] === i) tz.paso![p] = paso;
        }
      }
    }
    for (let p = 0; p < N; p += 1) if (reg[p]! >= 0 && quitada[reg[p]!]) fuera[p] = 1;
  }
  const muro = new Uint8Array(N);
  for (let p = 0; p < N; p += 1) if (reg[p]! >= 0 && quitada[reg[p]!]) muro[p] = 1;
  /* 5b. lo fino pegado a lo grueso quitado (el tallo) sale y también es muro:
   * si no, la inundación entraría por él a la etiqueta. */
  const finoPegado = () => {
    const sale = new Uint8Array(finas.toca.length);
    for (let p = 0; p < N; p += 1)
      if (fina[p] && !fuera[p] && vecinos(p).some((v) => v >= 0 && v < N && muro[v] === 1))
        sale[finas.lab[p]!] = 1;
    for (let p = 0; p < N; p += 1) if (fina[p] && sale[finas.lab[p]!]) muro[p] = fuera[p] = 1;
  };
  finoPegado();
  /* 5a. lo rodeado por lo quitado (el texto de la etiqueta, el tallo dentro
   * de ella): región gruesa con más de `PARTE_RODEADA` de su orilla contra lo
   * quitado grueso, hasta que no cambie. */
  for (let cambio = true; cambio;) {
    cambio = false;
    const contra = new Float64Array(R.length);
    const orilla = new Float64Array(R.length);
    for (let p = 0; p < N; p += 1) {
      const i = reg[p]!;
      if (i < 0 || quitada[i]) continue;
      for (const v of vecinos(p)) {
        if (v >= 0 && v < N && reg[v] === i) continue;
        orilla[i] = orilla[i]! + 1;
        if (v >= 0 && v < N && muro[v]) contra[i] = contra[i]! + 1;
      }
    }
    for (let i = 0; i < R.length; i += 1)
      if (!quitada[i] && orilla[i]! > 0 && contra[i]! > PARTE_RODEADA * orilla[i]!) {
        quitada[i] = 1;
        cambio = true;
      }
    if (cambio) {
      for (let p = 0; p < N; p += 1) if (reg[p]! >= 0 && quitada[reg[p]!]) muro[p] = fuera[p] = 1;
      finoPegado();
    }
  }
  finoPegado();
  if (tz) for (let p = 0; p < N; p += 1) if (fuera[p] && !tz.paso![p]) tz.paso![p] = 5;
  const salida: Mascara = new Array(N);
  for (let p = 0; p < N; p += 1) salida[p] = m[p] === 1 && !fuera[p];
  return salida;
}

/** Erosión o dilatación cuadrada separable (sumas corridas). */
function morfologia(m: Uint8Array, W: number, H: number, r: number, erosion: boolean): Uint8Array {
  const pasa = (src: Uint8Array, horiz: boolean) => {
    const out = new Uint8Array(W * H);
    const L = horiz ? W : H;
    const N = horiz ? H : W;
    for (let j = 0; j < N; j += 1) {
      const idx = (i: number) => (horiz ? j * W + i : i * W + j);
      let s = 0;
      for (let i = 0; i <= r && i < L; i += 1) s += src[idx(i)]!;
      for (let i = 0; i < L; i += 1) {
        const ventana = Math.min(L - 1, i + r) - Math.max(0, i - r) + 1;
        out[idx(i)] = erosion ? (s === ventana ? 1 : 0) : s > 0 ? 1 : 0;
        if (i - r >= 0) s -= src[idx(i - r)]!;
        if (i + r + 1 < L) s += src[idx(i + r + 1)]!;
      }
    }
    return out;
  };
  return pasa(pasa(m, true), false);
}

function piezasDe(m: Uint8Array, W: number, H: number) {
  const lab = new Int32Array(W * H).fill(-1);
  const toca: boolean[] = [];
  const tam: number[] = [];
  for (let p = 0; p < W * H; p += 1) {
    if (!m[p] || lab[p]! >= 0) continue;
    const k = toca.length;
    toca.push(false);
    tam.push(0);
    const pila = [p];
    lab[p] = k;
    while (pila.length) {
      const q = pila.pop()!;
      const x = q % W;
      const y = (q - x) / W;
      tam[k]! += 1;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) toca[k] = true;
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const X = x + dx;
          const Y = y + dy;
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          const s = Y * W + X;
          if (m[s] && lab[s]! < 0) {
            lab[s] = k;
            pila.push(s);
          }
        }
    }
  }
  return { lab, toca, tam };
}
