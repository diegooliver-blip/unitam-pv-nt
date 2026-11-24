/* EL TEXTO JUNTO AL LOGOTIPO DE SU MISMO PECHO (R8 de la especificación de
 * textos, 2026-11-23).
 *
 * QUÉ ESTABA MAL. El punto del texto salía de `desplazamientoDeLaPosicion`
 * (`mapa-de-posiciones.ts`): «ARRIBA» subía un 4 % fijo y «ABAJO DEL LOGO»
 * bajaba un 5 % fijo, sin conocer el alto del logotipo. Con un logotipo de
 * 8 cm el texto «arriba del logo» quedaba ENCIMA del logotipo, y «0.5 CM» no se
 * leía.
 *
 * QUÉ HACE. Con la caja del logotipo del mismo pecho (centro, ancho y alto en
 * unidades de la vista), la escala cm→unidad de esa vista y lo que dice la
 * descripción ERP de la posición del texto, devuelve la caja del texto:
 * centrada en x con el logotipo y pegada a su borde superior (ARRIBA) o
 * inferior (ABAJO), con la separación que diga la descripción («0.5 CM») o, si
 * no dice ninguna, `SEPARACION_MINIMA_ESTIMADA_CM` declarada como estimada.
 * Nunca se enciman. Sin logotipo en ese pecho: el punto de la posición, como
 * siempre.
 *
 * Unidades: cualquier unidad lineal ISÓTROPA de la vista (px, o % del ANCHO
 * de la foto en x y en y). No se mezclan % del ancho con % del alto: la foto no
 * es cuadrada.
 *
 * Puro: sin React ni DOM. Eval espejo: `evals/datos/reglas-texto-junto-al-logo.ts`. */

import {
  FUENTE_POR_OMISION,
  fuenteDeTexto,
  INTERLINEADO_ESTIMADO,
  medirTexto,
} from "@/lib/texto-bordado";
import { anchoDelErpCm } from "@/lib/erp/textos-bordados";
import { renglonEfectivo, type TextoBordado } from "@/lib/bordado";

export type Caja = {
  /** Centro horizontal. */
  cx: number;
  /** Centro vertical. */
  cy: number;
  ancho: number;
  alto: number;
};

export type RelacionConElLogo = {
  /** Dónde va el texto respecto del logotipo; `null` si la descripción no lo dice. */
  lado: "arriba" | "abajo" | null;
  /** Separación del logotipo en cm, sólo si la descripción la da respecto del
   *  logotipo («A 0.5 CM ABAJO DEL LOGOTIPO», «0.5CM DE SEPARACIÓN DEL
   *  LOGOTIPO»). Una distancia a otra cosa («4 CM DEL CUELLO», «1CM ARRIBA DE
   *  LA BOLSA») no cuenta. */
  separacionCm: number | null;
  /** `true` si la descripción nombra al logotipo. */
  nombraAlLogo: boolean;
};

/** Separación cuando la descripción no da ninguna. ESTIMADA: no sale del ERP
 *  ni de un dato de producción; es el aire mínimo para que el dibujo no se
 *  encime. Quien la use la declara (`separacionEstimada`). */
export const SEPARACION_MINIMA_ESTIMADA_CM = 0.3;

const normal = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

/** Lee de la descripción ERP de la posición del texto su relación con el
 *  logotipo. Casos reales (erp-posiciones): «TEXTO LADO IZQUIERDO ARRIBA DEL
 *  LOGOTIPO», «BORDAR TEXTO LADO DERECHO A 0.5 CM ABAJO DEL LOGOTIPO»,
 *  «BORDAR TEXTO LADO IZQUIERDO A 0.5CM DE SEPARACIÓN DEL LOGOTIPO». */
export function relacionConElLogo(descripcion: string | null | undefined): RelacionConElLogo {
  const t = normal(descripcion ?? "");
  const nombraAlLogo = /\bLOGO/.test(t);
  /* «HACIA ARRIBA», «PARA ARRIBA», «P/ARRIBA», «HACIA ABAJO» miden desde otra
   * cosa (cuello, bastilla); «ARRIBA DE LA BOLSA», «DEBAJO DE LA BATA» también. */
  const limpio = t
    .replace(/(HACIA|PARA|P\/) ?(ARRIBA|ABAJO)/g, " ")
    .replace(/\b(ARRIBA|ABAJO|DEBAJO) DE LA (BOLSA|BATA|COSTURA|PRETINA|BASTILLA)\b/g, " ");
  let lado: RelacionConElLogo["lado"] = null;
  if (/\bARRIBA\b/.test(limpio)) lado = "arriba";
  else if (/\b(ABAJO|DEBAJO)\b/.test(limpio)) lado = "abajo";
  const m =
    /(\d+(?:[.,]\d+)?) ?CM (?:(?:DE )?SEPARACION |ARRIBA |ABAJO |DEBAJO )?(?:DEL? )?LOGO/.exec(t);
  const separacionCm = m ? Number(m[1]!.replace(",", ".")) : null;
  return {
    lado,
    separacionCm: separacionCm != null && separacionCm >= 0 ? separacionCm : null,
    nombraAlLogo,
  };
}

/** Alto del bloque de texto en cm: n renglones × alto de letra + el
 *  interlineado entre ellos (el mismo de `medirTexto`). */
export function altoDelBloqueCm(
  renglones: number,
  altoLetraCm: number,
  interlineado = INTERLINEADO_ESTIMADO,
): number {
  if (!(renglones > 0) || !(altoLetraCm > 0)) return 0;
  return renglones * altoLetraCm + (renglones - 1) * altoLetraCm * interlineado;
}

const seEnciman = (a: Caja, b: Caja) =>
  Math.abs(a.cx - b.cx) * 2 < a.ancho + b.ancho && Math.abs(a.cy - b.cy) * 2 < a.alto + b.alto;

export type TextoJuntoAlLogo = {
  caja: Caja;
  /** `true` si se ancló al logotipo; `false` si quedó en el punto de la posición. */
  anclado: boolean;
  /** Lado usado al anclar. */
  lado: "arriba" | "abajo" | null;
  /** Separación usada, en cm. */
  separacionCm: number | null;
  /** `true` si la separación es `SEPARACION_MINIMA_ESTIMADA_CM` (no la dio el ERP). */
  separacionEstimada: boolean;
};

/** La caja del texto respecto del logotipo de su mismo pecho.
 *
 *  - Relación explícita en la descripción (ARRIBA/ABAJO o separación del
 *    logotipo) → se ancla al borde del logotipo.
 *  - Sin relación → el punto de la posición, salvo que se encime con el
 *    logotipo: entonces se ancla del lado en que cae el punto.
 *  - Sin logotipo (o sin escala) → el punto de la posición. */
export function cajaDelTextoJuntoAlLogo(entrada: {
  /** El punto de la posición del texto (centro), como hoy. */
  punto: { x: number; y: number };
  /** Ancho y alto del bloque de texto, en las mismas unidades. */
  anchoTexto: number;
  altoTexto: number;
  /** Caja del logotipo del mismo pecho; `null` si no hay. */
  logo: Caja | null;
  /** Unidades de la vista por cm. */
  unidadesPorCm: number | null;
  relacion: RelacionConElLogo;
}): TextoJuntoAlLogo {
  const { punto, anchoTexto, altoTexto, logo, unidadesPorCm, relacion } = entrada;
  const enElPunto: Caja = { cx: punto.x, cy: punto.y, ancho: anchoTexto, alto: altoTexto };
  const quieto: TextoJuntoAlLogo = {
    caja: enElPunto,
    anclado: false,
    lado: null,
    separacionCm: null,
    separacionEstimada: false,
  };
  if (!logo || !(logo.ancho > 0) || !(logo.alto > 0)) return quieto;
  if (unidadesPorCm == null || !(unidadesPorCm > 0)) return quieto;
  const explicita = relacion.lado != null || relacion.separacionCm != null;
  if (!explicita && !seEnciman(enElPunto, logo)) return quieto;
  const lado = relacion.lado ?? (punto.y < logo.cy ? "arriba" : "abajo");
  const separacionEstimada = relacion.separacionCm == null;
  const separacionCm = relacion.separacionCm ?? SEPARACION_MINIMA_ESTIMADA_CM;
  const sep = separacionCm * unidadesPorCm;
  const medio = logo.alto / 2 + sep + altoTexto / 2;
  return {
    caja: {
      cx: logo.cx,
      cy: lado === "arriba" ? logo.cy - medio : logo.cy + medio,
      ancho: anchoTexto,
      alto: altoTexto,
    },
    anclado: true,
    lado,
    separacionCm,
    separacionEstimada,
  };
}

/** Familia de la VISTA PREVIA de una letra del ERP. Aproximada: la puntada
 *  real vive en la máquina; esto sólo ayuda a distinguirlas en pantalla. Es la
 *  misma regla que `familiaAprox` de `TextoCompleto.tsx` (la pantalla de
 *  captura), aquí sin React para que la previa de la prenda la comparta. Sin
 *  letra del ERP, la fuente de la previa («Normal»/«Cursiva»). */
export function familiaDeLaPrevia(
  nombreDeLetra: string | null | undefined,
  fuente: "Normal" | "Cursiva" | string = "Normal",
): string {
  if (nombreDeLetra) {
    const n = nombreDeLetra.toLowerCase();
    if (/cursiva|script/.test(n)) return "cursive";
    if (/western|cooper/.test(n)) return "serif";
    if (/especial|sager/.test(n)) return "Georgia, serif";
    return "inherit";
  }
  return fuente === "Cursiva" ? "cursive" : "inherit";
}

/** Dos posiciones están en la misma zona (mismo pecho, misma manga) cuando
 *  caen en la misma fila del mapa: «Pecho izquierdo», «Manga derecha»… */
export const mismaZona = (a: { nombre: string }, b: { nombre: string }): boolean =>
  a.nombre === b.nombre;

/* ── LA MEDIDA FÍSICA DE CADA RENGLÓN ──────────────────────────────────────
 * Para dibujar el texto a la MISMA escala que el logotipo (cm × escala de la
 * foto), cada renglón lleva su alto y su ancho reales:
 *   · alto  = el de SU letra del ERP (la letra ES el tamaño: «Block 10mm»,
 *             `FUENTES_PARA_PRENDA.altoMm`). Sin letra conocida, `altoLetraCm`
 *             del texto, marcado estimado.
 *   · ancho = `anchoDelErpCm` (suma de pvletrasTamanio del ERP). Si la letra no
 *             trae algún carácter o no hay letra, `medirTexto` (estimado).
 *   · interlineado = `INTERLINEADO_ESTIMADO` × el alto del renglón de arriba
 *             (declarado estimado: el ERP no lo da). */

export type RenglonMedido = {
  linea: string;
  /** Índice en el texto (0 = renglón 1), para su letra y su hilo. */
  indice: number;
  altoCm: number;
  anchoCm: number;
  altoEstimado: boolean;
  anchoEstimado: boolean;
  /** Borde superior del renglón dentro del bloque, en cm. */
  arribaCm: number;
};

export type BloqueMedido = {
  renglones: RenglonMedido[];
  /** El renglón más ancho. */
  anchoCm: number;
  /** Del borde superior del primero al inferior del último. */
  altoCm: number;
  estimado: boolean;
};

export function medirBloquePorRenglon(t: TextoBordado, lineas: readonly string[]): BloqueMedido {
  const renglones: RenglonMedido[] = [];
  let y = 0;
  lineas.forEach((linea, indice) => {
    if (linea.trim() === "") return;
    /* SIN LETRA ELEGIDA, LA DE LA PANTALLA (Diego, 24-nov vuelta 3: «si
     * actualizo el tamaño del texto, NO SE ACTUALIZA»). El renglón sin letra se
     * pinta y se cobra con FUENTE_POR_OMISION (Normal Chica 7 mm, la que
     * `TextoCompleto` marca y manda al ERP); medirlo con `altoLetraCm` (1.2 cm,
     * modelo viejo) lo dibujaba a 12 mm y al elegir 8.5 mm la previa se ACHICABA. */
    const cve = renglonEfectivo(t, indice).tipoLetra ?? FUENTE_POR_OMISION;
    const f = fuenteDeTexto(cve);
    const altoEstimado = f == null;
    const altoCm = f ? f.altoMm / 10 : t.altoLetraCm;
    const delErp = f ? anchoDelErpCm(linea, f.cve) : null;
    const anchoEstimado = delErp == null || !(delErp > 0);
    const anchoCm = anchoEstimado ? medirTexto([linea], altoCm, cve ?? "").anchoCm : delErp;
    if (renglones.length > 0) y += renglones[renglones.length - 1]!.altoCm * INTERLINEADO_ESTIMADO;
    renglones.push({ linea, indice, altoCm, anchoCm, altoEstimado, anchoEstimado, arribaCm: y });
    y += altoCm;
  });
  return {
    renglones,
    anchoCm: renglones.reduce((m, r) => Math.max(m, r.anchoCm), 0),
    altoCm: y,
    estimado: renglones.some((r) => r.altoEstimado || r.anchoEstimado) || renglones.length > 1,
  };
}
