/* Vía HD LOCAL: el logotipo identificado, limpio y ×4, en el navegador de la
 * tablet, sin costo ni llave. Respaldo de la vía Replicate y camino único
 * cuando no hay token. Costo: 0 USD, 0 créditos (regla 5: se declara igual).
 *
 * Descargas (una vez, a Cache Storage): runtime ~0.1 MB + wasm jsep ~23 MB,
 * IS-Net 178.6 MB, Real-ESRGAN anime-6B 17.9 MB (WebGPU) o general-x4v3
 * 4.9 MB (wasm). `precargarHdLocal()` se llama al abrir la pantalla del logotipo. */

import type { DiferenciasDeMascara, PasoHd } from "@/lib/vector/hd-local/nucleo";
import type { MensajeAlWorkerHd, MensajeDelWorkerHd } from "@/lib/vector/hd-local/worker";

export type ResultadoHdLocal =
  | {
      ok: true;
      png: Blob;
      ancho: number;
      alto: number;
      pasos: PasoHd[];
      diferencias: DiferenciasDeMascara | null;
      entrada: { ancho: number; alto: number; reducida: boolean };
      proveedor: "webgpu" | "wasm";
      costo: { usd: 0; creditos: 0; ms: number };
    }
  | { ok: false; noDisponible: true; motivo: string };

export class ErrorHdLocal extends Error {
  constructor(
    public paso: string,
    mensaje: string,
  ) {
    super(`${paso}: ${mensaje}`);
  }
}

const crearWorker = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });

let precarga: Worker | null = null;
/** Precarga perezosa: baja runtime y modelos a Cache Storage sin bloquear. */
export function precargarHdLocal(): void {
  if (precarga || typeof Worker === "undefined") return;
  try {
    precarga = crearWorker();
    precarga.onmessage = (e: MessageEvent<MensajeDelWorkerHd>) => {
      if (e.data.tipo === "precargado") {
        if (!e.data.ok) console.warn("[hd-local] precarga:", e.data.motivo);
        precarga?.terminate();
        precarga = null;
      }
    };
    /* Una falla DENTRO del runtime (WebGPU sin dispositivo real: «reading 'Xe'»
     * de ort.webgpu en equipos con adaptador de software) no es de la página:
     * la precarga es una comodidad. Se anota, se suelta el worker y la mejora
     * HD sigue por su cascada (servidor / wasm). Sin esto salía como error sin
     * atrapar en la consola de la tablet (V8, 2026-12-03). */
    precarga.onerror = (e) => {
      e.preventDefault();
      console.warn("[hd-local] precarga:", e.message);
      precarga?.terminate();
      precarga = null;
    };
    precarga.postMessage({ tipo: "precargar" } satisfies MensajeAlWorkerHd);
  } catch {
    precarga = null;
  }
}

async function aImageData(imagen: ImageData | Blob): Promise<ImageData> {
  if (!(imagen instanceof Blob)) return imagen;
  if (imagen.type === "application/pdf")
    throw new ErrorHdLocal("entrada", "Un PDF no se procesa aquí.");
  const bmp = await createImageBitmap(imagen);
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  const g = c.getContext("2d")!;
  g.drawImage(bmp, 0, 0);
  bmp.close();
  return g.getImageData(0, 0, c.width, c.height);
}

/** Firma pedida: `mejorarLogotipoLocal(imagen, { quitarFondo, escala, onProgreso, signal })`. */
export async function mejorarLogotipoLocal(
  imagen: ImageData | Blob,
  {
    quitarFondo = false,
    escala = 4,
    onProgreso,
    signal,
  }: {
    quitarFondo?: boolean;
    escala?: number;
    onProgreso?: (p: { paso: string; avance: number }) => void;
    signal?: AbortSignal;
  } = {},
): Promise<ResultadoHdLocal> {
  if (
    typeof Worker === "undefined" ||
    typeof WebAssembly === "undefined" ||
    typeof OffscreenCanvas === "undefined"
  )
    return {
      ok: false,
      noDisponible: true,
      motivo: "El navegador no tiene Worker, WebAssembly u OffscreenCanvas.",
    };
  if (signal?.aborted) throw new DOMException("cancelado", "AbortError");
  const t0 = performance.now();
  const datos = await aImageData(imagen);
  const w = crearWorker();
  try {
    const r = await new Promise<Extract<MensajeDelWorkerHd, { tipo: "listo" }>>((ok, falla) => {
      signal?.addEventListener("abort", () => falla(new DOMException("cancelado", "AbortError")), {
        once: true,
      });
      w.onerror = (e) => {
        e.preventDefault();
        falla(new ErrorHdLocal("worker", e.message));
      };
      w.onmessage = (e: MessageEvent<MensajeDelWorkerHd>) => {
        const m = e.data;
        if (m.tipo === "progreso") onProgreso?.(m);
        else if (m.tipo === "listo") ok(m);
        else if (m.tipo === "error")
          falla(
            m.noDisponible
              ? Object.assign(new ErrorHdLocal(m.paso, m.mensaje), { noDisponible: true })
              : new ErrorHdLocal(m.paso, m.mensaje),
          );
      };
      const rgba = new Uint8ClampedArray(datos.data);
      w.postMessage(
        {
          tipo: "mejorar",
          rgba,
          ancho: datos.width,
          alto: datos.height,
          op: { quitarFondo, escala },
        } satisfies MensajeAlWorkerHd,
        [rgba.buffer],
      );
    });
    const c = new OffscreenCanvas(r.ancho, r.alto);
    c.getContext("2d")!.putImageData(
      new ImageData(new Uint8ClampedArray(r.rgba), r.ancho, r.alto),
      0,
      0,
    );
    const png = await c.convertToBlob({ type: "image/png" });
    return {
      ok: true,
      png,
      ancho: r.ancho,
      alto: r.alto,
      pasos: r.resultado.pasos,
      diferencias: r.resultado.diferencias,
      entrada: r.resultado.entrada,
      proveedor: r.resultado.proveedor,
      costo: { usd: 0, creditos: 0, ms: performance.now() - t0 },
    };
  } catch (e) {
    if (e instanceof ErrorHdLocal && (e as ErrorHdLocal & { noDisponible?: boolean }).noDisponible)
      return { ok: false, noDisponible: true, motivo: e.message };
    throw e;
  } finally {
    w.terminate();
  }
}
