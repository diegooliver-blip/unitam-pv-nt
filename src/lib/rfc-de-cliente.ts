/* El RFC del cliente · origen privado, hoy PENDIENTE declarado.
 *
 * POR QUÉ ESTE ARCHIVO NO TRAE NINGÚN RFC
 *
 * El RFC de persona física son 13 caracteres y lleva la fecha de nacimiento
 * embebida: los seis dígitos de en medio son el AAMMDD en que nació esa
 * persona, legible por cualquiera que sepa mirar. El repositorio tenía
 * miles, en `src/lib/clientes.ts` y en los dos `logos_norte.xlsx`. Salieron
 * todos. `evals/datos/reglas-sin-rfc-en-el-repo.ts` impide que vuelvan.
 *
 * Lo que se decidió: los NOMBRES se quedan —el autollenado por nombre tiene que
 * seguir funcionando— y el RFC se carga aparte, desde un origen privado que
 * este módulo sabe consultar y que hoy NO EXISTE.
 *
 * ESTADO: PENDIENTE. No hay origen configurado, así que todo devuelve `null`.
 * `null` significa "no lo sabemos", nunca "no tiene". La diferencia importa:
 * con `null` la pantalla deja el campo vacío y la persona lo captura, como con
 * un cliente nuevo; si esto devolviera "" o un RFC aproximado, el alta
 * guardaría un dato que nadie tecleó. `cliente-alta.ts` sigue validando lo que
 * se capture, así que no se pierde ninguna verificación.
 *
 * SE PERDIÓ ALGO MÁS, Y HAY QUE DECIRLO: en el ERP, 2 725 de los 4 329 clientes
 * tienen su RFC COMO clave de cliente. Al sacar el RFC se fueron también esas
 * claves, y en `clientes.ts` vienen vacías. Por eso este módulo resuelve las
 * dos cosas: `rfcDeCliente` y `claveDeCliente`. Son el mismo hueco.
 *
 * QUÉ HARÍA FALTA PARA ENCENDERLO
 *
 *   1. Un origen: tabla de Supabase `cliente_fiscal(clave, nombre, rfc)`, o una
 *      función de servidor que consulte al ERP. NO un JSON en el repo — eso es
 *      exactamente lo que se acaba de sacar.
 *   2. Que el RFC viaje solo del servidor al alta, por cliente consultado, y
 *      nunca como catálogo completo al navegador.
 *   3. Que el RFC no se indexe en la búsqueda de logotipos (regla dura del
 *      proyecto) ni en `buscarClientes`.
 *   4. En el arranque de la app, una sola llamada:
 *        conectarOrigenDeRfc({ nombre: "supabase:cliente_fiscal", ... })
 *   5. Bajar a REAL el renglón correspondiente en `procedencia.ts` y en
 *      `datos-reales/REGISTRO-DE-DATOS.md`. Las dos cuentas, o ninguna.
 */

/** Lo que tiene que saber hacer un origen privado para servir aquí.
 *
 * Las dos consultas son por cliente, nunca por lote: si alguien necesita
 * "todos los RFC", está construyendo justo el archivo que acabamos de sacar. */
export type OrigenDeRfc = {
  /** Para que la UI y el censo puedan decir de dónde salió. Ej. "supabase:cliente_fiscal". */
  readonly nombre: string;
  /** RFC del cliente con esa clave, o `null` si el origen no lo tiene. */
  rfcDeClave(clave: string): string | null;
  /** Clave del cliente con ese nombre, para los 2 725 cuya clave era su RFC. */
  claveDeNombre?(nombre: string): string | null;
};

let origen: OrigenDeRfc | null = null;

/** Enchufa el origen privado. `null` lo desconecta (útil en pruebas). */
export function conectarOrigenDeRfc(o: OrigenDeRfc | null): void {
  origen = o;
}

/** ¿Hay de dónde sacar el RFC ahora mismo? La UI pregunta esto para saber si
 * el campo vacío es "cargando" o "captúralo tú". */
export function hayOrigenDeRfc(): boolean {
  return origen !== null;
}

/** Nombre del origen conectado, o `null`. Para el censo de procedencia. */
export function origenDeRfcConectado(): string | null {
  return origen?.nombre ?? null;
}

/** RFC de un cliente por su clave.
 *
 * Devuelve `null` —"no lo sabemos"— cuando no hay origen, cuando la clave
 * viene vacía, o cuando el origen no conoce a ese cliente. Nunca inventa. */
export function rfcDeCliente(clave: string): string | null {
  const c = clave.trim();
  if (c === "" || origen === null) return null;
  return origen.rfcDeClave(c) ?? null;
}

/** Clave de un cliente por su nombre, para los que la tenían igual a su RFC. */
export function claveDeCliente(nombre: string): string | null {
  const n = nombre.trim();
  if (n === "" || origen === null || !origen.claveDeNombre) return null;
  return origen.claveDeNombre(n) ?? null;
}

/** Lo que la pantalla le dice a la persona cuando el RFC no llegó. Es el
 * placeholder honesto de esta pieza: el hueco se ve, no se disimula. */
export const MOTIVO_SIN_RFC =
  "El RFC no se guarda en esta plataforma. Captúralo como en un cliente nuevo.";

/** Cuántos clientes quedaron sin clave por haberla tenido igual a su RFC.
 * Lo escribe el generador en `clientes.ts`; aquí se repite para que quien lea
 * este módulo vea el tamaño del hueco sin abrir un archivo de 4 329 renglones. */
export const CLIENTES_SIN_CLAVE_POR_EL_RFC = 2725;
