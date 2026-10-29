import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  bordadoRealista,
  type BordadoIluminado,
  type ColorRgb,
  type Tecnica,
} from "./bordado-realista";
import type { MensajeAlBordado, MensajeDelBordado } from "./bordado-realista-worker";

/* ── El puente DOM de `bordado-realista.ts` ──────────────────────────────
 *
 * Lee el arte en un canvas a la resolución que de verdad se va a ver (el
 * ancho en pantalla × densidad, y al menos lo que pide la escala real para
 * que de cerca se vean los hilos), lee la luz baja-frecuencia de la foto de
 * la prenda bajo el logotipo, y manda todo al worker. Enseña dos capas: el
 * entorno (sombra y fruncido, debajo y un poco más grande) y el hilo (mismo
 * tamaño y misma forma que el arte).
 *
 * LAS CAPAS VAN COMO <img>, NO COMO <canvas> (Diego, 2026-10-28: «se
 * distorsiona mucho viéndolo desde lejos»). La capa se calcula grande para la
 * lupa y en pantalla se ve 3–4 veces más chica; Chrome achica un canvas sin
 * suavizar y el hilo se volvía dientes de sierra, y a una imagen la achica con
 * filtro. Medido en Chromium con la misma capa a 200 px.
 *
 * Mientras calcula se ve `alterno` (la composición de siempre). Si el arte no
 * se deja leer —otro dominio sin CORS, imagen rota— se queda `alterno` y se
 * marca `data-realista="no"`: no se finge un bordado que no se calculó. */

type Resultado = BordadoIluminado & {
  ms: number;
  res: number;
  urlHilo: string;
  urlEntorno: string;
};

const CACHE = new Map<string, Promise<Resultado>>();
const TOPE_CACHE = 16;

function cargar(src: string): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    const img = new Image();
    if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolver(img);
    img.onerror = () => rechazar(new Error("no cargó la imagen"));
    img.src = src;
  });
}

/* ── El worker, uno para toda la página ──────────────────────────────── */

let worker: Worker | null | undefined;
let siguienteId = 1;
const pendientes = new Map<number, (m: MensajeDelBordado) => void>();

function elWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL("./bordado-realista-worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (ev: MessageEvent<MensajeDelBordado>) => {
      const listo = pendientes.get(ev.data.id);
      pendientes.delete(ev.data.id);
      listo?.(ev.data);
    };
    worker.onerror = () => {
      /* Si el worker muere, lo pendiente se calcula en el hilo principal. */
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

function calcular(m: Omit<MensajeAlBordado, "id">): Promise<BordadoIluminado & { ms: number }> {
  const enHilo = () => {
    const t0 = performance.now();
    const r = bordadoRealista(
      { data: m.pixeles, width: m.ancho, height: m.alto },
      {
        tecnica: m.tecnica,
        paleta: m.paleta,
        mmPorPx: m.mmPorPx,
        luzGrados: m.luzGrados,
        luzPrenda: m.luzPrenda,
      },
    );
    return { ...r, ms: Math.round(performance.now() - t0) };
  };
  const w = elWorker();
  if (!w) return Promise.resolve().then(enHilo);
  return new Promise((resolver, rechazar) => {
    const id = siguienteId++;
    pendientes.set(id, (r) => (r.ok ? resolver(r) : rechazar(new Error(r.motivo))));
    w.postMessage({ ...m, id } satisfies MensajeAlBordado);
  }).catch(() => enHilo()) as Promise<BordadoIluminado & { ms: number }>;
}

/* ── La luz de la foto bajo el logotipo ──────────────────────────────── */

/** Dónde cae el logotipo en la caja de la foto (que la cubre, object-cover). */
export type EnLaPrenda = {
  /** La foto de la prenda (la misma que está detrás). */
  src: string;
  /** Centro del logotipo, en fracción del ancho y del alto de la caja. */
  cx: number;
  cy: number;
  /** Ancho del logotipo en fracción del ancho de la caja. */
  ancho: number;
  /** Ancho / alto de la caja de la foto. */
  aspecto: number;
};

/** Campo ancho×alto (≈ 1) con la luz baja-frecuencia de la foto bajo el
 *  logotipo, relativa a la tela de alrededor: los pliegues y la sombra de la
 *  prenda, no su color (una polo marino no oscurece el hilo). */
async function luzDeLaPrenda(
  prenda: EnLaPrenda,
  w: number,
  h: number,
): Promise<Float32Array | undefined> {
  const foto = await cargar(prenda.src);
  const iw = foto.naturalWidth;
  const ih = foto.naturalHeight;
  if (!iw || !ih) return undefined;
  const H = 1 / prenda.aspecto;
  const s = Math.max(1 / iw, H / ih);
  const ox = (1 - iw * s) / 2;
  const oy = (H - ih * s) / 2;
  const aw = prenda.ancho;
  const ah = (aw * h) / w;
  const x0 = (prenda.cx - aw / 2 - ox) / s;
  const y0 = (prenda.cy * H - ah / 2 - oy) / s;
  const sw = aw / s;
  const sh = ah / s;
  const N = 24;
  const nh = Math.max(4, Math.round((N * h) / w));
  const lienzo = document.createElement("canvas");
  lienzo.width = N * 3;
  lienzo.height = nh * 3;
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  if (!ctx) return undefined;
  /* Tres veces el recuadro: el centro es el logotipo, el resto la referencia. */
  ctx.drawImage(foto, x0 - sw, y0 - sh, sw * 3, sh * 3, 0, 0, N * 3, nh * 3);
  const px = ctx.getImageData(0, 0, N * 3, nh * 3).data;
  const lum = (i: number) => 0.2126 * px[i]! + 0.7152 * px[i + 1]! + 0.0722 * px[i + 2]!;
  let ref = 0;
  let cuenta = 0;
  for (let i = 0; i < px.length; i += 4) {
    ref += lum(i);
    cuenta++;
  }
  ref = Math.max(6, ref / cuenta);
  const chico = new Float32Array(N * nh);
  for (let y = 0; y < nh; y++)
    for (let x = 0; x < N; x++) {
      const i = ((y + nh) * N * 3 + x + N) * 4;
      chico[y * N + x] = Math.max(0.72, Math.min(1.12, (lum(i) / ref) ** 0.8));
    }
  const campo = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = Math.max(0, Math.min(nh - 1.001, ((y + 0.5) / h) * nh - 0.5));
    const y0i = Math.floor(fy);
    const ty = fy - y0i;
    for (let x = 0; x < w; x++) {
      const fx = Math.max(0, Math.min(N - 1.001, ((x + 0.5) / w) * N - 0.5));
      const x0i = Math.floor(fx);
      const tx = fx - x0i;
      const a = chico[y0i * N + x0i]!;
      const b = chico[y0i * N + x0i + 1]!;
      const c = chico[(y0i + 1) * N + x0i]!;
      const d = chico[(y0i + 1) * N + x0i + 1]!;
      campo[y * w + x] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
    }
  }
  return campo;
}

/* ── Preparar (o tomar de la caché) ──────────────────────────────────── */

function firma(src: string) {
  return src.length > 200 ? `${src.slice(0, 120)}…${src.length}…${src.slice(-60)}` : src;
}

function resultadoDe(
  src: string,
  objetivo: number,
  tope: number,
  tecnica: Tecnica,
  luzGrados: number,
  anchoMm: number | undefined,
  paleta: ColorRgb[] | undefined,
  prenda: EnLaPrenda | undefined,
): Promise<Resultado> {
  const llave = [
    firma(src),
    objetivo,
    tope,
    tecnica,
    luzGrados,
    anchoMm?.toFixed(1) ?? "",
    paleta?.map((c) => `${c.r},${c.g},${c.b}`).join(";") ?? "",
    prenda
      ? `${firma(prenda.src)}@${prenda.cx.toFixed(3)},${prenda.cy.toFixed(3)},${prenda.ancho.toFixed(3)},${prenda.aspecto.toFixed(3)}`
      : "",
  ].join("|");
  const hay = CACHE.get(llave);
  if (hay) return hay;
  const promesa = cargar(src).then(async (img) => {
    const nw = img.naturalWidth || 1;
    const nh = img.naturalHeight || 1;
    const lado = Math.max(nw, nh);
    /* Escala real: con la medida, al menos ~9 px por mm (TrueView usa 5) para
     * que en la lupa se vean los hilos; nunca más que el tope. Ampliar un arte
     * chico no cambia su forma: es lo mismo que hace el navegador al verlo. */
    const ladoMm = anchoMm ? (anchoMm * lado) / nw : undefined;
    const res = Math.round(Math.min(tope, Math.max(256, objetivo, ladoMm ? ladoMm * 9 : 0)));
    const k = res / lado;
    const w = Math.max(1, Math.round(nw * k));
    const h = Math.max(1, Math.round(nh * k));
    const lienzo = document.createElement("canvas");
    lienzo.width = w;
    lienzo.height = h;
    const ctx = lienzo.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("sin contexto 2d");
    ctx.drawImage(img, 0, 0, w, h);
    const datos = ctx.getImageData(0, 0, w, h);
    const luzPrenda = prenda ? await luzDeLaPrenda(prenda, w, h).catch(() => undefined) : undefined;
    const r = await calcular({
      llave: llave + `|${w}x${h}`,
      ancho: w,
      alto: h,
      pixeles: datos.data,
      tecnica,
      paleta,
      mmPorPx: anchoMm ? anchoMm / w : undefined,
      luzGrados,
      luzPrenda,
    });
    const [urlHilo, urlEntorno] = await Promise.all([
      aUrl(r.hilo, w, h),
      aUrl(r.entorno, r.anchoEntorno, r.altoEntorno),
    ]);
    return { ...r, res: Math.max(w, h), urlHilo, urlEntorno };
  });
  promesa.catch(() => CACHE.delete(llave));
  CACHE.set(llave, promesa);
  if (CACHE.size > TOPE_CACHE) {
    const vieja = CACHE.keys().next().value!;
    CACHE.get(vieja)
      ?.then((r) => {
        URL.revokeObjectURL(r.urlHilo);
        URL.revokeObjectURL(r.urlEntorno);
      })
      .catch(() => undefined);
    CACHE.delete(vieja);
  }
  return promesa;
}

/** Bytes RGBA → PNG en memoria, para enseñarlo como <img>. */
function aUrl(bytes: Uint8ClampedArray, w: number, h: number): Promise<string> {
  const lienzo = document.createElement("canvas");
  lienzo.width = w;
  lienzo.height = h;
  const ctx = lienzo.getContext("2d");
  if (!ctx) return Promise.reject(new Error("sin contexto 2d"));
  const datos = ctx.createImageData(w, h);
  datos.data.set(bytes);
  ctx.putImageData(datos, 0, 0);
  return new Promise((resolver, rechazar) =>
    lienzo.toBlob(
      (b) => (b ? resolver(URL.createObjectURL(b)) : rechazar(new Error("sin PNG"))),
      "image/png",
    ),
  );
}

export function BordadoRealista({
  src,
  tecnica = "bordado",
  luzGrados = -135,
  resolucion = 480,
  anchoMm,
  prenda,
  paleta,
  alterno,
}: {
  src: string;
  tecnica?: Tecnica;
  luzGrados?: number;
  /** Tope del lado mayor, en px, al que se calcula (más = zoom nítido). */
  resolucion?: number;
  /** Ancho real del bordado en mm: fija el grosor del hilo y el satín/tatami. */
  anchoMm?: number | undefined;
  /** Dónde cae en la foto de la prenda, para recibir su luz. */
  prenda?: EnLaPrenda | undefined;
  /** Colores de las áreas del mapa de hilos, si ya lo hay. */
  paleta?: ColorRgb[];
  /** Lo que se ve mientras calcula o si el arte no se deja leer. */
  alterno: ReactNode;
}) {
  const [res, setRes] = useState<Resultado | null>(null);
  const [fallo, setFallo] = useState(false);
  const cajaRef = useRef<HTMLDivElement>(null);

  /* La paleta y la prenda llegan como objetos nuevos en cada render; su
   * contenido va en la llave. */
  const llavePaleta = JSON.stringify(paleta ?? null);
  const llavePrenda = JSON.stringify(prenda ?? null);
  useEffect(() => {
    let vivo = true;
    setFallo(false);
    /* Lo que de verdad ocupa en pantalla, con margen para acercar. Ancho de
     * maquetación (sin transformaciones): la lupa y el visor amplían con
     * `scale` y así reciben la misma capa de la caché, sin recalcular. */
    const medido = cajaRef.current?.offsetWidth ?? 0;
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const objetivo = Math.round((medido * dpr * 2.5) / 32) * 32;
    resultadoDe(src, objetivo, resolucion, tecnica, luzGrados, anchoMm, paleta, prenda)
      .then((r) => vivo && setRes(r))
      .catch(() => vivo && setFallo(true));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, resolucion, tecnica, luzGrados, anchoMm, llavePaleta, llavePrenda]);

  if (fallo || !res)
    return (
      <div ref={cajaRef} data-realista={fallo ? "no" : "calculando"} className="relative">
        {alterno}
      </div>
    );

  const w = res.anchoEntorno - 2 * res.margen;
  const h = res.altoEntorno - 2 * res.margen;
  const mx = (res.margen / w) * 100;
  const my = (res.margen / h) * 100;
  return (
    <div
      ref={cajaRef}
      data-realista="si"
      data-tecnica={tecnica}
      data-ms={res.ms}
      data-res={res.res}
      className="relative"
    >
      <img
        src={res.urlEntorno}
        alt=""
        aria-hidden
        draggable={false}
        className="pointer-events-none absolute max-w-none"
        style={{
          left: `${-mx}%`,
          top: `${-my}%`,
          width: `${100 + 2 * mx}%`,
          height: `${100 + 2 * my}%`,
        }}
      />
      <img
        src={res.urlHilo}
        alt=""
        aria-hidden
        draggable={false}
        data-capa="hilo"
        width={w}
        height={h}
        className="relative block h-auto w-full"
      />
    </div>
  );
}

/* El control de luz («Arrastra la luz para ver el brillo del hilo») y el botón
 * «Comparar con el original» se quitaron el 2026-10-20 (Diego): sólo los
 * montaba 4.3 (`Modelado.tsx`) y ya no se ofrecen. */
