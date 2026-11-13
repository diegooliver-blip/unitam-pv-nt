/* Laboratorio del motor de bordado HD en navegador (no se enlaza en la app).
 * Importa renderBordadoHD tal cual lo usará la app: Vite compila el worker.
 * Mide el tiempo real en el navegador a 1000 px de lado mayor y pinta PB532
 * (se copia junto al build, NO se comitea: ?pb532=/ref/PB532.jpg) + logos de
 * evals/logos-de-prueba. Resultados en window.__lab. */
import { renderBordadoHD, estadoCacheBordadoHD } from "../../src/lib/bordado/motor-hd";
import escudo from "../logos-de-prueba/trazo-fiel/escudo.svg?url";
import bordadoSans from "../logos-de-prueba/trazo-fiel/bordado-sans.svg?url";
import texas from "../logos-de-prueba/trazo-fiel/texas-serif.svg?url";
import obra from "../logos-de-prueba/trazo-fiel/obra808-sans.svg?url";
import recorte from "../logos-de-prueba/01-recorte.png?url";

type Fila = {
  nombre: string;
  ms: number;
  msCache: number;
  ancho: number;
  alto: number;
  error?: string;
};

async function aPng(url: string): Promise<Blob> {
  // los SVG se rasterizan a 1000 px antes de entrar (como el arte recortado del alta)
  if (!url.endsWith(".svg") && !url.startsWith("data:image/svg")) return (await fetch(url)).blob();
  const img = new Image();
  img.src = url;
  await img.decode();
  const k = 1000 / Math.max(img.naturalWidth, img.naturalHeight);
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b ?? new Blob()), "image/png"));
}

async function correr() {
  const pb532 = new URLSearchParams(location.search).get("pb532");
  const casos: [string, string][] = [
    ...(pb532 ? ([["PB532", pb532]] as [string, string][]) : []),
    ["escudo", escudo],
    ["bordado-sans", bordadoSans],
    ["texas-serif", texas],
    ["obra808", obra],
    ["01-recorte", recorte],
  ];
  const rejilla = document.getElementById("rejilla");
  const filas: Fila[] = [];
  for (const [nombre, url] of casos) {
    const fig = document.createElement("figure");
    const cap = document.createElement("figcaption");
    fig.append(cap);
    rejilla?.append(fig);
    try {
      const arte = await aPng(url);
      const t0 = performance.now();
      const r = await renderBordadoHD(arte, { ladoMayor: 1000, anchoMm: 90 });
      const ms = performance.now() - t0;
      const t1 = performance.now();
      await renderBordadoHD(arte, { ladoMayor: 1000, anchoMm: 90 });
      const msCache = performance.now() - t1;
      const img = new Image();
      img.src = r.dataURL;
      await img.decode();
      fig.prepend(img);
      cap.textContent = `${nombre} · ${ms.toFixed(0)} ms · ${img.naturalWidth}×${img.naturalHeight}`;
      filas.push({ nombre, ms, msCache, ancho: img.naturalWidth, alto: img.naturalHeight });
    } catch (e) {
      cap.textContent = `${nombre} · ERROR ${(e as Error).message}`;
      filas.push({ nombre, ms: -1, msCache: -1, ancho: 0, alto: 0, error: (e as Error).message });
    }
  }
  (window as unknown as { __lab: unknown }).__lab = { filas, cache: estadoCacheBordadoHD() };
}
void correr();
