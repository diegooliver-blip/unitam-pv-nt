import { distanciaEdicion } from "./distancia";
import { paraComparar, paraCompararConMapa } from "./normalizar";

/* EL MOTOR DEL BUSCADOR UNIVERSAL (comentario 4 de sucursal, 2026-12-21).
 *
 * Puro y genérico: sin React, sin red, sin catálogo. Una lista se prepara una
 * vez (`prepararIndice`) y se consulta en cada tecla (`buscar`).
 *
 * Reglas (P4-R2):
 *  · no importan mayúsculas ni acentos;
 *  · se encuentra por PARTE de palabra, en el nombre o en la clave;
 *  · varias palabras en cualquier orden: todas tienen que aparecer;
 *  · UN error de dedo por palabra, sólo si esa palabra no aparece tal cual en
 *    NINGÚN renglón de la lista, mide 4 letras o más y la lista no apagó la
 *    tolerancia (`tolerancia: false`: los hilos replican un SP del ERP);
 *  · lo que coincide en el nombre o en la clave va SIEMPRE antes que lo que
 *    sólo coincide en los `extras` (decisión del 2026-12-21);
 *  · después: clave exacta > empieza por > contiene > corregida, y dentro de cada
 *    nivel el orden en que llegó la lista (lo de la sucursal y lo reciente
 *    primero, si así venía).
 * Cada resultado trae los RANGOS a resaltar sobre el texto original. */

export { paraComparar };

export interface CamposDeBusqueda {
  /** Lo que se lee en el renglón. */
  nombre: string;
  /** Clave, artículo o código: una coincidencia exacta va primero. */
  clave?: string | undefined;
  /** Otros textos por los que también se encuentra (descripción, alias…). */
  extras?: readonly string[] | undefined;
}

/** `[inicio, fin)` sobre el texto ORIGINAL (con acentos). */
export type Rango = readonly [number, number];

export const NIVEL = { claveExacta: 0, empieza: 1, contiene: 2, corregida: 3 } as const;
export type Nivel = (typeof NIVEL)[keyof typeof NIVEL];

export interface Resaltes {
  nombre: Rango[];
  clave: Rango[];
  /** Uno por cada `extras`, en su orden. */
  extras: Rango[][];
}

export interface Resultado<T> {
  item: T;
  /** Lugar del elemento en la lista original. */
  posicion: number;
  nivel: Nivel;
  /** Alguna palabra sólo coincidió en los `extras`: va después de las demás. */
  soloEnExtras: boolean;
  resaltes: Resaltes;
  /** Palabras que se corrigieron para encontrarlo («gabradina» → «gabardina»). */
  corregidas: { de: string; a: string }[];
}

interface Campo {
  plano: string;
  mapa: number[];
  /** Inicio de cada palabra dentro de `plano`. */
  inicios: number[];
}

interface Entrada {
  nombre: Campo;
  clave: Campo | null;
  extras: Campo[];
}

export interface Indice<T> {
  readonly items: readonly T[];
  readonly entradas: readonly Entrada[];
  /** Cada palabra de la lista y en qué elementos sale. */
  readonly vocabulario: ReadonlyMap<string, number[]>;
}

export interface OpcionesDeIndice<T> {
  campos: (item: T) => CamposDeBusqueda;
}

export interface OpcionesDeBusqueda {
  /** `false` apaga el error de dedo (listas que replican al ERP). */
  tolerancia?: boolean | undefined;
}

/** Largo mínimo de una palabra para corregirle un error de dedo. */
export const LARGO_PARA_CORREGIR = 4;

const PALABRA = /[a-z0-9]+/g;

function campoDe(texto: string): Campo {
  const { plano, mapa } = paraCompararConMapa(texto);
  const inicios: number[] = [];
  for (const m of plano.matchAll(PALABRA)) inicios.push(m.index);
  return { plano, mapa, inicios };
}

export function prepararIndice<T>(items: readonly T[], opciones: OpcionesDeIndice<T>): Indice<T> {
  const vocabulario = new Map<string, number[]>();
  const entradas = items.map((item, i) => {
    const c = opciones.campos(item);
    const e: Entrada = {
      nombre: campoDe(c.nombre),
      clave: c.clave ? campoDe(c.clave) : null,
      extras: (c.extras ?? []).map(campoDe),
    };
    for (const campo of [e.nombre, e.clave, ...e.extras]) {
      if (!campo) continue;
      for (const m of campo.plano.matchAll(PALABRA)) {
        const lista = vocabulario.get(m[0]);
        if (!lista) vocabulario.set(m[0], [i]);
        else if (lista[lista.length - 1] !== i) lista.push(i);
      }
    }
    return e;
  });
  return { items, entradas, vocabulario };
}

/** Las palabras de una consulta, ya normalizadas. */
export function palabrasDe(consulta: string): string[] {
  return paraComparar(consulta).split(/\s+/).filter(Boolean);
}

const camposDe = (e: Entrada): (Campo | null)[] => [e.nombre, e.clave, ...e.extras];

/** Dónde cae `w` en un campo: nivel y posición en el texto plano, o null. */
function hallar(campo: Campo, w: string, esClave: boolean): { nivel: Nivel; en: number } | null {
  const en = campo.plano.indexOf(w);
  if (en < 0) return null;
  if (esClave && campo.plano.trim() === w) return { nivel: NIVEL.claveExacta, en };
  if (en === 0 || campo.inicios.includes(en)) return { nivel: NIVEL.empieza, en };
  /* Puede empezar una palabra más adelante aunque antes salga a media palabra. */
  for (const i of campo.inicios)
    if (i > en && campo.plano.startsWith(w, i)) return { nivel: NIVEL.empieza, en: i };
  return { nivel: NIVEL.contiene, en };
}

function unir(rangos: Rango[]): Rango[] {
  if (rangos.length < 2) return rangos;
  const o = [...rangos].sort((a, b) => a[0] - b[0]);
  const fuera: [number, number][] = [[o[0]![0], o[0]![1]]];
  for (const [a, b] of o.slice(1)) {
    const u = fuera[fuera.length - 1]!;
    if (a <= u[1]) u[1] = Math.max(u[1], b);
    else fuera.push([a, b]);
  }
  return fuera;
}

/** Del texto plano al original: el rango cubre las letras completas (una «é»
 *  descompuesta en dos signos se pinta entera). */
const alOriginal = (campo: Campo, en: number, largo: number): Rango => [
  campo.mapa[en]!,
  campo.mapa[en + largo]!,
];

/** ¿`a` y `b` están a UN error de dedo? Antes de medir la distancia se descarta
 *  lo que no puede estarlo: con un solo error, lo que coincide al principio más
 *  lo que coincide al final cubre casi toda la palabra. */
function aUnError(a: string, b: string): boolean {
  const largo = Math.max(a.length, b.length);
  if (largo - Math.min(a.length, b.length) > 1) return false;
  const corto = Math.min(a.length, b.length);
  let p = 0;
  while (p < corto && a.charCodeAt(p) === b.charCodeAt(p)) p++;
  let s = 0;
  while (s < corto - p && a.charCodeAt(a.length - 1 - s) === b.charCodeAt(b.length - 1 - s)) s++;
  if (p + s < largo - 2) return false;
  return distanciaEdicion(a, b, 1) <= 1;
}

/** Las palabras del vocabulario a UN error de dedo de `w`. Mientras se escribe
 *  («gabrad») se compara contra el arranque de la palabra. */
function parecidas(w: string, vocabulario: ReadonlyMap<string, number[]>): string[] {
  const fuera: string[] = [];
  for (const k of vocabulario.keys()) {
    if (k.length < w.length - 1) continue;
    if (
      aUnError(w, k) ||
      (k.length > w.length + 1 &&
        (aUnError(w, k.slice(0, w.length)) || aUnError(w, k.slice(0, w.length + 1))))
    )
      fuera.push(k);
  }
  return fuera;
}

export function buscar<T>(
  indice: Indice<T>,
  consulta: string,
  opciones: OpcionesDeBusqueda = {},
): Resultado<T>[] {
  const palabras = [...new Set(palabrasDe(consulta))];
  const vacio = (): Resaltes => ({ nombre: [], clave: [], extras: [] });
  if (palabras.length === 0)
    return indice.items.map((item, posicion) => ({
      item,
      posicion,
      nivel: NIVEL.contiene,
      soloEnExtras: false,
      resaltes: vacio(),
      corregidas: [],
    }));

  /* ¿Cada palabra aparece tal cual en algún renglón? La que no, y sólo ésa, se
   * busca con un error de dedo. */
  const { entradas } = indice;
  const sustitutas = new Map<string, string[]>();
  for (const w of palabras) {
    const aparece = entradas.some((e) => camposDe(e).some((c) => c && c.plano.includes(w)));
    if (aparece) continue;
    sustitutas.set(
      w,
      opciones.tolerancia !== false && w.length >= LARGO_PARA_CORREGIR
        ? parecidas(w, indice.vocabulario)
        : [],
    );
  }
  /* Una palabra que no aparece ni corregida: nada puede cumplir «todas». */
  for (const s of sustitutas.values()) if (s.length === 0) return [];

  const fuera: Resultado<T>[] = [];
  for (let i = 0; i < entradas.length; i++) {
    const e = entradas[i]!;
    const campos = camposDe(e);
    const rangos: Rango[][] = campos.map(() => []);
    const corregidas: { de: string; a: string }[] = [];
    let nivel: Nivel = NIVEL.claveExacta;
    let cumple = true;
    let soloEnExtras = false;
    for (const w of palabras) {
      const opcionesDeW = sustitutas.get(w);
      let mejor: Nivel | null = null;
      let aLaVista = false;
      for (const buscada of opcionesDeW ?? [w]) {
        let halloEsta = false;
        campos.forEach((c, k) => {
          if (!c) return;
          const h = hallar(c, buscada, k === 1);
          if (!h) return;
          /* Una corregida sólo vale como palabra entera o su arranque. */
          if (opcionesDeW && h.nivel === NIVEL.contiene) return;
          halloEsta = true;
          if (k < 2) aLaVista = true;
          rangos[k]!.push(alOriginal(c, h.en, buscada.length));
          const n = opcionesDeW ? NIVEL.corregida : h.nivel;
          if (mejor === null || n < mejor) mejor = n;
        });
        if (halloEsta && opcionesDeW) {
          corregidas.push({ de: w, a: buscada });
          break;
        }
      }
      if (mejor === null) {
        cumple = false;
        break;
      }
      if (mejor > nivel) nivel = mejor;
      if (!aLaVista) soloEnExtras = true;
    }
    if (!cumple) continue;
    fuera.push({
      item: indice.items[i]!,
      posicion: i,
      nivel,
      soloEnExtras,
      resaltes: {
        nombre: unir(rangos[0]!),
        clave: unir(rangos[1]!),
        extras: rangos.slice(2).map(unir),
      },
      corregidas,
    });
  }
  /* Nombre o clave antes que sólo extras; luego el nivel; y estable: dentro de
   * un nivel manda el orden original. */
  return fuera.sort(
    (a, b) =>
      Number(a.soloEnExtras) - Number(b.soloEnExtras) ||
      a.nivel - b.nivel ||
      a.posicion - b.posicion,
  );
}

/** Parte un texto en tramos para pintarlo: los `marcado` van en `<mark>`. */
export function partirResaltado(
  texto: string,
  rangos: readonly Rango[],
): { texto: string; marcado: boolean }[] {
  const fuera: { texto: string; marcado: boolean }[] = [];
  let en = 0;
  for (const [a, b] of rangos) {
    if (a > en) fuera.push({ texto: texto.slice(en, a), marcado: false });
    if (b > a) fuera.push({ texto: texto.slice(a, b), marcado: true });
    en = Math.max(en, b);
  }
  if (en < texto.length) fuera.push({ texto: texto.slice(en), marcado: false });
  return fuera;
}
