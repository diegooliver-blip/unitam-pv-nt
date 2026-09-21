/* LA FICHA DEL ARCHIVO · qué es, exactamente, lo que acaba de subir el cliente.
 *
 * POR QUÉ EXISTE. La pantalla de recepción enseñaba el arte y los hilos, y
 * nada más. Quien atiende no tenía forma de contestar la pregunta que sigue
 * —«¿esto sirve para bordar?»— sin oprimir AJUSTAR y ver qué salía. Cuando
 * salía mal, no había dónde mirar por qué.
 *
 * Aquí se lee el archivo tal como llegó y se dice lo que se puede afirmar de
 * él SIN tocarlo: cuánto mide en pixeles, de qué tipo es, cuánto pesa, si trae
 * canal alfa y si el fondo ya viene transparente o hay que quitarlo.
 *
 * LO QUE NO SE DICE AQUÍ, Y ES A PROPÓSITO: centímetros. Un archivo de mapa de
 * bits no tiene centímetros —los mismos 1400 px son 4 cm o 40 según a qué se
 * escalen—, y el tamaño en cm del bordado lo decide la posición, el aro y la
 * talla, no el archivo. Decir «mide 37 cm» porque el PNG trae 1400 px a 96 ppp
 * sería inventar un dato. Lo que sí se puede afirmar del archivo es su
 * PROPORCIÓN, que es justo lo que sobrevive al ajuste.
 *
 * TODO LO DE AQUÍ SE MIDE, no se deduce del nombre del archivo.
 */

export type FichaDelArchivo = {
  /** Pixeles reales del archivo, sin reescalar. */
  ancho: number;
  alto: number;
  /** ancho / alto, ya calculada: es lo único del archivo que sobrevive al ajuste. */
  proporcion: number;
  /** "PNG", "JPG", "WEBP"… derivado del tipo MIME real del data URL. */
  formato: string;
  /** Bytes del archivo tal como llegó. */
  bytes: number;
  /** Trae canal alfa Y lo usa: hay al menos un pixel por debajo de opaco. */
  conAlfa: boolean;
  /** Las cuatro esquinas son transparentes: el fondo ya viene quitado. */
  fondoTransparente: boolean;
  /** Lado mayor en pixeles. Es lo que decide si hay resolución suficiente. */
  lado: number;
};

/** Por debajo de esto el arte llega tan chico que el contorno se traza sobre
 * escalones de pixel y el bordado sale con el borde dentado. No es un límite
 * del ERP: es el punto donde nuestro propio trazado deja de ser fiable, y por
 * eso se avisa en vez de rechazar. */
export const LADO_COMODO = 600;

const NOMBRE_DEL_TIPO: Record<string, string> = {
  "image/png": "PNG",
  "image/jpeg": "JPG",
  "image/jpg": "JPG",
  "image/webp": "WEBP",
  "image/gif": "GIF",
  "image/svg+xml": "SVG",
  "image/avif": "AVIF",
  "image/bmp": "BMP",
};

/** El tipo y el peso salen del propio data URL, sin volver a leer el archivo. */
function delDataUrl(src: string): { formato: string; bytes: number } {
  const m = /^data:([^;,]+)?(;base64)?,/.exec(src);
  const mime = m?.[1] ?? "";
  const formato = NOMBRE_DEL_TIPO[mime] ?? (mime.split("/")[1]?.toUpperCase() || "—");

  const coma = src.indexOf(",");
  const carga = coma >= 0 ? src.slice(coma + 1) : "";
  if (m?.[2]) {
    /* base64: cada 4 caracteres son 3 bytes, menos el relleno. */
    const relleno = carga.endsWith("==") ? 2 : carga.endsWith("=") ? 1 : 0;
    return { formato, bytes: Math.max(0, Math.floor((carga.length * 3) / 4) - relleno) };
  }
  return { formato, bytes: decodeURIComponent(carga).length };
}

/** Peso legible. Abajo de 1 MB en KB enteros, arriba con un decimal. */
export function pesoLegible(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

/** La proporción dicha como la dice mostrador: "4:3", "1:1", "16:9". Se busca
 * la fracción simple más cercana con denominador pequeño; si ninguna se acerca
 * lo suficiente, se devuelve el número y ya —una proporción inventada es peor
 * que un decimal honesto. */
export function proporcionLegible(proporcion: number): string {
  if (!Number.isFinite(proporcion) || proporcion <= 0) return "—";
  let mejor = { a: 1, b: 1, error: Infinity };
  for (let b = 1; b <= 16; b++) {
    const a = Math.round(proporcion * b);
    if (a < 1) continue;
    const error = Math.abs(a / b - proporcion);
    if (error < mejor.error) mejor = { a, b, error };
  }
  return mejor.error / proporcion < 0.02 ? `${mejor.a}:${mejor.b}` : proporcion.toFixed(2);
}

/** Lee el archivo tal como llegó. `null` si el navegador no lo puede abrir
 * —un archivo que no se puede abrir tampoco se puede ajustar, y eso es lo que
 * hay que decir, no un cero. */
export async function leerFichaDelArchivo(src: string): Promise<FichaDelArchivo | null> {
  const img = await new Promise<HTMLImageElement | null>((listo) => {
    const i = new Image();
    i.onload = () => listo(i);
    i.onerror = () => listo(null);
    i.src = src;
  });
  if (!img || img.naturalWidth === 0) return null;

  const ancho = img.naturalWidth;
  const alto = img.naturalHeight;
  const { formato, bytes } = delDataUrl(src);

  /* EL ALFA SE MIDE, no se supone por la extensión. Un PNG puede venir sin una
   * sola transparencia —es lo normal cuando el cliente exporta desde Word— y
   * decir "trae fondo transparente" porque el archivo es PNG mandaría a quien
   * atiende a no revisar justo el caso que hay que revisar.
   *
   * Se muestrea sobre un lienzo chico: para saber SI hay transparencia no hace
   * falta recorrer catorce megapixeles. */
  let conAlfa = false;
  let fondoTransparente = false;
  try {
    const lado = 64;
    const escala = Math.min(lado / ancho, lado / alto, 1);
    const w = Math.max(1, Math.round(ancho * escala));
    const h = Math.max(1, Math.round(alto * escala));
    const lienzo = document.createElement("canvas");
    lienzo.width = w;
    lienzo.height = h;
    const cx = lienzo.getContext("2d", { willReadFrequently: true });
    if (cx) {
      cx.drawImage(img, 0, 0, w, h);
      const d = cx.getImageData(0, 0, w, h).data;
      for (let i = 3; i < d.length; i += 4) {
        if (d[i]! < 250) {
          conAlfa = true;
          break;
        }
      }
      const esquinas = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + (w - 1)) * 4];
      fondoTransparente = esquinas.every((i) => d[i + 3]! < 16);
    }
  } catch {
    /* Un lienzo contaminado no es un archivo malo: se deja el alfa sin
     * afirmar en vez de afirmar que no lo trae. */
  }

  return {
    ancho,
    alto,
    proporcion: ancho / alto,
    formato,
    bytes,
    conAlfa,
    fondoTransparente,
    lado: Math.max(ancho, alto),
  };
}
