/** Resolución del arte de un logotipo por convención de nombre, en un solo
 * lugar: URL base + clave del logotipo + ".png". Si algún día la cuenta activa
 * autenticación, se cambia esta función por una llamada al backend — nunca se
 * pone un SAS en el bundle. */
const BASE = "https://azureblobunitamadmin.blob.core.windows.net/unitamblobcontaineraz";

export const urlArteLogo = (clave: string) => `${BASE}/${clave.trim()}.png`;
