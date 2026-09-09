/** Resolución del arte de un logotipo por convención de nombre, en un solo
 * lugar. Vive aparte del índice de 5 085 filas para poder usarse sin cargarlo.
 * Si algún día la cuenta activa autenticación, se cambia esta función por una
 * llamada al backend — nunca se pone un SAS en el bundle. */
export const urlArteLogo = (clave: string) =>
  `https://unitamlogos.blob.core.windows.net/logos/${clave}.png`;
