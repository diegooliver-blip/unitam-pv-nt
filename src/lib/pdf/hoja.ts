/* El papel: márgenes, saltos de página y una columna de texto que se acomoda.
 *
 * Vive aparte de `secciones.ts` a propósito. La plantilla decide QUÉ dice el
 * documento; esto decide DÓNDE cae. Mezclarlos haría imposible verificar la
 * regla del dinero, porque las coordenadas están llenas de sumas y restas y
 * ahogarían cualquier búsqueda de aritmética sobre montos.
 */
import { rgb, type PDFFont, type PDFPage, type PDFDocument, type RGB } from "pdf-lib";

/** CARTA en puntos (8.5 × 11 in). El documento se imprime en mostrador y se lee
 *  en un celular; la especificación del punto 1 de `docs/MEJORAS-2026-10-14.md`
 *  pide que «imprima en carta», que es el papel de las sucursales en México.
 *  Antes era A4: en carta se cortaba el pie de página al imprimir sin ajustar. */
export const ANCHO_PAGINA = 612;
export const ALTO_PAGINA = 792;
export const MARGEN = 40;
export const ANCHO_UTIL = ANCHO_PAGINA - MARGEN * 2;

/** Un milímetro, en puntos PDF. El vector se dibuja a tamaño real con esto. */
export const PT_POR_MM = 72 / 25.4;

export const TINTA = rgb(0.09, 0.09, 0.11);
export const TENUE = rgb(0.42, 0.42, 0.46);
export const LINEA = rgb(0.82, 0.82, 0.85);
export const ALERTA = rgb(0.72, 0.13, 0.15);
export const AVISO = rgb(0.62, 0.42, 0.04);

/* WinAnsi es lo que entienden las fuentes estándar del PDF, y no cubre todo
 * Unicode. Un nombre de logotipo con un emoji reventaría la generación entera,
 * así que lo que no cabe se sustituye por `?` en vez de tirar el documento. */
const CABE_EN_WINANSI =
  /[\u0020-\u007E\u00A0-\u00FF\u2018\u2019\u201A\u201C\u201D\u201E\u2020\u2021\u2022\u2026\u2030\u2039\u203A\u2013\u2014\u2122\u0192\u02C6\u02DC\u0160\u0152\u017D\u0161\u0153\u017E\u0178\u20AC]/;

/* EL SALTO DE LÍNEA SOBREVIVE. No está en WinAnsi —no es un carácter
 * imprimible— pero es lo que separa las cuatro líneas de un domicilio y las
 * cinco de un payload firmado. Sustituirlo por `?` convertía la dirección de
 * entrega en un renglón corrido: se descubrió leyendo el PDF generado, no
 * tipando el código. `partirEnRenglones` lo consume después. */
export function aWinAnsi(s: string): string {
  let out = "";
  for (const c of String(s ?? "")) {
    out += c === "\n" || CABE_EN_WINANSI.test(c) ? c : "?";
  }
  return out;
}

/** Parte un texto en renglones que caben en `ancho`. Parte también las palabras
 *  imposibles —un SHA-256 de 64 caracteres no tiene espacios— en vez de
 *  dejarlas salirse de la caja. */
export function partirEnRenglones(
  texto: string,
  font: PDFFont,
  tamano: number,
  ancho: number,
): string[] {
  const salida: string[] = [];
  for (const parrafo of aWinAnsi(texto).split("\n")) {
    let linea = "";
    for (const palabra of parrafo.split(/\s+/)) {
      if (palabra === "") continue;
      const tentativa = linea === "" ? palabra : `${linea} ${palabra}`;
      if (font.widthOfTextAtSize(tentativa, tamano) <= ancho) {
        linea = tentativa;
        continue;
      }
      if (linea !== "") salida.push(linea);
      linea = "";
      let resto = palabra;
      while (font.widthOfTextAtSize(resto, tamano) > ancho) {
        let corte = 1;
        while (
          corte < resto.length &&
          font.widthOfTextAtSize(resto.slice(0, corte + 1), tamano) <= ancho
        ) {
          corte += 1;
        }
        salida.push(resto.slice(0, corte));
        resto = resto.slice(corte);
      }
      linea = resto;
    }
    salida.push(linea);
  }
  return salida.length > 0 ? salida : [""];
}

export type Fuentes = {
  normal: PDFFont;
  fuerte: PDFFont;
  mono: PDFFont;
};

/** El cursor sobre el papel. Sabe cuándo se acabó la hoja y pide otra. */
export class Hoja {
  page: PDFPage;
  y: number;
  paginas = 1;

  constructor(
    private doc: PDFDocument,
    readonly fuentes: Fuentes,
  ) {
    this.page = doc.addPage([ANCHO_PAGINA, ALTO_PAGINA]);
    this.y = ALTO_PAGINA - MARGEN;
  }

  /** Asegura `alto` puntos de espacio; si no caben, abre página. */
  espacio(alto: number): void {
    if (this.y - alto >= MARGEN) return;
    this.page = this.doc.addPage([ANCHO_PAGINA, ALTO_PAGINA]);
    this.paginas += 1;
    this.y = ALTO_PAGINA - MARGEN;
    this.fontActual = null;
  }

  avanzar(alto: number): void {
    this.y -= alto;
  }

  /* LA FUENTE SE FIJA EN LA PÁGINA, NO EN CADA PALABRA.
   *
   * `drawText({ font })` de la librería registra una entrada NUEVA en el
   * diccionario de recursos cada vez que se le pasa la fuente, aunque sea la
   * misma de siempre: un documento de cinco páginas terminaba con cientos de
   * alias de Helvetica apuntando todos al mismo objeto. Fijándola una vez por
   * página y dibujando sin el parámetro, quedan tres entradas y ya. */
  private fontActual: PDFFont | null = null;

  private usar(font: PDFFont): void {
    if (this.fontActual === font) return;
    this.page.setFont(font);
    this.fontActual = font;
  }

  /** Una línea suelta, en una posición exacta. No mueve el cursor. */
  escribir(
    linea: string,
    x: number,
    y: number,
    opciones: { font?: PDFFont; tamano?: number; color?: RGB } = {},
  ): void {
    this.usar(opciones.font ?? this.fuentes.normal);
    /* Se sanea AQUÍ también, aunque `texto()` ya lo haya hecho: un carácter
     * fuera de WinAnsi hace que la librería lance, y eso tiraría el documento
     * entero por el nombre de un logotipo con un emoji. */
    this.page.drawText(aWinAnsi(linea), {
      x,
      y,
      size: opciones.tamano ?? 8.5,
      color: opciones.color ?? TINTA,
    });
  }

  texto(
    s: string,
    opciones: {
      x?: number;
      ancho?: number;
      tamano?: number;
      font?: PDFFont;
      color?: RGB;
      interlinea?: number;
    } = {},
  ): void {
    const font = opciones.font ?? this.fuentes.normal;
    const tamano = opciones.tamano ?? 8.5;
    const x = opciones.x ?? MARGEN;
    const ancho = opciones.ancho ?? ANCHO_UTIL - (x - MARGEN);
    const alto = opciones.interlinea ?? tamano * 1.35;
    for (const linea of partirEnRenglones(s, font, tamano, ancho)) {
      this.espacio(alto);
      this.escribir(linea, x, this.y - tamano, {
        font,
        tamano,
        color: opciones.color ?? TINTA,
      });
      this.avanzar(alto);
    }
  }

  regla(): void {
    this.espacio(6);
    this.page.drawLine({
      start: { x: MARGEN, y: this.y },
      end: { x: ANCHO_PAGINA - MARGEN, y: this.y },
      thickness: 0.5,
      color: LINEA,
    });
    this.avanzar(6);
  }
}
