/* Motor de bordado HD — API pública.
 *
 *   const { dataURL, blob } = await renderBordadoHD(arte, { ladoMayor: 1600, anchoMm: 90, hilos });
 *
 * - `arte`: Blob/File del PNG con alfa ya recortado, o una URL (data:, blob:, /ruta).
 * - `opciones.hilos`: paleta de hilos del alta (#rrggbb); si falta se mide del arte.
 * - `opciones.anchoMm`: medida real del logo en la posición (escala de puntadas).
 * - Salida: PNG con alfa SIN tela (incluye la sombra corta sobre la tela).
 *
 * Corre en un Web Worker (OffscreenCanvas); si el navegador no lo tiene, si el
 * worker falla (onerror) o si no responde en TIEMPO_LIMITE_MS, cae al hilo
 * principal (y si también falla, rechaza con el motivo). Caché LRU por
 * (arte, opciones) con tope de MAX_ENTRADAS y MAX_BYTES.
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

let worker: Worker | null = null;
let workerRoto = false;
let siguiente = 1;
const pendientes = new Map<number, { ok: (b: Blob) => void; mal: (e: Error) => void }>();

function fallarPendientes(motivo: string) {
  for (const p of pendientes.values()) p.mal(new Error(motivo));
  pendientes.clear();
}

function obtenerWorker(): Worker | null {
  if (worker) return worker;
  if (workerRoto || typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined")
    return null;
  try {
    worker = new Worker(new URL("./motor.worker.ts", import.meta.url), { type: "module" });
  } catch {
    workerRoto = true;
    return null;
  }
  worker.onmessage = (ev: MessageEvent<{ id: number; png?: Blob; error?: string }>) => {
    const p = pendientes.get(ev.data.id);
    if (!p) return;
    pendientes.delete(ev.data.id);
    if (ev.data.png) p.ok(ev.data.png);
    else p.mal(new Error(ev.data.error ?? "motor de bordado HD sin respuesta"));
  };
  worker.onerror = (ev) => {
    ev.preventDefault();
    workerRoto = true;
    worker?.terminate();
    worker = null;
    fallarPendientes(`worker del motor HD falló: ${ev.message || "sin mensaje"}`);
  };
  return worker;
}

function enWorker(w: Worker, arte: Blob, opciones: OpcionesBordadoHD): Promise<Blob> {
  return new Promise<Blob>((ok, mal) => {
    const id = siguiente++;
    const reloj = setTimeout(() => {
      if (!pendientes.delete(id)) return;
      mal(new Error(`motor HD sin respuesta en ${TIEMPO_LIMITE_MS} ms`));
    }, TIEMPO_LIMITE_MS);
    pendientes.set(id, {
      ok: (b) => {
        clearTimeout(reloj);
        ok(b);
      },
      mal: (e) => {
        clearTimeout(reloj);
        mal(e);
      },
    });
    w.postMessage({ id, arte, opciones });
  });
}

async function aBlob(arte: Blob | string): Promise<Blob> {
  return typeof arte === "string" ? (await fetch(arte)).blob() : arte;
}

async function huella(b: Blob, op: OpcionesBordadoHD): Promise<string> {
  const buf = await b.arrayBuffer();
  const dig = await crypto.subtle.digest("SHA-256", buf);
  const hex = [...new Uint8Array(dig)].map((v) => v.toString(16).padStart(2, "0")).join("");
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
    const w = obtenerWorker();
    let png: Blob;
    if (w) {
      try {
        png = await enWorker(w, blob, opciones);
      } catch (e) {
        console.warn("[motor-hd] cae al hilo principal:", (e as Error).message);
        png = await enHiloPrincipal(blob, opciones);
      }
    } else png = await enHiloPrincipal(blob, opciones);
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
  return { entradas: cache.size, bytes: bytesEnCache };
}
