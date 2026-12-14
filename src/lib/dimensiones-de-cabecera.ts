/* ANCHO Y ALTO DE UNA IMAGEN LEÍDOS DE SU CABECERA, SIN DECODIFICARLA
 * (2026-12-14 · seguridad).
 *
 * Un PNG de 30 000 × 30 000 pesa unos cuantos KB (comprime muy bien un color
 * liso) y pasa el tope de 25 MB; al decodificarlo pide 3.6 GB y tumba la
 * pestaña de la tablet. El tope de píxeles tiene que aplicarse ANTES de
 * decodificar, y para eso basta leer los primeros bytes: todo formato dice su
 * tamaño en la cabecera.
 *
 * Lógica pura sobre bytes: la regla arma cada cabecera a mano.
 * DEPURAR: evals/datos/reglas-dimensiones-de-cabecera.ts. */

export type Dimensiones = { ancho: number; alto: number };

/** Tope de megapíxeles de lo que se acepta decodificar. 60 MP son 240 MB de
 *  píxeles RGBA: lo más que una tablet aguanta sin recargar la pestaña, y más
 *  que cualquier cámara de celular de hoy en su modo normal (12–50 MP). */
export const MAX_MEGAPIXELES = 60;
/** Ningún lado mayor que esto: los lienzos del navegador fallan arriba. */
export const MAX_LADO_DE_ENTRADA = 16_384;

const u16be = (b: Uint8Array, i: number) => (b[i]! << 8) | b[i + 1]!;
const u16le = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8);
const u24le = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16);
const u32be = (b: Uint8Array, i: number) =>
  ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0;
const u32le = (b: Uint8Array, i: number) =>
  (b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16) | (b[i + 3]! << 24)) >>> 0;
const ascii = (b: Uint8Array, i: number, n: number) =>
  i + n <= b.length ? String.fromCharCode(...b.subarray(i, i + n)) : "";

function png(b: Uint8Array): Dimensiones | null {
  /* Firma (8) + largo (4) + «IHDR» + ancho (4) + alto (4). */
  if (b.length < 24 || u32be(b, 0) !== 0x89504e47 || ascii(b, 12, 4) !== "IHDR") return null;
  return { ancho: u32be(b, 16), alto: u32be(b, 20) };
}

function gif(b: Uint8Array): Dimensiones | null {
  if (b.length < 10 || ascii(b, 0, 3) !== "GIF") return null;
  return { ancho: u16le(b, 6), alto: u16le(b, 8) };
}

function bmp(b: Uint8Array): Dimensiones | null {
  if (b.length < 26 || ascii(b, 0, 2) !== "BM") return null;
  const cabecera = u32le(b, 14);
  /* La cabecera vieja de OS/2 (12 bytes) lleva 16 bits por lado. */
  if (cabecera === 12) return { ancho: u16le(b, 18), alto: u16le(b, 20) };
  /* El alto puede ser negativo (la imagen va de arriba hacia abajo). */
  return { ancho: Math.abs(u32le(b, 18) | 0), alto: Math.abs(u32le(b, 22) | 0) };
}

function jpeg(b: Uint8Array): Dimensiones | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const marca = b[i + 1]!;
    /* Relleno y marcas sin cuerpo. */
    if (marca === 0xff) {
      i++;
      continue;
    }
    if (marca === 0x00 || marca === 0x01 || (marca >= 0xd0 && marca <= 0xd8)) {
      i += 2;
      continue;
    }
    /* SOF0–SOF15, menos DHT (C4), JPG (C8) y DAC (CC): ahí van alto y ancho. */
    if (marca >= 0xc0 && marca <= 0xcf && marca !== 0xc4 && marca !== 0xc8 && marca !== 0xcc)
      return { alto: u16be(b, i + 5), ancho: u16be(b, i + 7) };
    /* Empieza el barrido sin haber dicho su tamaño: no se sabe. */
    if (marca === 0xda || marca === 0xd9) return null;
    const largo = u16be(b, i + 2);
    if (largo < 2) return null;
    i += 2 + largo;
  }
  return null;
}

function webp(b: Uint8Array): Dimensiones | null {
  if (b.length < 30 || ascii(b, 0, 4) !== "RIFF" || ascii(b, 8, 4) !== "WEBP") return null;
  const trozo = ascii(b, 12, 4);
  if (trozo === "VP8X") return { ancho: u24le(b, 24) + 1, alto: u24le(b, 27) + 1 };
  if (trozo === "VP8L") {
    if (b[20] !== 0x2f) return null;
    const n = u32le(b, 21);
    return { ancho: (n & 0x3fff) + 1, alto: ((n >>> 14) & 0x3fff) + 1 };
  }
  if (trozo === "VP8 ") {
    /* Cuadro clave: 3 bytes de etiqueta, la marca 9D 01 2A y 14 bits por lado. */
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return { ancho: u16le(b, 26) & 0x3fff, alto: u16le(b, 28) & 0x3fff };
  }
  return null;
}

/** TIFF: recorre los directorios (IFD) y se queda con la página MÁS GRANDE
 *  (etiquetas 256 = ancho, 257 = alto), que es la que podría decodificarse. */
function tiff(b: Uint8Array): Dimensiones | null {
  if (b.length < 8) return null;
  const orden = ascii(b, 0, 2);
  if (orden !== "II" && orden !== "MM") return null;
  const chico = orden === "II";
  const r16 = chico ? u16le : u16be;
  const r32 = chico ? u32le : u32be;
  if (r16(b, 2) !== 42) return null;
  let mayor: Dimensiones | null = null;
  let ifd = r32(b, 4);
  /* A lo más 64 páginas: un TIFF con un ciclo de directorios no nos atrapa. */
  for (let pagina = 0; pagina < 64 && ifd >= 8 && ifd + 2 <= b.length; pagina++) {
    const entradas = r16(b, ifd);
    let ancho = 0;
    let alto = 0;
    for (let k = 0; k < entradas; k++) {
      const e = ifd + 2 + k * 12;
      if (e + 12 > b.length) break;
      const etiqueta = r16(b, e);
      if (etiqueta !== 256 && etiqueta !== 257) continue;
      const tipo = r16(b, e + 2);
      /* 3 = SHORT (16 bits), 4 = LONG (32 bits); el valor cabe en la entrada. */
      const valor = tipo === 3 ? r16(b, e + 8) : tipo === 4 ? r32(b, e + 8) : 0;
      if (etiqueta === 256) ancho = valor;
      else alto = valor;
    }
    if (ancho > 0 && alto > 0 && (!mayor || ancho * alto > mayor.ancho * mayor.alto))
      mayor = { ancho, alto };
    const sigue = ifd + 2 + entradas * 12;
    if (sigue + 4 > b.length) break;
    ifd = r32(b, sigue);
  }
  return mayor;
}

/** HEIC/AVIF: la caja `ispe` (tamaño de la imagen) más grande que se
 *  encuentre. Va dentro de `meta`, al principio del archivo. */
function isobmff(b: Uint8Array): Dimensiones | null {
  if (ascii(b, 4, 4) !== "ftyp") return null;
  let mayor: Dimensiones | null = null;
  for (let i = 4; i + 16 <= b.length; i++) {
    /* «ispe» */
    if (b[i] !== 0x69 || b[i + 1] !== 0x73 || b[i + 2] !== 0x70 || b[i + 3] !== 0x65) continue;
    const ancho = u32be(b, i + 8);
    const alto = u32be(b, i + 12);
    if (ancho > 0 && alto > 0 && (!mayor || ancho * alto > mayor.ancho * mayor.alto))
      mayor = { ancho, alto };
  }
  return mayor;
}

/** El tamaño que la cabecera declara, o `null` si estos bytes no lo dicen
 *  (formato que no es imagen de mapa de bits, o cabecera incompleta). No se
 *  fía de la extensión: prueba por la firma de cada formato. */
export function dimensionesPorCabecera(bytes: Uint8Array): Dimensiones | null {
  try {
    const d =
      png(bytes) ??
      jpeg(bytes) ??
      gif(bytes) ??
      webp(bytes) ??
      bmp(bytes) ??
      tiff(bytes) ??
      isobmff(bytes);
    return d && Number.isFinite(d.ancho) && Number.isFinite(d.alto) ? d : null;
  } catch {
    return null;
  }
}

/** ¿Pasa del tope? Por megapíxeles o por un lado desmesurado. */
export function esDemasiadoGrande(d: Dimensiones): boolean {
  return (
    d.ancho > MAX_LADO_DE_ENTRADA ||
    d.alto > MAX_LADO_DE_ENTRADA ||
    d.ancho * d.alto > MAX_MEGAPIXELES * 1_000_000
  );
}

/** El mensaje para mostrador. */
export function mensajeDeImagenEnorme(d: Dimensiones): string {
  const mp = Math.round((d.ancho * d.alto) / 1_000_000);
  return (
    `La imagen es demasiado grande: mide ${d.ancho.toLocaleString("es-MX")} × ` +
    `${d.alto.toLocaleString("es-MX")} px (${mp.toLocaleString("es-MX")} megapíxeles) y el tope es ` +
    `${MAX_MEGAPIXELES} megapíxeles. Pide una versión más chica o mándala como foto del celular.`
  );
}
