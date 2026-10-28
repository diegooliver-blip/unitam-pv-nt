/* EL LADO DE LA PANTALLA del worker del TrueView (`trueview-worker.ts`).
 *
 * Lee el arte en un canvas (lado mayor `LADO_DE_COMPILACION`), lo manda al
 * worker transferido y espera el TrueView. Dos cachés:
 *
 *  - aquí, la promesa por (arte, ancho en mm, hilos, fondo, resolución): la
 *    misma composición vuelta a montar (4 vistas, visor, miniaturas) no
 *    vuelve a pedir nada;
 *  - en el worker, el diseño por (arte, ancho en mm, hilos, fondo): otra
 *    resolución sólo vuelve a pintar.
 *
 * NUNCA ROMPE LA VISTA. Si no hay Worker, si el worker truena o si tarda más
 * de `MS_TOPE`, la promesa se rechaza, quien la pidió se queda con la vista de
 * siempre y se avisa con `console.warn("[puntadas] …")`. */

import type { Colocacion, ResumenDePuntadas } from "@/lib/puntadas/desde-arte";

export type MensajeAlTrueView = {
  id: number;
  llave: string;
  /** Ausente si el worker ya digitalizó esta llave. */
  imagen?: { data: ArrayBuffer; width: number; height: number };
  anchoDeLaImagenMm: number;
  quitarFondo: boolean;
  dpi: number;
};

export type MensajeDelTrueView =
  | {
      tipo: "listo";
      id: number;
      data: ArrayBuffer;
      width: number;
      height: number;
      colocacion: Colocacion;
      resumen: ResumenDePuntadas;
      ms: { vector: number; puntadas: number; trueview: number };
    }
  | { tipo: "falta-imagen"; id: number }
  | { tipo: "error"; id: number; mensaje: string };

export type TrueViewListo = Extract<MensajeDelTrueView, { tipo: "listo" }> & {
  /** Del pedido a la respuesta, con la lectura del arte. */
  msTotal: number;
};

export type PedidoDeTrueView = {
  src: string;
  anchoDeLaImagenMm: number;
  quitarFondo: boolean;
  dpi: number;
  /** Los hilos del mapa, ya en texto (entran a la llave). */
  hilos: string;
};

/** Lado mayor al que se compila el arte. El vector sale de aquí; a 100 mm son
 *  4 px por mm, más fino que el hilo (0.4 mm). */
export const LADO_DE_COMPILACION = 400;
/** Más que esto y se queda la vista de siempre (la tablet no espera). */
export const MS_TOPE = 8000;

const aviso = (que: string) => console.warn(`[puntadas] ${que}`);

/** Huella corta de un texto largo (un data URL de un MB): FNV-1a sobre todo
 *  el texto, más su largo. */
export function huella(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${s.length.toString(36)}-${h.toString(36)}`;
}

export function llaveDelDiseno(p: Omit<PedidoDeTrueView, "dpi">): string {
  const mm = Math.round(p.anchoDeLaImagenMm * 2) / 2;
  return `${huella(p.src)}|${mm}|${p.hilos}|${p.quitarFondo ? "f" : "-"}`;
}

export function trueviewDisponible(): boolean {
  return typeof window !== "undefined" && typeof Worker !== "undefined";
}

let worker: Worker | null = null;
let siguiente = 0;
const pendientes = new Map<
  number,
  { listo: (m: MensajeDelTrueView) => void; falla: (e: Error) => void }
>();
/** Llaves que el worker vivo ya digitalizó (se olvidan si el worker muere). */
const enElWorker = new Set<string>();

function descartar(motivo: string) {
  worker?.terminate();
  worker = null;
  enElWorker.clear();
  const todos = [...pendientes.values()];
  pendientes.clear();
  for (const p of todos) p.falla(new Error(motivo));
}

function elWorker(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./trueview-worker.ts", import.meta.url), {
    type: "module",
    name: "trueview-worker",
  });
  w.onerror = (ev) => {
    ev.preventDefault();
    descartar(`el worker falló: ${ev.message || "sin detalle"}`);
  };
  w.onmessageerror = () => descartar("un mensaje del worker no se pudo leer");
  w.onmessage = (ev: MessageEvent<MensajeDelTrueView>) => {
    const p = pendientes.get(ev.data.id);
    if (!p) return;
    pendientes.delete(ev.data.id);
    p.listo(ev.data);
  };
  worker = w;
  return w;
}

function cargar(src: string): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    const img = new Image();
    if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolver(img);
    img.onerror = () => rechazar(new Error("no cargó el arte"));
    img.src = src;
  });
}

async function leerArte(
  src: string,
): Promise<{ data: ArrayBuffer; width: number; height: number }> {
  const img = await cargar(src);
  const lado = Math.max(img.naturalWidth, img.naturalHeight) || 1;
  const k = Math.min(1, LADO_DE_COMPILACION / lado);
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const h = Math.max(1, Math.round(img.naturalHeight * k));
  const lienzo = document.createElement("canvas");
  lienzo.width = w;
  lienzo.height = h;
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("sin contexto 2d");
  ctx.drawImage(img, 0, 0, w, h);
  const datos = ctx.getImageData(0, 0, w, h);
  return { data: datos.data.buffer as ArrayBuffer, width: w, height: h };
}

function enviar(m: MensajeAlTrueView): Promise<MensajeDelTrueView> {
  return new Promise((listo, falla) => {
    pendientes.set(m.id, { listo, falla });
    elWorker().postMessage(m, m.imagen ? [m.imagen.data] : []);
  });
}

async function calcular(p: PedidoDeTrueView, sigue: () => boolean): Promise<TrueViewListo> {
  const t0 = performance.now();
  const llave = llaveDelDiseno(p);
  const base = {
    llave,
    anchoDeLaImagenMm: p.anchoDeLaImagenMm,
    quitarFondo: p.quitarFondo,
    dpi: p.dpi,
  };
  let r: MensajeDelTrueView | null = null;
  if (enElWorker.has(llave)) {
    siguiente += 1;
    r = await enviar({ ...base, id: siguiente });
  }
  if (!r || r.tipo === "falta-imagen") {
    const imagen = await leerArte(p.src);
    /* Si el reloj ya se rindió, no se ocupa el worker nuevo con esto. */
    if (!sigue()) throw new Error("tardó demasiado");
    siguiente += 1;
    r = await enviar({ ...base, id: siguiente, imagen });
  }
  if (r.tipo === "error") throw new Error(r.mensaje);
  if (r.tipo !== "listo") throw new Error("el worker no devolvió el TrueView");
  enElWorker.add(llave);
  return { ...r, msTotal: performance.now() - t0 };
}

const CACHE = new Map<string, Promise<TrueViewListo>>();
const TOPE_CACHE = 32;

/** El TrueView de un arte, de la caché o del worker. Rechaza (y avisa) si no
 *  hay worker, si falla o si pasa de `MS_TOPE`. */
export function pedirTrueView(p: PedidoDeTrueView): Promise<TrueViewListo> {
  const llave = `${llaveDelDiseno(p)}|${p.dpi}`;
  const hay = CACHE.get(llave);
  if (hay) return hay;
  if (!trueviewDisponible()) {
    aviso("este navegador no tiene Web Worker: se queda la vista de siempre.");
    return Promise.reject(new Error("sin Worker"));
  }
  const promesa = enFila(() => conTope(p));
  promesa.catch(() => CACHE.delete(llave));
  CACHE.set(llave, promesa);
  if (CACHE.size > TOPE_CACHE) CACHE.delete(CACHE.keys().next().value!);
  return promesa;
}

/* UNO A LA VEZ. Las 4 vistas y las miniaturas piden varios logotipos juntos;
 * el worker los haría en fila de todos modos, y con el reloj corriendo desde
 * el pedido el último de la fila «tardaría» 8 s sin haber empezado. Así el
 * reloj de cada uno corre sólo mientras es su turno. */
let fila: Promise<unknown> = Promise.resolve();
function enFila<T>(f: () => Promise<T>): Promise<T> {
  const turno = fila.then(f, f);
  fila = turno.catch(() => undefined);
  return turno;
}

function conTope(p: PedidoDeTrueView): Promise<TrueViewListo> {
  return new Promise<TrueViewListo>((listo, falla) => {
    let vivo = true;
    const reloj = setTimeout(() => {
      vivo = false;
      aviso(`el TrueView tardó más de ${MS_TOPE / 1000} s: se queda la vista de siempre.`);
      /* Un worker que no contesta en 8 s está atorado con algo: se tira, y el
       * siguiente pedido arranca uno limpio. */
      descartar("tardó demasiado");
      falla(new Error("tardó demasiado"));
    }, MS_TOPE);
    calcular(p, () => vivo).then(
      (r) => {
        clearTimeout(reloj);
        listo(r);
      },
      (e: unknown) => {
        clearTimeout(reloj);
        const motivo = e instanceof Error ? e.message : String(e);
        if (motivo !== "tardó demasiado")
          aviso(`no se pudo calcular el TrueView (${motivo}): se queda la vista de siempre.`);
        falla(e instanceof Error ? e : new Error(motivo));
      },
    );
  });
}
