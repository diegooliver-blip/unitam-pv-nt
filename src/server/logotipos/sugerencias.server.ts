import { buscarLogos, LOGOS_NORTE, logosDeCliente, type FilaLogo } from "./indice.server";

/* Qué logotipos ofrecerle a la vendedora cuando pide un bordado hablando.
 *
 * SOLO SERVIDOR (lo usa RENO en `src/lib/reno/cerebro.ts` y las pruebas). La
 * pantalla no lo importa: pregunta a `src/server/logotipos/catalogo.ts`.
 *
 * El índice real trae 26 859 logotipos y solo 5 085 tienen el PNG publicado.
 * Elegir uno "por nombre" sin verlo sería adivinar: hay decenas de logotipos
 * con la misma descripción y distinta clave. Por eso RENO nunca resuelve el
 * logotipo por su cuenta — propone y la vendedora toca.
 *
 * El orden de los grupos es el orden real del mostrador:
 *  1. Los logotipos que ya existen A NOMBRE DE ESE CLIENTE: están digitalizados
 *     y no se cobran de nuevo.
 *  2. Lo que coincide con lo que dictó ("logos de IMSS").
 * Lo que ya NO se hace: rellenar con logotipos de otros clientes cuando no
 * hubo coincidencias. Eso solo ensuciaba la pantalla con arte que nadie pidió.
 * Si no hay nada, se dice, y quedan el buscador y el subir arte nuevo.
 *
 * ── POR QUÉ ESTO YA NO PREGUNTA SI EL CLIENTE VENÍA DE LA BASE ────────────
 *
 * Hasta aquí, los logotipos propios solo se buscaban cuando el cliente se
 * había elegido por el camino de "ya es cliente". El resultado era que el
 * MISMO cliente veía dos plataformas distintas según por dónde lo capturaron:
 * escribir "DIEGO CARTAGENA" en el alta de cliente nuevo escondía sus tres
 * logotipos ya digitalizados, y la vendedora acababa pidiéndole otra vez el
 * arte —y cobrando otra vez la digitalización— de un logotipo que la fábrica
 * ya tenía.
 *
 * La bandera nunca aportó nada al resultado: `logosDeCliente` empareja por
 * NOMBRE EXACTO contra el banco de logotipos (`f[2].toLowerCase() === t`), así
 * que lo que devuelve es igual de cierto venga el cliente de donde venga. Era
 * un candado sin cerradura.
 *
 * Lo que sí sigue dependiendo de estar registrado es el CRÉDITO —hace falta
 * una línea autorizada, `creditoImposible` en `pago.ts`— y eso no se toca: esa
 * sí es una regla del negocio, no una diferencia de pantalla.
 */

export type { FilaLogo };

export type Sugerencias = {
  suyos: FilaLogo[];
  coincidencias: FilaLogo[];
  /** Total del índice, para poder decir cuántos hay sin mentir. */
  total: number;
};

/** LOS LOGOTIPOS QUE YA EXISTEN A NOMBRE DE ESTE CLIENTE.
 *
 * Es la ÚNICA puerta por la que se pregunta eso en todo el sistema. Antes la
 * misma pregunta estaba escrita en cuatro lugares —el estudio de bordado, las
 * sugerencias de RENO, la herramienta que RENO llama y este módulo—, cada uno
 * con su propio candado, y bastó que uno se quedara atrás para que el cliente
 * viera una plataforma distinta según por dónde lo capturaron. Una puerta, una
 * respuesta. */
export function logotiposANombreDe(cliente: string, limite = 24): FilaLogo[] {
  return logosDeCliente(cliente, limite);
}

/* El piso vive en `logos-norte-url.ts`, un módulo sin el catálogo: quien
 * solo pregunta «¿ya hay nombre?» no debe arrastrar 1.4 MB de logotipos a la
 * primera carga (auditoría A12). */
export { NOMBRE_MINIMO_PARA_BUSCAR, hayNombreParaBuscar } from "@/lib/logos-norte-url";

export function sugerirLogos(cliente: string, consulta: string | null, limite = 8): Sugerencias {
  const vistos = new Set<string>();
  const nuevos = (filas: FilaLogo[]) =>
    filas.filter((f) => !vistos.has(f[0]) && (vistos.add(f[0]), true)).slice(0, limite);

  const suyos = nuevos(logotiposANombreDe(cliente, limite * 2));

  /* Coincidencias solo cuando se pidió un nombre concreto: se busca lo que
   * se dictó, nunca "algo parecido" por iniciativa propia. */
  const coincidencias =
    consulta && consulta.trim().length >= 2 ? nuevos(buscarLogos(consulta, limite * 2)) : [];

  return { suyos, coincidencias, total: LOGOS_NORTE.length };
}

export { buscarLogos };
