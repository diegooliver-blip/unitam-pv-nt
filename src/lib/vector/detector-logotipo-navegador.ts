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
 * NUNCA BLOQUEA LA SUBIDA. Sin worker, sin modelo, sin wasm, sin red, con error
 * o con más de `ESPERA_DE_CARGA_MS` de espera, la respuesta es «no hay red, usa
 * el clásico» con el motivo. Si la carga sigue en curso cuando se agota la
 * espera, se deja terminar: la foto siguiente ya la encuentra lista.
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
/** Cuánto se espera la PRIMERA carga (modelo + wasm) antes de seguir sin red.
 *
 *  SÓLO SE ESPERA CUANDO HACE FALTA. `prepararFoto` corre primero el
 *  localizador clásico; si ya ubicó el logotipo con seguridad, no espera a la
 *  red (sólo lo confirmaría). La espera larga es para cuando el clásico NO lo
 *  encontró: ahí la red es la única que lo puede rescatar, y la alternativa es
 *  «volver a tomar». Medido el 2026-09-25 en producción: el .onnx (8.9 MB)
 *  baja en 1.2 s por curl y en 12–24 s en un Chromium con iPad emulado desde
 *  la red de la oficina; 30 s cubren los dos. Con 15 s y la carga empezando
 *  en la subida, la primera foto de cada tablet salía sin la red. */
export const ESPERA_DE_CARGA_MS = 30000;
/** Cuánto se espera una inferencia. SSDlite a 320 en una tablet: ~100–300 ms. */
export const ESPERA_DE_INFERENCIA_MS = 8000;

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
 *  cuando el pre-análisis pida la red ya esté cargando o lista. Idempotente,
 *  nunca lanza, no hace nada fuera del navegador. */
export function precargarDetector(): void {
  if (typeof window === "undefined" || typeof Worker === "undefined") return;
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

/** Corre la red sobre la foto ya leída. Nunca lanza. */
export async function detectarEnNavegador(
  foto: ImagenRgba,
  esperaMs: number = ESPERA_DE_CARGA_MS,
): Promise<ResultadoDelDetector> {
  const t0 = performance.now();
  if (typeof window === "undefined" || typeof Worker === "undefined") {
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
