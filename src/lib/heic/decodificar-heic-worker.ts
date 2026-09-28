/* EL DECODIFICADOR DE HEIC, EN SU PROPIO WORKER.
 *
 * Por qué un worker propio y no `heic-to`: `heic-to` arma su worker desde un
 * `blob:` y la CSP de la plataforma (`cabeceras-seguridad.ts`, `script-src
 * 'self'`) no deja arrancar workers de `blob:`. Se probó y el navegador lo
 * bloquea. Abrir la CSP para un decodificador sería cambiar seguridad por
 * comodidad; este archivo lo empaqueta Vite como un asset de origen propio y
 * la CSP no se toca.
 *
 * `libheif-js` (LGPL-3.0, libheif compilado a WASM, mantenido: 1.23.x en
 * 2026). No hay decodificador HEIC permisivo: todos son libheif. Se usa sin
 * modificar y cargado aparte —solo cuando llega un HEIC—, que es el uso que
 * la LGPL admite. Se carga el `.mjs` con el WASM embebido: la compilación
 * síncrona del módulo, prohibida en el hilo principal para módulos grandes,
 * aquí es legal (y `'wasm-unsafe-eval'` ya está en la CSP por onnxruntime). */
import fabrica, { type LibHeif } from "libheif-js/libheif-wasm/libheif-bundle.mjs";

export type PedidoHeic = { id: number; datos: ArrayBuffer };
export type RespuestaHeic =
  | { id: number; ancho: number; alto: number; rgba: Uint8ClampedArray }
  | { id: number; error: string };

let libheif: LibHeif | null = null;

self.onmessage = (e: MessageEvent<PedidoHeic>) => {
  const { id, datos } = e.data;
  try {
    libheif ??= fabrica();
    const imagenes = new libheif.HeifDecoder().decode(new Uint8Array(datos));
    /* La primera es la imagen principal (las demás son miniaturas o ráfagas).
     * libheif aplica la rotación y el espejo (`irot`/`imir`) al decodificar. */
    const img = imagenes[0];
    if (!img) throw new Error("El HEIC no trae ninguna imagen.");
    const ancho = img.get_width();
    const alto = img.get_height();
    const rgba = new Uint8ClampedArray(ancho * alto * 4);
    img.display({ data: rgba, width: ancho, height: alto }, (r) => {
      for (const x of imagenes) x.free?.();
      if (!r) {
        self.postMessage({ id, error: "libheif no pudo convertir la imagen." } as RespuestaHeic);
        return;
      }
      (self as unknown as Worker).postMessage({ id, ancho, alto, rgba } as RespuestaHeic, [
        rgba.buffer,
      ]);
    });
  } catch (err) {
    self.postMessage({
      id,
      error: err instanceof Error ? err.message : String(err),
    } as RespuestaHeic);
  }
};
