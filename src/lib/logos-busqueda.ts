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
 * Lo que ya NO se hace: rellenar con logotipos de otros clientes cuando no
 * hubo coincidencias. Eso solo ensuciaba la pantalla con arte que nadie pidió.
 * Si no hay nada, se dice, y quedan el buscador y el subir arte nuevo.
 */

export type { FilaLogo };

export type Sugerencias = {
  suyos: FilaLogo[];
  coincidencias: FilaLogo[];
  /** Total del índice, para poder decir cuántos hay sin mentir. */
  total: number;
};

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

  /* Coincidencias solo cuando se pidió un nombre concreto: se busca lo que
   * se dictó, nunca "algo parecido" por iniciativa propia. */
  const coincidencias =
    consulta && consulta.trim().length >= 2 ? nuevos(buscarLogos(consulta, limite * 2)) : [];

  return { suyos, coincidencias, total: LOGOS_NORTE.length };
}

export { buscarLogos };
