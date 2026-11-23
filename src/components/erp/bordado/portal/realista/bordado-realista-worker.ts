/* EL WORKER DE LA VISTA BORDADA · `bordado-realista.ts` fuera del hilo de la
 * pantalla. Recibe el arte decodificado (un ImageBitmap, transferido), lo
 * escala como el canvas de la pantalla (misma forma, IoU = 1), lee sus
 * píxeles, calcula y devuelve las dos capas ya en PNG: en el hilo de la
 * pantalla no queda nada que leer, recorrer ni comprimir.
 *
 * PROTOCOLO: ver `MensajeAlBordado` / `MensajeDelBordado`. */

import { bordadoRealista, type ColorRgb, type Tecnica } from "./bordado-realista";

export type MensajeAlBordado = {
  id: number;
  imagen: ImageBitmap;
  /** Tamaño al que se calcula. */
  ancho: number;
  alto: number;
  tecnica: Tecnica;
  paleta?: ColorRgb[] | undefined;
  mmPorPx?: number | undefined;
  /** Grosor del hilo en la vista, en mm (el texto lo pide más fino). */
  pasoHiloMm?: number | undefined;
  luzGrados: number;
};

export type MensajeDelBordado =
  | {
      id: number;
      ok: true;
      hilo: Blob;
      entorno: Blob;
      anchoEntorno: number;
      altoEntorno: number;
      margen: number;
      ms: number;
    }
  | { id: number; ok: false; motivo: string };

function aPng(bytes: Uint8ClampedArray, w: number, h: number): Promise<Blob> {
  const lienzo = new OffscreenCanvas(w, h);
  lienzo.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(bytes), w, h), 0, 0);
  return lienzo.convertToBlob({ type: "image/png" });
}

self.onmessage = async (ev: MessageEvent<MensajeAlBordado>) => {
  const m = ev.data;
  try {
    const t0 = performance.now();
    const w = m.ancho;
    const h = m.alto;
    const lienzo = new OffscreenCanvas(w, h);
    const ctx = lienzo.getContext("2d", { willReadFrequently: true })!;
    /* Achicar el texto (24 px/mm) a la densidad de pantalla sin dientes. */
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(m.imagen, 0, 0, w, h);
    m.imagen.close();
    const r = bordadoRealista(ctx.getImageData(0, 0, w, h), {
      tecnica: m.tecnica,
      paleta: m.paleta,
      mmPorPx: m.mmPorPx,
      pasoHiloMm: m.pasoHiloMm,
      luzGrados: m.luzGrados,
    });
    const [hilo, entorno] = await Promise.all([
      aPng(r.hilo, w, h),
      aPng(r.entorno, r.anchoEntorno, r.altoEntorno),
    ]);
    (self as unknown as Worker).postMessage({
      id: m.id,
      ok: true,
      hilo,
      entorno,
      anchoEntorno: r.anchoEntorno,
      altoEntorno: r.altoEntorno,
      margen: r.margen,
      ms: Math.round(performance.now() - t0),
    } satisfies MensajeDelBordado);
  } catch (e) {
    (self as unknown as Worker).postMessage({
      id: m.id,
      ok: false,
      motivo: e instanceof Error ? e.message : String(e),
    } satisfies MensajeDelBordado);
  }
};
