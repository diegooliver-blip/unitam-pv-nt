/* La clave del cliente · reglas leídas de UscClientesEdit del ERP (2026-09-11).
 *
 * Todo cliente del ERP tiene una CLAVE, y es su identidad: por ahí se le cuelgan
 * los logotipos, los pedidos y el historial. La plataforma no la generaba — daba
 * de alta clientes sin clave, que en el ERP no existen.
 *
 * Las reglas del ERP, literales:
 *   · Solo letras, números, guion medio y guion bajo. Máximo 15.
 *   · No se puede repetir: antes de insertar se consulta, y si existe se rechaza
 *     con "Ya existe un cliente con clave X".
 *
 * UN DETALLE QUE SOLO SE VE MIRANDO LOS DATOS REALES: de los 4 329 clientes que
 * ya existen, varios tienen ESPACIOS en la clave ("AARON MARIN", "1-QQ 2"). O
 * sea que la regla de formato es para las claves NUEVAS; las viejas entraron
 * antes de que existiera. Por eso la validación de formato se aplica a lo que
 * se captura, y la de duplicados se hace contra todo lo que hay, tal como está.
 */

/** Formato que el ERP acepta al capturar una clave nueva. */
export const claveValida = (c: string): boolean => /^[A-Za-z0-9_-]{1,15}$/.test(c.trim());

export const MAX_CLAVE = 15;

/** Largos máximos del alta, del ERP. */
export const MAX_NOMBRE = 200;

/** Normaliza para comparar: el ERP compara sin distinguir mayúsculas. */
const norm = (c: string) => c.trim().toUpperCase();

/** ¿Ya existe un cliente con esa clave?
 *
 * Se consulta contra el índice real de 4 329 clientes. La lista se pasa como
 * parámetro para que este módulo no cargue 231 KB de clientes cuando solo se
 * quiere validar el formato: quien valide duplicados ya tiene el índice a mano. */
export function claveExiste(clave: string, claves: readonly string[]): boolean {
  if (!clave.trim()) return false;
  const c = norm(clave);
  return claves.some((x) => norm(x) === c);
}

/** Propone una clave a partir del nombre, como la escribiría alguien en
 * mostrador: iniciales de las palabras largas, o el nombre compactado.
 *
 * No inventa identidad: es una sugerencia editable. Si choca con una existente,
 * agrega un número hasta que no choque — igual que se hace a mano hoy, mirando
 * las claves reales que terminan en "-1", "-N", "-NO". */
export function sugerirClave(nombre: string, claves: readonly string[]): string {
  const limpio = nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!limpio) return "";

  const palabras = limpio.split(" ").filter((p) => p.length > 2);
  // Con varias palabras, la clave se arma pegando los primeros trozos de cada
  // una; con una sola, se usa esa. Es como se ven las claves reales.
  const base =
    palabras.length >= 2
      ? palabras
          .slice(0, 3)
          .map((p) => p.slice(0, 5))
          .join("")
          .slice(0, MAX_CLAVE)
      : limpio.replace(/ /g, "").slice(0, MAX_CLAVE);

  if (!base) return "";
  if (!claveExiste(base, claves)) return base;

  for (let i = 2; i < 100; i += 1) {
    const suf = String(i);
    const cand = `${base.slice(0, MAX_CLAVE - suf.length - 1)}-${suf}`;
    if (!claveExiste(cand, claves)) return cand;
  }
  return base;
}

export type EstadoClave = "vacia" | "formato" | "repetida" | "ok";

export function revisarClave(clave: string, claves: readonly string[]): EstadoClave {
  if (!clave.trim()) return "vacia";
  if (!claveValida(clave)) return "formato";
  if (claveExiste(clave, claves)) return "repetida";
  return "ok";
}

export function motivoClave(estado: EstadoClave, clave: string): string {
  if (estado === "formato")
    return "La clave solo admite letras, números, guion y guion bajo, máximo 15.";
  if (estado === "repetida") return `Ya existe un cliente con la clave ${clave.toUpperCase()}.`;
  return "";
}

/* ── LA CLAVE DEL CLIENTE NUEVO LA RESUELVE EL ERP (comentario 14, 2026-12-21) ──
 * La tablet ya no decide la clave contra el índice estático (1 604 de 4 329
 * claves): propone una BASE desde el nombre y el bridge, que sí ve el ERP,
 * le busca sufijo libre al dar de alta (`bridge/alta-cliente.ts`). Antes una
 * clave «libre» en la tablet chocaba en el ERP DESPUÉS de cobrar y firmar. */

/** La base de la clave para un nombre; nunca vacía con un nombre capturado. */
export function claveBaseDelNombre(nombre: string): string {
  if (!nombre.trim()) return "";
  return sugerirClave(nombre, []) || "CLIENTE";
}

/** LA CLAVE CON QUE VIAJA UN ENCABEZADO · una sola verdad (comentario 12,
 *  2026-12-28). Registrado: la suya. Nuevo: la que trae o, si viene vacía, la
 *  BASE que sale del nombre (el sufijo libre lo pone el bridge contra el ERP).
 *  Antes el candado del cierre la sacaba del nombre y la solicitud y el JSON
 *  copiaban `clienteClave` tal cual: si «¿A nombre de quién?» no llegaba a
 *  escribirla (se salta cuando los datos ya están completos: borrador retomado,
 *  nombre capturado al inicio), el cierre dejaba levantar y cobrar, y el envío
 *  salía con `cve_cte` vacío y el alta sin clave — el pedido nunca llegaba. */
export function claveDelEncabezado(e: {
  cliente?: string | null;
  clienteClave?: string | null;
  registrado: boolean;
}): string {
  const propia = (e.clienteClave ?? "").trim();
  if (e.registrado || propia) return propia;
  return claveBaseDelNombre(e.cliente ?? "");
}

/** La primera clave libre a partir de la base: la base, o base-2, base-3…
 *  recortando la base para no pasar de 15. null = base inválida o sin hueco. */
export async function resolverClaveLibre(
  base: string,
  existe: (clave: string) => Promise<boolean>,
): Promise<string | null> {
  const b = norm(base);
  if (!claveValida(b)) return null;
  if (!(await existe(b))) return b;
  for (let i = 2; i < 1000; i += 1) {
    const suf = String(i);
    const cand = `${b.slice(0, MAX_CLAVE - suf.length - 1)}-${suf}`;
    if (!(await existe(cand))) return cand;
  }
  return null;
}
