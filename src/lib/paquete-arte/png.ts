/* PNG a mano, sin binarios de sistema.
 *
 * POR QUÉ ESTÁ ESCRITO AQUÍ Y NO DELEGADO. En esta máquina no hay Inkscape, ni
 * Ghostscript, ni ImageMagick, ni pdftoppm. Lo que sí hay en los dos lados —el
 * navegador de la tablet y el Node de las pruebas— es `CompressionStream`, que
 * es exactamente el deflate que el formato PNG pide. Con eso alcanza para
 * escribir y leer PNG sin una sola dependencia y sin pedirle canvas a nadie:
 * el paquete de Diseño se arma igual en la sucursal que en una prueba.
 *
 * LO QUE ESTE MÓDULO NO HACE. No lee todos los PNG del mundo. Lee los que
 * produce este proyecto —8 bits, sin entrelazar, color verdadero con o sin
 * alfa, o gris— y ante cualquier otro **lanza un error que dice qué encontró**.
 * Un decodificador que devuelve píxeles equivocados en silencio es peor que uno
 * que no decodifica. */

export type ImagenRgba = { data: Uint8ClampedArray; width: number; height: number };

/* ── CRC32, el de la especificación ──────────────────────────────────────── */

const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = (TABLA_CRC[(c ^ (bytes[i] ?? 0)) & 0xff] ?? 0) ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/* ── Compresión, la del estándar web ─────────────────────────────────────── */

async function porStream(bytes: Uint8Array, stream: ReadableWritablePair): Promise<Uint8Array> {
  const entrada = new Blob([new Uint8Array(bytes)]).stream() as unknown as ReadableStream<
    Uint8Array<ArrayBuffer>
  >;
  const salida = entrada.pipeThrough(stream as never);
  const trozos: Uint8Array[] = [];
  let total = 0;
  const lector = (salida as ReadableStream<Uint8Array>).getReader();
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    trozos.push(value);
    total += value.length;
  }
  const junto = new Uint8Array(total);
  let o = 0;
  for (const t of trozos) {
    junto.set(t, o);
    o += t.length;
  }
  return junto;
}

/** Deflate con envoltura zlib, que es la que piden PNG y el filtro `FlateDecode`
 *  de PDF. Se usa para los dos. */
export const desinflar = (bytes: Uint8Array): Promise<Uint8Array> =>
  porStream(bytes, new CompressionStream("deflate"));

export const inflar = (bytes: Uint8Array): Promise<Uint8Array> =>
  porStream(bytes, new DecompressionStream("deflate"));

/* ── Escribir ────────────────────────────────────────────────────────────── */

const FIRMA = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function trozo(tipo: string, datos: Uint8Array): Uint8Array {
  const cuerpo = new Uint8Array(4 + datos.length);
  for (let i = 0; i < 4; i += 1) cuerpo[i] = tipo.charCodeAt(i);
  cuerpo.set(datos, 4);
  const salida = new Uint8Array(12 + datos.length);
  const v = new DataView(salida.buffer);
  v.setUint32(0, datos.length);
  salida.set(cuerpo, 4);
  v.setUint32(8 + datos.length, crc32(cuerpo));
  return salida;
}

/** Lo que el PNG declara de sí mismo, además de los píxeles. */
export type MetadatosPng = {
  /** Píxeles por milímetro reales. Se escribe como `pHYs` (píxeles por metro):
   *  con él, Illustrator, Wilcom y cualquier visor serio abren el PNG a su
   *  tamaño físico en vez de a 72 ppp. */
  pxPorMm?: number;
  /** Pares clave/texto en `tEXt`. Sólo ASCII imprimible: es lo que admite el
   *  trozo sin compresión. */
  textos?: Readonly<Record<string, string>>;
};

const ascii = (s: string): number[] =>
  [...s.normalize("NFD").replace(/\p{Diacritic}/gu, "")].map((c) => {
    const n = c.charCodeAt(0);
    return n >= 32 && n < 127 ? n : 63;
  });

function trozosDeMetadatos(m: MetadatosPng): Uint8Array[] {
  const trozos: Uint8Array[] = [];
  if (m.pxPorMm && m.pxPorMm > 0) {
    const phys = new Uint8Array(9);
    const v = new DataView(phys.buffer);
    const porMetro = Math.round(m.pxPorMm * 1000);
    v.setUint32(0, porMetro);
    v.setUint32(4, porMetro);
    phys[8] = 1; // la unidad es el metro
    trozos.push(trozo("pHYs", phys));
  }
  for (const [clave, valor] of Object.entries(m.textos ?? {})) {
    trozos.push(trozo("tEXt", new Uint8Array([...ascii(clave).slice(0, 79), 0, ...ascii(valor)])));
  }
  return trozos;
}

const cabecera = (w: number, h: number): Uint8Array => {
  const ihdr = new Uint8Array(13);
  const vi = new DataView(ihdr.buffer);
  vi.setUint32(0, w);
  vi.setUint32(4, h);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return trozo("IHDR", ihdr);
};

const juntar = (partes: readonly Uint8Array[]): Uint8Array => {
  const total = partes.reduce((s, p) => s + p.length, 0);
  const salida = new Uint8Array(total);
  let o = 0;
  for (const p of partes) {
    salida.set(p, o);
    o += p.length;
  }
  return salida;
};

/** Filtra renglones RGBA con «Up». `previo` es el renglón anterior al primero
 *  (o `null` si el primero es el renglón 0 de la imagen). */
function filtrarRenglones(
  data: Uint8ClampedArray | Uint8Array,
  w: number,
  filas: number,
  previo: Uint8ClampedArray | Uint8Array | null,
): Uint8Array {
  const porRenglon = w * 4;
  const crudo = new Uint8Array((porRenglon + 1) * filas);
  for (let y = 0; y < filas; y += 1) {
    const destino = y * (porRenglon + 1);
    const base = y * porRenglon;
    const arriba = y === 0 ? previo : null;
    const conArriba = y > 0 || arriba !== null;
    crudo[destino] = conArriba ? 2 : 0;
    for (let x = 0; x < porRenglon; x += 1) {
      const actual = data[base + x] ?? 0;
      const sobre = !conArriba
        ? 0
        : y === 0
          ? (arriba?.[x] ?? 0)
          : (data[base - porRenglon + x] ?? 0);
      crudo[destino + 1 + x] = (actual - sobre) & 0xff;
    }
  }
  return crudo;
}

/** RGBA a PNG. Cada renglón sale con el filtro «Up», que sobre colores planos
 *  —que es lo único que este proyecto dibuja— deja casi puros ceros y hace que
 *  el deflate haga su trabajo. */
export async function codificarPng(img: ImagenRgba, meta: MetadatosPng = {}): Promise<Uint8Array> {
  const { width: w, height: h, data } = img;
  const idat = await desinflar(filtrarRenglones(data, w, h, null));
  return juntar([
    new Uint8Array(FIRMA),
    cabecera(w, h),
    ...trozosDeMetadatos(meta),
    trozo("IDAT", idat),
    trozo("IEND", new Uint8Array(0)),
  ]);
}

/** Renglones por franja al codificar por franjas. */
export const RENGLONES_POR_FRANJA = 64;

/** Un PNG grande sin tenerlo entero en memoria.
 *
 *  `pintar(y0, filas, destino)` llena la franja `[y0, y0 + filas)` en
 *  `destino` (RGBA, ya en ceros = transparente). Cada franja se filtra y entra
 *  al deflate en cuanto se pinta; lo único que crece es el PNG comprimido, que
 *  en colores planos es una fracción mínima de los píxeles. */
export async function codificarPngPorFranjas(
  w: number,
  h: number,
  pintar: (y0: number, filas: number, destino: Uint8ClampedArray) => void,
  meta: MetadatosPng = {},
  renglonesPorFranja = RENGLONES_POR_FRANJA,
): Promise<Uint8Array> {
  const flujo = new CompressionStream("deflate");
  const escritor = flujo.writable.getWriter();
  const lector = (flujo.readable as ReadableStream<Uint8Array>).getReader();
  const trozos: Uint8Array[] = [];
  /* Se lee a la par que se escribe: si nadie lee, el flujo se llena y la
   * escritura se queda esperando para siempre. */
  const leyendo = (async () => {
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      trozos.push(value);
    }
  })();

  const franja = new Uint8ClampedArray(w * 4 * renglonesPorFranja);
  let ultimo: Uint8ClampedArray | null = null;
  for (let y0 = 0; y0 < h; y0 += renglonesPorFranja) {
    const filas = Math.min(renglonesPorFranja, h - y0);
    const vista = franja.subarray(0, w * 4 * filas);
    vista.fill(0);
    pintar(y0, filas, vista);
    await escritor.ready;
    await escritor.write(filtrarRenglones(vista, w, filas, ultimo) as Uint8Array<ArrayBuffer>);
    ultimo = vista.slice((filas - 1) * w * 4);
  }
  await escritor.close();
  await leyendo;

  return juntar([
    new Uint8Array(FIRMA),
    cabecera(w, h),
    ...trozosDeMetadatos(meta),
    trozo("IDAT", juntar(trozos)),
    trozo("IEND", new Uint8Array(0)),
  ]);
}

/** Lo que el PNG dice de sí mismo: tamaño, `pHYs` y `tEXt`. Sin decodificar. */
export function metadatosDePng(bytes: Uint8Array): {
  ancho: number;
  alto: number;
  tipoColor: number;
  pxPorMm: number | null;
  textos: Record<string, string>;
} {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 8;
  let ancho = 0;
  let alto = 0;
  let tipoColor = -1;
  let pxPorMm: number | null = null;
  const textos: Record<string, string> = {};
  while (p + 8 <= bytes.length) {
    const largo = v.getUint32(p);
    const tipo = String.fromCharCode(...bytes.subarray(p + 4, p + 8));
    const i = p + 8;
    if (tipo === "IHDR") {
      ancho = v.getUint32(i);
      alto = v.getUint32(i + 4);
      tipoColor = bytes[i + 9] ?? -1;
    } else if (tipo === "pHYs" && bytes[i + 8] === 1) {
      pxPorMm = v.getUint32(i) / 1000;
    } else if (tipo === "tEXt") {
      const cuerpo = bytes.subarray(i, i + largo);
      const cero = cuerpo.indexOf(0);
      textos[String.fromCharCode(...cuerpo.subarray(0, cero))] = String.fromCharCode(
        ...cuerpo.subarray(cero + 1),
      );
    } else if (tipo === "IEND") break;
    p = i + largo + 4;
  }
  return { ancho, alto, tipoColor, pxPorMm, textos };
}

/* ── Leer ────────────────────────────────────────────────────────────────── */

const paeth = (a: number, b: number, c: number): number => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

export const PNG_NO_SOPORTADO =
  "Este PNG usa una variante que el lector de este proyecto no cubre; se declara en vez de devolver píxeles equivocados";

/** PNG a RGBA. Cubre 8 bits sin entrelazar en gris, gris+alfa, RGB y RGBA, que
 *  es todo lo que este proyecto escribe. Lo demás lanza y lo dice. */
export async function decodificarPng(bytes: Uint8Array): Promise<ImagenRgba> {
  for (let i = 0; i < 8; i += 1) {
    if (bytes[i] !== FIRMA[i]) throw new Error("El archivo no es un PNG: la firma no coincide.");
  }
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 8;
  let w = 0;
  let h = 0;
  let profundidad = 0;
  let tipoColor = -1;
  let entrelazado = 0;
  const idat: Uint8Array[] = [];

  while (p + 8 <= bytes.length) {
    const largo = v.getUint32(p);
    const tipo = String.fromCharCode(
      bytes[p + 4] ?? 0,
      bytes[p + 5] ?? 0,
      bytes[p + 6] ?? 0,
      bytes[p + 7] ?? 0,
    );
    const inicio = p + 8;
    if (tipo === "IHDR") {
      w = v.getUint32(inicio);
      h = v.getUint32(inicio + 4);
      profundidad = bytes[inicio + 8] ?? 0;
      tipoColor = bytes[inicio + 9] ?? 0;
      entrelazado = bytes[inicio + 12] ?? 0;
    } else if (tipo === "IDAT") {
      idat.push(bytes.subarray(inicio, inicio + largo));
    } else if (tipo === "IEND") break;
    p = inicio + largo + 4;
  }

  if (profundidad !== 8 || entrelazado !== 0 || ![0, 2, 4, 6].includes(tipoColor)) {
    throw new Error(
      `${PNG_NO_SOPORTADO}: ${profundidad} bits, tipo de color ${tipoColor}, entrelazado ${entrelazado}.`,
    );
  }

  let total = 0;
  for (const t of idat) total += t.length;
  const comprimido = new Uint8Array(total);
  let o = 0;
  for (const t of idat) {
    comprimido.set(t, o);
    o += t.length;
  }
  const crudo = await inflar(comprimido);

  const canales = tipoColor === 0 ? 1 : tipoColor === 2 ? 3 : tipoColor === 4 ? 2 : 4;
  const porRenglon = w * canales;
  const salida = new Uint8ClampedArray(w * h * 4);
  const previo = new Uint8Array(porRenglon);
  const actual = new Uint8Array(porRenglon);

  for (let y = 0; y < h; y += 1) {
    const base = y * (porRenglon + 1);
    const filtro = crudo[base] ?? 0;
    for (let x = 0; x < porRenglon; x += 1) {
      const bruto = crudo[base + 1 + x] ?? 0;
      const a = x >= canales ? (actual[x - canales] ?? 0) : 0;
      const b = previo[x] ?? 0;
      const c = x >= canales ? (previo[x - canales] ?? 0) : 0;
      const recuperado =
        filtro === 0
          ? bruto
          : filtro === 1
            ? bruto + a
            : filtro === 2
              ? bruto + b
              : filtro === 3
                ? bruto + ((a + b) >> 1)
                : bruto + paeth(a, b, c);
      actual[x] = recuperado & 0xff;
    }
    for (let x = 0; x < w; x += 1) {
      const i = x * canales;
      const d = (y * w + x) * 4;
      const g = actual[i] ?? 0;
      if (canales === 1 || canales === 2) {
        salida[d] = g;
        salida[d + 1] = g;
        salida[d + 2] = g;
        salida[d + 3] = canales === 2 ? (actual[i + 1] ?? 255) : 255;
      } else {
        salida[d] = g;
        salida[d + 1] = actual[i + 1] ?? 0;
        salida[d + 2] = actual[i + 2] ?? 0;
        salida[d + 3] = canales === 4 ? (actual[i + 3] ?? 255) : 255;
      }
    }
    previo.set(actual);
  }

  return { data: salida, width: w, height: h };
}

/* ── Base64 y data URL, sin `Buffer` ni `btoa` ───────────────────────────── */

const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function aBase64(bytes: Uint8Array): string {
  let salida = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1] ?? 0;
    const c = bytes[i + 2] ?? 0;
    const n = (a << 16) | (b << 8) | c;
    salida += ALFABETO[(n >> 18) & 63];
    salida += ALFABETO[(n >> 12) & 63];
    salida += i + 1 < bytes.length ? ALFABETO[(n >> 6) & 63] : "=";
    salida += i + 2 < bytes.length ? ALFABETO[n & 63] : "=";
  }
  return salida;
}

export function deBase64(texto: string): Uint8Array {
  const limpio = texto.replace(/[^A-Za-z0-9+/]/g, "");
  const salida = new Uint8Array(Math.floor((limpio.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < limpio.length; i += 4) {
    const n =
      (ALFABETO.indexOf(limpio[i] ?? "A") << 18) |
      (ALFABETO.indexOf(limpio[i + 1] ?? "A") << 12) |
      (ALFABETO.indexOf(limpio[i + 2] ?? "A") << 6) |
      ALFABETO.indexOf(limpio[i + 3] ?? "A");
    if (o < salida.length) salida[o++] = (n >> 16) & 0xff;
    if (o < salida.length) salida[o++] = (n >> 8) & 0xff;
    if (o < salida.length) salida[o++] = n & 0xff;
  }
  return salida;
}

export const comoDataUrl = (bytes: Uint8Array, mime: string): string =>
  `data:${mime};base64,${aBase64(bytes)}`;

/** Los bytes de un `data:` URL. `null` cuando no lo es: quien reciba una ruta
 *  de disco en vez de un data URL tiene que enterarse, no recibir ceros. */
export function bytesDeDataUrl(url: string): Uint8Array | null {
  const coma = url.indexOf(",");
  if (!url.startsWith("data:") || coma < 0) return null;
  if (!url.slice(0, coma).includes(";base64")) return null;
  return deBase64(url.slice(coma + 1));
}
