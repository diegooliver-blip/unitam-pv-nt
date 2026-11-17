/* El detector de logotipos, del lado del navegador · quien habla con el worker.
 *
 * CARGA DIFERIDA, Y SÓLO EN LA SUBIDA. La red corre en
 * `detector-logotipo-worker.ts`; esta página sólo conoce la URL del worker. El
 * worker se crea la primera vez que se prepara una foto, pide el MODELO y,
 * sólo si existe, el runtime y su wasm. Nada de eso entra a la carga inicial.
 *
 * PRECARGA. `precargarDetector()` arranca la carga sin esperar; quien recibe la
 * foto la llama en cuanto llega, y `prepararLogotipo` la llama al entrar.
 *
 * SE LE ESPERA (v2 de la lógica de fotos, C18). Antes, si la red no había
 * terminado de bajar, la foto salía sólo con el localizador clásico, y una
 * espera de 30 s / 8 s que se agotaba también la mandaba sin red: la MISMA foto
 * salía por dos rutas según la tablet y la red. Ahora el pre-análisis ESPERA a
 * que la carga termine —bien o mal—. Sólo si FALLA de verdad (sin modelo, sin
 * wasm, sin red, error, o colgada más de `ESPERA_DE_CARGA_MS`, que ya no es
 * una espera corta sino el umbral de «se colgó») se sigue con el clásico, y el
 * resultado lo declara con su motivo. La espera casi no se nota porque la
 * carga se precarga al abrir /logotipo y el estudio de bordado.
 *
 * COSTO: cero dólares; se miden la carga y la inferencia en milisegundos. */

import {
  CONTRATO_DEL_DETECTOR,
  detectarLogotipos,
  type Deteccion,
  type Ejecutor,
  type MotivoSinRed,
} from "@/lib/vector/detector-logotipo";
import type { ImagenRgba } from "@/lib/vector/pre-analisis";
import type { MensajeAlWorker, MensajeDelWorker } from "@/lib/vector/detector-logotipo-worker";

/** Dónde se publica el modelo (`public/modelos/`). */
export const RUTA_DEL_MODELO = "/modelos/detector-logotipo.onnx";
/** A partir de cuánto la PRIMERA carga (modelo + wasm) se da por COLGADA.
 *
 *  No es una espera que decida la ruta: es el umbral de falla. Medido el
 *  2026-09-25 en producción: el .onnx (8.9 MB) baja en 1.2 s por curl y en
 *  12–24 s en un Chromium con iPad emulado desde la red de la oficina. Hasta
 *  v1 eran 30 s y, agotados, la foto seguía sin red (no determinista). En v2
 *  son 180 s: una carga que no termina en tres minutos está rota, y así se
 *  declara (`tiempo-agotado`). */
export const ESPERA_DE_CARGA_MS = 180_000;
/** A partir de cuánto una inferencia se da por colgada. SSDlite a 320 en una
 *  tablet: ~100–300 ms. Hasta v1 eran 8 s; en v2, 60 s (sólo un worker roto). */
export const ESPERA_DE_INFERENCIA_MS = 60_000;

type Carga = { ok: true; ejecutar: Ejecutor } | { ok: false; motivo: MotivoSinRed };

let enCurso: Promise<Carga> | null = null;

/** Lo que se sabe de la carga, para instrumentar y para la pantalla. */
export type EstadoDelDetector =
  | { estado: "sin-empezar" }
  | { estado: "cargando"; desdeMs: number }
  | { estado: "listo"; msCarga: number; desglose: CargaMedida | null }
  | { estado: "sin-red"; motivo: MotivoSinRed; msCarga: number };

export type CargaMedida = { modelo: number; runtime: number; sesion: number };

let estado: EstadoDelDetector = { estado: "sin-empezar" };
let desgloseDeCarga: CargaMedida | null = null;

export const estadoDelDetector = (): EstadoDelDetector => estado;

function arrancar(): Promise<Carga> {
  if (enCurso) return enCurso;
  const t0 = performance.now();
  estado = { estado: "cargando", desdeMs: t0 };
  enCurso = cargar().then((c) => {
    const msCarga = performance.now() - t0;
    estado = c.ok
      ? { estado: "listo", msCarga, desglose: desgloseDeCarga }
      : { estado: "sin-red", motivo: c.motivo, msCarga };
    return c;
  });
  return enCurso;
}

/** PRECARGA. Arranca el worker, el modelo y el wasm SIN esperar. Se llama en
 *  cuanto llega la foto (o antes: al abrir la pantalla de subida), para que
 *  cuando el pre-análisis pida la red ya esté cargando o lista. También
 *  arranca vtracer. Idempotente,
 *  nunca lanza, no hace nada fuera del navegador. */
/** Sin navegador = Node. Un Web Worker (el del pipeline) SÍ cuenta: no tiene
 *  `window`, pero puede arrancar el worker del detector. */
const sinNavegador = () =>
  typeof window === "undefined" &&
  typeof (globalThis as { WorkerGlobalScope?: unknown }).WorkerGlobalScope === "undefined";

export function precargarDetector(): void {
  if (sinNavegador()) return;
  if (typeof Worker === "undefined") return;
  /* UNA SOLA CARGA DEL MODELO (v44, R7). En la pantalla, si el pipeline corre
   * en su worker, el detector que de verdad se usa es el que ESE worker anida.
   * Arrancar otro aquí bajaba `detector-logotipo.onnx` y su wasm dos veces a la
   * vez (una salía ERR_CACHE_WRITE_FAILURE y la otra ERR_ABORTED). Ahora la
   * pantalla sólo precalienta el worker del pipeline; el detector propio de la
   * pantalla nace únicamente si alguien lo espera aquí (`esperarDetector`, la
   * ruta de respaldo o la sugerencia del recorte manual). */
  if (typeof window !== "undefined") {
    void import("@/lib/vector/pipeline-en-worker")
      .then((m) => {
        if (m.pipelineEnWorkerDisponible()) m.precalentarWorker();
        else precargarAqui();
      })
      .catch(() => precargarAqui());
    return;
  }
  precargarAqui();
}

function precargarAqui(): void {
  /* El trazador (vtracer, WASM) también se precarga: el trazo lo espera antes
   * de trazar (v2), y así la espera casi nunca se nota. Import diferido: no
   * entra a la carga inicial. */
  void import("@/lib/vector/vtracer-motor").then((m) => m.prepararVtracer()).catch(() => undefined);
  void arrancar();
}

function cargar(): Promise<Carga> {
  let worker: Worker;
  try {
    worker = new Worker(new URL("./detector-logotipo-worker.ts", import.meta.url), {
      type: "module",
    });
  } catch {
    return Promise.resolve({ ok: false, motivo: "sin-wasm" });
  }
  const pendientes = new Map<
    number,
    { listo: (s: Awaited<ReturnType<Ejecutor>>) => void; falla: (e: Error) => void }
  >();
  let siguiente = 0;

  return new Promise<Carga>((resolver) => {
    worker.onerror = () => {
      worker.terminate();
      for (const p of pendientes.values()) p.falla(new Error("El worker del detector falló."));
      pendientes.clear();
      resolver({ ok: false, motivo: "sin-wasm" });
    };
    worker.onmessage = (e: MessageEvent<MensajeDelWorker>) => {
      const m = e.data;
      if (m.tipo === "cargado") {
        if (!m.ok) {
          worker.terminate();
          resolver({ ok: false, motivo: m.motivo });
          return;
        }
        const ejecutar: Ejecutor = (datos, forma) =>
          new Promise((listo, falla) => {
            siguiente += 1;
            const id = siguiente;
            pendientes.set(id, { listo, falla });
            const msg: MensajeAlWorker = { tipo: "correr", id, datos, forma };
            worker.postMessage(msg, [datos.buffer]);
          });
        desgloseDeCarga = m.ms;
        resolver({ ok: true, ejecutar });
        return;
      }
      const p = pendientes.get(m.id);
      if (!p) return;
      pendientes.delete(m.id);
      if ("error" in m) p.falla(new Error(m.error));
      else p.listo(m.salida);
    };
    const msg: MensajeAlWorker = {
      tipo: "cargar",
      modelo: RUTA_DEL_MODELO,
      entrada: CONTRATO_DEL_DETECTOR.entrada,
    };
    worker.postMessage(msg);
  });
}

const conEspera = <T>(p: Promise<T>, ms: number, siNo: T): Promise<T> =>
  Promise.race([p, new Promise<T>((listo) => setTimeout(() => listo(siNo), ms))]);

export type ResultadoDelDetector =
  | { ok: true; detecciones: Deteccion[]; msCarga: number; msInferencia: number }
  | { ok: false; motivo: MotivoSinRed; ms: number };

/** Por dónde va a salir la foto: con la red o sin ella, y por qué. Es parte
 *  de la llave de la caché del pre-análisis y del sello del resultado. */
export type RutaDelDetector = "red" | `clasico:${MotivoSinRed}`;

/** ESPERA a que la carga del detector termine (lista o fallida) y dice la
 *  ruta. No corre la red; nunca lanza. Arranca la carga si no había empezado. */
export async function esperarDetector(): Promise<RutaDelDetector> {
  if (sinNavegador() || typeof Worker === "undefined") return "clasico:sin-navegador";
  const carga = await conEspera<Carga>(arrancar(), ESPERA_DE_CARGA_MS, {
    ok: false,
    motivo: "tiempo-agotado",
  });
  return carga.ok ? "red" : `clasico:${carga.motivo}`;
}

/** Corre la red sobre la foto ya leída. Nunca lanza. */
export async function detectarEnNavegador(
  foto: ImagenRgba,
  esperaMs: number = ESPERA_DE_CARGA_MS,
): Promise<ResultadoDelDetector> {
  const t0 = performance.now();
  if (sinNavegador() || typeof Worker === "undefined") {
    return { ok: false, motivo: "sin-navegador", ms: 0 };
  }
  const carga = await conEspera<Carga>(arrancar(), esperaMs, {
    ok: false,
    motivo: "tiempo-agotado",
  });
  // Una falla definitiva no se reintenta en cada foto; sin red, sí.
  if (!carga.ok) {
    if (carga.motivo === "sin-red") {
      enCurso = null;
      estado = { estado: "sin-empezar" };
    }
    return { ok: false, motivo: carga.motivo, ms: performance.now() - t0 };
  }
  const t1 = performance.now();
  try {
    const detecciones = await conEspera<Deteccion[] | null>(
      detectarLogotipos(foto, carga.ejecutar),
      ESPERA_DE_INFERENCIA_MS,
      null,
    );
    if (!detecciones) return { ok: false, motivo: "tiempo-agotado", ms: performance.now() - t0 };
    return { ok: true, detecciones, msCarga: t1 - t0, msInferencia: performance.now() - t1 };
  } catch {
    return { ok: false, motivo: "error-de-inferencia", ms: performance.now() - t0 };
  }
}
