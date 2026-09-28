import { aArchivoDelErp, MIME_DEL_ERP } from "@/lib/formato-para-el-erp";
import type { ImagenDelAlta } from "@/lib/alta-nt/contrato";

/* LA PARTE 3 DEL ALTA · el arte trabajado, como JPG de 350 px.
 *
 * No convierte por su cuenta: llama a `aArchivoDelErp` (`formato-para-el-erp.ts`,
 * «QUÉ SALE»), que aplana sobre blanco, reduce a 350 px de lado mayor sin
 * ampliar nunca y codifica con `CALIDAD_JPEG`. Aquí solo se anota el tamaño
 * del arte de origen —para que `validarAlta` pueda comprobar que el lado es el
 * que tenía que ser— y se quita el prefijo `data:`.
 *
 * Necesita DOM: corre en el navegador, y lo usan igual /logotipo y el cierre. */

function medir(src: string): Promise<{ anchoPx: number; altoPx: number }> {
  return new Promise((bien, mal) => {
    const img = new Image();
    img.onload = () => bien({ anchoPx: img.naturalWidth, altoPx: img.naturalHeight });
    img.onerror = () => mal(new Error("No se pudo abrir el arte trabajado."));
    img.src = src;
  });
}

/** Del PNG trabajado (recortado al contorno, sin fondo) al JPG del NT. */
export async function imagenParaElNT(pngTrabajado: string): Promise<ImagenDelAlta> {
  const origen = await medir(pngTrabajado);
  const archivo = await aArchivoDelErp(pngTrabajado);
  return {
    mime: MIME_DEL_ERP,
    base64: archivo.jpg.slice(archivo.jpg.indexOf(",") + 1),
    anchoPx: archivo.ancho,
    altoPx: archivo.alto,
    origen,
  };
}
