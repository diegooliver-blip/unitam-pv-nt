import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  bordadoRealista,
  PASO_HILO_VISTA_MM,
  type ColorRgb,
  type Tecnica,
} from "./bordado-realista";
import type { MensajeAlBordado, MensajeDelBordado } from "./bordado-realista-worker";

/* ── El puente DOM de `bordado-realista.ts` ──────────────────────────────
 *
 * UN SOLO CÁLCULO POR LOGOTIPO Y MEDIDA (Diego, 2026-10-29: «haces el trabajo
 * de renderizarlo sólo 1 vez cuando personalizas los logotipos nuevos y
 * después ya sólo jalas ese bordado»). La capa no depende de dónde ni de qué
 * tan grande se vea: se calcula a `PX_POR_MM` de la medida real, una vez, y
 * la usan la tarjeta del resultado, el visor, su lupa, la hoja del pedido y
 * sus 4 vistas. Se guarda en memoria y en el almacén del navegador (Cache
 * API): al volver a la pantalla, o al recargar, ya no se calcula.
 *
 * Todo lo caro va en un worker (leer los píxeles, calcular y comprimir el
 * PNG); la pantalla sólo decodifica el arte (`createImageBitmap`) y
 * pinta el resultado.
 *
 * LAS CAPAS VAN COMO <img>, NO COMO <canvas> (Diego, 2026-10-28: «se
 * distorsiona mucho viéndolo desde lejos»): Chrome achica un canvas sin
 * suavizar y el hilo se volvía dientes de sierra; a una imagen la achica con
 * filtro.
 *
 * Mientras calcula se ve `alterno` (la composición de siempre). Si el arte no
 * se deja leer —otro dominio sin CORS, imagen rota— se queda `alterno` y se
 * marca `data-realista="no"`: no se finge un bordado que no se calculó. */

/** Resolución de la capa: px por mm de la medida real. Con el hilo de 3.5 mm
 *  son ~20 px por hilo, nítido también en la lupa ×3. */
const PX_POR_MM = 6;
const LADO_MIN = 384;
const LADO_MAX = 1400;
/** Tope con densidad propia (`pxPorMm`): un nombre de 12 cm a 20 px/mm. */
const LADO_MAX_PROPIA = 2400;
/** Sin medida: este lado. */
const LADO_SIN_MEDIDA = 640;
/** Cambia si cambia el cálculo: lo guardado con otra versión no se usa. */
const VERSION = `v3-${PASO_HILO_VISTA_MM}`;
const ALMACEN = `bordado-realista-${VERSION}`;
const TOPE_ALMACEN = 300;

type Resultado = {
  urlHilo: string;
  urlEntorno: string;
  /** Tamaño de la capa del hilo, en px; el entorno lleva `margen` por lado. */
  ancho: number;
  alto: number;
  margen: number;
  ms: number;
};

/* Lo ya resuelto, para pintarlo en el primer render sin parpadeo. */
const LISTOS = new Map<string, Resultado>();
const EN_CURSO = new Map<string, Promise<Resultado>>();

/** Huella de 64 bits del arte completo (un data: URL pesa megas: no se usa
 *  como llave tal cual). Memorizada por cadena. */
const HUELLAS = new Map<string, string>();
function huella(src: string): string {
  const hay = HUELLAS.get(src);
  if (hay) return hay;
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ src.length;
  for (let i = 0; i < src.length; i++) {
    const c = src.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 15);
  }
  const h = `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
  if (HUELLAS.size > 200) HUELLAS.clear();
  HUELLAS.set(src, h);
  return h;
}

function llaveDe(
  src: string,
  tecnica: Tecnica,
  luzGrados: number,
  anchoMm: number | undefined,
  paleta: ColorRgb[] | undefined,
  pasoHiloMm?: number,
  pxPorMm?: number,
) {
  return [
    huella(src),
    tecnica,
    luzGrados,
    anchoMm?.toFixed(1) ?? "",
    paleta?.map((c) => `${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)}`).join(";") ?? "",
    ...(pasoHiloMm ? [`h${pasoHiloMm}`] : []),
    ...(pxPorMm ? [`d${pxPorMm}`] : []),
  ].join("|");
}

function cargar(src: string): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    const img = new Image();
    if (!src.startsWith("data:") && !src.startsWith("blob:")) img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolver(img);
    img.onerror = () => rechazar(new Error("no cargó la imagen"));
    img.src = src;
  });
}

/* ── Los workers: hasta dos para toda la página ──────────────────────── */

let workers: Worker[] | null | undefined;
let turno = 0;
let siguienteId = 1;
const pendientes = new Map<number, (m: MensajeDelBordado) => void>();

function unWorker(): Worker | null {
  if (workers === undefined) {
    try {
      const cuantos = Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1));
      workers = Array.from({ length: cuantos }, () => {
        const w = new Worker(new URL("./bordado-realista-worker.ts", import.meta.url), {
          type: "module",
        });
        w.onmessage = (ev: MessageEvent<MensajeDelBordado>) => {
          const listo = pendientes.get(ev.data.id);
          pendientes.delete(ev.data.id);
          listo?.(ev.data);
        };
        /* Un worker que se cae (módulo que no carga, memoria) no contesta
         * nunca: sin esto, el bordado se quedaba esperando para siempre. Se
         * sueltan los pedidos en curso —caen al hilo de la pantalla— y los
         * siguientes ya no usan workers. */
        w.onerror = (ev) => {
          ev.preventDefault();
          console.warn(`[bordado] el worker falló: ${ev.message || "sin detalle"}`);
          for (const x of workers ?? []) x.terminate();
          workers = null;
          const enCurso = [...pendientes.entries()];
          pendientes.clear();
          for (const [id, listo] of enCurso) listo({ id, ok: false, motivo: "worker caído" });
        };
        return w;
      });
    } catch {
      workers = null;
    }
  }
  if (!workers?.length) return null;
  return workers[turno++ % workers.length]!;
}

type Capas = Omit<Extract<MensajeDelBordado, { ok: true }>, "id" | "ok">;
type Pedido = Omit<MensajeAlBordado, "id" | "imagen" | "ancho" | "alto">;

/** Sin worker (o si falla): lo mismo en el hilo de la pantalla. */
async function calcularAqui(img: HTMLImageElement, w: number, h: number, m: Pedido) {
  const t0 = performance.now();
  const lienzo = document.createElement("canvas");
  lienzo.width = w;
  lienzo.height = h;
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("sin contexto 2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  const r = bordadoRealista(ctx.getImageData(0, 0, w, h), m);
  const aPng = (bytes: Uint8ClampedArray, bw: number, bh: number) => {
    const c = document.createElement("canvas");
    c.width = bw;
    c.height = bh;
    const x = c.getContext("2d")!;
    const d = x.createImageData(bw, bh);
    d.data.set(bytes);
    x.putImageData(d, 0, 0);
    return new Promise<Blob>((ok, mal) =>
      c.toBlob((b) => (b ? ok(b) : mal(new Error("sin PNG"))), "image/png"),
    );
  };
  const [hilo, entorno] = await Promise.all([
    aPng(r.hilo, w, h),
    aPng(r.entorno, r.anchoEntorno, r.altoEntorno),
  ]);
  return {
    hilo,
    entorno,
    anchoEntorno: r.anchoEntorno,
    altoEntorno: r.altoEntorno,
    margen: r.margen,
    ms: Math.round(performance.now() - t0),
  } satisfies Capas;
}

async function calcular(img: HTMLImageElement, w: number, h: number, m: Pedido): Promise<Capas> {
  const worker = unWorker();
  if (!worker || typeof createImageBitmap !== "function") return calcularAqui(img, w, h, m);
  try {
    const imagen = await createImageBitmap(img);
    const r = await new Promise<MensajeDelBordado>((resolver) => {
      const id = siguienteId++;
      pendientes.set(id, resolver);
      worker.postMessage({ ...m, id, imagen, ancho: w, alto: h } satisfies MensajeAlBordado, [
        imagen,
      ]);
    });
    if (!r.ok) throw new Error(r.motivo);
    return r;
  } catch {
    return calcularAqui(img, w, h, m);
  }
}

/* ── El almacén del navegador ─────────────────────────────────────────── */

let almacen: Promise<Cache | null> | undefined;
function elAlmacen(): Promise<Cache | null> {
  almacen ??=
    typeof caches === "undefined"
      ? Promise.resolve(null)
      : caches
          .open(ALMACEN)
          .then(async (c) => {
            /* Lo de versiones anteriores ya no sirve; y sólo los últimos. */
            for (const k of await caches.keys())
              if (k.startsWith("bordado-realista-") && k !== ALMACEN) void caches.delete(k);
            const guardadas = await c.keys();
            for (const r of guardadas.slice(0, Math.max(0, guardadas.length - TOPE_ALMACEN)))
              void c.delete(r);
            return c;
          })
          .catch(() => null);
  return almacen;
}

const ruta = (llave: string, capa: string) => `/__bordado/${encodeURIComponent(llave)}/${capa}.png`;

async function guardado(llave: string): Promise<Capas | null> {
  const c = await elAlmacen();
  if (!c) return null;
  try {
    const [hilo, entorno] = await Promise.all([
      c.match(ruta(llave, "hilo")),
      c.match(ruta(llave, "entorno")),
    ]);
    const meta = hilo?.headers.get("x-bordado");
    if (!hilo || !entorno || !meta) return null;
    const m = JSON.parse(meta) as Pick<Capas, "anchoEntorno" | "altoEntorno" | "margen">;
    return { ...m, hilo: await hilo.blob(), entorno: await entorno.blob(), ms: 0 };
  } catch {
    return null;
  }
}

async function guardar(llave: string, r: Capas) {
  const c = await elAlmacen();
  if (!c) return;
  const meta = JSON.stringify({
    anchoEntorno: r.anchoEntorno,
    altoEntorno: r.altoEntorno,
    margen: r.margen,
  });
  try {
    /* El entorno primero: el hilo (con la medida) marca que ya está todo. */
    await c.put(
      ruta(llave, "entorno"),
      new Response(r.entorno, { headers: { "content-type": "image/png" } }),
    );
    await c.put(
      ruta(llave, "hilo"),
      new Response(r.hilo, { headers: { "content-type": "image/png", "x-bordado": meta } }),
    );
  } catch {
    /* Sin espacio o sin permiso: se queda sólo en memoria. */
  }
}

/* ── Preparar (o tomar de la caché) ──────────────────────────────────── */

/** Una URL de blob ya decodificada: al cambiar el `alterno` por la capa no
 *  queda un cuadro en blanco. */
async function aUrlLista(b: Blob): Promise<string> {
  const url = URL.createObjectURL(b);
  const img = new Image();
  img.src = url;
  await img.decode().catch(() => undefined);
  return url;
}

function resultadoDe(
  llave: string,
  src: string,
  tecnica: Tecnica,
  luzGrados: number,
  anchoMm: number | undefined,
  paleta: ColorRgb[] | undefined,
  pasoHiloMm?: number,
  pxPorMm?: number,
): Promise<Resultado> {
  const hay = EN_CURSO.get(llave);
  if (hay) return hay;
  const promesa = (async () => {
    let capas = await guardado(llave);
    if (!capas) {
      const img = await cargar(src);
      const nw = img.naturalWidth || 1;
      const nh = img.naturalHeight || 1;
      const lado = Math.max(nw, nh);
      const ladoMm = anchoMm ? (anchoMm * lado) / nw : undefined;
      /* Con densidad propia (el texto, 2026-11-23) no se topa al mínimo ni al
       * máximo del logotipo: la letra necesita ≥ 20 px/mm para que se lea la
       * puntada de satín. */
      const res = ladoMm
        ? pxPorMm
          ? Math.round(Math.min(LADO_MAX_PROPIA, ladoMm * pxPorMm))
          : Math.round(Math.min(LADO_MAX, Math.max(LADO_MIN, ladoMm * PX_POR_MM)))
        : LADO_SIN_MEDIDA;
      const w = Math.max(1, Math.round((nw * res) / lado));
      const h = Math.max(1, Math.round((nh * res) / lado));
      capas = await calcular(img, w, h, {
        tecnica,
        paleta,
        mmPorPx: anchoMm ? anchoMm / w : undefined,
        pasoHiloMm,
        luzGrados,
      });
      void guardar(llave, capas);
    }
    const [urlHilo, urlEntorno] = await Promise.all([
      aUrlLista(capas.hilo),
      aUrlLista(capas.entorno),
    ]);
    const r: Resultado = {
      urlHilo,
      urlEntorno,
      ancho: capas.anchoEntorno - 2 * capas.margen,
      alto: capas.altoEntorno - 2 * capas.margen,
      margen: capas.margen,
      ms: capas.ms,
    };
    LISTOS.set(llave, r);
    return r;
  })();
  promesa.catch(() => EN_CURSO.delete(llave));
  EN_CURSO.set(llave, promesa);
  return promesa;
}

export function BordadoRealista({
  src,
  tecnica = "bordado",
  luzGrados = -135,
  anchoMm,
  paleta,
  pasoHiloMm,
  pxPorMm,
  alterno,
}: {
  src: string;
  tecnica?: Tecnica;
  luzGrados?: number;
  /** Ancho real del bordado en mm: fija el grosor del hilo y el satín/tatami. */
  anchoMm?: number | undefined;
  /** Colores de las áreas del mapa de hilos, si ya lo hay. */
  paleta?: ColorRgb[] | undefined;
  /** Grosor del hilo en la vista, en mm (por omisión el del logotipo). */
  pasoHiloMm?: number | undefined;
  /** Densidad propia del cálculo, px por mm (por omisión la del logotipo). */
  pxPorMm?: number | undefined;
  /** Lo que se ve mientras calcula o si el arte no se deja leer. */
  alterno: ReactNode;
}) {
  const llave = llaveDe(src, tecnica, luzGrados, anchoMm, paleta, pasoHiloMm, pxPorMm);
  const [estado, setEstado] = useState<{ llave: string; res: Resultado | null; fallo: boolean }>(
    () => ({ llave, res: LISTOS.get(llave) ?? null, fallo: false }),
  );

  useEffect(() => {
    if (LISTOS.has(llave)) return;
    let vivo = true;
    resultadoDe(llave, src, tecnica, luzGrados, anchoMm, paleta, pasoHiloMm, pxPorMm)
      .then((res) => vivo && setEstado({ llave, res, fallo: false }))
      .catch(() => vivo && setEstado({ llave, res: null, fallo: true }));
    return () => {
      vivo = false;
    };
    // La llave ya resume src, técnica, luz, medida y paleta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llave]);

  const nuevo = LISTOS.get(llave) ?? (estado.llave === llave ? estado.res : null);
  /* Al cambiar SÓLO la densidad (el texto al acercar) se sigue viendo la capa
   * anterior mientras llega la nueva: no se regresa al dibujo plano. */
  const ultima = useRef<{ base: string; res: Resultado } | null>(null);
  const base = llave.replace(/\|d[\d.]+$/, "");
  if (nuevo) ultima.current = { base, res: nuevo };
  else if (ultima.current && ultima.current.base !== base) ultima.current = null;
  const res = nuevo ?? ultima.current?.res ?? null;
  const fallo = estado.llave === llave && estado.fallo;
  /* El arte de origen, a la mano de la prueba de fidelidad (v74) sin ponerlo
   * en el DOM: un data: URL pesa megas. */
  const conArte = (el: HTMLDivElement | null) => {
    if (el) Object.assign(el, { arteDeOrigen: src });
  };
  if (!res)
    return (
      <div ref={conArte} data-realista={fallo ? "no" : "calculando"} className="relative">
        {alterno}
      </div>
    );

  const mx = (res.margen / res.ancho) * 100;
  const my = (res.margen / res.alto) * 100;
  return (
    <div
      ref={conArte}
      data-realista="si"
      data-tecnica={tecnica}
      data-ms={res.ms}
      data-res={Math.max(res.ancho, res.alto)}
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
          /* En línea: una regla `algo img {…}` de afuera no le cambia la
           * escala a una sola capa (la hoja pintaba cada letra doble). */
          maxWidth: "none",
          maxHeight: "none",
          objectFit: "fill",
        }}
      />
      <img
        src={res.urlHilo}
        alt=""
        aria-hidden
        draggable={false}
        data-capa="hilo"
        width={res.ancho}
        height={res.alto}
        className="relative block h-auto w-full"
        style={{ width: "100%", height: "auto", maxWidth: "none", maxHeight: "none" }}
      />
    </div>
  );
}

/* El control de luz («Arrastra la luz para ver el brillo del hilo») y el botón
 * «Comparar con el original» se quitaron el 2026-10-20 (Diego): sólo los
 * montaba 4.3 (`Modelado.tsx`) y ya no se ofrecen. */
