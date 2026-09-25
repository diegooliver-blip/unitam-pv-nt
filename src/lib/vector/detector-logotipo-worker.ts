/* El detector de logotipos, dentro de un worker · onnxruntime-web con wasm.
 *
 * POR QUÉ UN WORKER. Dos razones. La inferencia no congela la pantalla de la
 * tablet mientras corre. Y el runtime queda FUERA del grafo de la página: la
 * página sólo conoce la URL de este worker, así que ni el runtime (~70 KB) ni
 * su wasm (~14 MB) ni el modelo (≤10 MB) tocan la carga inicial; se descargan
 * cuando se sube la primera foto del logotipo.
 *
 * El runtime tampoco pasa por el empaquetador: Vite lo copia como asset con
 * hash (`?url`) y aquí se importa por su URL.
 *
 * PROTOCOLO (mensajes):
 *   → { tipo: "cargar", modelo }         ← { tipo: "cargado", ok, motivo? }
 *   → { tipo: "correr", id, datos, forma } ← { tipo: "salida", id, salida? , error? } */

import type * as Ort from "onnxruntime-web/wasm";
import urlDelRuntime from "onnxruntime-web/wasm?url";
import urlDelWasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import type { MotivoSinRed, SalidaCruda } from "@/lib/vector/detector-logotipo";

export type MensajeAlWorker =
  | { tipo: "cargar"; modelo: string; entrada: string | null }
  | { tipo: "correr"; id: number; datos: Float32Array; forma: readonly number[] };

export type MensajeDelWorker =
  | { tipo: "cargado"; ok: true; ms: { modelo: number; runtime: number; sesion: number } }
  | { tipo: "cargado"; ok: false; motivo: MotivoSinRed }
  | { tipo: "salida"; id: number; salida: SalidaCruda }
  | { tipo: "salida"; id: number; error: string };

/** Un .onnx de verdad pesa más que esto; menos es una página de error. */
const BYTES_MINIMOS_DEL_MODELO = 4096;

type Sesion = { ort: typeof Ort; sesion: Ort.InferenceSession; entrada: string };
let lista: Sesion | null = null;

const responder = (m: MensajeDelWorker, transferir: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(m, transferir);

async function cargar(modelo: string, entrada: string | null): Promise<void> {
  const t0 = performance.now();
  /* 1. El modelo primero. Un servidor de SPA contesta 200 con el index.html a
   *    cualquier ruta que no existe: se revisa tipo, tamaño y que empiece como
   *    un protobuf de ONNX (campo 1, `ir_version`). Sin modelo, ni se pide el
   *    runtime. */
  let bytes: Uint8Array;
  try {
    const r = await fetch(modelo, { cache: "force-cache" });
    if (!r.ok || /text\/html/i.test(r.headers.get("content-type") ?? "")) {
      responder({ tipo: "cargado", ok: false, motivo: "sin-modelo" });
      return;
    }
    bytes = new Uint8Array(await r.arrayBuffer());
  } catch {
    responder({ tipo: "cargado", ok: false, motivo: "sin-red" });
    return;
  }
  if (bytes.length < BYTES_MINIMOS_DEL_MODELO || bytes[0] !== 0x08) {
    responder({ tipo: "cargado", ok: false, motivo: "sin-modelo" });
    return;
  }
  const t1 = performance.now();
  /* 2. El runtime y su wasm. Un solo hilo: con hilos haría falta aislar el
   *    sitio (COOP/COEP) y eso rompe el QR y Supabase.
   *    El wasm se baja aquí y se le entrega en bytes: el servidor lo sirve
   *    como `application/octet-stream` y la compilación en flujo del
   *    navegador lo rechaza por el tipo (medido en `vite preview`); en bytes
   *    compila igual, con cualquier servidor. */
  try {
    const [ort, wasm] = await Promise.all([
      import(/* @vite-ignore */ urlDelRuntime) as Promise<typeof Ort>,
      fetch(urlDelWasm, { cache: "force-cache" }).then((r) => {
        if (!r.ok) throw new Error(`wasm ${r.status}`);
        return r.arrayBuffer();
      }),
    ]);
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.wasm.wasmBinary = wasm;
    const t2 = performance.now();
    const sesion = await ort.InferenceSession.create(bytes, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    const nombre = entrada ?? sesion.inputNames[0];
    if (!nombre) {
      responder({ tipo: "cargado", ok: false, motivo: "sin-modelo" });
      return;
    }
    lista = { ort, sesion, entrada: nombre };
    responder({
      tipo: "cargado",
      ok: true,
      ms: { modelo: t1 - t0, runtime: t2 - t1, sesion: performance.now() - t2 },
    });
  } catch {
    responder({ tipo: "cargado", ok: false, motivo: "sin-wasm" });
  }
}

async function correr(id: number, datos: Float32Array, forma: readonly number[]): Promise<void> {
  if (!lista) {
    responder({ tipo: "salida", id, error: "El detector no está cargado." });
    return;
  }
  try {
    const t = new lista.ort.Tensor("float32", datos, forma);
    const crudo = await lista.sesion.run({ [lista.entrada]: t });
    const salida: SalidaCruda = {};
    for (const [nombre, tensor] of Object.entries(crudo)) {
      salida[nombre] = { data: tensor.data as ArrayLike<number>, dims: [...tensor.dims] };
    }
    responder({ tipo: "salida", id, salida });
  } catch (e) {
    responder({ tipo: "salida", id, error: e instanceof Error ? e.message : String(e) });
  }
}

self.onmessage = (e: MessageEvent<MensajeAlWorker>) => {
  const m = e.data;
  if (m.tipo === "cargar") void cargar(m.modelo, m.entrada);
  else void correr(m.id, m.datos, m.forma);
};
