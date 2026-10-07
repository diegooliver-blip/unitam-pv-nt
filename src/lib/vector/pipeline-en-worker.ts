/* EL LADO DE LA PANTALLA del worker del pipeline (`pipeline-worker.ts`).
 *
 * Por qué existe: con una foto de 2000 px el pipeline tomaba ~20 s del hilo
 * principal y la pantalla se congelaba (ni la animación del escáner se movía).
 * Ahora la pantalla sólo recibe mensajes: avisos por etapa (`onEtapa`, con sus
 * imágenes y el `desde` del contorno en vivo), una petición de rasterizar el
 * SVG para la compuerta y el resultado, con sus buffers TRANSFERIDOS.
 *
 * Un solo worker vivo, reutilizado: así el detector y vtracer se cargan una
 * vez. Cancelar (`signal`) lo termina; el siguiente pedido arranca otro.
 *
 * DEPURAR: en DevTools, «Sources → Threads» muestra `pipeline-worker`; sus
 * `console.*` salen en la consola con ese nombre. */

import { rasterizarSvg } from "@/lib/vector/rasterizar";
import type {
  AvisoDeEtapa,
  LogotipoPreparado,
  OpcionesDePreparar,
} from "@/lib/vector/preparar-logotipo";
import type { OpcionesDelPipeline } from "@/lib/vector/pipeline-logotipo";

export type MensajeAlPipeline =
  | { tipo: "preparar"; id: number; src: string; opciones: OpcionesDelPipeline }
  | {
      tipo: "rasterizado";
      idRaster: number;
      ok: true;
      data: ArrayBuffer;
      width: number;
      height: number;
    }
  | { tipo: "rasterizado"; idRaster: number; ok: false; error: string };

export type MensajeDelPipeline =
  | { tipo: "etapa"; id: number; aviso: AvisoDeEtapa }
  | { tipo: "rasterizar"; id: number; idRaster: number; svg: string; ancho: number; alto: number }
  | { tipo: "listo"; id: number; resultado: LogotipoPreparado }
  | { tipo: "error"; id: number; mensaje: string; nombre: string };

/** Hay Worker de módulo y OffscreenCanvas: la ruta del worker. Si no, el
 *  respaldo en el hilo principal. `?pipeline=principal` en la URL lo fuerza
 *  (comparar salidas o depurar). */
export function pipelineEnWorkerDisponible(): boolean {
  if (typeof window === "undefined" || typeof Worker === "undefined") return false;
  if (typeof OffscreenCanvas === "undefined" || typeof createImageBitmap !== "function")
    return false;
  try {
    if (new URLSearchParams(window.location.search).get("pipeline") === "principal") return false;
  } catch {
    /* sin URL legible: se sigue con el worker */
  }
  return !roto;
}

/** Los `ArrayBuffer` de los arreglos tipados del resultado, sin repetir, para
 *  transferirlos en vez de copiarlos. */
export function buffersTransferibles(raiz: unknown): ArrayBuffer[] {
  const vistos = new Set<unknown>();
  const buffers = new Set<ArrayBuffer>();
  const pila: unknown[] = [raiz];
  while (pila.length) {
    const v = pila.pop();
    if (!v || typeof v !== "object" || vistos.has(v)) continue;
    vistos.add(v);
    if (ArrayBuffer.isView(v)) {
      if (v.buffer instanceof ArrayBuffer) buffers.add(v.buffer);
      continue;
    }
    if (Array.isArray(v)) {
      /* Una máscara es un arreglo de booleanos: no hay nada adentro. */
      if (v.length > 0 && typeof v[0] !== "object") continue;
      for (const x of v) pila.push(x);
      continue;
    }
    for (const x of Object.values(v)) pila.push(x);
  }
  return [...buffers];
}

let worker: Worker | null = null;
let roto = false;
let siguiente = 0;
type Pendiente = {
  listo: (r: LogotipoPreparado) => void;
  falla: (e: Error) => void;
  onEtapa?: (a: AvisoDeEtapa) => void;
};
const pendientes = new Map<number, Pendiente>();

function fallarTodo(e: Error): void {
  for (const p of pendientes.values()) p.falla(e);
  pendientes.clear();
}

function elWorker(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./pipeline-worker.ts", import.meta.url), {
    type: "module",
    name: "pipeline-worker",
  });
  w.onerror = (ev) => {
    ev.preventDefault();
    roto = true;
    w.terminate();
    if (worker === w) worker = null;
    fallarTodo(new Error(`El worker del pipeline falló: ${ev.message || "sin detalle"}`));
  };
  w.onmessage = (ev: MessageEvent<MensajeDelPipeline>) => {
    const m = ev.data;
    if (m.tipo === "rasterizar") {
      void rasterizarSvg(m.svg, m.ancho, m.alto).then(
        (img) => {
          const data = img.data.buffer as ArrayBuffer;
          const r: MensajeAlPipeline = {
            tipo: "rasterizado",
            idRaster: m.idRaster,
            ok: true,
            data,
            width: img.width,
            height: img.height,
          };
          w.postMessage(r, [data]);
        },
        (e: unknown) => {
          const r: MensajeAlPipeline = {
            tipo: "rasterizado",
            idRaster: m.idRaster,
            ok: false,
            error: e instanceof Error ? e.message : String(e),
          };
          w.postMessage(r);
        },
      );
      return;
    }
    const p = pendientes.get(m.id);
    if (!p) return;
    if (m.tipo === "etapa") {
      try {
        p.onEtapa?.(m.aviso);
      } catch {
        /* Una animación que truena no tumba la preparación del logotipo. */
      }
      return;
    }
    pendientes.delete(m.id);
    if (m.tipo === "listo") p.listo(m.resultado);
    else {
      const e = new Error(m.mensaje);
      e.name = m.nombre;
      p.falla(e);
    }
  };
  worker = w;
  return w;
}

export function prepararEnWorker(
  src: string,
  opciones: OpcionesDePreparar = {},
): Promise<LogotipoPreparado> {
  const { onEtapa, signal, ...delPipeline } = opciones;
  if (signal?.aborted)
    return Promise.reject(
      new DOMException("Se canceló la preparación del logotipo.", "AbortError"),
    );
  const w = elWorker();
  siguiente += 1;
  const id = siguiente;
  return new Promise<LogotipoPreparado>((listo, falla) => {
    pendientes.set(id, { listo, falla, ...(onEtapa ? { onEtapa } : {}) });
    signal?.addEventListener(
      "abort",
      () => {
        if (!pendientes.has(id)) return;
        /* Terminar es la única cancelación real: el pipeline no se interrumpe
         * a media etapa. Las demás corridas del mismo worker también caen. */
        w.terminate();
        if (worker === w) worker = null;
        fallarTodo(new DOMException("Se canceló la preparación del logotipo.", "AbortError"));
      },
      { once: true },
    );
    const msg: MensajeAlPipeline = { tipo: "preparar", id, src, opciones: delPipeline };
    w.postMessage(msg);
  });
}
