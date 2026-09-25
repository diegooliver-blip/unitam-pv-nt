/* El zip de la carpeta, sin dependencias.
 *
 * `EntregaDelPaquete` contempla entregar por zip, y un zip es lo único que
 * viaja bien por correo y que el sistema operativo de cualquier máquina abre
 * con doble clic. El formato cabe aquí: encabezado por archivo, directorio al
 * final, y el mismo `deflate` del estándar web que ya usa el PNG.
 *
 * SIN FECHA DE HOY DENTRO. Las entradas llevan una marca de tiempo fija, no la
 * hora de generación: el mismo paquete armado dos veces produce el mismo zip,
 * byte por byte. Eso es lo que permite comparar dos entregas y saber si de
 * verdad cambió algo, que es la misma razón por la que el nombre de la carpeta
 * tampoco lleva la hora. */

import type { PaqueteListo } from "@/lib/paquete-arte/armar";
import { crc32 } from "@/lib/paquete-arte/png";

/** 1980-01-01 00:00 en formato MS-DOS: la fecha nula del formato zip. */
const FECHA_FIJA = { hora: 0, fecha: 0x0021 };

const ascii = (s: string): Uint8Array => {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) b[i] = s.charCodeAt(i) & 0xff;
  return b;
};

const deflateCrudo = async (bytes: Uint8Array): Promise<Uint8Array> => {
  const entrada = new Blob([
    new Uint8Array(bytes),
  ]).stream() as unknown as ReadableStream<Uint8Array>;
  const salida = entrada.pipeThrough(new CompressionStream("deflate-raw") as never);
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
};

/** El zip de un paquete ya preparado. Dentro va la carpeta con su nombre, para
 *  que al descomprimir no se desparramen ocho archivos sueltos. */
export async function zipDelPaquete(listo: {
  paquete: Pick<PaqueteListo["paquete"], "carpeta">;
  contenidos: PaqueteListo["contenidos"];
}): Promise<Uint8Array> {
  const partes: Uint8Array[] = [];
  const directorio: Uint8Array[] = [];
  let posicion = 0;
  let total = 0;

  const empujar = (destino: Uint8Array[], b: Uint8Array) => {
    destino.push(b);
    total += b.length;
  };

  for (const archivo of listo.contenidos) {
    const nombre = ascii(`${listo.paquete.carpeta}/${archivo.nombre}`);
    const comprimido = await deflateCrudo(archivo.bytes);
    const suma = crc32(archivo.bytes);

    const local = new Uint8Array(30 + nombre.length);
    const v = new DataView(local.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, 0, true);
    v.setUint16(8, 8, true);
    v.setUint16(10, FECHA_FIJA.hora, true);
    v.setUint16(12, FECHA_FIJA.fecha, true);
    v.setUint32(14, suma, true);
    v.setUint32(18, comprimido.length, true);
    v.setUint32(22, archivo.bytes.length, true);
    v.setUint16(26, nombre.length, true);
    local.set(nombre, 30);

    const inicio = posicion;
    empujar(partes, local);
    empujar(partes, comprimido);
    posicion += local.length + comprimido.length;

    const central = new Uint8Array(46 + nombre.length);
    const c = new DataView(central.buffer);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(10, 8, true);
    c.setUint16(12, FECHA_FIJA.hora, true);
    c.setUint16(14, FECHA_FIJA.fecha, true);
    c.setUint32(16, suma, true);
    c.setUint32(20, comprimido.length, true);
    c.setUint32(24, archivo.bytes.length, true);
    c.setUint16(28, nombre.length, true);
    c.setUint32(42, inicio, true);
    central.set(nombre, 46);
    empujar(directorio, central);
  }

  const inicioDirectorio = posicion;
  let largoDirectorio = 0;
  for (const d of directorio) largoDirectorio += d.length;

  const fin = new Uint8Array(22);
  const f = new DataView(fin.buffer);
  f.setUint32(0, 0x06054b50, true);
  f.setUint16(8, listo.contenidos.length, true);
  f.setUint16(10, listo.contenidos.length, true);
  f.setUint32(12, largoDirectorio, true);
  f.setUint32(16, inicioDirectorio, true);
  empujar(directorio, fin);

  const salida = new Uint8Array(total);
  let o = 0;
  for (const b of [...partes, ...directorio]) {
    salida.set(b, o);
    o += b.length;
  }
  return salida;
}
