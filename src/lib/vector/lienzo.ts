/* LA CAPA DE LIENZO · un solo lugar que sabe si hay DOM o no.
 *
 * El pipeline del logotipo corre en un Web Worker (`pipeline-worker.ts`) para
 * no congelar la pantalla, y en el hilo principal como respaldo. En el worker
 * no hay `document` ni `Image`: se usa `OffscreenCanvas` y `createImageBitmap`.
 * En el hilo principal se sigue usando el `<canvas>` de siempre, para que la
 * salida no cambie ni un byte. Quien escribe o lee píxeles pasa por aquí.
 *
 * DEPURAR: si una salida difiere entre worker y hilo principal, compara
 * `decodificarImagen` (lectura de la foto) y `lienzoADataUrlPng` (escritura). */

export type Lienzo2D = HTMLCanvasElement | OffscreenCanvas;
export type Contexto2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Hay DOM (hilo principal). En un worker es `false`. */
export const hayDom = (): boolean =>
  typeof document !== "undefined" && typeof document.createElement === "function";

/** Estamos dentro de un worker que puede dibujar sin DOM. */
export const hayLienzoSinDom = (): boolean =>
  !hayDom() &&
  typeof OffscreenCanvas !== "undefined" &&
  typeof createImageBitmap === "function";

export function crearLienzo(ancho: number, alto: number): Lienzo2D {
  if (hayDom()) {
    const c = document.createElement("canvas");
    c.width = ancho;
    c.height = alto;
    return c;
  }
  if (typeof OffscreenCanvas === "undefined")
    throw new Error("No hay lienzo: ni DOM ni OffscreenCanvas.");
  return new OffscreenCanvas(ancho, alto);
}

export function contexto2D(
  c: Lienzo2D,
  opciones?: CanvasRenderingContext2DSettings,
): Contexto2D | null {
  return c.getContext("2d", opciones) as Contexto2D | null;
}

/** El PNG del lienzo como data URL. En el DOM, `toDataURL` (lo de siempre);
 *  en el worker, `convertToBlob` + `FileReader`: el mismo codificador. */
export async function lienzoADataUrlPng(c: Lienzo2D): Promise<string> {
  if (typeof HTMLCanvasElement !== "undefined" && c instanceof HTMLCanvasElement)
    return c.toDataURL("image/png");
  const blob = await (c as OffscreenCanvas).convertToBlob({ type: "image/png" });
  return blobADataUrl(blob);
}

export function blobADataUrl(blob: Blob): Promise<string> {
  return new Promise((listo, falla) => {
    const r = new FileReader();
    r.onload = () => listo(String(r.result));
    r.onerror = () => falla(r.error ?? new Error("No se pudo leer el PNG."));
    r.readAsDataURL(blob);
  });
}

export type ImagenDecodificada = { fuente: CanvasImageSource; ancho: number; alto: number };

/** Lee una imagen (data URL o URL) a algo que `drawImage` acepte. */
export async function decodificarImagen(src: string): Promise<ImagenDecodificada> {
  if (hayDom()) {
    const { cargarImagen } = await import("@/lib/estudio-logo");
    const img = await cargarImagen(src);
    return { fuente: img, ancho: img.naturalWidth, alto: img.naturalHeight };
  }
  const r = await fetch(src);
  if (!r.ok) throw new Error("No se pudo cargar la imagen");
  const bmp = await createImageBitmap(await r.blob());
  return { fuente: bmp, ancho: bmp.width, alto: bmp.height };
}

/** Píxeles RGBA → PNG en data URL, con la capa que toque. */
export async function rgbaADataUrlPng(img: {
  data: ArrayLike<number>;
  width: number;
  height: number;
}): Promise<string> {
  const c = crearLienzo(img.width, img.height);
  const cx = contexto2D(c);
  if (!cx) throw new Error("El navegador no dio un lienzo 2D para escribir el PNG.");
  cx.putImageData(
    new ImageData(new Uint8ClampedArray(img.data as ArrayLike<number>), img.width, img.height),
    0,
    0,
  );
  return lienzoADataUrlPng(c);
}
