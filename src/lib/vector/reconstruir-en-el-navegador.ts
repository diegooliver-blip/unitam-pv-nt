/* La reconstrucción, con lo que pone el navegador: canvas, hash y la función
 * de servidor. La lógica vive en `reconstruir-logotipo.ts` (pura); aquí sólo
 * se enchufan las piezas. La usan el paso 3 del pedido y /logotipo, y la foto
 * que llega por QR pasa por aquí porque aterriza en la tablet. */

import { MAX_DATA_URL_DEL_RELEVO } from "@/lib/relay-logo";
import type { ImagenRgba } from "@/lib/vector/ajuste-al-contorno";
import {
  reconstruirSiHaceFalta,
  type DesenlaceDeReconstruccion,
  type OriginalDelPipeline,
} from "@/lib/vector/reconstruir-logotipo";

/** Lado máximo de lo que se manda: el modelo devuelve 1K; más píxeles sólo
 *  engordan la petición. */
const LADO_A_ENVIAR = 1536;

function cargar(src: string): Promise<HTMLImageElement> {
  return new Promise((listo, falla) => {
    const i = new Image();
    i.onload = () => listo(i);
    i.onerror = () => falla(new Error("no se pudo abrir la imagen"));
    i.src = src;
  });
}

async function decodificar(src: string): Promise<ImagenRgba> {
  const i = await cargar(src);
  const c = document.createElement("canvas");
  c.width = i.naturalWidth;
  c.height = i.naturalHeight;
  const cx = c.getContext("2d", { willReadFrequently: true });
  if (!cx) throw new Error("sin lienzo 2D");
  cx.drawImage(i, 0, 0);
  const d = cx.getImageData(0, 0, c.width, c.height);
  return { data: d.data, width: d.width, height: d.height };
}

/** La foto tal cual si ya es un PNG que cabe; si no, reducida a JPEG. */
async function aEnviar(foto: string): Promise<string> {
  const i = await cargar(foto);
  const lado = Math.max(i.naturalWidth, i.naturalHeight);
  if (
    foto.startsWith("data:image/png;base64,") &&
    foto.length <= MAX_DATA_URL_DEL_RELEVO &&
    lado <= LADO_A_ENVIAR
  )
    return foto;
  const escala = Math.min(1, LADO_A_ENVIAR / lado);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(i.naturalWidth * escala));
  c.height = Math.max(1, Math.round(i.naturalHeight * escala));
  const cx = c.getContext("2d");
  if (!cx) throw new Error("sin lienzo 2D");
  cx.fillStyle = "#ffffff";
  cx.fillRect(0, 0, c.width, c.height);
  cx.drawImage(i, 0, 0, c.width, c.height);
  for (const q of [0.9, 0.8, 0.65]) {
    const d = c.toDataURL("image/jpeg", q);
    if (d.length <= MAX_DATA_URL_DEL_RELEVO) return d;
  }
  throw new Error("la foto no cabe en el tope del servidor");
}

function bytesDe(dataUrl: string): Uint8Array {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const bytes = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
  return bytes;
}

function blobDe(dataUrl: string): Blob {
  const mime = dataUrl.slice(5, dataUrl.indexOf(";")) || "image/png";
  return new Blob([bytesDe(dataUrl).slice()], { type: mime });
}

async function sha256(dataUrl: string): Promise<string> {
  /* Por http://<ip> (IIS sin HTTPS) no hay `crypto.subtle`: se usa una huella
   * FNV-1a de 64 hex. Sólo es una llave de caché, no evidencia (2026-11-25). */
  if (typeof crypto === "undefined" || !crypto.subtle) {
    const b = bytesDe(dataUrl);
    let out = "";
    for (let s = 0; s < 8; s++) {
      let h = (0x811c9dc5 ^ (s * 0x9e3779b1)) >>> 0;
      for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i]!, 0x01000193) >>> 0;
      out += h.toString(16).padStart(8, "0");
    }
    return out;
  }
  const h = await crypto.subtle.digest("SHA-256", bytesDe(dataUrl).slice());
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export async function reconstruirEnElNavegador<T>(
  original: OriginalDelPipeline,
  foto: string,
  preparar: (src: string) => Promise<{ aceptado: boolean; valor: T }>,
): Promise<DesenlaceDeReconstruccion<T>> {
  if (original.estado !== "volver-a-tomar") return { tipo: "no-aplica" };
  const [{ reconstruirLogotipo }, { normalizarImagen }] = await Promise.all([
    import("@/server/logotipos/reconstruir"),
    import("@/lib/entrada-de-imagen"),
  ]);
  return reconstruirSiHaceFalta(original, foto, {
    pedir: (e) => reconstruirLogotipo({ data: e }),
    aEnviar,
    /* Como Blob y no como data URL: `normalizarImagen(string)` la abre con
     * `fetch(dataUrl)`, y la CSP (`connect-src`) no deja hacer fetch a `data:`
     * — el navegador contesta «Failed to fetch» y la reconstrucción se caía
     * callada a «Necesitamos otra foto». */
    normalizar: async (d) => (await normalizarImagen(blobDe(d), "reconstruido.png")).dataUrl,
    decodificar,
    preparar,
    sha256,
  });
}
