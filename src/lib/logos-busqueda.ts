import {
  buscarLogos, LOGOS_NORTE, logosDeCliente, type FilaLogo,
} from "@/lib/logos-norte";

/* Qué logotipos ofrecerle a la vendedora cuando pide un bordado hablando.
 *
 * El índice real trae 26 859 logotipos y solo 5 085 tienen el PNG publicado.
 * Elegir uno "por nombre" sin verlo sería adivinar: hay decenas de logotipos
 * con la misma descripción y distinta clave. Por eso RENO nunca resuelve el
 * logotipo por su cuenta — propone y la vendedora toca.
 *
 * El orden de los grupos es el orden real del mostrador:
 *  1. Los del cliente, si ya está registrado: ya están digitalizados y no se
 *     cobran de nuevo.
 *  2. Lo que coincide con lo que dictó ("logos de IMSS").
 *  3. Del catálogo, con arte publicado, para no dejar la pantalla vacía.
 * Cada grupo se etiqueta por lo que es; nunca se presentan como "del cliente"
 * logotipos que no lo son.
 */

export type { FilaLogo };

export type Sugerencias = {
  suyos: FilaLogo[];
  coincidencias: FilaLogo[];
  catalogo: FilaLogo[];
  /** Total del índice, para poder decir cuántos hay sin mentir. */
  total: number;
};

const CON_ARTE: FilaLogo[] = LOGOS_NORTE.filter((f) => f[3] === 1).slice(0, 12);

export function sugerirLogos(
  cliente: string,
  consulta: string | null,
  registrado: boolean,
  limite = 8,
): Sugerencias {
  const vistos = new Set<string>();
  const nuevos = (filas: FilaLogo[]) =>
    filas.filter((f) => !vistos.has(f[0]) && (vistos.add(f[0]), true)).slice(0, limite);

  const suyos = registrado ? nuevos(logosDeCliente(cliente, limite * 2)) : [];

  const coincidencias = consulta && consulta.trim().length >= 2 ? nuevos(buscarLogos(consulta, limite * 2)) : [];

  // Solo se rellena con catálogo si los dos caminos reales quedaron vacíos.
  const catalogo = suyos.length + coincidencias.length === 0 ? nuevos(CON_ARTE) : [];

  return { suyos, coincidencias, catalogo, total: LOGOS_NORTE.length };
}

export { buscarLogos };
