/* El generador del PDF que se lleva el cliente.
 *
 * POR QUÉ `pdf-lib` Y NO OTRA COSA. Se evaluaron cuatro caminos:
 *
 *  · **Chromium / Puppeteer (HTML a PDF).** Descartado por contrato: mete un
 *    navegador entero dentro del servidor de la aplicación. Memoria, arranque
 *    en frío y un build que se rompe en cada actualización del binario. Si
 *    algún día hace falta HTML a PDF, va como servicio aparte.
 *  · **Typst.** No está instalado en esta máquina y es un binario nativo: lo
 *    mismo que el punto anterior, con menos ecosistema.
 *  · **pdfkit + svg-to-pdfkit.** Funciona en Node, pero está montado sobre
 *    streams de Node y el complemento de SVG no lo mantiene nadie. El botón de
 *    descarga vive en una tablet: el generador tiene que correr TAMBIÉN en el
 *    navegador.
 *  · **pdf-lib.** JavaScript puro, sin dependencias nativas, corre igual en
 *    Node 24 y en el Safari del iPad, y trae de fábrica lo único que este
 *    documento no puede negociar: `attach()` para adjuntar `logo.svg` y
 *    `pedido.json` como archivos recuperables, y acceso directo al flujo de
 *    contenido para emitir el trazado del vector a mano. Es la que se eligió.
 *
 * LO QUE NO SE DECLARA. `estandar` sale `no-verificado` y punto. No hay
 * veraPDF ni ningún validador en esta máquina; escribir `PDF/A-3b` porque el
 * archivo "parece" cumplir sería inventar un dato. El día que haya validador,
 * se corre, y ese día se cambia la constante.
 *
 * EL ORDEN DE LOS HASHES, QUE NO ES CAPRICHO. Primero se arma `pedido.json`,
 * luego se imprime SU huella en la portada, luego se cierra el archivo, y solo
 * entonces se calcula el SHA-256 del PDF. Al revés es imposible: un documento
 * no puede contener un hash de sí mismo.
 */
import {
  AFRelationship,
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import {
  HORAS_DE_VIGENCIA,
  MAX_BYTES_DEL_PDF,
  type Adjunto,
  type Estandar,
  type PedidoPDF,
} from "@/lib/pedido-pdf";
import { bytesDeDataUrl, sha256Hex } from "@/lib/evidencia-preview";
import { partidasPorGrupos } from "@/lib/personalizacion/grupos-de-piezas";
import { nombreDelVector, SIN_PUBLICAR, type EntradaDelPdf } from "@/lib/pdf/entrada";
import {
  armarSecciones,
  bloqueHuellaDelJson,
  marcasDeLasSecciones,
  seccionesParaJson,
  type Bloque,
  type Seccion,
} from "@/lib/pdf/secciones";
import { armarPedidoJson } from "@/lib/pdf/pedido-json";
import {
  ALERTA,
  ALTO_PAGINA,
  ANCHO_UTIL,
  AVISO,
  Hoja,
  LINEA,
  MARGEN,
  PT_POR_MM,
  TENUE,
  TINTA,
  aWinAnsi,
  partirEnRenglones,
} from "@/lib/pdf/hoja";
import { dibujarSvg, leerSvg, SvgNoIncrustable } from "@/lib/pdf/svg-vectorial";
import { pxParaImprimir, reescalarPng } from "@/lib/pdf/reescalar";

/** Mientras no se pueda validar de verdad. Ver el encabezado. */
export const ESTANDAR_DECLARADO: Estandar = "no-verificado";

const ANCHO_ETIQUETA = 155;

/* ── Marcas ──────────────────────────────────────────────────────────────── */

function dibujarMarca(hoja: Hoja, x: number, y: number, marca: "DEMO" | "PENDIENTE"): number {
  /* Lo que se imprime habla en lenguaje de mostrador (glosario v44 · P3): el
   * papel lo lee el cliente, y «DEMO» no le dice nada. El tipo interno sigue. */
  const texto = marca === "DEMO" ? "POR CONFIRMAR" : marca;
  const tamano = 6;
  const ancho = hoja.fuentes.fuerte.widthOfTextAtSize(texto, tamano) + 6;
  const color = marca === "DEMO" ? ALERTA : AVISO;
  hoja.page.drawRectangle({
    x,
    y: y - 1.5,
    width: ancho,
    height: tamano + 3,
    borderColor: color,
    borderWidth: 0.6,
    color: rgb(1, 1, 1),
  });
  hoja.escribir(texto, x + 3, y + 0.5, { tamano, font: hoja.fuentes.fuerte, color });
  return ancho;
}

/* ── Bloques ─────────────────────────────────────────────────────────────── */

function bloqueRenglones(hoja: Hoja, b: Extract<Bloque, { tipo: "renglones" }>): void {
  if (b.titulo) {
    hoja.espacio(14);
    hoja.texto(b.titulo, { font: hoja.fuentes.fuerte, tamano: 9, color: TINTA });
    hoja.avanzar(1);
  }
  for (const r of b.renglones) {
    const anchoValor = ANCHO_UTIL - ANCHO_ETIQUETA - (r.marca ? 64 : 0);
    const lineasValor = partirEnRenglones(r.valor, hoja.fuentes.normal, 8.5, anchoValor);
    const lineasEtiqueta = partirEnRenglones(
      r.etiqueta,
      hoja.fuentes.normal,
      8.5,
      ANCHO_ETIQUETA - 8,
    );
    const alto = Math.max(lineasValor.length, lineasEtiqueta.length) * 11.5;
    hoja.espacio(alto + 2);
    const arriba = hoja.y;
    lineasEtiqueta.forEach((l, i) => {
      hoja.escribir(l, MARGEN, arriba - 8.5 - i * 11.5, {
        font: hoja.fuentes.normal,
        color: TENUE,
      });
    });
    lineasValor.forEach((l, i) => {
      hoja.escribir(l, MARGEN + ANCHO_ETIQUETA, arriba - 8.5 - i * 11.5, {
        font: hoja.fuentes.fuerte,
        color: TINTA,
      });
    });
    if (r.marca) {
      const anchoUltima = hoja.fuentes.fuerte.widthOfTextAtSize(
        lineasValor[lineasValor.length - 1] ?? "",
        8.5,
      );
      dibujarMarca(
        hoja,
        MARGEN + ANCHO_ETIQUETA + anchoUltima + 5,
        arriba - 8.5 - (lineasValor.length - 1) * 11.5,
        r.marca,
      );
    }
    hoja.avanzar(alto);
    if (r.porque) {
      hoja.texto(r.porque, {
        x: MARGEN + ANCHO_ETIQUETA,
        ancho: ANCHO_UTIL - ANCHO_ETIQUETA,
        tamano: 7,
        color: TENUE,
      });
    }
    hoja.avanzar(2);
  }
}

function bloqueTabla(hoja: Hoja, b: Extract<Bloque, { tipo: "tabla" }>): void {
  if (b.titulo) {
    hoja.espacio(14);
    hoja.texto(b.titulo, { font: hoja.fuentes.fuerte, tamano: 9 });
    hoja.avanzar(1);
  }
  const suma = b.pesos.reduce((a, p) => a + p, 0);
  const anchos = b.pesos.map((p) => (p / suma) * ANCHO_UTIL);
  const xs: number[] = [];
  let acumulado = MARGEN;
  for (const a of anchos) {
    xs.push(acumulado);
    acumulado += a;
  }

  const fila = (celdas: readonly string[], fuerte: boolean) => {
    const lineas = celdas.map((c, i) =>
      partirEnRenglones(
        c,
        fuerte ? hoja.fuentes.fuerte : hoja.fuentes.normal,
        7.5,
        (anchos[i] ?? ANCHO_UTIL) - 5,
      ),
    );
    const alto = Math.max(...lineas.map((l) => l.length)) * 10;
    hoja.espacio(alto + 3);
    const arriba = hoja.y;
    lineas.forEach((ls, i) => {
      ls.forEach((l, j) => {
        hoja.escribir(l, xs[i] ?? MARGEN, arriba - 7.5 - j * 10, {
          tamano: 7.5,
          font: fuerte ? hoja.fuentes.fuerte : hoja.fuentes.normal,
        });
      });
    });
    hoja.avanzar(alto + 2);
    hoja.page.drawLine({
      start: { x: MARGEN, y: hoja.y + 1 },
      end: { x: MARGEN + ANCHO_UTIL, y: hoja.y + 1 },
      thickness: 0.4,
      color: LINEA,
    });
    hoja.avanzar(2);
  };

  fila(b.columnas, true);
  for (const f of b.filas) fila(f, false);
}

function bloqueNota(hoja: Hoja, b: Extract<Bloque, { tipo: "nota" }>): void {
  hoja.avanzar(3);
  if (b.marca) {
    hoja.espacio(12);
    dibujarMarca(hoja, MARGEN, hoja.y - 9, b.marca);
    hoja.avanzar(12);
  }
  hoja.texto(b.texto, { tamano: 7.8, color: TENUE });
  hoja.avanzar(3);
}

function bloqueMono(hoja: Hoja, b: Extract<Bloque, { tipo: "monoespaciado" }>): void {
  if (b.titulo) {
    hoja.espacio(14);
    hoja.texto(b.titulo, { font: hoja.fuentes.fuerte, tamano: 9 });
  }
  hoja.texto(b.texto, { font: hoja.fuentes.mono, tamano: 7, interlinea: 9 });
  hoja.avanzar(3);
}

/** La regla en milímetros que acompaña al vector. Sin ella "a tamaño real" es
 *  una afirmación que nadie puede comprobar con el documento en la mano. */
function reglaEnMilimetros(hoja: Hoja, x: number, y: number, largoMm: number): void {
  const page: PDFPage = hoja.page;
  page.drawLine({
    start: { x, y },
    end: { x: x + largoMm * PT_POR_MM, y },
    thickness: 0.6,
    color: TINTA,
  });
  for (let i = 0; i <= largoMm; i += 1) {
    const mayor = i % 10 === 0;
    const alto = mayor ? 5 : i % 5 === 0 ? 3.5 : 2;
    page.drawLine({
      start: { x: x + i * PT_POR_MM, y },
      end: { x: x + i * PT_POR_MM, y: y + alto },
      thickness: mayor ? 0.6 : 0.35,
      color: TINTA,
    });
    if (mayor) {
      hoja.escribir(`${i}`, x + i * PT_POR_MM + 1, y - 7, { tamano: 5.5, color: TENUE });
    }
  }
  hoja.escribir("mm", x + largoMm * PT_POR_MM + 3, y - 2, { tamano: 5.5, color: TENUE });
}

function bloqueVector(hoja: Hoja, b: Extract<Bloque, { tipo: "vector" }>): void {
  let leido;
  try {
    leido = leerSvg(b.svg);
  } catch (err) {
    const motivo = err instanceof SvgNoIncrustable ? err.message : "El SVG no se pudo leer.";
    bloqueNota(hoja, { tipo: "nota", texto: motivo, marca: "PENDIENTE" });
    return;
  }

  /* A TAMAÑO REAL. Solo se reduce si no cabe en la hoja, y entonces se dice. */
  const anchoDeseado = b.anchoMm * PT_POR_MM;
  const altoDeseado = b.altoMm * PT_POR_MM;
  const factor = Math.min(
    1,
    ANCHO_UTIL / anchoDeseado,
    (ALTO_PAGINA - MARGEN * 2 - 60) / altoDeseado,
  );
  const ancho = anchoDeseado * factor;
  const alto = altoDeseado * factor;

  hoja.espacio(alto + 34);
  const yArriba = hoja.y;
  dibujarSvg(hoja.page, leido, { x: MARGEN, yArriba, ancho, alto });
  hoja.page.drawRectangle({
    x: MARGEN - 2,
    y: yArriba - alto - 2,
    width: ancho + 4,
    height: alto + 4,
    borderColor: LINEA,
    borderWidth: 0.4,
  });
  hoja.avanzar(alto + 14);
  reglaEnMilimetros(hoja, MARGEN, hoja.y, Math.min(Math.round(b.anchoMm), 150));
  hoja.avanzar(12);
  hoja.texto(b.pie, { tamano: 7.5, color: TENUE });
  if (factor < 1) {
    hoja.texto(
      `No cabía a tamaño real en la hoja: se redujo al ${(factor * 100).toFixed(0)} %. La medida buena es la de arriba, no la del papel.`,
      { tamano: 7, color: AVISO },
    );
  }
  for (const a of leido.avisos) hoja.texto(a, { tamano: 7, color: AVISO });
  hoja.avanzar(4);
}

async function bloqueImagen(
  hoja: Hoja,
  doc: PDFDocument,
  b: Extract<Bloque, { tipo: "imagen" }>,
): Promise<void> {
  const bytes = bytesDeDataUrl(b.dataUrl);
  if (!bytes) {
    bloqueNota(hoja, {
      tipo: "nota",
      texto: `${b.pie}: la imagen no se pudo leer.`,
      marca: "PENDIENTE",
    });
    return;
  }
  let img: PDFImage;
  try {
    img = /^data:image\/jpe?g/i.test(b.dataUrl)
      ? await doc.embedJpg(bytes)
      : await doc.embedPng(bytes);
  } catch {
    bloqueNota(hoja, {
      tipo: "nota",
      texto: `${b.pie}: el formato de la imagen no se pudo incrustar.`,
      marca: "PENDIENTE",
    });
    return;
  }
  const ancho = Math.min(b.anchoMm * PT_POR_MM, ANCHO_UTIL);
  const alto = (img.height / img.width) * ancho;
  hoja.espacio(alto + 16);
  hoja.page.drawImage(img, { x: MARGEN, y: hoja.y - alto, width: ancho, height: alto });
  hoja.avanzar(alto + 4);
  hoja.texto(b.pie, { tamano: 7.5, color: TENUE });
  hoja.avanzar(4);
}

/* LAS TRES IMÁGENES DEL PROCESO, LADO A LADO.
 *
 * Cada una se REESCALA a lo que se imprime (su ancho en mm a 200 ppp) antes de
 * incrustarla: la foto del celular del cliente trae miles de píxeles que en
 * 56 mm de papel nadie puede ver y que el PDF arrastraría hasta WhatsApp. Si
 * una no se puede leer, su casilla dice por qué; las demás salen igual. */
async function bloqueFila(
  hoja: Hoja,
  doc: PDFDocument,
  b: Extract<Bloque, { tipo: "fila-de-imagenes" }>,
): Promise<void> {
  if (b.titulo) {
    hoja.espacio(14);
    hoja.texto(b.titulo, { font: hoja.fuentes.fuerte, tamano: 9 });
    hoja.avanzar(3);
  }
  const n = Math.max(1, b.imagenes.length);
  const separacion = 8;
  const ancho = Math.min(b.anchoMm * PT_POR_MM, (ANCHO_UTIL - separacion * (n - 1)) / n);
  const anchoPx = pxParaImprimir(ancho / PT_POR_MM);

  type Casilla = { img: PDFImage | null; alto: number; pie: string; falla?: string };
  const casillas: Casilla[] = [];
  for (const im of b.imagenes) {
    const bytes = bytesDeDataUrl(im.dataUrl);
    if (!bytes) {
      casillas.push({ img: null, alto: 0, pie: im.pie, falla: "la imagen no se pudo leer" });
      continue;
    }
    try {
      const esJpg = /^data:image\/jpe?g/i.test(im.dataUrl);
      const img = esJpg
        ? await doc.embedJpg(bytes)
        : await doc.embedPng(reescalarPng(bytes, anchoPx)?.bytes ?? bytes);
      casillas.push({ img, alto: (img.height / img.width) * ancho, pie: im.pie });
    } catch {
      casillas.push({ img: null, alto: 0, pie: im.pie, falla: "el formato no se pudo incrustar" });
    }
  }

  const altoImagen = Math.min(Math.max(0, ...casillas.map((c) => c.alto)), 260);
  const piesPorCasilla = casillas.map((c) =>
    partirEnRenglones(c.falla ? `${c.pie} · ${c.falla}` : c.pie, hoja.fuentes.normal, 7, ancho),
  );
  const altoPie = Math.max(1, ...piesPorCasilla.map((p) => p.length)) * 9;
  hoja.espacio(altoImagen + altoPie + 10);
  const arriba = hoja.y;
  casillas.forEach((c, i) => {
    const x = MARGEN + i * (ancho + separacion);
    if (c.img) {
      /* Alineadas arriba; una imagen muy alta se acota a la caja y conserva
       * su proporción. */
      const escala = c.alto > altoImagen ? altoImagen / c.alto : 1;
      const w = ancho * escala;
      const h = c.alto * escala;
      hoja.page.drawImage(c.img, { x, y: arriba - h, width: w, height: h });
    } else {
      dibujarMarca(hoja, x, arriba - 9, "PENDIENTE");
    }
    hoja.page.drawRectangle({
      x: x - 1,
      y: arriba - altoImagen - 1,
      width: ancho + 2,
      height: altoImagen + 2,
      borderColor: LINEA,
      borderWidth: 0.4,
    });
    (piesPorCasilla[i] ?? []).forEach((l, j) => {
      hoja.escribir(l, x, arriba - altoImagen - 10 - j * 9, {
        tamano: 7,
        color: c.falla ? AVISO : TENUE,
      });
    });
  });
  hoja.avanzar(altoImagen + altoPie + 8);
}

/* La palomita se DIBUJA: «✓» no existe en WinAnsi y saldría como «?». */
function bloqueHecho(hoja: Hoja, b: Extract<Bloque, { tipo: "hecho" }>): void {
  hoja.espacio(14);
  hoja.texto(b.titulo, { font: hoja.fuentes.fuerte, tamano: 9 });
  hoja.avanzar(1);
  const sangria = 14;
  for (const etapa of b.etapas) {
    const lineas = partirEnRenglones(etapa, hoja.fuentes.normal, 8.5, ANCHO_UTIL - sangria);
    hoja.espacio(lineas.length * 11.5 + 1);
    const y = hoja.y - 8;
    const verde = rgb(0.13, 0.5, 0.26);
    hoja.page.drawLine({
      start: { x: MARGEN + 1, y: y + 3 },
      end: { x: MARGEN + 3.5, y: y + 0.5 },
      thickness: 1.1,
      color: verde,
    });
    hoja.page.drawLine({
      start: { x: MARGEN + 3.5, y: y + 0.5 },
      end: { x: MARGEN + 8, y: y + 6.5 },
      thickness: 1.1,
      color: verde,
    });
    lineas.forEach((l, j) => {
      hoja.escribir(l, MARGEN + sangria, hoja.y - 8.5 - j * 11.5);
    });
    hoja.avanzar(lineas.length * 11.5 + 1);
  }
  hoja.avanzar(3);
}

/* ── El documento ────────────────────────────────────────────────────────── */

/** Dibuja una sección. La usa también la orden de producción
 *  (`orden-de-produccion.ts`): mismo papel, mismas fuentes, mismos bloques. */
export async function dibujarSeccion(
  hoja: Hoja,
  doc: PDFDocument,
  s: Pick<Seccion, "titulo" | "bloques">,
  numero: number,
): Promise<void> {
  hoja.espacio(30);
  hoja.avanzar(6);
  hoja.texto(`${numero}. ${s.titulo}`.toUpperCase(), {
    font: hoja.fuentes.fuerte,
    tamano: 12,
    interlinea: 16,
  });
  hoja.regla();
  for (const b of s.bloques) {
    if (b.tipo === "renglones") bloqueRenglones(hoja, b);
    else if (b.tipo === "tabla") bloqueTabla(hoja, b);
    else if (b.tipo === "nota") bloqueNota(hoja, b);
    else if (b.tipo === "monoespaciado") bloqueMono(hoja, b);
    else if (b.tipo === "vector") bloqueVector(hoja, b);
    else if (b.tipo === "fila-de-imagenes") await bloqueFila(hoja, doc, b);
    else if (b.tipo === "hecho") bloqueHecho(hoja, b);
    else await bloqueImagen(hoja, doc, b);
  }
  hoja.avanzar(6);
}

export function pieDePagina(
  doc: PDFDocument,
  folio: string,
  fuenteChica: Hoja["fuentes"]["normal"],
  documento = "pedido",
): void {
  const paginas = doc.getPages();
  paginas.forEach((p, i) => {
    p.setFont(fuenteChica);
    p.drawText(
      aWinAnsi(
        `UNITAM · Uniformes de Tampico · ${documento} ${folio} · página ${i + 1} de ${paginas.length}`,
      ),
      { x: MARGEN, y: 22, size: 6.5, color: TENUE },
    );
  });
}

export type PdfDelPedido = {
  bytes: Uint8Array;
  /** Lo que se imprimió, ya con la huella del adjunto en la portada. */
  secciones: Seccion[];
  /** El texto del adjunto, para poder guardarlo aparte. */
  pedidoJson: string;
  pdf: PedidoPDF;
};

/** `true` cuando el archivo pasó el tope que lo hace mandable por WhatsApp. */
export const pesaDeMas = (p: PedidoPDF): boolean => p.bytes > MAX_BYTES_DEL_PDF;

export async function generarPdfDelPedido(e: EntradaDelPdf): Promise<PdfDelPedido> {
  const arranque = Date.now();
  /* GRUPOS DE PIEZAS (2026-12-09): el PDF del cliente lleva CADA grupo como su
   * renglón (talla, piezas y bordado), no sólo el que quedó activo en el
   * estudio. Sin grupos, las mismas partidas. */
  e = { ...e, partidas: partidasPorGrupos(e.partidas) };

  /* 1 · El contenido. Sin dibujar nada todavía. */
  const secciones = armarSecciones(e);

  /* 2 · El adjunto de datos y SU huella, que es la que va impresa. */
  const json = await armarPedidoJson(e, seccionesParaJson(secciones));

  /* 3 · La portada recibe la huella del adjunto. Este renglón NO está dentro
   *     del JSON, y no puede estarlo: el JSON contendría su propio hash. */
  const impresas: Seccion[] = secciones.map((s) =>
    s.id === "portada"
      ? { ...s, bloques: [...s.bloques, bloqueHuellaDelJson(json.sha256, json.hashCalculado)] }
      : s,
  );

  /* 4 · El papel. */
  const doc = await PDFDocument.create();
  const fuentes = {
    normal: await doc.embedFont(StandardFonts.Helvetica),
    fuerte: await doc.embedFont(StandardFonts.HelveticaBold),
    mono: await doc.embedFont(StandardFonts.Courier),
  };
  doc.setTitle(aWinAnsi(`Pedido ${e.folio}`));
  doc.setSubject(
    aWinAnsi(`Comprobante de pedido de ${e.encabezado.cliente || "cliente sin nombre"}`),
  );
  doc.setAuthor("Uniformes de Tampico");
  doc.setCreator("UNITAM PV-NT");
  doc.setProducer("UNITAM PV-NT");
  doc.setKeywords([e.folio, e.encabezado.sucursal, "pedido", "bordado"]);
  const emitido = new Date(e.emitidoEn);
  const fecha = Number.isNaN(emitido.getTime()) ? new Date() : emitido;
  doc.setCreationDate(fecha);
  doc.setModificationDate(fecha);

  const hoja = new Hoja(doc, fuentes);
  hoja.texto("UNITAM · UNIFORMES DE TAMPICO", { font: fuentes.fuerte, tamano: 9, color: TENUE });
  hoja.avanzar(2);

  let n = 0;
  for (const s of impresas) {
    n += 1;
    await dibujarSeccion(hoja, doc, s, n);
  }
  pieDePagina(doc, e.folio, fuentes.normal);

  /* 5 · Los adjuntos. Lo que hace de este archivo algo recuperable. */
  /* UN ADJUNTO POR LOGOTIPO CON VECTOR. Con uno solo se sigue llamando
   * `logo.svg`, que es el nombre que la pantalla de descarga le promete al
   * cliente; con varios se numeran igual que sus secciones. Adjuntar solo el
   * primero dejaría al segundo emblema descrito en el papel pero imposible de
   * recuperar, que es la mitad peor: parece completo y no lo está. */
  const adjuntos: Adjunto[] = [];
  const cuantosLogos = e.logotipos.length;
  for (const [i, logo] of e.logotipos.entries()) {
    const svg = logo.arte?.vector.svg ?? "";
    if (!svg) continue;
    const nombreSvg = nombreDelVector(i, cuantosLogos);
    const bytesSvg = new TextEncoder().encode(svg);
    await doc.attach(bytesSvg, nombreSvg, {
      mimeType: "image/svg+xml",
      description: `El logotipo ${i + 1} de ${cuantosLogos} del cliente, en vectores, en milímetros y a la medida final. Cada <g> es un color y lleva su hilo en data-hilo-clave.`,
      creationDate: fecha,
      modificationDate: fecha,
      afRelationship: AFRelationship.Source,
    });
    adjuntos.push({
      nombre: nombreSvg,
      relacion: "source",
      bytes: bytesSvg.length,
      sha256: (await sha256Hex(bytesSvg)).hex,
    });
  }
  await doc.attach(json.bytes, "pedido.json", {
    mimeType: "application/json",
    description:
      "El pedido completo y canónico: cliente, partidas, montos del servidor, la ficha y el arte de CADA logotipo, y la evidencia de la firma.",
    creationDate: fecha,
    modificationDate: fecha,
    afRelationship: AFRelationship.Data,
  });
  adjuntos.push({
    nombre: "pedido.json",
    relacion: "data",
    bytes: json.bytes.length,
    sha256: json.sha256,
  });

  /* 6 · Cerrar el archivo y recién entonces calcular su huella. */
  const bytes = await doc.save({ useObjectStreams: false });
  const huellaPdf = await sha256Hex(bytes);

  const pub = e.publicacion;
  const caduca = new Date(fecha.getTime() + HORAS_DE_VIGENCIA * 3600 * 1000).toISOString();

  return {
    bytes,
    secciones: impresas,
    pedidoJson: json.texto,
    pdf: {
      folio: e.folio,
      ruta: pub?.ruta ?? `pedidos/${e.folio}/pedido.pdf`,
      urlFirmada: pub?.urlFirmada ?? SIN_PUBLICAR,
      caducaEn: pub?.caducaEn ?? caduca,
      sha256Pdf: huellaPdf.hex,
      bytes: bytes.length,
      msGeneracion: Date.now() - arranque,
      estandar: ESTANDAR_DECLARADO,
      adjuntos,
      marcasDemo: marcasDeLasSecciones(impresas),
    },
  };
}
