/* EL RFC EN UNA LISTA NUNCA VA COMPLETO (seguridad, 2026-12-14).
 *
 * Una búsqueda de clientes devuelve hasta 50 renglones: con el RFC entero, tres
 * letras bastaban para llevarse el padrón fiscal. La lista enseña `XAX…000`
 * —lo justo para reconocerlo de vista— y el RFC completo sale sólo de la FICHA
 * del cliente elegido (`/erp/cliente/:clave`), que pide sesión.
 *
 * Módulo puro y compartido: lo usa la puerta de Vercel (`src/server/erp/
 * puente.ts`) y el navegador (`bridge-cliente.ts`). Es la MISMA regla que
 * `enmascararRfc` de `bridge/consultas-clientes.ts` (api v1); el espejo
 * `evals/datos/reglas-puerta-del-puente-con-sesion.ts` exige que las dos den lo
 * mismo, para que no se separen. */

const MARCA = "…";

/** `XAX…000`: nunca el RFC completo. Vacío = `null`. Aplicarla dos veces da lo
 *  mismo (un RFC ya enmascarado se queda igual). */
export function enmascararRfc(rfc: unknown): string | null {
  const r = (rfc == null ? "" : String(rfc)).trim().toUpperCase();
  if (!r) return null;
  if (r.length <= 6) return MARCA;
  return `${r.slice(0, 3)}${MARCA}${r.slice(-3)}`;
}

/** ¿Este texto es un RFC enmascarado (no sirve para facturar ni para el alta)? */
export const esRfcEnmascarado = (rfc: unknown): boolean =>
  typeof rfc === "string" && rfc.includes(MARCA);

/** El RFC de un renglón de LISTA tal como lo puede usar la pantalla: completo
 *  si vino completo (bridge de antes, directo), `null` si vino enmascarado —la
 *  pantalla lo toma entonces de la ficha—. Nunca deja pasar la máscara como si
 *  fuera un RFC. */
export const rfcUtilDeLaLista = (rfc: string | null | undefined): string | null =>
  rfc && !esRfcEnmascarado(rfc) ? rfc : null;

/** ¿Este camino del bridge devuelve una LISTA de clientes? (la búsqueda y su
 *  alias v1). La ficha `/erp/cliente/:clave` no: es de un solo cliente. */
export const esListaDeClientes = (camino: string): boolean =>
  /^\/erp\/(v1\/)?clientes\/?$/i.test(camino.split("?")[0] ?? "");

/** Nombres con que el ERP o el bridge llaman al RFC completo. */
const CAMPOS_DE_RFC = new Set(["rfc", "txrgnnum"]);
/** El RFC genérico del SAT no es dato de nadie (público en general y
 *  extranjero): va completo, como en el bridge (`listaConRfcEnmascarado`), y
 *  así la pantalla reconoce al cliente de mostrador desde la lista. */
export const RFC_GENERICOS: ReadonlySet<string> = new Set(["XAXX010101000", "XEXX010101000"]);
const enLista = (rfc: string | number): string | null => {
  const r = String(rfc).trim().toUpperCase();
  return RFC_GENERICOS.has(r) ? r : enmascararRfc(r);
};

/** El cuerpo de una lista de clientes con cada RFC enmascarado, a cualquier
 *  profundidad (la envoltura `{ datos: [...] }`, el arreglo suelto o lo que
 *  venga). `null` = el cuerpo no es un objeto ni un arreglo: quien llama NO lo
 *  deja pasar. */
export function enmascararRfcDeLaLista(cuerpo: unknown): unknown {
  const andar = (v: unknown, hondo: number): unknown => {
    if (hondo > 8 || !v || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map((x) => andar(x, hondo + 1));
    const salida: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>))
      salida[k] =
        CAMPOS_DE_RFC.has(k.toLowerCase()) && (typeof x === "string" || typeof x === "number")
          ? enLista(x)
          : andar(x, hondo + 1);
    return salida;
  };
  return cuerpo && typeof cuerpo === "object" ? andar(cuerpo, 0) : null;
}
