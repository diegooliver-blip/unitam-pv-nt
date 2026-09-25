/** Resolución del arte de un logotipo por convención de nombre, en un solo
 * lugar: URL base + clave del logotipo + ".png". Si algún día la cuenta activa
 * autenticación, se cambia esta función por una llamada al backend — nunca se
 * pone un SAS en el bundle. */
const BASE = "https://azureblobunitamadmin.blob.core.windows.net/unitamblobcontaineraz";

export const urlArteLogo = (clave: string) => `${BASE}/${clave.trim()}.png`;

/** Cómo se NOMBRA un logotipo en pantalla, en el papel y en boca de RENO.
 *
 * Existe por un defecto que se vio en el desglose del pedido: cuando el arte lo
 * sube el cliente, `logoNombre` no trae un nombre —trae la imagen entera, como
 * data URL—. Ese campo se estaba imprimiendo tal cual, así que cada logotipo
 * agregado vomitaba miles de caracteres de base64 en el renglón, rompía el
 * formato y se repetía en cada sitio donde apareciera el logotipo.
 *
 * La imagen se dibuja; el nombre se lee. Son dos cosas y se habían mezclado en
 * un solo campo. Esta función es la única puerta por la que un logotipo sale
 * como TEXTO, y no deja pasar una imagen disfrazada de nombre.
 */
export const esArteIncrustado = (valor: string | null | undefined): boolean =>
  typeof valor === "string" && valor.trim().startsWith("data:");

/** Nombre legible del logotipo. Nunca devuelve una data URL.
 *
 * Prefiere el nombre que escribió quien atiende; si no hay, la clave del
 * catálogo; y si el arte llegó del cliente y todavía no tiene clave, lo dice con
 * esas palabras en vez de dejar el renglón vacío. */
export function nombreDeLogo(
  logo: string | null | undefined,
  logoNombre: string | null | undefined,
  siNoHay = "Arte del cliente",
): string {
  const nombre = (logoNombre ?? "").trim();
  if (nombre !== "" && !esArteIncrustado(nombre)) return nombre;
  const clave = (logo ?? "").trim();
  /* `ARTE-CLIENTE` es un centinela interno, no una clave del catálogo: marca
   * que el arte lo trajo el cliente y todavía no tiene folio. Enseñarlo tal
   * cual —en el desglose, en el papel, en boca de RENO— es enseñar el nombre de
   * una variable. */
  if (clave === CLAVE_ARTE_DEL_CLIENTE) return "Arte del cliente";
  if (clave !== "" && !esArteIncrustado(clave)) return clave;
  return siNoHay;
}

/** El centinela con el que se guarda el arte que trae el cliente. */
export const CLAVE_ARTE_DEL_CLIENTE = "ARTE-CLIENTE";

/** Con un nombre más corto que esto no hay a quién buscarle logotipos; es el
 *  mismo piso que aplica `logosDeCliente`. No es una regla de negocio: es no
 *  preguntar por un nombre a medio escribir. */
export const NOMBRE_MINIMO_PARA_BUSCAR = 3;

export const hayNombreParaBuscar = (cliente: string): boolean =>
  cliente.trim().length >= NOMBRE_MINIMO_PARA_BUSCAR;
