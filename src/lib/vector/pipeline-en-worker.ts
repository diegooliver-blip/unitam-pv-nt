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
  | {
      tipo: "preparar";
      id: number;
      src: string;
      opciones: OpcionesDelPipeline;
      /** Quien pidió quiere el logotipo antes del vector (`onAntesDelVector`). */
      conAntesDelVector?: boolean;
    }
  /** Arranca el worker y carga detector y trazador SIN foto (al entrar a 4.1). */
  | { tipo: "precalentar" }
  /** La caja del logotipo que propone el pre-análisis, para sugerir el recuadro
   *  de «Marca tu logotipo» (v44, R7: así no nace otro detector en la pantalla,
   *  y la corrida queda en la caché del worker para el pipeline). */
  | { tipo: "caja-del-logo"; id: number; src: string }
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
  | {
      tipo: "antes-del-vector";
      id: number;
      resultado: LogotipoPreparado;
      mascara?: Uint8Array | undefined;
    }
  | { tipo: "listo"; id: number; resultado: LogotipoPreparado; mascara?: Uint8Array | undefined }
  | { tipo: "caja-del-logo"; id: number; caja: CajaDelLogo | null }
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

/* LA MÁSCARA VIAJA EMPACADA (regresión v45, `pipeline-en-worker.spec.ts`):
 * `compilado.mascara` es un `boolean[]` de un elemento por píxel (2.7 M en el
 * PDF de prueba). Un arreglo común no se transfiere: se copia elemento por
 * elemento, y leerlo en la pantalla costaba ~170 ms de UNA sola tarea (la
 * tarea larga máxima pasaba de 200 ms). Viaja como `Uint8Array` transferido y
 * la pantalla la rearma tal cual (mismos booleanos: misma huella). */

/** En el worker, sobre la COPIA que se envía: saca la máscara a bytes. */
export function empacarMascara(r: LogotipoPreparado): Uint8Array | undefined {
  const m = r.compilado?.mascara;
  if (!Array.isArray(m)) return undefined;
  const u = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) u[i] = m[i] ? 1 : 0;
  r.compilado!.mascara = undefined;
  return u;
}

/** En la pantalla: regresa la máscara a su forma de siempre. */
export function desempacarMascara(r: LogotipoPreparado, u: Uint8Array | undefined): void {
  if (!u || !r.compilado) return;
  const m: boolean[] = new Array<boolean>(u.length);
  for (let i = 0; i < u.length; i++) m[i] = u[i] === 1;
  r.compilado.mascara = m;
}

/** La falla de la INFRAESTRUCTURA del worker (no arrancó, se cayó, un mensaje
 *  no se pudo leer, o se quedó mudo más que la vigilancia). `prepararLogotipo`
 *  la atrapa y repite la preparación en el hilo principal; los errores del
 *  pipeline mismo NO son esto y se propagan. */
export class FallaDelWorker extends Error {
  override name = "FallaDelWorker";
}

/** Vigilancia: el worker avisa al empezar cada etapa, así que un silencio más
 *  largo que esto es un worker colgado (no una etapa lenta: la más larga mide
 *  segundos). Al arrancar el plazo es más corto: el primer aviso sale de
 *  inmediato. */
export const MS_SIN_AVISOS_AL_ARRANCAR = 15_000;
export const MS_SIN_AVISOS = 60_000;

let worker: Worker | null = null;
let roto = false;
let siguiente = 0;
type Pendiente = {
  listo: (r: LogotipoPreparado) => void;
  falla: (e: Error) => void;
  onEtapa?: (a: AvisoDeEtapa) => void;
  onAntesDelVector?: (l: LogotipoPreparado) => void;
  /** Reinicia la vigilancia con un nuevo plazo. */
  vigilar: (ms: number) => void;
};
const pendientes = new Map<number, Pendiente>();

/** Caja en píxeles de la foto ya escalada por el pre-análisis. */
export type CajaDelLogo = { x: number; y: number; ancho: number; alto: number };
const cajasPendientes = new Map<
  number,
  { listo: (c: CajaDelLogo | null) => void; falla: (e: Error) => void }
>();

function fallarTodo(e: Error): void {
  const todos = [...pendientes.values()];
  pendientes.clear();
  for (const p of todos) p.falla(e);
  const cajas = [...cajasPendientes.values()];
  cajasPendientes.clear();
  for (const c of cajas) c.falla(e);
}

/** Termina el worker y lo olvida: el siguiente pedido arranca otro. */
function descartar(w: Worker): void {
  w.terminate();
  if (worker === w) worker = null;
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
    descartar(w);
    fallarTodo(new FallaDelWorker(`El worker del pipeline falló: ${ev.message || "sin detalle"}`));
  };
  w.onmessageerror = () => {
    descartar(w);
    fallarTodo(new FallaDelWorker("Un mensaje del worker del pipeline no se pudo leer."));
  };
  w.onmessage = (ev: MessageEvent<MensajeDelPipeline>) => {
    const m = ev.data;
    if (m.tipo !== "rasterizar") pendientes.get(m.id)?.vigilar(MS_SIN_AVISOS);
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
    const c = cajasPendientes.get(m.id);
    if (c) {
      cajasPendientes.delete(m.id);
      if (m.tipo === "caja-del-logo") c.listo(m.caja);
      else if (m.tipo === "error") c.falla(new Error(m.mensaje));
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
    if (m.tipo === "caja-del-logo") return;
    if (m.tipo === "antes-del-vector") {
      desempacarMascara(m.resultado, m.mascara);
      try {
        p.onAntesDelVector?.(m.resultado);
      } catch {
        /* Quien escucha no tumba la preparación. */
      }
      return;
    }
    pendientes.delete(m.id);
    if (m.tipo === "listo") {
      desempacarMascara(m.resultado, m.mascara);
      p.listo(m.resultado);
    } else {
      const e = new Error(m.mensaje);
      e.name = m.nombre;
      p.falla(e);
    }
  };
  worker = w;
  return w;
}

/** PRECALIENTA EL WORKER al abrir «De dónde sale» (Diego, 2026-10-21: «menos
 *  de 3 segundos»): sin esto el worker, el detector ONNX y vtracer se
 *  cargaban DESPUÉS de que llegaba la foto, dentro del reloj de 4.1.
 *  Idempotente (un solo worker vivo) y nunca lanza. */
export function precalentarWorker(): void {
  try {
    if (!pipelineEnWorkerDisponible()) return;
    const m: MensajeAlPipeline = { tipo: "precalentar" };
    elWorker().postMessage(m);
  } catch {
    /* sin worker, el pipeline cae al hilo principal como siempre */
  }
}

/** La caja del logotipo según el pre-análisis, calculada EN EL WORKER. Lanza
 *  si no hay worker o si el worker falla; quien llama decide el respaldo. */
export function cajaDelLogoEnWorker(src: string): Promise<CajaDelLogo | null> {
  if (!pipelineEnWorkerDisponible()) return Promise.reject(new Error("sin worker"));
  return new Promise((listo, falla) => {
    siguiente += 1;
    const id = siguiente;
    cajasPendientes.set(id, { listo, falla });
    try {
      const m: MensajeAlPipeline = { tipo: "caja-del-logo", id, src };
      elWorker().postMessage(m);
    } catch (e) {
      cajasPendientes.delete(id);
      falla(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

export function prepararEnWorker(
  src: string,
  opciones: OpcionesDePreparar = {},
): Promise<LogotipoPreparado> {
  const { onEtapa, signal, onAntesDelVector, ...delPipeline } = opciones;
  if (signal?.aborted)
    return Promise.reject(
      new DOMException("Se canceló la preparación del logotipo.", "AbortError"),
    );
  let w: Worker;
  try {
    w = elWorker();
  } catch (e) {
    /* Sin URL resoluble para el worker (p. ej. empaquetado como IIFE, donde
     * `import.meta.url` no existe) o sin permiso para crearlo. */
    roto = true;
    return Promise.reject(
      new FallaDelWorker(
        `No se pudo crear el worker del pipeline: ${e instanceof Error ? e.message : String(e)}`,
      ),
    );
  }
  siguiente += 1;
  const id = siguiente;
  return new Promise<LogotipoPreparado>((listo, falla) => {
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const vigilar = (ms: number) => {
      clearTimeout(reloj);
      reloj = setTimeout(() => {
        if (!pendientes.has(id)) return;
        /* Mudo: se termina el worker (las corridas que compartía caen con él
         * y también se repiten en el hilo principal). */
        roto = true;
        descartar(w);
        fallarTodo(new FallaDelWorker(`El worker del pipeline no avisó en ${ms} ms.`));
      }, ms);
    };
    const terminar =
      <T>(f: (x: T) => void) =>
      (x: T) => {
        clearTimeout(reloj);
        f(x);
      };
    pendientes.set(id, {
      listo: terminar(listo),
      falla: terminar(falla),
      vigilar,
      ...(onEtapa ? { onEtapa } : {}),
      ...(onAntesDelVector ? { onAntesDelVector } : {}),
    });
    vigilar(MS_SIN_AVISOS_AL_ARRANCAR);
    signal?.addEventListener(
      "abort",
      () => {
        if (!pendientes.has(id)) return;
        /* Terminar es la única cancelación real: el pipeline no se interrumpe
         * a media etapa. Las demás corridas del mismo worker también caen. */
        descartar(w);
        fallarTodo(new DOMException("Se canceló la preparación del logotipo.", "AbortError"));
      },
      { once: true },
    );
    const msg: MensajeAlPipeline = {
      tipo: "preparar",
      id,
      src,
      opciones: delPipeline,
      ...(onAntesDelVector ? { conAntesDelVector: true } : {}),
    };
    try {
      w.postMessage(msg);
    } catch (e) {
      pendientes.delete(id);
      clearTimeout(reloj);
      falla(new FallaDelWorker(`No se pudo enviar la foto al worker: ${String(e)}`));
    }
  });
}
