/* De contornos a un SVG que Wilcom pueda abrir sin volver a dibujar nada.
 *
 * LA DISTINCIÓN MÁS IMPORTANTE DE ESTE ARCHIVO, y la que hay que defender en
 * cada cambio: **la limpieza automática sólo quita RUIDO**. Motas por debajo de
 * `AREA_DE_MOTA_MM2` y fragmentos de uno o dos píxeles. Nada más. Todo lo demás
 * que parezca "no bordable" —un trazo demasiado delgado, una forma diminuta,
 * demasiados colores— se CONSERVA y viaja como `Advertencia` con su medida
 * real. Borrar una forma del cliente porque el sistema cree que no se puede
 * bordar es alterar su logotipo, y eso no se hace sin que una persona lo vea.
 *
 * EL ORDEN IMPORTA Y ES ÉSTE:
 *   1. milímetros    · el SVG nace ya a la medida final
 *   2. aplanar       · sin transformaciones, sin trazos, sin degradados
 *   3. unir          · un color, una capa, un `<path>`
 *   4. limpiar ruido · y sólo ruido, con acta de lo que se quitó
 *   5. simplificar   · Ramer-Douglas-Peucker con tolerancia EN MILÍMETROS
 *   6. ordenar       · fondos grandes primero, cada capa etiquetada
 *   7. advertir      · con la medida real, nunca con un adjetivo
 *
 * POR QUÉ EL SVG YA VA A TAMAÑO FINAL. Wilcom aplica densidades de puntada al
 * convertir el vector. Si el archivo llega a otra escala y se redimensiona
 * DESPUÉS, la densidad se multiplica con él y sale un bordado que rompe la
 * aguja. Por eso `width`/`height` van en milímetros y el `viewBox` va en las
 * mismas unidades: abrir y convertir, sin tocar nada.
 */

import ARCHIVO_DE_BORDABILIDAD from "@/../datos-reales/negocio/bordabilidad.json";
import type { Advertencia, CapaDeColor } from "@/lib/arte-vectorial";
import { SE_PUEDE_EMPAREJAR, CUANTOS_CON_COLOR, CUANTOS_HILOS_REALES } from "@/lib/catalogo-hilos";
import type { Trazo, CapaTrazada, Contorno, Punto } from "@/lib/vector/trazar";
import type { Encaje } from "@/lib/vector/medida";
import {
  anilloEnCurvas,
  aplanarAnillo,
  esquinasDe,
  type AnilloEnCurvas,
} from "@/lib/vector/bezier";

/* ── 1. Los umbrales de la limpieza ──────────────────────────────────────── */

/** Una mota más chica que esto, a la medida final, no es arte: es polvo de la
 *  foto, un píxel del compresor JPEG o una salpicadura del escaneo. 0.2 mm² es
 *  un cuadrito de 0.45 mm de lado; la aguja más fina de bordado no lo resuelve
 *  ni el ojo lo distingue. */
export const AREA_DE_MOTA_MM2 = 0.2;

/** Un contorno que nació de uno o dos píxeles de la imagen de entrada tampoco
 *  es arte, aunque a la medida final su área dé más de una mota (una foto
 *  chiquita escalada a 8 cm infla cada píxel). Las dos condiciones se miran por
 *  separado a propósito. */
export const PIXELES_DE_FRAGMENTO = 2;

/** La tolerancia de Ramer-Douglas-Peucker, EN MILÍMETROS SOBRE LA TELA. Ése es
 *  el número que significa algo: "el contorno simplificado no se aparta del
 *  original más de 0.15 mm". En píxeles de una foto de celular no significaría
 *  nada. El rango es el que se permite tocar sin rehacer el conjunto de
 *  prueba. */
export const TOLERANCIA_RDP_MM = 0.15;
export const TOLERANCIA_RDP_MM_MINIMA = 0.1;
export const TOLERANCIA_RDP_MM_MAXIMA = 0.2;

/** Meta, no límite duro. Un logotipo típico tiene que caber en 300 nodos para
 *  que el digitalizador trabaje cómodo. Pasarse no invalida el vector: dispara
 *  una advertencia con el conteo real. */
export const META_DE_NODOS = 300;

/** Tolerancia del ajuste de curvas en píxeles de la imagen de ENTRADA (ver
 *  `postProcesar`, paso 5). */
export const TOLERANCIA_DE_CURVA_PX = 0; // 0 = sólo los 0.15 mm (medido: sin ganancia a 0.5-0.75 px)

/** A qué distancia de orilla, en píxeles de la foto, se mide el giro que hace
 *  esquina: más corto que el ruido de la orilla y cada ondita es «esquina». */
export const ALCANCE_DE_ESQUINA_PX = 0; // 0 = el alcance de siempre (medido: 4-6 px no bajó las rectas)

/** Decimales de milímetro en las coordenadas del SVG. Tres = una micra: más
 *  sería peso muerto en el archivo, menos se notaría en el contorno. */
export const DECIMALES_MM = 3;

/* ── 2. Los umbrales de bordabilidad ─────────────────────────────────────── */

/** De dónde salió cada número, y es la parte que no se puede perder:
 *
 *  · `confirmado` · el área de Bordado de UNITAM lo midió en sus máquinas.
 *  · `externo-sin-confirmar` · sale de `bordabilidad.json`, que es fuente
 *    publicada real (Wilcom y guías de digitalizadores) pero NO de UNITAM. Una
 *    máquina, una aguja o una tela distintas mueven estos límites.
 *  · `por-omision` · no se pudo leer el archivo y se usaron valores de taller.
 *
 * Mientras no sea `confirmado`, toda salida lleva la advertencia
 * `umbrales-sin-confirmar`. Y la política del propio archivo manda: **ADVERTIR,
 * NUNCA BLOQUEAR** — un umbral sin confirmar no detiene una venta. */
export type OrigenDeUmbrales = "confirmado" | "externo-sin-confirmar" | "por-omision";

export type UmbralesDeBordabilidad = {
  /** Grosor mínimo de una línea para que se pueda bordar. */
  grosorMinimoMm: number;
  /** Área mínima de una región rellena para que alcance a formarse. */
  areaMinimaDeFormaMm2: number;
  /** Colores por encima de los cuales el cambio de hilo domina el costo. */
  maximoDeColores: number;
  origen: OrigenDeUmbrales;
  fuente: string;
  /** El mensaje que el propio dato trae para cada umbral. Se usa tal cual y se
   *  le agrega la medida real: la redacción es del dato, no del código. */
  mensajes: { grosor: string; area: string; colores: string };
};

/** Último recurso, sólo si `bordabilidad.json` no se puede leer. Estos números
 *  NO son de UNITAM ni de ninguna fuente citada: son de taller, y por eso el
 *  origen sale `por-omision` y la salida lo advierte. */
export const UMBRALES_POR_OMISION: UmbralesDeBordabilidad = {
  grosorMinimoMm: 1,
  areaMinimaDeFormaMm2: 1,
  maximoDeColores: 8,
  origen: "por-omision",
  fuente:
    "No se pudo leer datos-reales/negocio/bordabilidad.json. Estos umbrales son de taller, sin fuente citada, y por eso toda salida lo advierte.",
  mensajes: {
    grosor: "Hay líneas más finas de lo que se puede bordar.",
    area: "Hay detalles demasiado chicos para formarse con puntadas.",
    colores: "El arte trae muchos colores y cada uno es un cambio de hilo en máquina.",
  },
};

/** Las tres claves de `bordabilidad.json` que este módulo sabe medir sobre un
 *  vector. Las otras cinco —altura de letra, contorno satín, longitud de
 *  puntada— se miden sobre el texto o sobre la puntada ya digitalizada, no
 *  sobre el contorno, así que NO se leen aquí: fingir que se miden sería peor
 *  que no medirlas. */
export const CLAVES_DE_BORDABILIDAD = {
  grosor: "ancho-minimo-linea",
  area: "area-minima-bordable",
  colores: "colores-para-advertir",
} as const;

type UmbralDelArchivo = {
  clave?: unknown;
  valor?: unknown;
  mensaje?: unknown;
  confirmadoConUnitam?: unknown;
};
type ArchivoDeBordabilidad = {
  umbrales?: unknown;
  origen?: unknown;
  estado?: unknown;
  confirmadoConUnitam?: unknown;
};

const numeroPositivo = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;

/** Lee los umbrales de `bordabilidad.json`. Si falta una de las tres claves, o
 *  su valor no es un número usable, TODO el conjunto baja a `por-omision`:
 *  media verdad marcada como verdad entera sería peor que el hueco.
 *
 *  Se le puede pasar otra fuente (para probar, o el día que el área de Bordado
 *  entregue la suya); sin argumento lee el archivo del repo. */
export function leerBordabilidad(
  fuente: unknown = ARCHIVO_DE_BORDABILIDAD,
): UmbralesDeBordabilidad {
  if (!fuente || typeof fuente !== "object") return UMBRALES_POR_OMISION;
  const f = fuente as ArchivoDeBordabilidad;
  if (!Array.isArray(f.umbrales)) return UMBRALES_POR_OMISION;

  const lista = f.umbrales as UmbralDelArchivo[];
  const buscar = (clave: string): UmbralDelArchivo | undefined =>
    lista.find((u) => u.clave === clave);

  const grosor = buscar(CLAVES_DE_BORDABILIDAD.grosor);
  const area = buscar(CLAVES_DE_BORDABILIDAD.area);
  const colores = buscar(CLAVES_DE_BORDABILIDAD.colores);

  const vGrosor = numeroPositivo(grosor?.valor);
  const vArea = numeroPositivo(area?.valor);
  const vColores = numeroPositivo(colores?.valor);
  if (vGrosor === null || vArea === null || vColores === null) return UMBRALES_POR_OMISION;

  const confirmados = [grosor, area, colores].every((u) => u?.confirmadoConUnitam === true);
  const texto = (u: UmbralDelArchivo | undefined, porOmision: string): string =>
    typeof u?.mensaje === "string" && u.mensaje.length > 0 ? u.mensaje : porOmision;

  return {
    grosorMinimoMm: vGrosor,
    areaMinimaDeFormaMm2: vArea,
    maximoDeColores: vColores,
    origen: confirmados ? "confirmado" : "externo-sin-confirmar",
    fuente:
      typeof f.origen === "string"
        ? `datos-reales/negocio/bordabilidad.json (${f.estado ?? "?"}) · ${f.origen}`
        : "datos-reales/negocio/bordabilidad.json",
    mensajes: {
      grosor: texto(grosor, UMBRALES_POR_OMISION.mensajes.grosor),
      area: texto(area, UMBRALES_POR_OMISION.mensajes.area),
      colores: texto(colores, UMBRALES_POR_OMISION.mensajes.colores),
    },
  };
}

/* ── 3. Geometría ────────────────────────────────────────────────────────── */

/** Área con signo de un anillo cerrado (fórmula del cordón de zapato). El signo
 *  dice el sentido de giro; para medir se usa el valor absoluto. */
export function areaDeAnillo(puntos: readonly Punto[]): number {
  let s = 0;
  for (let i = 0; i < puntos.length; i += 1) {
    const a = puntos[i];
    const b = puntos[(i + 1) % puntos.length];
    if (!a || !b) continue;
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

export function perimetroDeAnillo(puntos: readonly Punto[]): number {
  let s = 0;
  for (let i = 0; i < puntos.length; i += 1) {
    const a = puntos[i];
    const b = puntos[(i + 1) % puntos.length];
    if (!a || !b) continue;
    s += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return s;
}

/** Grosor aproximado de una forma alargada: `2 · área / perímetro`.
 *
 * POR QUÉ ASÍ Y NO CON LA CAJA. La caja de una barra en diagonal es casi
 * cuadrada y diría que la barra es gruesa. `2A/P` da el ancho real de una cinta
 * sin importar su orientación ni si es curva —es exacto para un rectángulo
 * largo y se queda corto, del lado prudente, para una forma compacta—. Es una
 * aproximación y se llama así; la medida fina la da el digitalizador. */
export function grosorAproximado(puntos: readonly Punto[]): number {
  const p = perimetroDeAnillo(puntos);
  if (p <= 0) return 0;
  return (2 * Math.abs(areaDeAnillo(puntos))) / p;
}

const distanciaARecta = (p: Punto, a: Punto, b: Punto): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const largo = Math.hypot(dx, dy);
  if (largo === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / largo;
};

/** Ramer-Douglas-Peucker sobre una polilínea ABIERTA. */
export function simplificarPolilinea(puntos: readonly Punto[], tolerancia: number): Punto[] {
  if (puntos.length <= 2) return [...puntos];
  const a = puntos[0];
  const b = puntos[puntos.length - 1];
  if (!a || !b) return [...puntos];

  let peor = 0;
  let indice = -1;
  for (let i = 1; i < puntos.length - 1; i += 1) {
    const p = puntos[i];
    if (!p) continue;
    const d = distanciaARecta(p, a, b);
    if (d > peor) {
      peor = d;
      indice = i;
    }
  }
  if (peor <= tolerancia || indice < 0) return [a, b];

  const izq = simplificarPolilinea(puntos.slice(0, indice + 1), tolerancia);
  const der = simplificarPolilinea(puntos.slice(indice), tolerancia);
  return [...izq.slice(0, -1), ...der];
}

/** RDP sobre un anillo CERRADO.
 *
 * Un anillo no tiene extremos, así que hay que elegir dos anclas o el resultado
 * depende de dónde empezó a contar el trazador. Se toman el primer punto y el
 * más lejano a él: son los dos vértices que ningún criterio razonable quitaría,
 * y con eso la simplificación es estable frente al punto de arranque. */
export function simplificarAnillo(puntos: readonly Punto[], tolerancia: number): Punto[] {
  if (puntos.length <= 4) return [...puntos];
  const a = puntos[0];
  if (!a) return [...puntos];

  let lejano = 1;
  let peor = -1;
  for (let i = 1; i < puntos.length; i += 1) {
    const p = puntos[i];
    if (!p) continue;
    const d = Math.hypot(p.x - a.x, p.y - a.y);
    if (d > peor) {
      peor = d;
      lejano = i;
    }
  }

  const mitadA = simplificarPolilinea(puntos.slice(0, lejano + 1), tolerancia);
  const mitadB = simplificarPolilinea([...puntos.slice(lejano), a], tolerancia);
  const anillo = [...mitadA.slice(0, -1), ...mitadB.slice(0, -1)];
  return anillo.length >= 3 ? anillo : [...puntos];
}

/** La distancia más grande de un punto de `a` al contorno cerrado `b`. */
function separacionMaxima(a: readonly Punto[], b: readonly Punto[]): number {
  let peor = 0;
  for (const p of a) {
    let mejor = Number.POSITIVE_INFINITY;
    for (let i = 0; i < b.length; i += 1) {
      const u = b[i]!;
      const v = b[(i + 1) % b.length]!;
      const dx = v.x - u.x;
      const dy = v.y - u.y;
      const l2 = dx * dx + dy * dy;
      const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - u.x) * dx + (p.y - u.y) * dy) / l2));
      const d = Math.hypot(p.x - (u.x + t * dx), p.y - (u.y + t * dy));
      if (d < mejor) mejor = d;
    }
    if (mejor > peor) peor = mejor;
  }
  return peor;
}

/** Pasadas del suavizado de orilla antes del ajuste de curvas. */
export const PASADAS_DE_SUAVIZADO = 0; // apagado: medido sin ganancia (Kingston 818 → 744 L)

/** SUAVIZAR LA ORILLA, NO LA IMAGEN, Y SIN TOCAR ESQUINAS. El ruido de la
 *  rejilla de la foto hace que Schneider parta cada tramo hasta dejarlo en
 *  rectas de dos puntos. Aquí cada vértice que NO es esquina (`esquinasDe`, el
 *  mismo criterio del ajuste) se promedia con sus vecinos (núcleo 1-2-1), unas
 *  pocas pasadas: la escalera se vuelve curva, la esquina de la «E» queda
 *  fija. La curva resultante se sigue comprobando contra el contorno ORIGINAL
 *  (separación ≤ 2 tolerancias y área ±3 %): si el suavizado movió la forma,
 *  el contorno se queda en polilínea. */
export function suavizarOrilla(
  puntos: readonly Punto[],
  alcance: number,
  pasadas: number,
): Punto[] {
  const n = puntos.length;
  if (n < 8 || pasadas <= 0) return [...puntos];
  const fijo = new Uint8Array(n);
  for (const i of esquinasDe(puntos, alcance)) fijo[i] = 1;
  let a = puntos.map((p) => ({ x: p.x, y: p.y }));
  for (let k = 0; k < pasadas; k += 1) {
    const b = a.map((p, i) => {
      if (fijo[i]) return p;
      const u = a[(i - 1 + n) % n]!;
      const v = a[(i + 1) % n]!;
      return { x: 0.25 * u.x + 0.5 * p.x + 0.25 * v.x, y: 0.25 * u.y + 0.5 * p.y + 0.25 * v.y };
    });
    a = b;
  }
  return a;
}

/* ── 4. El resultado ─────────────────────────────────────────────────────── */

export type PiezaRetirada = {
  capa: string;
  hex: string;
  motivo: "mota" | "fragmento";
  areaMm2: number;
  puntos: number;
};

export type ResultadoDePostProceso = {
  svg: string;
  anchoMm: number;
  altoMm: number;
  nodos: number;
  capas: readonly CapaDeColor[];
  advertencias: readonly Advertencia[];
  /** Acta de la limpieza: qué se quitó, de qué color y de qué tamaño. Sin esto
   *  la limpieza sería indistinguible de una pérdida. */
  retiradas: readonly PiezaRetirada[];
  /** Nodos antes de simplificar, para poder decir cuánto ahorró RDP. */
  nodosAntes: number;
  umbrales: UmbralesDeBordabilidad;
};

export type OpcionesDePostProceso = {
  /** Contenido de `datos-reales/negocio/bordabilidad.json` cuando exista. */
  bordabilidad?: unknown;
  toleranciaMm?: number;
  /** `true` escribe el contorno en cúbicas Bézier (`C`) con esquinas
   *  conservadas, en vez de polilínea (`L`). Aquí va apagado por omisión, pero
   *  `compilarVector` lo PRENDE por omisión: el lector del paquete
   *  (`paquete-arte/raster.ts`) y el del PDF ya leen `C`. */
  curvas?: boolean;
  /** El acta de una limpieza anterior, para que el reporte salga completo.
   *  `compilar.ts` limpia ANTES de medir —si no, una mota de polvo en la
   *  esquina infla la caja del arte y con ella la medida declarada— y le pasa
   *  aquí lo que ya había quitado. */
  retiradasPrevias?: readonly PiezaRetirada[];
};

/* ── 4 bis. La limpieza, sola y con acta ─────────────────────────────────── */

/** PASO 4 · LIMPIEZA, Y SÓLO DE RUIDO.
 *
 * Dos criterios, los dos con nombre, y nada más: una mota por debajo de
 * `AREA_DE_MOTA_MM2` a la medida final, o un contorno que nació de uno o dos
 * píxeles de la imagen. Todo lo que sobrevive viaja, aunque parezca imbordable;
 * para eso están las advertencias.
 *
 * Está aparte de `postProcesar` porque tiene que correr ANTES de medir: la caja
 * del arte es la medida que se declara, y una salpicadura de polvo en una
 * esquina la inflaría. `compilar.ts` la usa así.
 *
 * Los píxeles de cada contorno se estiman repartiendo los del color entre sus
 * contornos por área: es la manera de poder decir "esto nació de dos píxeles"
 * sin volver a recorrer la imagen. */
export function limpiarRuido(
  trazo: Trazo,
  escalaMmPorPx: number,
): { trazo: Trazo; retiradas: PiezaRetirada[] } {
  const retiradas: PiezaRetirada[] = [];
  const capas: CapaTrazada[] = [];

  trazo.capas.forEach((capa, i) => {
    /* El área NETA de la capa: los contornos exteriores menos sus huecos. Sumar
     * los valores absolutos contaría el hueco de una dona como si fuera tela y
     * el reparto de píxeles saldría a la mitad — con eso, formas legítimas
     * pasarían por fragmentos de dos píxeles y se borrarían. Neta es la que
     * corresponde a `capa.pixeles`. */
    const areaNeta = Math.abs(
      capa.contornos.reduce((s, c) => {
        const a = Math.abs(areaDeAnillo(c.puntos));
        return s + (c.hueco ? -a : a);
      }, 0),
    );
    const pixelesPorArea = areaNeta > 0 ? capa.pixeles / areaNeta : 0;
    const quedan: Contorno[] = [];

    for (const c of capa.contornos) {
      const areaPx = Math.abs(areaDeAnillo(c.puntos));
      const areaMm2 = areaPx * escalaMmPorPx * escalaMmPorPx;
      const pixeles = areaNeta > 0 ? areaPx * pixelesPorArea : capa.pixeles;
      const esMota = areaMm2 < AREA_DE_MOTA_MM2;
      const esFragmento = pixeles <= PIXELES_DE_FRAGMENTO;
      if (esMota || esFragmento) {
        retiradas.push({
          capa: `color-${i + 1}`,
          hex: capa.hex,
          motivo: esMota ? "mota" : "fragmento",
          areaMm2: Number(areaMm2.toFixed(4)),
          puntos: c.puntos.length,
        });
        continue;
      }
      quedan.push(c);
    }

    if (quedan.length > 0) capas.push({ ...capa, contornos: quedan });
  });

  return { trazo: { ...trazo, capas }, retiradas };
}

/** Cuánto puede salirse una curva de la caja declarada del arte, en mm.
 *  La mitad de la tolerancia con que el paquete compara tinta contra medida. */
export const HOLGURA_DE_CAJA_MM = 0.05;

function dentroDeLaCaja(
  curva: readonly Punto[],
  anchoMm: number,
  altoMm: number,
  holgura: number,
): boolean {
  return curva.every(
    (p) =>
      p.x >= -holgura && p.x <= anchoMm + holgura && p.y >= -holgura && p.y <= altoMm + holgura,
  );
}

type ContornoMm = { puntos: Punto[]; hueco: boolean; areaMm2: number; curvas?: AnilloEnCurvas };

const redondear = (v: number): string => {
  const r = Number(v.toFixed(DECIMALES_MM));
  return Object.is(r, -0) ? "0" : String(r);
};

const escaparAtributo = (v: string): string =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* ── 5. El post-proceso ──────────────────────────────────────────────────── */

export function postProcesar(
  trazo: Trazo,
  encaje: Encaje,
  opciones: OpcionesDePostProceso = {},
): ResultadoDePostProceso {
  const umbrales = leerBordabilidad(opciones.bordabilidad);
  const tolerancia = Math.min(
    TOLERANCIA_RDP_MM_MAXIMA,
    Math.max(TOLERANCIA_RDP_MM_MINIMA, opciones.toleranciaMm ?? TOLERANCIA_RDP_MM),
  );

  const escala = encaje.escalaMmPorPx;
  const origenX = encaje.cajaPx.x;
  const origenY = encaje.cajaPx.y;

  const advertencias: Advertencia[] = [];

  /* PASO 4 · LIMPIEZA. Se corre aquí también, no sólo en `compilar.ts`: quien
   * llame directo a `postProcesar` no puede saltársela, y a esta escala —que
   * puede no ser la de la primera pasada— todavía puede aparecer una mota que
   * antes no lo era. Lo que ya se había quitado entra por `retiradasPrevias`
   * para que el acta salga completa. */
  const limpio = limpiarRuido(trazo, escala);
  const retiradas: PiezaRetirada[] = [...(opciones.retiradasPrevias ?? []), ...limpio.retiradas];

  /* PASO 1 · MILÍMETROS. Cada punto se lleva a mm y se recuesta contra el
   * origen de la caja del arte: el SVG queda ceñido al logotipo, sin el margen
   * que traía la foto. */
  const aMm = (c: Contorno): ContornoMm => {
    const puntos = c.puntos.map((p) => ({
      x: (p.x - origenX) * escala,
      y: (p.y - origenY) * escala,
    }));
    return { puntos, hueco: c.hueco, areaMm2: Math.abs(areaDeAnillo(puntos)) };
  };

  type CapaEnMm = { hex: string; contornos: ContornoMm[]; areaMm2: number; pixeles: number };
  const capasMm: CapaEnMm[] = [];
  let nodosAntes = 0;

  for (const capa of limpio.trazo.capas) {
    const contornos = capa.contornos.map((c) => {
      nodosAntes += c.puntos.length;
      return aMm(c);
    });
    if (contornos.length === 0) continue;
    capasMm.push({
      hex: capa.hex,
      contornos,
      areaMm2: contornos.reduce((s, c) => s + (c.hueco ? -c.areaMm2 : c.areaMm2), 0),
      pixeles: capa.pixeles,
    });
  }

  /* PASO 3 · UNIR. Dos entradas de la paleta pueden haber dado el mismo hex;
   * un color es una capa y una capa es un hilo, así que se funden. */
  const porHex = new Map<string, CapaEnMm>();
  for (const capa of capasMm) {
    const ya = porHex.get(capa.hex);
    if (ya) {
      ya.contornos.push(...capa.contornos);
      ya.areaMm2 += capa.areaMm2;
      ya.pixeles += capa.pixeles;
    } else porHex.set(capa.hex, { ...capa });
  }

  /* PASO 5 · SIMPLIFICAR. En polilínea, RDP con tolerancia de milímetro; en
   * curvas, Schneider con la MISMA tolerancia y esquinas conservadas. En curvas
   * la geometría que sigue (grosor, área) se mide sobre la curva ya ajustada. */
  let nodos = 0;
  /* LA TOLERANCIA DE LA CURVA TAMBIÉN SE MIDE EN PÍXELES DE LA FOTO. En una
   * foto la orilla trae medio píxel de ruido; a 0.3 mm/px eso ya pasa los
   * 0.15 mm y el ajuste de Schneider parte cada tramo hasta dejarlo en rectas
   * de dos puntos (medido: Kingston 922 rectas contra 142 cúbicas). La curva
   * se ajusta con lo mayor de los 0.15 mm y `TOLERANCIA_DE_CURVA_PX` píxeles
   * de la foto: el ruido de la rejilla no es forma del cliente. */
  const tolCurva = Math.max(tolerancia, TOLERANCIA_DE_CURVA_PX * escala);
  const alcanceDeEsquina = Math.max(0.35, 3 * tolerancia, ALCANCE_DE_ESQUINA_PX * escala);
  for (const capa of porHex.values()) {
    for (const c of capa.contornos) {
      if (opciones.curvas) {
        /* LA CURVA SE COMPRUEBA ANTES DE ENTRAR. Si la curva ajustada se aleja
         * del contorno trazado más de dos tolerancias en algún punto, o cambia
         * su área más de 3 %, ese contorno se queda en polilínea: una curva
         * bonita que mueve una letra es una letra alterada. */
        const curvas = anilloEnCurvas(
          suavizarOrilla(c.puntos, alcanceDeEsquina, PASADAS_DE_SUAVIZADO),
          tolCurva,
          alcanceDeEsquina,
        );
        const plana = aplanarAnillo(curvas, 8);
        const area0 = Math.abs(areaDeAnillo(c.puntos));
        const area1 = Math.abs(areaDeAnillo(plana));
        /* NI LA CAJA. La caja del vector es la medida que se declara; una
         * cúbica que se sale de ella en la orilla de arriba agranda la tinta
         * sin agrandar la medida (el paquete lo mide a ±0.1 mm). Sólo se
         * vigila la caja DECLARADA: por dentro, una curva puede rebasar la
         * caja de su propio polígono sin mover ninguna medida. */
        const fiel =
          area0 > 0 &&
          dentroDeLaCaja(plana, encaje.anchoMm, encaje.altoMm, HOLGURA_DE_CAJA_MM) &&
          Math.abs(area1 - area0) / area0 <= 0.03 &&
          separacionMaxima(c.puntos, plana) <= 2 * tolCurva &&
          separacionMaxima(plana, c.puntos) <= 2 * tolCurva;
        /* Y SÓLO SI AHORRA NODOS. En el archivo la curva cuesta su `M` más un
         * comando por tramo (`contarNodos`); un rectángulo en polilínea son 4 y
         * en curvas serían 5. Curvas que agregan nodos no se escriben. */
        const recta = simplificarAnillo(c.puntos, tolerancia);
        if (fiel && curvas.tramos.length + 1 <= recta.length) {
          c.curvas = curvas;
          c.puntos = plana;
          nodos += curvas.tramos.length + 1;
        } else {
          c.puntos = recta;
          nodos += c.puntos.length;
        }
      } else {
        c.puntos = simplificarAnillo(c.puntos, tolerancia);
        nodos += c.puntos.length;
      }
    }
  }

  /* PASO 6 · ORDENAR. Los fondos grandes primero: es el orden en que se borda,
   * y el que evita que una capa chica quede sepultada bajo una grande. */
  const ordenadas = [...porHex.values()].sort((a, b) => b.areaMm2 - a.areaMm2);

  const capas: CapaDeColor[] = ordenadas.map((capa, i) => ({
    id: `color-${i + 1}`,
    hex: capa.hex,
    areaMm2: Number(capa.areaMm2.toFixed(3)),
    /* EL HUECO DE LOS HILOS, DECLARADO. Los hilos IRIS del catálogo real
     * traen `valorColor` vacío: no hay un solo RGB con el que emparejar. Por
     * eso `hiloClave` sale `null` y `confianza` sale `null`, que es lo correcto.
     * Rellenarlo con el catálogo de prueba sería inventar el hilo con el que se
     * va a bordar. */
    hiloClave: null,
    hiloNombre: null,
    origen: "sugerido" as const,
    confianza: null,
  }));

  /* PASO 2 · APLANAR (al escribir). No hay nada que aplanar porque nada se
   * construye con transformaciones: cada `<path>` nace en coordenadas
   * absolutas de milímetro, relleno puro, sin `stroke`, sin `opacity`, sin
   * degradados, sin filtros y sin bitmaps. `esAplanado` lo comprueba sobre la
   * salida, para que la promesa se pueda probar y no sólo afirmar. */
  const cuerpo = ordenadas
    .map((capa, i) => {
      const d = capa.contornos
        .map((c) =>
          c.curvas
            ? `M ${redondear(c.curvas.inicio.x)} ${redondear(c.curvas.inicio.y)} ${c.curvas.tramos
                .map((t) =>
                  t.tipo === "L"
                    ? `L ${redondear(t.a.x)} ${redondear(t.a.y)}`
                    : `C ${redondear(t.c1.x)} ${redondear(t.c1.y)} ${redondear(t.c2.x)} ${redondear(t.c2.y)} ${redondear(t.a.x)} ${redondear(t.a.y)}`,
                )
                .join(" ")} Z`
            : `M ${c.puntos.map((p) => `${redondear(p.x)} ${redondear(p.y)}`).join(" L ")} Z`,
        )
        .join(" ");
      const meta = capas[i];
      return (
        `<g id="color-${i + 1}" data-hex="${escaparAtributo(capa.hex)}"` +
        ` data-hilo-clave="${escaparAtributo(meta?.hiloClave ?? "")}"` +
        ` data-hilo-nombre="${escaparAtributo(meta?.hiloNombre ?? "")}"` +
        ` data-origen="${escaparAtributo(meta?.origen ?? "sugerido")}"` +
        ` data-area-mm2="${meta?.areaMm2 ?? 0}">` +
        `<path fill="${escaparAtributo(capa.hex)}" fill-rule="evenodd" d="${d}"/>` +
        `</g>`
      );
    })
    .join("");

  const anchoMm = Number(encaje.anchoMm.toFixed(DECIMALES_MM));
  const altoMm = Number(encaje.altoMm.toFixed(DECIMALES_MM));

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1"` +
    ` width="${anchoMm}mm" height="${altoMm}mm" viewBox="0 0 ${anchoMm} ${altoMm}">` +
    cuerpo +
    `</svg>`;

  /* PASO 7 · ADVERTIR, con la medida real. */
  advertencias.push(...advertirBordabilidad(ordenadas, umbrales, anchoMm));

  if (!encaje.lienzo.validado) {
    advertencias.push({
      codigo: "medida-no-validada",
      severidad: "ambar",
      mensaje: encaje.motivo,
      medidaMm: anchoMm,
    });
  }

  if (nodos > META_DE_NODOS) {
    advertencias.push({
      codigo: "muchos-nodos",
      severidad: "ambar",
      mensaje: `El contorno quedó en ${nodos} nodos; la meta para un logotipo típico son ${META_DE_NODOS}. Se puede abrir igual, pero conviene revisar si el arte original venía con ruido.`,
      medidaMm: tolerancia,
    });
  }

  const plano = esAplanado(svg);
  if (!plano.ok) {
    advertencias.push({
      codigo: "svg-no-aplanado",
      severidad: "rojo",
      mensaje: `El SVG salió con algo que Wilcom no lee: ${plano.motivos.join("; ")}.`,
    });
  }

  if (!SE_PUEDE_EMPAREJAR) {
    advertencias.push({
      codigo: "hilos-sin-color",
      severidad: "ambar",
      mensaje: `Ninguna capa trae hilo sugerido: de los ${CUANTOS_HILOS_REALES} hilos del catálogo real, ${CUANTOS_CON_COLOR} tienen color medible. El hilo lo elige Diseño.`,
    });
  }

  return {
    svg,
    anchoMm,
    altoMm,
    nodos,
    capas,
    advertencias,
    retiradas,
    nodosAntes,
    umbrales,
  };
}

/* ── 6. Advertencias con medida ──────────────────────────────────────────── */

function advertirBordabilidad(
  capas: readonly { hex: string; contornos: readonly ContornoMm[] }[],
  umbrales: UmbralesDeBordabilidad,
  anchoMm: number,
): Advertencia[] {
  const fuera: Advertencia[] = [];
  const aCm = (mm: number): string => (mm / 10).toFixed(1);

  /* MIENTRAS NO ESTÉ CONFIRMADO, SE DICE. Los umbrales de `bordabilidad.json`
   * son fuente publicada real, pero de terceros: nadie los ha medido en las
   * máquinas, las agujas y las telas de UNITAM. Y la política del propio
   * archivo es ADVERTIR, NUNCA BLOQUEAR. */
  if (umbrales.origen !== "confirmado") {
    fuera.push({
      codigo: "umbrales-sin-confirmar",
      severidad: "ambar",
      mensaje:
        umbrales.origen === "externo-sin-confirmar"
          ? "Límites de bordado parciales: todavía no los confirma el área de Bordado de UNITAM. Estas advertencias avisan, no bloquean."
          : `Las advertencias de bordabilidad se midieron con umbrales de taller, no con los de UNITAM: ${umbrales.fuente}`,
    });
  }

  capas.forEach((capa, i) => {
    let masDelgado = Number.POSITIVE_INFINITY;
    let masChica = Number.POSITIVE_INFINITY;
    for (const c of capa.contornos) {
      if (c.hueco) continue;
      masDelgado = Math.min(masDelgado, grosorAproximado(c.puntos));
      masChica = Math.min(masChica, c.areaMm2);
    }

    if (Number.isFinite(masDelgado) && masDelgado < umbrales.grosorMinimoMm) {
      fuera.push({
        codigo: "trazo-delgado",
        severidad: masDelgado < umbrales.grosorMinimoMm * 0.6 ? "rojo" : "ambar",
        mensaje: `${umbrales.mensajes.grosor} A ${aCm(anchoMm)} cm de ancho, la parte más delgada del color ${i + 1} (${capa.hex}) queda de ${masDelgado.toFixed(1)} mm, por debajo de ${umbrales.grosorMinimoMm.toFixed(1)} mm. No se quitó: se avisa.`,
        medidaMm: Number(masDelgado.toFixed(2)),
      });
    }

    if (Number.isFinite(masChica) && masChica < umbrales.areaMinimaDeFormaMm2) {
      fuera.push({
        codigo: "forma-diminuta",
        severidad: "ambar",
        mensaje: `${umbrales.mensajes.area} A ${aCm(anchoMm)} cm de ancho, la forma más chica del color ${i + 1} (${capa.hex}) queda de ${masChica.toFixed(2)} mm², por debajo de ${umbrales.areaMinimaDeFormaMm2.toFixed(1)} mm². Se conservó tal cual.`,
        medidaMm: Number(masChica.toFixed(2)),
      });
    }
  });

  if (capas.length > umbrales.maximoDeColores) {
    fuera.push({
      codigo: "demasiados-colores",
      severidad: "ambar",
      mensaje: `${umbrales.mensajes.colores} El arte quedó en ${capas.length} colores y el umbral está en ${umbrales.maximoDeColores}.`,
    });
  }

  return fuera;
}

/* ── 7. La prueba de que está aplanado ───────────────────────────────────── */

const LO_QUE_WILCOM_NO_LEE: readonly { patron: RegExp; que: string }[] = [
  { patron: /\stransform\s*=/, que: "una transformación sin aplicar" },
  { patron: /\sstroke\s*=|stroke-width/, que: "un trazo que no se convirtió a relleno" },
  { patron: /\sopacity\s*=|fill-opacity|stop-opacity/, que: "una opacidad" },
  { patron: /<image\b|data:image\//, que: "un bitmap embebido" },
  { patron: /<linearGradient\b|<radialGradient\b|url\(#/, que: "un degradado" },
  { patron: /<filter\b|\sfilter\s*=/, que: "un filtro" },
  { patron: /<use\b|<symbol\b|<clipPath\b|<mask\b/, que: "una referencia a otro elemento" },
  { patron: /\sstyle\s*=|<style\b/, que: "estilo en CSS en vez de atributos" },
  { patron: /<text\b/, que: "texto vivo en vez de contornos" },
];

/** Comprueba, sobre el SVG ya escrito, que no quedó nada de lo que obliga a
 *  Diseño a volver a dibujar. Se corre sobre la salida propia y está expuesta
 *  para que los evals la usen. */
export function esAplanado(svg: string): { ok: boolean; motivos: string[] } {
  const motivos = LO_QUE_WILCOM_NO_LEE.filter((r) => r.patron.test(svg)).map((r) => r.que);
  return { ok: motivos.length === 0, motivos };
}

/** Cuenta los nodos de un SVG ya escrito: los comandos `M` y `L` de cada
 *  `d`. Existe para que el conteo que se reporta se pueda verificar contra el
 *  archivo en disco, no sólo contra la estructura en memoria. */
export function contarNodos(svg: string): number {
  const ds = svg.match(/\sd="([^"]*)"/g) ?? [];
  return ds.reduce((s, d) => s + (d.match(/[MLC]/g) ?? []).length, 0);
}

/** EL MISMO SVG, CON LAS CURVAS HECHAS RECTAS. Para quien sólo lee `M L Z`
 *  —hoy, el lector del paquete de Diseño—: cada `C` se muestrea en `muestras`
 *  puntos. No es el entregable (el entregable conserva las curvas); es la
 *  traducción para los lectores que todavía no las entienden. */
export function aplanarCurvas(svg: string, muestras = 12): string {
  const NUM = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;
  return svg.replace(/(\sd=")([^"]*)(")/g, (_m, a: string, d: string, z: string) => {
    let actual = { x: 0, y: 0 };
    let inicio = { x: 0, y: 0 };
    const salida: string[] = [];
    for (const parte of d.match(/[A-Za-z][^A-Za-z]*/g) ?? []) {
      const c = parte[0];
      const n = (parte.slice(1).match(NUM) ?? []).map(Number);
      if (c === "M") {
        actual = { x: n[0] ?? 0, y: n[1] ?? 0 };
        inicio = actual;
        salida.push(`M ${redondear(actual.x)} ${redondear(actual.y)}`);
        for (let i = 2; i + 1 < n.length; i += 2) {
          actual = { x: n[i]!, y: n[i + 1]! };
          salida.push(`L ${redondear(actual.x)} ${redondear(actual.y)}`);
        }
      } else if (c === "L") {
        for (let i = 0; i + 1 < n.length; i += 2) {
          actual = { x: n[i]!, y: n[i + 1]! };
          salida.push(`L ${redondear(actual.x)} ${redondear(actual.y)}`);
        }
      } else if (c === "C") {
        for (let i = 0; i + 5 < n.length; i += 6) {
          const tramo = {
            inicio: actual,
            tramos: [
              {
                tipo: "C" as const,
                c1: { x: n[i]!, y: n[i + 1]! },
                c2: { x: n[i + 2]!, y: n[i + 3]! },
                a: { x: n[i + 4]!, y: n[i + 5]! },
              },
            ],
          };
          for (const q of aplanarAnillo(tramo, muestras).slice(1))
            salida.push(`L ${redondear(q.x)} ${redondear(q.y)}`);
          actual = tramo.tramos[0]!.a;
        }
      } else if (c === "Z" || c === "z") {
        salida.push("Z");
        actual = inicio;
      }
    }
    return `${a}${salida.join(" ")}${z}`;
  });
}
