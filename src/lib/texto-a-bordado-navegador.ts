import {
  bordadoRealista,
  type BordadoIluminado,
  type ImagenRgba,
} from "@/components/erp/bordado/portal/realista/bordado-realista";
import {
  CacheAcotada,
  lienzoDelTexto,
  limpiarAlfa,
  llaveDelTexto,
  paletaDelTexto,
  PASO_HILO_TEXTO_MM,
  TOPE_CACHE_TEXTO,
  type TextoABordar,
} from "./texto-a-bordado";

/* EL RASTERIZADO DEL TEXTO EN CANVAS (sólo navegador). Lo puro —medidas,
 * llave, paleta— está en `texto-a-bordado.ts`. */

/** ¿Hay canvas? En SSR no: el texto se queda plano. */
export const hayCanvas = (): boolean =>
  typeof document !== "undefined" && typeof document.createElement === "function";

/** `inherit` en canvas no existe: se toma la familia del documento. */
function familiaReal(f: string): string {
  if (f !== "inherit") return f;
  try {
    return getComputedStyle(document.body).fontFamily || "sans-serif";
  } catch {
    return "sans-serif";
  }
}

function dibujar(t: TextoABordar): HTMLCanvasElement | null {
  const l = lienzoDelTexto(t);
  if (!l) return null;
  const c = document.createElement("canvas");
  c.width = l.anchoPx;
  c.height = l.altoPx;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  for (const r of l.renglones) {
    ctx.font = `700 ${r.fuentePx}px ${familiaReal(r.familia)}`;
    ctx.fillStyle = r.colorHex;
    /* Como `textLength` del SVG: el renglón mide EXACTAMENTE su ancho. */
    const medido = ctx.measureText(r.linea).width || 1;
    ctx.save();
    ctx.translate(r.x, r.base);
    ctx.scale(r.anchoPx / medido, 1);
    ctx.fillText(r.linea, 0, 0);
    ctx.restore();
  }
  const d = ctx.getImageData(0, 0, l.anchoPx, l.altoPx);
  limpiarAlfa(d.data, paletaDelTexto(t));
  ctx.putImageData(d, 0, 0);
  return c;
}

async function fuentesListas(t: TextoABordar) {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    await Promise.all(
      t.renglones.map((r) => document.fonts.load(`700 16px ${familiaReal(r.familia)}`, r.linea)),
    );
    await document.fonts.ready;
  } catch {
    /* Sin la fuente: la del sistema (la misma que usaría el SVG). */
  }
}

/** El texto a su medida física, en RGBA con alfa limpio. */
export async function rasterizarTexto(t: TextoABordar): Promise<ImagenRgba | null> {
  if (!hayCanvas()) return null;
  await fuentesListas(t);
  const c = dibujar(t);
  if (!c) return null;
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
  return { data: d.data, width: c.width, height: c.height };
}

const URLS = new CacheAcotada<Promise<string | null>>(TOPE_CACHE_TEXTO);

/** El texto rasterizado como data: URL PNG, para `BordadoRealista` (que lo pasa
 *  al worker y guarda el bordado en memoria y en el almacén del navegador).
 *  Misma llave → misma cadena → mismo bordado sin recalcular. */
export function urlDelTexto(t: TextoABordar): Promise<string | null> {
  const llave = llaveDelTexto(t);
  const hay = URLS.get(llave);
  if (hay) return hay;
  const p = (async () => {
    if (!hayCanvas()) return null;
    await fuentesListas(t);
    return dibujar(t)?.toDataURL("image/png") ?? null;
  })();
  URLS.set(llave, p);
  return p;
}

const BORDADOS = new CacheAcotada<BordadoIluminado & { ms: number }>(TOPE_CACHE_TEXTO);

/** Rasteriza y pasa por el motor de bordado (satín) en este hilo. Cacheado por
 *  (texto, letra, hilo, tamaño). Para medir y para quien no use el worker. */
export async function textoABordado(
  t: TextoABordar,
  luzGrados = -135,
): Promise<(BordadoIluminado & { ms: number }) | null> {
  const llave = `${llaveDelTexto(t)}|${luzGrados}`;
  const hay = BORDADOS.get(llave);
  if (hay) return hay;
  const img = await rasterizarTexto(t);
  const l = lienzoDelTexto(t);
  if (!img || !l) return null;
  const t0 = performance.now();
  const r = bordadoRealista(img, {
    tecnica: "bordado",
    paleta: paletaDelTexto(t),
    mmPorPx: l.mmPorPx,
    pasoHiloMm: PASO_HILO_TEXTO_MM,
    luzGrados,
  });
  const res = { ...r, ms: Math.round(performance.now() - t0) };
  BORDADOS.set(llave, res);
  return res;
}
