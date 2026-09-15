import { paletaColorThief } from "@/lib/colorthief";
import {
  agruparTonos,
  mapaDesdeSugerencias,
  sugerirHilos,
  type MapaDeHilos,
} from "@/lib/hilos-mapa";
import { CATALOGO_SUGERENCIA, SE_PUEDE_EMPAREJAR } from "@/lib/catalogo-hilos";

/* Leer los colores del arte, en un solo lugar.
 *
 * ANTES ESTO ERA UN BOTÓN. La colaboradora subía el logotipo, entraba al panel
 * de hilos y tenía que tocar "leer los colores" para que el sistema hiciera lo
 * único que sabe hacer solo. Nadie le iba a decir que no lo leyera: el paso
 * existía nada más porque el código estaba de ese lado.
 *
 * Ahora corre en cuanto entra el arte, y lo que queda para la persona es lo
 * único que de verdad es suyo: confirmar que esos son los hilos, o corregirlos.
 */
export async function leerColoresDelArte(src: string): Promise<MapaDeHilos | null> {
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
  } catch {
    /* Un arte que el navegador no puede decodificar no es un error del flujo:
     * es un archivo que no sirve, y quien llama lo dice en pantalla. */
    return null;
  }
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  if (c.width === 0 || c.height === 0) return null;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0);
  const datos = ctx.getImageData(0, 0, c.width, c.height);
  const paleta = paletaColorThief(datos.data, c.width, c.height);
  const tonos = agruparTonos(paleta);
  const sugerencias = sugerirHilos(tonos, CATALOGO_SUGERENCIA);
  return mapaDesdeSugerencias(sugerencias, !SE_PUEDE_EMPAREJAR);
}
