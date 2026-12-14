/* LA ENTRADA DE IMAGEN · una sola puerta para todo lo que el cliente trae.
 *
 * ── POR QUÉ EXISTE ───────────────────────────────────────────────────────
 *
 * Había cinco maneras de meter un logotipo (la subida de `/logotipo`, el banco
 * de pruebas, «De esta tablet» en el pedido, el celular por QR y lo que el QR
 * entrega a la tablet) y cada una leía el archivo a su modo: unas aceptaban
 * `image/*`, otras solo PNG/JPG/WEBP; unas usaban `FileReader`, otra
 * `createImageBitmap`; ninguna respetaba la rotación EXIF de la cámara; y un
 * HEIC de iPhone entraba por una puerta y se quedaba mudo en la siguiente.
 *
 * Ahora todas llaman a `normalizarImagen`, y lo que sale es SIEMPRE lo mismo:
 * un PNG sRGB con su transparencia, de a lo más `LADO_MAXIMO` px, derecho
 * como se ve en el celular. Lo que viene después —el recorte, el fondo, el
 * vector, la medida— ya no tiene que preguntarse de dónde llegó.
 *
 * ── CÓMO SE SABE QUÉ ES ──────────────────────────────────────────────────
 *
 * Por sus primeros bytes, no por su nombre ni por su MIME. Los celulares
 * mandan MIMEs equivocados todos los días (un HEIC como `image/jpeg`, un PNG
 * como `application/octet-stream`), y WhatsApp renombra. El nombre y el MIME
 * solo se usan si los bytes no dicen nada.
 *
 * ── LO PESADO SE CARGA CUANDO HACE FALTA ─────────────────────────────────
 *
 * HEIC, TIFF y PDF necesitan decodificadores que el navegador no trae. Los
 * tres se importan con `import()` dentro de su rama: el que sube un PNG no
 * descarga ni un byte de ellos, y el bundle inicial no crece.
 *
 *   · HEIC → `libheif-js` (1.23.x, LGPL-3.0) en un worker propio
 *     (`heic/decodificar-heic-worker.ts`). Se probó `heic-to` primero y la CSP
 *     lo bloquea: arma su worker desde `blob:`. Por qué LGPL: no existe un
 *     decodificador HEIC permisivo, todos son libheif; se usa sin modificar y
 *     cargado aparte, que es el uso que la LGPL admite.
 *   · TIFF → `utif2` (MIT, ~100 KB, de Photopea).
 *   · PDF  → `pdfjs-dist` (Apache-2.0), con su worker servido por URL.
 */

import { motivoNoSePudoLeer } from "./formato-para-el-erp";
import {
  dimensionesPorCabecera,
  esDemasiadoGrande,
  mensajeDeImagenEnorme,
} from "./dimensiones-de-cabecera";
import { expansionDeUse, type ElementoSvg } from "./svg-seguro";
import type { PedidoHeic, RespuestaHeic } from "./heic/decodificar-heic-worker";

/* ═══════════════════════════════════════════════════════════════════════════
 * LOS NÚMEROS
 * ═══════════════════════════════════════════════════════════════════════════ */

/** Tope de lo que se acepta tal como llega. Una foto de 48 MP de celular pesa
 *  entre 8 y 15 MB; un PDF exportado de Illustrator, a veces 20. Más de 25 ya
 *  no es un logotipo, es un catálogo. */
export const MAX_BYTES_DE_ENTRADA = 25 * 1024 * 1024;

/** El lado mayor de lo que sale. Es el mismo tope que `logo-imagen.ts` usa
 *  para el PNG con alfa: más no le agrega detalle al bordado y sí memoria. */
export const LADO_MAXIMO = 4000;

/** A qué lado mayor se dibuja un SVG. Un vector no tiene píxeles propios:
 *  2 000 alcanza para que el recorte y el trazo tengan de dónde medir. */
export const LADO_DEL_SVG = 2000;

/** A qué resolución se dibuja la primera página de un PDF. */
export const DPI_DEL_PDF = 300;

/* ═══════════════════════════════════════════════════════════════════════════
 * QUÉ ES · por los bytes
 * ═══════════════════════════════════════════════════════════════════════════ */

export type FormatoDeEntrada =
  | "png"
  | "jpeg"
  | "webp"
  | "gif"
  | "bmp"
  | "avif"
  | "ico"
  | "heic"
  | "tiff"
  | "svg"
  | "pdf"
  | "desconocido";

/** Los que el navegador decodifica solo, sin librería. */
const NATIVOS: readonly FormatoDeEntrada[] = ["png", "jpeg", "webp", "gif", "bmp", "avif", "ico"];

export const MIME_DEL_FORMATO: Record<Exclude<FormatoDeEntrada, "desconocido">, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
  avif: "image/avif",
  ico: "image/x-icon",
  heic: "image/heic",
  tiff: "image/tiff",
  svg: "image/svg+xml",
  pdf: "application/pdf",
};

/** El nombre con el que se le dice a la persona. */
export const NOMBRE_DEL_FORMATO: Record<FormatoDeEntrada, string> = {
  png: "PNG",
  jpeg: "JPG",
  webp: "WEBP",
  gif: "GIF",
  bmp: "BMP",
  avif: "AVIF",
  ico: "ICO",
  heic: "HEIC",
  tiff: "TIFF",
  svg: "SVG",
  pdf: "PDF",
  desconocido: "desconocido",
};

const ascii = (b: Uint8Array, desde: number, largo: number) =>
  String.fromCharCode(...b.subarray(desde, desde + largo));

const empieza = (b: Uint8Array, firma: readonly number[], desde = 0) =>
  b.length >= desde + firma.length && firma.every((x, i) => b[desde + i] === x);

/** Las marcas de la caja `ftyp` (ISO-BMFF) que dicen HEIC/HEIF. */
const MARCAS_HEIF = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"]);
const MARCAS_AVIF = new Set(["avif", "avis"]);

/** Qué formato es, leyendo los primeros bytes (con 64 basta para todo menos
 *  PDF y SVG, que miran hasta 1 KB). Pura: no toca DOM, se prueba en Node. */
export function formatoPorBytes(b: Uint8Array): FormatoDeEntrada {
  if (empieza(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (empieza(b, [0xff, 0xd8, 0xff])) return "jpeg";
  if (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a") return "gif";
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "webp";
  if (empieza(b, [0x49, 0x49, 0x2a, 0x00]) || empieza(b, [0x4d, 0x4d, 0x00, 0x2a])) return "tiff";
  if (empieza(b, [0x00, 0x00, 0x01, 0x00]) || empieza(b, [0x00, 0x00, 0x02, 0x00])) return "ico";
  if (ascii(b, 0, 2) === "BM" && b.length >= 26) return "bmp";

  /* ISO-BMFF: [tamaño de 4 bytes]["ftyp"][marca mayor][versión][compatibles…].
   * `mif1` lo declaran tanto HEIC como AVIF, así que manda la lista completa:
   * si cualquiera de las marcas es AVIF, es AVIF. */
  if (ascii(b, 4, 4) === "ftyp") {
    const tam = Math.min(b.length, ((b[0]! << 24) | (b[1]! << 16) | (b[2]! << 8) | b[3]!) >>> 0);
    const marcas = [ascii(b, 8, 4)];
    for (let i = 16; i + 4 <= tam; i += 4) marcas.push(ascii(b, i, 4));
    if (marcas.some((m) => MARCAS_AVIF.has(m))) return "avif";
    if (marcas.some((m) => MARCAS_HEIF.has(m))) return "heic";
  }

  /* PDF: la firma puede venir después de basura (la norma tolera 1 KB). */
  const cabeza = ascii(b, 0, Math.min(b.length, 1024));
  if (cabeza.includes("%PDF-")) return "pdf";

  /* SVG: texto. Se quita el BOM y los comentarios de arriba; lo que manda es
   * que aparezca una etiqueta `<svg` antes de cualquier otro elemento. */
  const texto = cabeza.replace(/^(\uFEFF|\xEF\xBB\xBF)/, "").trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>]/i.test(texto)) {
    return "svg";
  }
  return "desconocido";
}

/** Qué formato dicen el nombre y el MIME. Solo es la pista de respaldo. */
export function formatoPorNombre(nombre?: string, mime?: string): FormatoDeEntrada {
  const ext = (nombre ?? "").toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  const t = (mime ?? "").toLowerCase();
  const por: [FormatoDeEntrada, RegExp][] = [
    ["png", /^png$|image\/png/],
    ["jpeg", /^(jpe?g|jfif|pjpeg)$|image\/p?jpe?g/],
    ["webp", /^webp$|image\/webp/],
    ["gif", /^gif$|image\/gif/],
    ["bmp", /^bmp$|image\/(x-ms-)?bmp/],
    ["avif", /^avif$|image\/avif/],
    ["ico", /^(ico|cur)$|image\/(x-icon|vnd\.microsoft\.icon)/],
    ["heic", /^hei[cf]s?$|image\/hei[cf]/],
    ["tiff", /^tiff?$|image\/tiff/],
    ["svg", /^svgz?$|image\/svg/],
    ["pdf", /^pdf$|application\/pdf/],
  ];
  for (const [f, re] of por) if (re.test(ext) || re.test(t)) return f;
  return "desconocido";
}

/** Bytes primero; nombre y MIME solo si los bytes no dijeron nada. */
export function detectarFormato(
  bytes: Uint8Array,
  pista?: { nombre?: string; mime?: string },
): FormatoDeEntrada {
  const f = formatoPorBytes(bytes);
  return f !== "desconocido" ? f : formatoPorNombre(pista?.nombre, pista?.mime);
}

/* ═══════════════════════════════════════════════════════════════════════════
 * LO QUE SE LE DICE A LA PERSONA
 * ═══════════════════════════════════════════════════════════════════════════ */

/** El error de esta puerta: `message` ya es la frase para la pantalla. */
export class ImagenQueNoEntra extends Error {
  readonly formato: FormatoDeEntrada;
  constructor(mensaje: string, formato: FormatoDeEntrada = "desconocido") {
    super(mensaje);
    this.name = "ImagenQueNoEntra";
    this.formato = formato;
  }
}

const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1).replace(/\.0$/, "");

/** Qué decir cuando el archivo pesa de más. */
export function mensajeDeArchivoGrande(bytes: number): string {
  return (
    `Este archivo pesa ${mb(bytes)} MB y el tope es ${mb(MAX_BYTES_DE_ENTRADA)} MB. ` +
    "Si es una foto, mándala por WhatsApp (la reduce sola) o haz una captura de pantalla del logotipo."
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * NORMALIZAR
 * ═══════════════════════════════════════════════════════════════════════════ */

export type ImagenNormalizada = {
  /** PNG sRGB con alfa, como data URL. */
  dataUrl: string;
  ancho: number;
  alto: number;
  formatoOriginal: FormatoDeEntrada;
  nombre: string;
  /** Lo que se le hizo al archivo y hay que saber (primera página de un PDF,
   *  reducción, primer cuadro de un GIF…). En palabras, para la pantalla. */
  avisos: string[];
};

type Fuente = CanvasImageSource & { width: number; height: number };

/** Convierte cualquier imagen que traiga el cliente en el PNG de trabajo.
 *
 *  Lanza `ImagenQueNoEntra` con la frase lista para la pantalla cuando no se
 *  puede: pesa de más, está dañada o es una variante que no se sabe abrir. */
export async function normalizarImagen(
  entrada: File | Blob | string,
  nombreDado?: string,
  lado: number = LADO_MAXIMO,
): Promise<ImagenNormalizada> {
  const a = await abrirFuente(entrada, nombreDado);
  try {
    const { lienzo, ancho, alto } = dibujarA(a, lado);
    return {
      dataUrl: await pngSinBloquear(lienzo),
      ancho,
      alto,
      formatoOriginal: a.formato,
      nombre: a.nombre,
      avisos: a.avisos,
    };
  } finally {
    a.soltar();
  }
}

/** EL PNG SIN CONGELAR LA PANTALLA (cierre 2026-11-14). `toDataURL` codifica
 *  en el hilo principal: con una foto de 12 MP eran segundos de pantalla
 *  muerta —ni el círculo de «Abriendo el archivo…» giraba ni el tope de 20 s
 *  podía disparar—. `toBlob` codifica fuera del hilo y `FileReader` arma el
 *  data URL de forma asíncrona. Sin `toBlob` (entorno raro), lo de antes. */
function pngSinBloquear(lienzo: HTMLCanvasElement): Promise<string> {
  if (typeof lienzo.toBlob !== "function" || typeof FileReader === "undefined") {
    return Promise.resolve(lienzo.toDataURL("image/png"));
  }
  return new Promise((bien, mal) => {
    lienzo.toBlob((b) => {
      if (!b) {
        bien(lienzo.toDataURL("image/png"));
        return;
      }
      const lector = new FileReader();
      lector.onload = () => bien(String(lector.result));
      lector.onerror = () => mal(lector.error ?? new Error("No se pudo leer la imagen."));
      lector.readAsDataURL(b);
    }, "image/png");
  });
}

type FuenteAbierta = {
  fuente: Fuente;
  soltar: () => void;
  formato: FormatoDeEntrada;
  nombre: string;
  avisos: string[];
};

/** Lo que `normalizarImagen` y `prepararParaElRelevo` comparten: validar el
 *  peso, saber qué es por sus bytes y decodificarlo. Una sola puerta. */
async function abrirFuente(
  entrada: File | Blob | string,
  nombreDado?: string,
): Promise<FuenteAbierta> {
  const blob = typeof entrada === "string" ? await deDataUrl(entrada) : entrada;
  const nombre = nombreDado ?? (entrada instanceof File ? entrada.name : "");

  if (blob.size > MAX_BYTES_DE_ENTRADA) {
    throw new ImagenQueNoEntra(mensajeDeArchivoGrande(blob.size));
  }
  if (blob.size === 0) {
    throw new ImagenQueNoEntra(motivoNoSePudoLeer(nombre, blob.type));
  }

  const cabeza = new Uint8Array(await blob.slice(0, 1024).arrayBuffer());
  const formato = detectarFormato(cabeza, { nombre, mime: blob.type });
  const avisos: string[] = [];

  /* EL TAMAÑO SE LEE DE LA CABECERA, ANTES DE DECODIFICAR (2026-12-14 ·
   * seguridad): un PNG liso de 30 000 × 30 000 pesa KB, pasa el tope de peso y
   * al decodificarlo pide gigas y tumba la pestaña. El TIFF guarda su
   * directorio en cualquier parte del archivo, así que se lee entero (igual lo
   * iba a leer su decodificador); a los demás les basta el principio, y si un
   * JPEG no lo dice ahí (mucho EXIF por delante) se busca en todo el archivo. */
  if (formato !== "pdf" && formato !== "svg") {
    const PRINCIPIO = 1024 * 1024;
    const leer = async (n: number) => new Uint8Array(await blob.slice(0, n).arrayBuffer());
    let medida = dimensionesPorCabecera(
      await leer(formato === "tiff" ? blob.size : Math.min(blob.size, PRINCIPIO)),
    );
    if (!medida && formato !== "tiff" && blob.size > PRINCIPIO)
      medida = dimensionesPorCabecera(await leer(blob.size));
    if (medida && esDemasiadoGrande(medida))
      throw new ImagenQueNoEntra(mensajeDeImagenEnorme(medida), formato);
  }

  let fuente: Fuente;
  let soltar: () => void = () => {};
  try {
    if (formato === "heic") {
      fuente = await decodificarHeic(blob);
      avisos.push("La foto venía en HEIC (el formato del iPhone) y se convirtió.");
    } else if (formato === "tiff") {
      fuente = await decodificarTiff(blob);
    } else if (formato === "pdf") {
      const r = await dibujarPdf(blob);
      fuente = r.lienzo;
      avisos.push(
        r.paginas > 1
          ? `Se usó la primera página del PDF (tiene ${r.paginas}).`
          : "Se usó la primera página del PDF.",
      );
    } else if (formato === "svg") {
      fuente = await dibujarSvg(await blob.text());
      avisos.push(
        `El dibujo vectorial (SVG) se pasó a ${fuente.width} × ${fuente.height} px para medirlo.`,
      );
    } else {
      /* Nativo, o desconocido: si el navegador lo sabe abrir, se abre. */
      const tipado =
        formato !== "desconocido" && blob.type !== MIME_DEL_FORMATO[formato]
          ? new Blob([blob], { type: MIME_DEL_FORMATO[formato] })
          : blob;
      fuente = await decodificarNativo(tipado);
      soltar = () => (fuente as ImageBitmap).close?.();
      if (formato === "gif") avisos.push("Si el GIF es animado, se usó su primer cuadro.");
    }
  } catch (e) {
    if (e instanceof ImagenQueNoEntra) throw e;
    throw new ImagenQueNoEntra(
      motivoNoSePudoLeer(nombre, blob.type, formato === "desconocido" ? undefined : formato),
      formato,
    );
  }

  if (!fuente.width || !fuente.height) {
    soltar();
    throw new ImagenQueNoEntra(motivoNoSePudoLeer(nombre, blob.type), formato);
  }
  return { fuente, soltar, formato, nombre, avisos };
}

/** Dibuja la fuente con el lado mayor a lo más `lado` px (nunca amplía). */
function dibujarA(
  a: FuenteAbierta,
  lado: number,
): { lienzo: HTMLCanvasElement; ancho: number; alto: number } {
  const w0 = a.fuente.width;
  const h0 = a.fuente.height;
  const escala = Math.min(1, lado / Math.max(w0, h0));
  const ancho = Math.max(1, Math.round(w0 * escala));
  const alto = Math.max(1, Math.round(h0 * escala));
  if (escala < 1) {
    a.avisos.push(`Se redujo de ${w0} × ${h0} px a ${ancho} × ${alto} px.`);
  }
  const lienzo = lienzoDe(ancho, alto);
  const ctx = contexto(lienzo);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(a.fuente, 0, 0, ancho, alto);
  return { lienzo, ancho, alto };
}

/* ── Los decodificadores ─────────────────────────────────────────────────── */

/* SIN `fetch`. La CSP del sitio (`connect-src`, `cabeceras-seguridad.ts`) no
 * admite `data:`, así que `fetch(dataUrl)` fallaba con «Failed to fetch» en
 * producción: la foto que llega del celular al paso 3 (`LlegaDelCelular`) y la
 * reconstrucción por IA se caían a «no se pudo leer» sin decir por qué. Se
 * decodifica aquí mismo, que no pasa por la red ni por la CSP. */
export async function deDataUrl(dataUrl: string): Promise<Blob> {
  const coma = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || coma < 0) throw new Error("no es un data URL");
  const cabecera = dataUrl.slice(5, coma);
  const cuerpo = dataUrl.slice(coma + 1);
  const mime = cabecera.split(";")[0] || "application/octet-stream";
  if (!/;base64$/i.test(cabecera)) {
    return new Blob([decodeURIComponent(cuerpo)], { type: mime });
  }
  const binario = atob(cuerpo);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function lienzoDe(ancho: number, alto: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = ancho;
  c.height = alto;
  return c;
}

function contexto(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext("2d", { colorSpace: "srgb" });
  if (!ctx) throw new Error("El navegador no dio un lienzo para la imagen.");
  return ctx;
}

/** `createImageBitmap` con la rotación EXIF aplicada y el perfil de color
 *  convertido a sRGB. Si falla (Safari viejo con AVIF, un JPEG CMYK…), se
 *  intenta con `<img>`, que en algunos navegadores sí puede. */
async function decodificarNativo(blob: Blob): Promise<Fuente> {
  try {
    return await createImageBitmap(blob, {
      imageOrientation: "from-image",
      colorSpaceConversion: "default",
      premultiplyAlpha: "default",
    });
  } catch {
    return await cargarImg(URL.createObjectURL(blob), true);
  }
}

function cargarImg(src: string, revocar: boolean): Promise<HTMLImageElement> {
  return new Promise((bien, mal) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (revocar) URL.revokeObjectURL(src);
      bien(img);
    };
    img.onerror = () => {
      if (revocar) URL.revokeObjectURL(src);
      mal(new Error("No se pudo abrir la imagen."));
    };
    img.src = src;
  });
}

/** Decodifica un HEIC en su worker (`heic/decodificar-heic-worker.ts`). El
 *  worker se crea al primer HEIC y se reusa: arrancar libheif cuesta más que
 *  decodificar una foto. */
let workerHeic: Worker | null = null;
let siguienteId = 0;
async function decodificarHeic(blob: Blob): Promise<HTMLCanvasElement> {
  workerHeic ??= new Worker(new URL("./heic/decodificar-heic-worker.ts", import.meta.url), {
    type: "module",
    name: "decodificar-heic",
  });
  const w = workerHeic;
  const id = ++siguienteId;
  const datos = await blob.arrayBuffer();
  const r = await new Promise<RespuestaHeic>((bien, mal) => {
    const alRecibir = (e: MessageEvent<RespuestaHeic>) => {
      if (e.data.id !== id) return;
      w.removeEventListener("message", alRecibir);
      bien(e.data);
    };
    w.addEventListener("message", alRecibir);
    w.onerror = (e) => {
      w.removeEventListener("message", alRecibir);
      /* Un worker que no arrancó no sirve para el siguiente HEIC. */
      workerHeic = null;
      mal(new Error(e.message || "El decodificador de HEIC no arrancó."));
    };
    w.postMessage({ id, datos } satisfies PedidoHeic, [datos]);
  });
  if ("error" in r) throw new Error(r.error);
  const lienzo = lienzoDe(r.ancho, r.alto);
  const pixeles = new Uint8ClampedArray(r.ancho * r.alto * 4);
  pixeles.set(r.rgba);
  contexto(lienzo).putImageData(new ImageData(pixeles, r.ancho, r.alto), 0, 0);
  return lienzo;
}

async function decodificarTiff(blob: Blob): Promise<HTMLCanvasElement> {
  const modulo = await import("utif2");
  /* `utif2` es UMD: según el empaquetador llega como `default` o suelto. */
  const UTIF = (modulo as unknown as { default?: typeof modulo }).default ?? modulo;
  const buf = await blob.arrayBuffer();
  const ifds = UTIF.decode(buf);
  /* La primera página que de verdad trae imagen (la IFD 0 a veces es una
   * miniatura sin datos). */
  const etiqueta = (x: (typeof ifds)[number], k: string): number => {
    const v = x[k] as unknown;
    if (typeof v === "number") return v;
    return Array.isArray(v) || ArrayBuffer.isView(v) ? Number((v as ArrayLike<number>)[0] ?? 0) : 0;
  };
  const ifd = ifds.find((x) => etiqueta(x, "t256") > 0) ?? ifds[0];
  if (!ifd) throw new Error("TIFF sin páginas");
  /* Segundo candado: la página que se va a decodificar, medida por sus
   * etiquetas (la puerta ya midió la más grande del archivo por su cabecera). */
  const declarada = { ancho: etiqueta(ifd, "t256"), alto: etiqueta(ifd, "t257") };
  if (esDemasiadoGrande(declarada))
    throw new ImagenQueNoEntra(mensajeDeImagenEnorme(declarada), "tiff");
  UTIF.decodeImage(buf, ifd);
  const rgba = UTIF.toRGBA8(ifd);
  const w = Number(ifd.width);
  const h = Number(ifd.height);
  if (!w || !h || rgba.length < w * h * 4) throw new Error("TIFF sin píxeles");
  const plano = lienzoDe(w, h);
  const pixeles = new Uint8ClampedArray(w * h * 4);
  pixeles.set(rgba.subarray(0, w * h * 4));
  contexto(plano).putImageData(new ImageData(pixeles, w, h), 0, 0);
  /* La orientación de TIFF (etiqueta 274) es la misma tabla que la de EXIF. */
  const orientacion = etiqueta(ifd, "t274") || 1;
  return orientar(plano, orientacion);
}

/** Aplica una orientación EXIF/TIFF (1–8) a un lienzo. */
function orientar(c: HTMLCanvasElement, o: number): HTMLCanvasElement {
  if (!(o >= 2 && o <= 8)) return c;
  const gira = o >= 5;
  const out = lienzoDe(gira ? c.height : c.width, gira ? c.width : c.height);
  const ctx = contexto(out);
  const w = c.width;
  const h = c.height;
  const t: Record<number, [number, number, number, number, number, number]> = {
    2: [-1, 0, 0, 1, w, 0],
    3: [-1, 0, 0, -1, w, h],
    4: [1, 0, 0, -1, 0, h],
    5: [0, 1, 1, 0, 0, 0],
    6: [0, 1, -1, 0, h, 0],
    7: [0, -1, -1, 0, h, w],
    8: [0, -1, 1, 0, 0, w],
  };
  ctx.setTransform(...t[o]!);
  ctx.drawImage(c, 0, 0);
  return out;
}

async function dibujarPdf(blob: Blob): Promise<{ lienzo: HTMLCanvasElement; paginas: number }> {
  const [pdfjs, { default: urlDelWorker }] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = urlDelWorker;
  const tarea = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
  const doc = await tarea.promise;
  try {
    const pagina = await doc.getPage(1);
    const base = pagina.getViewport({ scale: 1 });
    const escala = Math.min(DPI_DEL_PDF / 72, LADO_MAXIMO / Math.max(base.width, base.height));
    const vista = pagina.getViewport({ scale: escala });
    const lienzo = lienzoDe(Math.round(vista.width), Math.round(vista.height));
    /* Fondo transparente: un logotipo exportado a PDF casi nunca trae una
     * página blanca «de verdad», y el recorte trabaja mejor sobre alfa. */
    await pagina.render({
      canvas: lienzo,
      canvasContext: contexto(lienzo),
      viewport: vista,
      background: "rgba(0,0,0,0)",
    }).promise;
    return { lienzo, paginas: doc.numPages };
  } finally {
    void tarea.destroy();
  }
}

/* ── SVG ─────────────────────────────────────────────────────────────────── */

/** Elementos que un SVG no necesita para dibujar un logotipo y que sirven
 *  para ejecutar o para traer cosas de fuera. */
const ELEMENTOS_FUERA = ["script", "foreignObject", "iframe", "object", "embed", "audio", "video"];

/** Tope de figuras de un SVG subido, contando lo que sus `<use>` copian. Un
 *  logotipo trazado con mucho detalle anda en miles; 200 000 ya no es un logo. */
export const MAX_FIGURAS_DEL_SVG = 200_000;

/** Quita del SVG todo lo que ejecuta o sale a la red: `<script>`, atributos
 *  `on*`, `href` que no sea interno (`#…`) o una imagen embebida, y `url()`
 *  externas en estilos. Devuelve el documento limpio. */
export function sanitizarSvg(texto: string): Document {
  const doc = new DOMParser().parseFromString(texto, "image/svg+xml");
  if (doc.getElementsByTagName("parsererror").length || doc.documentElement.nodeName !== "svg") {
    throw new Error("SVG mal formado");
  }
  for (const n of ELEMENTOS_FUERA) {
    for (const el of Array.from(doc.getElementsByTagName(n))) el.remove();
  }
  /* La bomba de `<use>` anidados: 2 KB que se expanden a miles de millones de
   * figuras y dejan la pestaña sin memoria al dibujarlos. Se cuenta la
   * expansión sin hacerla; si pasa del tope, el archivo no entra. */
  let expandido = MAX_FIGURAS_DEL_SVG + 1;
  try {
    expandido = expansionDeUse(doc.documentElement as unknown as ElementoSvg, MAX_FIGURAS_DEL_SVG);
  } catch {
    /* tan anidado que no se pudo ni contar: tampoco entra */
  }
  if (expandido > MAX_FIGURAS_DEL_SVG)
    throw new ImagenQueNoEntra(
      "El dibujo vectorial (SVG) es demasiado complejo para abrirlo aquí: repite sus figuras " +
        "demasiadas veces. Pide el logotipo como imagen (PNG o JPG) o un SVG más sencillo.",
      "svg",
    );
  const externo = (v: string) => !/^\s*(#|data:image\/(png|jpe?g|gif|webp);)/i.test(v);
  for (const el of Array.from(doc.getElementsByTagName("*"))) {
    for (const a of Array.from(el.attributes)) {
      const nombre = a.name.toLowerCase();
      if (nombre.startsWith("on")) el.removeAttribute(a.name);
      else if ((nombre === "href" || nombre === "xlink:href") && externo(a.value)) {
        el.removeAttributeNode(a);
      } else if (/url\(\s*['"]?(?!#)/i.test(a.value)) el.removeAttributeNode(a);
    }
    if (el.nodeName === "style" && el.textContent) {
      el.textContent = el.textContent
        .replace(/@import[^;]+;/gi, "")
        .replace(/url\(\s*['"]?(?!#|data:)[^)]*\)/gi, "none");
    }
  }
  return doc;
}

/** Tamaño propio de un SVG: `width`/`height` si son números, si no el
 *  `viewBox`, y si no nada. */
function medidaDelSvg(raiz: Element): { w: number; h: number } | null {
  const num = (v: string | null) => {
    const m = /^\s*([\d.]+)\s*(px|pt|mm|cm|in)?\s*$/i.exec(v ?? "");
    if (!m) return 0;
    const f = { px: 1, pt: 4 / 3, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 }[
      (m[2] ?? "px").toLowerCase() as "px"
    ];
    return parseFloat(m[1]!) * f;
  };
  const vb = (raiz.getAttribute("viewBox") ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const vbw = vb.length === 4 && vb[2]! > 0 ? vb[2]! : 0;
  const vbh = vb.length === 4 && vb[3]! > 0 ? vb[3]! : 0;
  let w = num(raiz.getAttribute("width"));
  let h = num(raiz.getAttribute("height"));
  if (!w && !h && vbw && vbh) return { w: vbw, h: vbh };
  if (w && !h) h = vbw && vbh ? (w * vbh) / vbw : w;
  if (h && !w) w = vbw && vbh ? (h * vbw) / vbh : h;
  return w && h ? { w, h } : null;
}

async function dibujarSvg(texto: string): Promise<HTMLCanvasElement> {
  const doc = sanitizarSvg(texto);
  const raiz = doc.documentElement;
  const propia = medidaDelSvg(raiz) ?? { w: LADO_DEL_SVG, h: LADO_DEL_SVG };
  const escala = LADO_DEL_SVG / Math.max(propia.w, propia.h);
  const ancho = Math.max(1, Math.round(propia.w * escala));
  const alto = Math.max(1, Math.round(propia.h * escala));
  /* Se le da el tamaño final AL SVG, no al lienzo: así el navegador lo dibuja
   * a esa resolución en vez de pintarlo chico y estirarlo. */
  if (!raiz.getAttribute("viewBox")) raiz.setAttribute("viewBox", `0 0 ${propia.w} ${propia.h}`);
  raiz.setAttribute("width", String(ancho));
  raiz.setAttribute("height", String(alto));
  raiz.setAttribute(
    "preserveAspectRatio",
    raiz.getAttribute("preserveAspectRatio") ?? "xMidYMid meet",
  );
  const limpio = new XMLSerializer().serializeToString(doc);
  const url = URL.createObjectURL(new Blob([limpio], { type: "image/svg+xml" }));
  const img = await cargarImg(url, true);
  const lienzo = lienzoDe(ancho, alto);
  contexto(lienzo).drawImage(img, 0, 0, ancho, alto);
  return lienzo;
}

/* ═══════════════════════════════════════════════════════════════════════════
 * PARA VIAJAR · lo que manda el celular
 * ═══════════════════════════════════════════════════════════════════════════ */

/** Codifica una imagen ya normalizada para que quepa en `tope` bytes.
 *
 *  PNG primero (conserva todo). Si no cabe: con transparencia se prueba WEBP
 *  —si el navegador lo sabe escribir, que Safari viejo no— y, si no, se
 *  reduce el PNG; sin transparencia, JPEG. Cada vuelta que no cabe baja el
 *  lado un 20 %. Nunca manda algo que el servidor vaya a rechazar. */
export async function codificarParaViajar(
  normalizada: Pick<ImagenNormalizada, "dataUrl" | "ancho" | "alto">,
  tope: number,
): Promise<{ dataUrl: string; mime: string; ancho: number; alto: number }> {
  const pesa = (d: string) => Math.floor(((d.length - d.indexOf(",") - 1) * 3) / 4);
  if (pesa(normalizada.dataUrl) <= tope) {
    return {
      dataUrl: normalizada.dataUrl,
      mime: normalizada.dataUrl.slice(5, normalizada.dataUrl.indexOf(";")) || "image/png",
      ancho: normalizada.ancho,
      alto: normalizada.alto,
    };
  }
  const img = await cargarImg(normalizada.dataUrl, false);
  const conAlfa = tieneTransparencia(img);
  let ancho = normalizada.ancho;
  let alto = normalizada.alto;
  for (let vuelta = 0; vuelta < 12; vuelta++) {
    const lienzo = lienzoDe(ancho, alto);
    const ctx = contexto(lienzo);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (!conAlfa) {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, ancho, alto);
    }
    ctx.drawImage(img, 0, 0, ancho, alto);
    const intentos: [string, number | undefined][] = conAlfa
      ? [
          ["image/webp", 0.92],
          ["image/png", undefined],
        ]
      : [
          ["image/jpeg", 0.9],
          ["image/jpeg", 0.8],
        ];
    for (const [mime, calidad] of intentos) {
      const d = lienzo.toDataURL(mime, calidad);
      /* Un navegador que no sabe escribir WEBP devuelve PNG sin avisar. */
      if (!d.startsWith(`data:${mime}`)) continue;
      if (pesa(d) <= tope) return { dataUrl: d, mime, ancho, alto };
    }
    ancho = Math.max(1, Math.round(ancho * 0.8));
    alto = Math.max(1, Math.round(alto * 0.8));
  }
  throw new ImagenQueNoEntra(
    "La imagen es demasiado pesada para mandarla desde el celular aun reducida. " +
      "Haz una captura de pantalla del logotipo y súbela.",
  );
}

/** El lado mayor de lo que viaja del celular a la tablet.
 *
 *  ES EL MISMO QUE LEE EL PIPELINE, NO UNO DE DISEÑO: el pre-análisis de la
 *  tablet lee la foto a 2 400 px (`LADO_MAXIMO_DE_ENTRADA`,
 *  `vector/pre-analisis-navegador.ts`) y el recorte que sale no pasa de 2 400
 *  (`LADO_MAXIMO_DE_SALIDA`, `vector/pre-analisis.ts`). Mandar 4 000 px era
 *  mandar 2.8× los píxeles para que la tablet los tirara: segundos de
 *  codificación en el celular, de subida por datos móviles, de almacén y de
 *  bajada. Se escribe aquí y no se importa para no meter el detector en el
 *  paquete de la página del celular; `reglas-relevo-compartido.ts` vigila que
 *  los tres números sigan siendo el mismo. */
export const LADO_DEL_RELEVO = 2400;

/** Formatos que ya llegan con pérdida (foto de cámara): re-codificarlos en
 *  JPEG no les quita nada que no hubieran perdido ya. Lo demás —capturas,
 *  PNG, SVG, PDF— va sin pérdida, porque un borde con eco de JPEG es un borde
 *  que el vector mide mal. */
const LLEGA_CON_PERDIDA: readonly FormatoDeEntrada[] = ["jpeg", "heic", "webp", "avif"];

/** Lo que manda el celular, en UNA pasada: decodifica, reduce a
 *  `LADO_DEL_RELEVO` y codifica directo en el formato de viaje.
 *
 *  Antes era `normalizarImagen` (PNG de 12 MP, el paso más caro que hay en un
 *  celular) seguido de `codificarParaViajar`, que volvía a decodificar ese PNG
 *  para convertirlo en JPEG de 4 000 px. Medido con una foto de 12 MP y CPU de
 *  celular emulada (×4): 5.7 s solo en preparar y 2.8 MB para subir. La
 *  tablet vuelve a pasar lo que llega por `normalizarImagen`, así que el
 *  pipeline recibe el mismo PNG de trabajo que antes. Si por algo no cabe, se
 *  cae a `codificarParaViajar`, que sigue bajando hasta que quepa. */
export async function prepararParaElRelevo(
  entrada: File | Blob,
  tope: number,
): Promise<{ dataUrl: string; mime: string; ancho: number; alto: number }> {
  const a = await abrirFuente(entrada);
  let dibujo: { lienzo: HTMLCanvasElement; ancho: number; alto: number };
  try {
    dibujo = dibujarA(a, LADO_DEL_RELEVO);
  } finally {
    a.soltar();
  }
  const { lienzo, ancho, alto } = dibujo;
  const pesa = (d: string) => Math.floor(((d.length - d.indexOf(",") - 1) * 3) / 4);
  let dataUrl: string;
  if (LLEGA_CON_PERDIDA.includes(a.formato) && !lienzoConTransparencia(lienzo)) {
    /* Foto opaca: JPEG directo, sobre blanco por si acaso. */
    const plano = lienzoDe(ancho, alto);
    const ctx = contexto(plano);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, ancho, alto);
    ctx.drawImage(lienzo, 0, 0);
    dataUrl = plano.toDataURL("image/jpeg", 0.92);
  } else {
    dataUrl = lienzo.toDataURL("image/png");
  }
  if (pesa(dataUrl) <= tope) {
    return { dataUrl, mime: dataUrl.slice(5, dataUrl.indexOf(";")), ancho, alto };
  }
  return codificarParaViajar({ dataUrl, ancho, alto }, tope);
}

/** `tieneTransparencia` sobre un lienzo ya dibujado. */
function lienzoConTransparencia(l: HTMLCanvasElement): boolean {
  const lado = 256;
  const e = Math.min(1, lado / Math.max(l.width, l.height));
  const w = Math.max(1, Math.round(l.width * e));
  const h = Math.max(1, Math.round(l.height * e));
  const c = lienzoDe(w, h);
  const ctx = contexto(c);
  ctx.drawImage(l, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i]! < 255) return true;
  return false;
}

/** `true` si algún píxel no es opaco. Se mira sobre una copia chica: basta
 *  para saber si hay fondo transparente, que es lo que importa. */
function tieneTransparencia(img: HTMLImageElement): boolean {
  const lado = 256;
  const e = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * e));
  const h = Math.max(1, Math.round(img.naturalHeight * e));
  const c = lienzoDe(w, h);
  const ctx = contexto(c);
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i]! < 255) return true;
  return false;
}
