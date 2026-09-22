import { createServerFn } from "@tanstack/react-start";

import { sesionValida } from "./destino-de-subida";
import { FORMATOS_QUE_ENTRAN } from "./formato-para-el-erp";

/* Relevo del arte que el cliente sube desde su celular.
 *
 * La tablet abre una sesión, muestra el QR, y el celular publica la imagen
 * contra la misma sesión. La tablet pregunta por esa sesión hasta que aparece.
 *
 * Aislamiento por sesión: el id es aleatorio y de un solo uso, así que la
 * imagen no puede filtrarse a la tablet de otra sucursal. TTL de 10 minutos.
 * El límite de 4 MB se revalida en el servidor, no solo en el celular.
 * El MIME se valida contra lista blanca: aceptar cualquier `data:` permitiría
 * colar un SVG con script.
 */

const TTL_MS = 10 * 60 * 1000;
const MAX_BYTES = 4 * 1024 * 1024;
/* La lista vive en `formato-para-el-erp.ts`: es la misma pregunta que se hacen
 * el selector del celular y el de mostrador, y tres copias de la respuesta es
 * como se cuela un HEIC que despues nadie puede abrir. */
const MIME_PERMITIDOS = FORMATOS_QUE_ENTRAN;

type Guardado = { dataUrl: string; nombre: string; en: number };

/** Almacén de proceso. Es efímero a propósito: el arte se materializa en el
 * pedido cuando se confirma, y esta copia solo vive el tiempo de la subida. */
const almacen = new Map<string, Guardado>();

function limpiar() {
  const ahora = Date.now();
  for (const [k, v] of almacen) if (ahora - v.en > TTL_MS) almacen.delete(k);
}

function validar(dataUrl: string): string | null {
  const m = /^data:([a-z/+.-]+);base64,/i.exec(dataUrl);
  if (!m) return "Formato no reconocido.";
  if (!(MIME_PERMITIDOS as readonly string[]).includes(m[1]!.toLowerCase())) {
    return "Solo se aceptan imágenes PNG, JPG o WEBP.";
  }
  const base64 = dataUrl.slice(m[0].length);
  const bytes = Math.floor((base64.length * 3) / 4);
  if (bytes > MAX_BYTES) return "La imagen pesa más de 4 MB.";
  return null;
}

export const publicarLogo = createServerFn({ method: "POST" })
  .inputValidator((d: { sesion: string; dataUrl: string; nombre: string }) => d)
  .handler(({ data }) => {
    limpiar();
    if (!sesionValida(data.sesion)) return { ok: false, error: "Sesión inválida." };
    const error = validar(data.dataUrl);
    if (error) return { ok: false, error };
    almacen.set(data.sesion, {
      dataUrl: data.dataUrl,
      nombre: (data.nombre || "arte-del-cliente").slice(0, 80),
      en: Date.now(),
    });
    return { ok: true as const };
  });

export const consultarLogo = createServerFn({ method: "GET" })
  .inputValidator((d: { sesion: string }) => d)
  .handler(({ data }) => {
    limpiar();
    const g = almacen.get(data.sesion);
    if (!g) return { listo: false as const };
    return { listo: true as const, dataUrl: g.dataUrl, nombre: g.nombre };
  });

/* La forma del id de sesión, cómo se genera uno, y a dónde manda el código que
 * lo lleva, viven en `destino-de-subida.ts`: es aritmética sobre texto, y
 * separada de este archivo —que abre funciones de servidor— por fin se deja
 * probar. Se vuelven a exportar aquí para que nadie tenga que cambiar su
 * import. */
export {
  destinoDeSubida,
  nuevaSesion,
  PATRON_SESION,
  sesionValida,
  type Alcance,
  type DestinoDeSubida,
} from "./destino-de-subida";
