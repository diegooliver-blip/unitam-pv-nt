/* Motor de bordado HD — API pública.
 *
 *   const { dataURL, blob } = await renderBordadoHD(arte, { ladoMayor: 1600, anchoMm: 90, hilos });
 *
 * - `arte`: Blob/File del PNG con alfa ya recortado, o una URL (data:, blob:, /ruta).
 * - `opciones.hilos`: paleta de hilos del alta (#rrggbb); si falta se mide del arte.
 * - `opciones.anchoMm`: medida real del logo en la posición (escala de puntadas).
 * - Salida: PNG con alfa SIN tela (incluye la sombra corta sobre la tela).
 *
 * Corre en un Web Worker (OffscreenCanvas), UN trabajo a la vez. Cola con
 * prioridad: lo visible primero y, entre iguales, lo más reciente (el logo que
 * la vendedora acaba de tocar no espera a los viejos). TIEMPO_LIMITE_MS cuenta
 * desde que el worker EMPIEZA el trabajo; al vencer se hace terminate(), se
 * rechaza ese trabajo con motivo y el siguiente corre en un worker nuevo.
 * Sin worker (o si falla) sólo un logo chico (ladoMayor ≤ LADO_MAX_HILO_PRINCIPAL)
 * corre en el hilo principal; uno grande se RECHAZA con motivo y la vista sigue
 * con lo de hoy (nunca se congela la pantalla). Caché LRU por (arte, opciones)
 * con tope de MAX_ENTRADAS y MAX_BYTES.
 *
 * CONTRATO DE ENTRADA: el motor es SÓLO para arte plano / arte del cliente
 * (vector, PNG recortado, JPEG sobre blanco). NUNCA para un render Wilcom
 * (PB534 y similares ya traen puntada): eso lo filtra clase-de-arte antes de
 * llamar aquí. Con fondo:"auto", si el arte YA trae alfa (algún píxel
 * transparente) no se quita nada: el blanco que toca la orilla de un arte
 * recortado al ras es diseño. Sólo un arte opaco (JPEG sobre blanco) pierde el
 * claro conectado al marco.
 *
 * Paleta: si vienen `opciones.hilos` se usan tal cual (los hilos del alta). Para
 * ajustar al catálogo de hilos sin inventar colores, agrupar antes los tonos del
 * arte con `tonosQueImportan`/`agruparTonos` de src/lib/hilos-mapa.ts y pasar sus
 * hex como `hilos`; el motor nunca crea un tono fuera de esa lista.
 *
 * INTEGRACIÓN (siguiente ola, todavía NO conectado a las pantallas del pedido):
 * donde hoy se pinta la «vista con puntada» (src/lib/bordado-render.ts), pedir
 * renderBordadoHD(arteRecortado, { hilos: hilosDelAlta, anchoMm: medidaDeLaPosicion,
 * ladoMayor: min(2048, 3 × px en pantalla) }) y usar el dataURL como <img> sobre la
 * prenda; mientras resuelve, mostrar el arte plano. No toca montos ni los 6 taps.
 */
import { sha256Puro } from "../../sha256-puro";
import { renderBordadoHDNucleo, type OpcionesBordadoHD } from "./nucleo";

export type { OpcionesBordadoHD } from "./nucleo";
export type ResultadoBordadoHD = { blob: Blob; dataURL: string };

export const TIEMPO_LIMITE_MS = 15000;
export const MAX_ENTRADAS = 40;
export const MAX_BYTES = 150 * 1024 * 1024;

type Entrada = { trabajo: Promise<ResultadoBordadoHD>; bytes: number };
const cache = new Map<string, Entrada>();
let bytesEnCache = 0;

function guardar(clave: string, e: Entrada) {
  cache.set(clave, e);
  bytesEnCache += e.bytes;
  for (const [k, v] of cache) {
    if (cache.size <= MAX_ENTRADAS && bytesEnCache <= MAX_BYTES) break;
    if (k === clave) continue;
    cache.delete(k);
    bytesEnCache -= v.bytes;
  }
}
function sacar(clave: string) {
  const e = cache.get(clave);
  if (!e) return;
  cache.delete(clave);
  bytesEnCache -= e.bytes;
}

/* ---------- Worker: un trabajo a la vez, cola con prioridad ---------- */

/** Lado mayor hasta el que se permite correr en el hilo principal (sin worker). */
export const LADO_MAX_HILO_PRINCIPAL = 400;
/** Fallas seguidas del worker antes de darlo por roto. */
const FALLAS_MAX = 3;

type Trabajo = {
  id: number;
  arte: Blob;
  opciones: OpcionesBordadoHD;
  /** Mayor = antes. Visible > no visible; entre iguales, el más reciente. */
  prioridad: number;
  ok: (b: Blob) => void;
  mal: (e: Error) => void;
};

let worker: Worker | null = null;
let fallasSeguidas = 0;
let siguiente = 1;
let enCurso: (Trabajo & { reloj: ReturnType<typeof setTimeout> }) | null = null;
const cola: Trabajo[] = [];

function workerDisponible(): boolean {
  return (
    fallasSeguidas < FALLAS_MAX &&
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined"
  );
}

function matarWorker() {
  worker?.terminate();
  worker = null;
}

function crearWorker(): Worker | null {
  if (worker) return worker;
  if (!workerDisponible()) return null;
  try {
    worker = new Worker(new URL("./motor.worker.ts", import.meta.url), { type: "module" });
  } catch {
    fallasSeguidas = FALLAS_MAX;
    return null;
  }
  worker.onmessage = (ev: MessageEvent<{ id: number; png?: Blob; error?: string }>) => {
    const t = enCurso;
    if (!t || t.id !== ev.data.id) return;
    clearTimeout(t.reloj);
    enCurso = null;
    if (ev.data.png) {
      fallasSeguidas = 0;
      t.ok(ev.data.png);
    } else t.mal(new Error(ev.data.error ?? "motor de bordado HD sin respuesta"));
    despachar();
  };
  worker.onerror = (ev) => {
    ev.preventDefault();
    fallasSeguidas++;
    matarWorker();
    const t = enCurso;
    enCurso = null;
    if (t) {
      clearTimeout(t.reloj);
      t.mal(new Error(`worker del motor HD falló: ${ev.message || "sin mensaje"}`));
    }
    despachar();
  };
  return worker;
}

/** Toma de la cola el trabajo de mayor prioridad y lo manda al worker. El
 * tiempo límite empieza a contar AQUÍ (cuando el worker empieza), no al
 * encolar. Al vencer: terminate(), se rechaza ese trabajo y el siguiente
 * corre en un worker nuevo. */
function despachar() {
  if (enCurso || !cola.length) return;
  const w = crearWorker();
  if (!w) {
    for (const t of cola.splice(0)) t.mal(new Error("worker del motor HD no disponible"));
    return;
  }
  let k = 0;
  for (let i = 1; i < cola.length; i++) if (cola[i]!.prioridad > cola[k]!.prioridad) k = i;
  const t = cola.splice(k, 1)[0]!;
  const reloj = setTimeout(() => {
    if (enCurso?.id !== t.id) return;
    enCurso = null;
    fallasSeguidas++;
    matarWorker();
    t.mal(new Error(`motor HD sin respuesta en ${TIEMPO_LIMITE_MS} ms (worker reiniciado)`));
    despachar();
  }, TIEMPO_LIMITE_MS);
  enCurso = { ...t, reloj };
  w.postMessage({ id: t.id, arte: t.arte, opciones: t.opciones });
}

/** Error de un trabajo que se canceló porque ya nadie lo iba a mostrar. */
export const CANCELADO = "motor HD: cancelado, nadie lo muestra";

function enWorker(
  arte: Blob,
  opciones: OpcionesBordadoHD,
  visible: boolean,
  senal?: AbortSignal,
): Promise<Blob> {
  return new Promise<Blob>((ok, mal) => {
    if (senal?.aborted) return mal(new Error(CANCELADO));
    const id = siguiente++;
    cola.push({ id, arte, opciones, prioridad: (visible ? 1e9 : 0) + id, ok, mal });
    /* CANCELAR LO QUE YA NADIE MUESTRA (2026-11-24, v74): en la cola se saca;
     * si ya corre, se reinicia el worker (no cuenta como falla) para que lo
     * que sí está en pantalla no espere segundos detrás de una vista vieja. */
    senal?.addEventListener(
      "abort",
      () => {
        const i = cola.findIndex((t) => t.id === id);
        if (i >= 0) {
          cola.splice(i, 1);
          mal(new Error(CANCELADO));
          return;
        }
        if (enCurso?.id !== id) return;
        clearTimeout(enCurso.reloj);
        enCurso = null;
        matarWorker();
        mal(new Error(CANCELADO));
        despachar();
      },
      { once: true },
    );
    despachar();
  });
}

async function aBlob(arte: Blob | string): Promise<Blob> {
  return typeof arte === "string" ? (await fetch(arte)).blob() : arte;
}

async function huella(b: Blob, op: OpcionesBordadoHD): Promise<string> {
  const buf = await b.arrayBuffer();
  const hex = globalThis.crypto?.subtle
    ? [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))]
        .map((v) => v.toString(16).padStart(2, "0"))
        .join("")
    : sha256Puro(new Uint8Array(buf));
  return hex + JSON.stringify(op);
}

function leerDataURL(b: Blob): Promise<string> {
  return new Promise((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => mal(r.error ?? new Error("no se pudo leer el PNG"));
    r.readAsDataURL(b);
  });
}

async function enHiloPrincipal(arte: Blob, op: OpcionesBordadoHD): Promise<Blob> {
  const bmp = await createImageBitmap(arte);
  const c = document.createElement("canvas");
  c.width = bmp.width;
  c.height = bmp.height;
  const g = c.getContext("2d");
  if (!g) throw new Error("sin contexto 2d");
  g.drawImage(bmp, 0, 0);
  const src = g.getImageData(0, 0, c.width, c.height);
  const { imagen } = renderBordadoHDNucleo(
    { width: src.width, height: src.height, data: src.data },
    op,
  );
  c.width = imagen.width;
  c.height = imagen.height;
  g.putImageData(new ImageData(imagen.data, imagen.width, imagen.height), 0, 0);
  return new Promise((ok, mal) =>
    c.toBlob((b) => (b ? ok(b) : mal(new Error("toBlob vacío"))), "image/png"),
  );
}

export async function renderBordadoHD(
  arte: Blob | string,
  opciones: OpcionesBordadoHD = {},
  prio: { visible?: boolean; senal?: AbortSignal } = {},
): Promise<ResultadoBordadoHD> {
  const blob = await aBlob(arte);
  const clave = await huella(blob, opciones);
  const enCache = cache.get(clave);
  if (enCache) {
    cache.delete(clave); // LRU: al final = más reciente
    cache.set(clave, enCache);
    return enCache.trabajo;
  }
  const trabajo = (async () => {
    const lado = opciones.ladoMayor ?? 1024;
    const chico = lado <= LADO_MAX_HILO_PRINCIPAL;
    let png: Blob;
    if (workerDisponible()) {
      try {
        png = await enWorker(blob, opciones, prio.visible !== false, prio.senal);
      } catch (e) {
        if ((e as Error).message === CANCELADO) throw e;
        // Logo grande: NO se bloquea la UI; se rechaza y la vista usa lo de hoy.
        if (!chico) throw e;
        console.warn("[motor-hd] logo chico al hilo principal:", (e as Error).message);
        png = await enHiloPrincipal(blob, opciones);
      }
    } else if (chico) png = await enHiloPrincipal(blob, opciones);
    else
      throw new Error(
        `motor HD sin worker y lado ${lado} px > ${LADO_MAX_HILO_PRINCIPAL}: se usa la vista de hoy`,
      );
    const dataURL = await leerDataURL(png);
    const e = cache.get(clave);
    if (e) {
      sacar(clave);
      e.bytes = png.size + dataURL.length * 2; // PNG + cadena UTF-16
      guardar(clave, e);
    }
    return { blob: png, dataURL };
  })();
  guardar(clave, { trabajo, bytes: 0 });
  trabajo.catch(() => sacar(clave));
  return trabajo;
}

/** Estado de la caché (pruebas y diagnóstico). */
export function estadoCacheBordadoHD() {
  return {
    entradas: cache.size,
    bytes: bytesEnCache,
    enCola: cola.length,
    ocupado: enCurso !== null,
    fallasSeguidas,
  };
}
