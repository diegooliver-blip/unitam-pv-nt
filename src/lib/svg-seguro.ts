/* SVG QUE SE INSERTA COMO MARCADO · lista BLANCA (2026-12-14 · seguridad).
 *
 * Dos pantallas meten un SVG al DOM con `dangerouslySetInnerHTML` (el zoom del
 * portal y la estación de bordado). Un SVG es un documento: puede traer
 * `<script>`, manejadores `on*`, `<style>`, `<foreignObject>` con HTML dentro,
 * `href="java&#9;script:…"`, `<use>` a otro sitio, `<animate>` que reescribe un
 * `href`… Una lista NEGRA («quita script y on*») siempre se queda corta: lo
 * que se le olvidó, pasa. Aquí es al revés: sólo queda lo que está en la
 * lista —geometría y su pintura—; TODO lo demás se va, lo conozcamos o no.
 *
 * Además se quita todo nodo que no sea un elemento (texto, comentarios, CDATA,
 * instrucciones de proceso): el marcado se vuelve a leer como HTML al
 * insertarlo, y un CDATA o un comentario que en XML era texto inofensivo puede
 * leerse ahí como etiquetas. La geometría no necesita texto.
 *
 * Trabaja sobre el DOM mínimo (`getElementsByTagName`, `attributes`,
 * `removeChild`), así que la regla lo prueba sin navegador.
 * DEPURAR: evals/datos/reglas-svg-seguro.ts. */

export const ESPACIO_SVG = "http://www.w3.org/2000/svg";

/** Las figuras: lo único que de verdad se dibuja. */
export const FIGURAS_SVG: ReadonlySet<string> = new Set([
  "path",
  "polygon",
  "polyline",
  "rect",
  "circle",
  "ellipse",
  "line",
]);

/** Sólo geometría agrupada (lo que anima la estación de bordado). */
export const ELEMENTOS_DE_GEOMETRIA: ReadonlySet<string> = new Set(["svg", "g", ...FIGURAS_SVG]);

/** Geometría más su pintura: degradados y recortes, que son locales. */
export const ELEMENTOS_DE_DIBUJO: ReadonlySet<string> = new Set([
  ...ELEMENTOS_DE_GEOMETRIA,
  "defs",
  "lineargradient",
  "radialgradient",
  "stop",
  "clippath",
]);

/* Atributos de geometría y de pintura. Ninguno carga nada ni ejecuta nada.
 * No entran: `class` (le pondría al dibujo las clases de la página), `href`
 * (salvo el caso de abajo), `on*`, `style` crudo, ni nada desconocido. */
const PINTURA = [
  "fill",
  "fill-opacity",
  "fill-rule",
  "clip-rule",
  "clip-path",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-opacity",
  "opacity",
  "stop-color",
  "stop-opacity",
  "color",
  "display",
  "visibility",
  "paint-order",
  "vector-effect",
  "shape-rendering",
];
const ATRIBUTOS: ReadonlySet<string> = new Set([
  ...PINTURA,
  "id",
  "d",
  "points",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "fx",
  "fy",
  "width",
  "height",
  "viewbox",
  "preserveaspectratio",
  "transform",
  "pathlength",
  "offset",
  "gradientunits",
  "gradienttransform",
  "spreadmethod",
  "clippathunits",
  "version",
  "xmlns",
  "xmlns:xlink",
]);
const PROPIEDADES_DE_ESTILO: ReadonlySet<string> = new Set(PINTURA);

/** Un valor de pintura: letras, números y la puntuación de un color o una
 *  medida. Sin comillas, sin diagonales, sin dos puntos, sin `\`, sin `@`. */
const VALOR_SIMPLE = /^[\w\s.,%#()+-]*$/;
const REFERENCIA_LOCAL = /^url\(#[\w.-]+\)$/;
const LLAMADA = /\(/;
const FUNCION_DE_COLOR = /^(?:rgba?|hsla?)\([\d\s.,%+-]*\)$/i;

/** ¿El valor es seguro? Lo que lleve paréntesis sólo puede ser una referencia
 *  LOCAL (`url(#id)`), un color (`rgb(…)`) o, en `transform`, una matriz. */
function valorSeguro(nombre: string, valor: string): boolean {
  if (valor.length > 2_000_000) return false;
  const v = valor.trim();
  if (nombre === "d" || nombre === "points") return /^[\w\s.,+-]*$/.test(v);
  if (nombre === "xmlns" || nombre === "xmlns:xlink")
    return v === ESPACIO_SVG || v === "http://www.w3.org/1999/xlink";
  if (!VALOR_SIMPLE.test(v)) return false;
  if (!LLAMADA.test(v)) return true;
  if (nombre === "transform" || nombre === "gradienttransform")
    return /^(?:(?:matrix|translate|scale|rotate|skewX|skewY)\([\d\seE.,+-]*\)[\s,]*)+$/.test(v);
  return REFERENCIA_LOCAL.test(v) || FUNCION_DE_COLOR.test(v);
}

/** `style="…"` vuelto a armar sólo con propiedades de pintura y valores
 *  seguros. "" = no quedó nada (el atributo se quita). */
export function estiloSeguro(estilo: string): string {
  if (estilo.length > 20_000) return "";
  const fuera: string[] = [];
  for (const declaracion of estilo.split(";")) {
    const corte = declaracion.indexOf(":");
    if (corte < 0) continue;
    const propiedad = declaracion.slice(0, corte).trim().toLowerCase();
    const valor = declaracion.slice(corte + 1).trim();
    if (!PROPIEDADES_DE_ESTILO.has(propiedad) || valor === "") continue;
    if (!valorSeguro(propiedad, valor)) continue;
    fuera.push(`${propiedad}:${valor}`);
  }
  return fuera.join(";");
}

/* El DOM mínimo que se usa: lo cumplen el navegador y `@xmldom/xmldom`. */
type Atributo = { name: string; value: string };
type Nodo = { nodeType: number; parentNode: NodoPadre | null };
type NodoPadre = { removeChild(hijo: never): unknown };
export type ElementoSvg = Nodo & {
  nodeName: string;
  localName?: string | null;
  namespaceURI?: string | null;
  attributes: ArrayLike<Atributo>;
  childNodes: ArrayLike<Nodo>;
  getAttribute(nombre: string): string | null;
  setAttribute(nombre: string, valor: string): void;
  removeAttribute(nombre: string): void;
  getElementsByTagName(nombre: string): ArrayLike<ElementoSvg>;
};

const nombreDe = (el: ElementoSvg) =>
  (el.localName ?? el.nodeName.replace(/^.*:/, "")).toLowerCase();
const quitar = (n: Nodo) => n.parentNode?.removeChild(n as never);

export type OpcionesDeSaneado = {
  /** Qué elementos quedan. Por omisión, geometría y su pintura. */
  elementos?: ReadonlySet<string>;
  /** Tope de elementos: un SVG más grande no se inserta (devuelve `false`). */
  maxElementos?: number;
};

const MAX_ELEMENTOS = 60_000;

/** Deja en `raiz` SÓLO lo que está en la lista blanca. Modifica el árbol.
 *  `false` = no es un SVG o es desmesurado: no se inserta. */
export function sanearSvg(raiz: ElementoSvg, opciones: OpcionesDeSaneado = {}): boolean {
  const permitidos = opciones.elementos ?? ELEMENTOS_DE_DIBUJO;
  if (nombreDe(raiz) !== "svg") return false;
  if (raiz.namespaceURI != null && raiz.namespaceURI !== ESPACIO_SVG) return false;
  const todos = Array.from(raiz.getElementsByTagName("*"));
  if (todos.length > (opciones.maxElementos ?? MAX_ELEMENTOS)) return false;

  for (const el of todos) {
    const ajeno = el.namespaceURI != null && el.namespaceURI !== ESPACIO_SVG;
    if (ajeno || !permitidos.has(nombreDe(el))) quitar(el);
  }
  /* Lo que sobrevivió (los quitados ya no cuelgan de la raíz). */
  for (const el of [raiz, ...Array.from(raiz.getElementsByTagName("*"))]) {
    for (const hijo of Array.from(el.childNodes)) if (hijo.nodeType !== 1) quitar(hijo);
    const esDegradado = /gradient$/.test(nombreDe(el));
    for (const a of Array.from(el.attributes)) {
      const nombre = a.name.toLowerCase();
      if (nombre === "style") {
        const limpio = estiloSeguro(a.value);
        if (limpio) el.setAttribute(a.name, limpio);
        else el.removeAttribute(a.name);
        continue;
      }
      /* Un degradado puede heredar de OTRO del mismo documento. Es el único
       * `href` que se queda, y sólo si apunta adentro (`#id`). */
      if ((nombre === "href" || nombre === "xlink:href") && esDegradado) {
        if (!/^#[\w.-]+$/.test(a.value.trim())) el.removeAttribute(a.name);
        continue;
      }
      if (!ATRIBUTOS.has(nombre) || !valorSeguro(nombre, a.value)) el.removeAttribute(a.name);
    }
  }
  return true;
}

/* ── La bomba de `<use>` ──────────────────────────────────────────────────
 * `<use href="#a">` copia el subárbol de `a`. Diez niveles de diez `<use>`
 * cada uno son diez mil millones de figuras en un archivo de 2 KB: el
 * navegador se queda sin memoria al dibujarlo. Aquí se cuenta cuánto se
 * expandiría, sin expandirlo. */

/** Cuántos elementos dibujaría el SVG con sus `<use>` expandidos; se detiene
 *  en cuanto pasa de `tope` (devuelve un número mayor que `tope`). Un ciclo
 *  (`a` usa a `b` que usa a `a`) cuenta como pasarse. */
export function expansionDeUse(raiz: ElementoSvg, tope: number): number {
  const todos = [raiz, ...Array.from(raiz.getElementsByTagName("*"))];
  if (todos.length > tope) return todos.length;
  const porId = new Map<string, ElementoSvg>();
  for (const el of todos) {
    const id = el.getAttribute("id");
    if (id && !porId.has(id)) porId.set(id, el);
  }
  const destinoDe = (el: ElementoSvg): ElementoSvg | null => {
    if (nombreDe(el) !== "use") return null;
    const href = (el.getAttribute("href") || el.getAttribute("xlink:href") || "").trim();
    return href.startsWith("#") ? (porId.get(href.slice(1)) ?? null) : null;
  };
  const peso = new Map<ElementoSvg, number>();
  const enCurso = new Set<ElementoSvg>();
  const pesar = (el: ElementoSvg): number => {
    const ya = peso.get(el);
    if (ya != null) return ya;
    if (enCurso.has(el)) return tope + 1;
    enCurso.add(el);
    let total = 1;
    const destino = destinoDe(el);
    if (destino) total += pesar(destino);
    for (const hijo of Array.from(el.childNodes)) {
      if (total > tope) break;
      if (hijo.nodeType === 1) total += pesar(hijo as ElementoSvg);
    }
    enCurso.delete(el);
    total = Math.min(total, tope + 1);
    peso.set(el, total);
    return total;
  };
  return pesar(raiz);
}
