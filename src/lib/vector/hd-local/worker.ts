/* Worker de la vía HD local · onnxruntime-web (WebGPU si existe; si no, wasm
 * de un hilo: hilos exigirían COOP/COEP y eso rompe el QR).
 *
 * Los modelos se leen de Cache Storage (`CACHE_HD_LOCAL`); si no están, se
 * bajan de su URL fijada a commit y se guardan. La cancelación es terminar el
 * worker desde la página: los modelos quedan en caché.
 *
 *   → { tipo: "precargar" }                      ← { tipo: "precargado", ok, motivo? }
 *   → { tipo: "mejorar", rgba, ancho, alto, op } ← { tipo: "progreso" } … { tipo: "listo" | "error" } */

import type * as Ort from "onnxruntime-web/webgpu";
import urlDelRuntime from "onnxruntime-web/webgpu?url";
import urlDelWasm from "onnxruntime-web/ort-wasm-simd-threaded.jsep.wasm?url";
import {
  CACHE_HD_LOCAL,
  MODELO_FONDO,
  MODELO_SUPERRES,
  MODELO_SUPERRES_ILUSTRACION,
  pareceOnnx,
  type ModeloHd,
} from "@/lib/vector/hd-local/modelos";
import {
  ErrorHd,
  NoDisponible,
  mejorarConEjecutores,
  type EjecutorOnnx,
} from "@/lib/vector/hd-local/nucleo";

export type OpcionesWorkerHd = { quitarFondo: boolean; escala: number };
export type MensajeAlWorkerHd =
  | { tipo: "precargar" }
  | { tipo: "mejorar"; rgba: Uint8ClampedArray; ancho: number; alto: number; op: OpcionesWorkerHd };
export type MensajeDelWorkerHd =
  | { tipo: "precargado"; ok: boolean; motivo?: string; webgpu: boolean }
  | { tipo: "progreso"; paso: string; avance: number }
  | {
      tipo: "listo";
      rgba: Uint8ClampedArray;
      ancho: number;
      alto: number;
      resultado: Omit<Awaited<ReturnType<typeof mejorarConEjecutores>>, "rgba"> & {
        proveedor: "webgpu" | "wasm";
      };
    }
  | { tipo: "error"; paso: string; mensaje: string; noDisponible: boolean };

/** Sin WebGPU, wasm de un hilo: tope de entrada menor y tope de tiempo. */
export const LADO_ENTRADA_WEBGPU = 1024;
export const LADO_ENTRADA_WASM = 512;
export const TOPE_MS_WASM = 240_000;

const responder = (m: MensajeDelWorkerHd, t: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(m, t);

let ort: typeof Ort | null = null;
let webgpu = false;
const sesiones = new Map<string, Ort.InferenceSession>();

async function runtime(): Promise<typeof Ort> {
  if (ort) return ort;
  const [o, wasm] = await Promise.all([
    import(/* @vite-ignore */ urlDelRuntime) as Promise<typeof Ort>,
    fetch(urlDelWasm, { cache: "force-cache" }).then((r) => {
      if (!r.ok) throw new Error(`wasm ${r.status}`);
      return r.arrayBuffer();
    }),
  ]);
  o.env.wasm.numThreads = 1;
  o.env.wasm.proxy = false;
  o.env.wasm.wasmBinary = wasm;
  const gpu = (self.navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  webgpu = !!(gpu && (await gpu.requestAdapter().catch(() => null)));
  ort = o;
  return o;
}

async function bytesDelModelo(m: ModeloHd): Promise<Uint8Array> {
  const cache = typeof caches !== "undefined" ? await caches.open(CACHE_HD_LOCAL) : null;
  let r = cache ? await cache.match(m.url) : undefined;
  if (!r) {
    const red = await fetch(m.url);
    if (!red.ok) throw new Error(`${m.id}: HTTP ${red.status}`);
    if (cache) await cache.put(m.url, red.clone());
    r = red;
  }
  const b = new Uint8Array(await r.arrayBuffer());
  if (!pareceOnnx(b) || b.length !== m.bytes) {
    if (cache) await cache.delete(m.url);
    throw new Error(`${m.id}: descarga incompleta (${b.length} de ${m.bytes} B)`);
  }
  return b;
}

async function sesion(m: ModeloHd): Promise<Ort.InferenceSession> {
  const ya = sesiones.get(m.id);
  if (ya) return ya;
  const o = await runtime();
  const s = await o.InferenceSession.create(await bytesDelModelo(m), {
    executionProviders: webgpu ? ["webgpu", "wasm"] : ["wasm"],
    graphOptimizationLevel: "all",
  });
  sesiones.set(m.id, s);
  return s;
}

const ejecutor =
  (s: Ort.InferenceSession): EjecutorOnnx =>
  async (datos, forma) => {
    const o = await runtime();
    const sal = await s.run({ [s.inputNames[0]!]: new o.Tensor("float32", datos, forma) });
    const t = sal[s.outputNames[0]!]!;
    return { data: (await t.getData()) as Float32Array, dims: [...t.dims] };
  };

/* v2 (banco 2026-10-07, 22 artes limpios): general-x4v3 preserva mejor curvas
 * (Chamfer mediana 0.72 vs 0.83 px), color (ΔE 1.9 vs 2.3) y es ~3× más rápido
 * que anime-6B; se usa en WebGPU y en wasm. */
const modeloSr = () => MODELO_SUPERRES;

async function precargar() {
  try {
    await runtime();
    await Promise.all([sesion(modeloSr()), sesion(MODELO_FONDO)]);
    responder({ tipo: "precargado", ok: true, webgpu });
  } catch (e) {
    responder({
      tipo: "precargado",
      ok: false,
      motivo: e instanceof Error ? e.message : String(e),
      webgpu,
    });
  }
}

async function mejorar(m: Extract<MensajeAlWorkerHd, { tipo: "mejorar" }>) {
  let paso = "cargar-modelos";
  try {
    await runtime();
    const sr = modeloSr();
    const [sSr, sFondo] = await Promise.all([
      sesion(sr),
      m.op.quitarFondo ? sesion(MODELO_FONDO) : Promise.resolve(null),
    ]);
    paso = "procesar";
    const r = await mejorarConEjecutores(
      { data: m.rgba, width: m.ancho, height: m.alto },
      {
        superres: ejecutor(sSr),
        fondo: sFondo ? ejecutor(sFondo) : undefined,
        modeloSuperres: sr.id,
      },
      {
        quitarFondo: m.op.quitarFondo,
        escala: m.op.escala,
        ladoMaximoEntrada: webgpu ? LADO_ENTRADA_WEBGPU : LADO_ENTRADA_WASM,
        onProgreso: (p) => responder({ tipo: "progreso", ...p }),
        vigilarTiempo: (ms) =>
          !webgpu && ms > TOPE_MS_WASM
            ? `Sin WebGPU, wasm proyecta ${Math.round(ms / 1000)} s (tope ${TOPE_MS_WASM / 1000} s).`
            : null,
      },
    );
    const { rgba, ...resto } = r;
    responder(
      {
        tipo: "listo",
        rgba,
        ancho: r.ancho,
        alto: r.alto,
        resultado: { ...resto, proveedor: webgpu ? "webgpu" : "wasm" },
      },
      [rgba.buffer],
    );
  } catch (e) {
    responder({
      tipo: "error",
      paso: e instanceof ErrorHd ? e.paso : paso,
      mensaje: e instanceof Error ? e.message : String(e),
      noDisponible: e instanceof NoDisponible,
    });
  }
}

/* El runtime de WebGPU a veces rechaza una promesa suya que nadie espera
 * (adaptador de software, dispositivo perdido). Aquí no hay a quién avisar más
 * que a la consola: quien pidió el trabajo recibe su «error» por el camino
 * normal y la cascada sigue. */
self.addEventListener("unhandledrejection", (e) => {
  e.preventDefault();
  console.warn("[hd-local] runtime:", e.reason instanceof Error ? e.reason.message : e.reason);
});

self.onmessage = (e: MessageEvent<MensajeAlWorkerHd>) => {
  if (e.data.tipo === "precargar") void precargar();
  else void mejorar(e.data);
};
