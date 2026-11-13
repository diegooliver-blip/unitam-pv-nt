/* Motor de bordado HD — API pública.
 *
 *   const { dataURL, blob } = await renderBordadoHD(arte, { ladoMayor: 1600, anchoMm: 90, hilos });
 *
 * - `arte`: Blob/File del PNG con alfa ya recortado, o una URL (data:, blob:, /ruta).
 * - `opciones.hilos`: paleta de hilos del alta (#rrggbb); si falta se mide del arte.
 * - `opciones.anchoMm`: medida real del logo en la posición (escala de puntadas).
 * - Salida: PNG con alfa SIN tela (incluye la sombra corta sobre la tela).
 *
 * Corre en un Web Worker (OffscreenCanvas); si el navegador no lo tiene, corre
 * en el hilo principal. Caché por (arte, opciones) en memoria.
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

const cache = new Map<string, Promise<ResultadoBordadoHD>>();
let worker: Worker | null = null;
let siguiente = 1;
const pendientes = new Map<number, { ok: (b: Blob) => void; mal: (e: Error) => void }>();

function obtenerWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return null;
  worker = new Worker(new URL("./motor.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (ev: MessageEvent<{ id: number; png?: Blob; error?: string }>) => {
    const p = pendientes.get(ev.data.id);
    if (!p) return;
    pendientes.delete(ev.data.id);
    if (ev.data.png) p.ok(ev.data.png);
    else p.mal(new Error(ev.data.error ?? "motor de bordado HD sin respuesta"));
  };
  return worker;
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
  c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext("2d")!;
  g.drawImage(bmp, 0, 0);
  const src = g.getImageData(0, 0, c.width, c.height);
  const { imagen } = renderBordadoHDNucleo({ width: src.width, height: src.height, data: src.data }, op);
  c.width = imagen.width; c.height = imagen.height;
  g.putImageData(new ImageData(imagen.data, imagen.width, imagen.height), 0, 0);
  return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("toBlob vacío"))), "image/png"));
}

export async function renderBordadoHD(arte: Blob | string, opciones: OpcionesBordadoHD = {}): Promise<ResultadoBordadoHD> {
  const blob = await aBlob(arte);
  const clave = await huella(blob, opciones);
  const enCache = cache.get(clave);
  if (enCache) return enCache;
  const trabajo = (async () => {
    const w = obtenerWorker();
    const png = w
      ? await new Promise<Blob>((ok, mal) => {
          const id = siguiente++;
          pendientes.set(id, { ok, mal });
          w.postMessage({ id, arte: blob, opciones });
        })
      : await enHiloPrincipal(blob, opciones);
    return { blob: png, dataURL: await leerDataURL(png) };
  })();
  cache.set(clave, trabajo);
  trabajo.catch(() => cache.delete(clave));
  return trabajo;
}
