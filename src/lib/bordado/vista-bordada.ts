/* LA VISTA BORDADA HD (Diego, 2026-11-13: «extremadamente HD su resolución de
 * bordado, viéndose los hilos del bordado del logotipo, y como el 3D»).
 *
 * Adaptador entre las pantallas y las piezas de `src/lib/bordado/`:
 *
 *   arte ─► worker (clasifica) ─┬─ Wilcom / escaneo sobre tela clara ─► quitarTela ─► <img>
 *                               ├─ Wilcom sobre tela de COLOR ─► null (lo de hoy; no se inventa)
 *                               └─ plano / foto ─► renderBordadoHD(arte, hilos, medida) ─► <img>
 *
 * - Sólo VISUAL. El arte que viaja al NT, los montos y la evidencia de la
 *   firma no cambian (ver «La firma» abajo).
 * - Caché en MEMORIA por (arte, hilos, medida, lado), con referencias: la
 *   poda nunca revoca la URL de un logotipo que sigue en pantalla.
 * - Nunca se guarda en el
 *   borrador ni en localStorage: un PNG HD pesa megas.
 * - Hasta 2 trabajos a la vez para toda la página (la tablet no se traba).
 * - Si el motor o el worker fallan (o no compilan), devuelve null y la
 *   pantalla se queda con lo de hoy: degrada, no rompe.
 *
 * LA FIRMA: la huella de lo que firma el cliente (`huellaDeBordado`,
 * `paramsDeLaFirma`) sale del arte y de sus parámetros (logo, medida, hilos,
 * fondo), y la captura de evidencia (`capturarPosicion`) dibuja el ARTE, no
 * esta capa. La vista HD llega tarde y en un bitmap que depende del
 * navegador; si entrara en la huella, la misma firma daría hashes distintos
 * y se invalidaría sola. Por eso esta capa queda fuera de la evidencia. */

export type CaminoBordado = "tela" | "motor";
export type VistaBordadaHD = {
  url: string;
  clase: string;
  camino: CaminoBordado;
  ancho: number;
  alto: number;
};

/** Lados posibles de la capa: pocos escalones para que la caché pegue. */
const ESCALONES = [512, 1024, 1536, 2048] as const;
export function ladoParaPantalla(pxEnPantalla: number, dpr = 1): number {
  const pedido = Math.max(1, pxEnPantalla) * Math.max(1, dpr) * 2;
  return ESCALONES.find((e) => e >= pedido) ?? 2048;
}

/* ── Semáforo: 2 trabajos a la vez ──────────────────────────────────── */
const MAX_A_LA_VEZ = 2;
let activos = 0;
const cola: Array<() => void> = [];
/* EL MÁS NUEVO PRIMERO (2026-11-24, v74): la cola era FIFO y la prenda recién
 * generada esperaba ~3 s detrás de vistas que se pidieron antes y que ya nadie
 * enseña. Lo último que se pidió es lo que está en pantalla. */
async function turno<T>(f: () => Promise<T>): Promise<T> {
  if (activos >= MAX_A_LA_VEZ) await new Promise<void>((ok) => cola.push(ok));
  activos++;
  try {
    return await f();
  } finally {
    activos--;
    cola.pop()?.();
  }
}

/* ── Quién espera cada vista: sin nadie, se cancela ─────────────────── */
const INTERES = new Map<string, number>();
const CANCELAR = new Map<string, AbortController>();
function soltarInteres(llave: string) {
  const n = (INTERES.get(llave) ?? 1) - 1;
  if (n > 0) {
    INTERES.set(llave, n);
    return;
  }
  INTERES.delete(llave);
  /* Un microtick de gracia: un re-render que suelta y vuelve a pedir la misma
   * llave (StrictMode, cambio de props) no la cancela. */
  queueMicrotask(() => {
    if (INTERES.has(llave)) return;
    const c = CANCELAR.get(llave);
    if (!c) return;
    CANCELAR.delete(llave);
    /* Fuera de «en curso» ya: quien la pida después empieza otra. */
    EN_CURSO.delete(llave);
    c.abort();
  });
}

/* ── El worker que clasifica y quita la tela ────────────────────────── */
type Respuesta = import("./vista-bordada.worker").RespuestaVista;
let worker: Worker | null | undefined;
let sigId = 1;
const esperando = new Map<number, (r: Respuesta) => void>();
function elWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") {
      worker = null;
      return null;
    }
    worker = new Worker(new URL("./vista-bordada.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (ev: MessageEvent<Respuesta>) => {
      const f = esperando.get(ev.data.id);
      esperando.delete(ev.data.id);
      f?.(ev.data);
    };
    worker.onerror = (ev) => {
      ev.preventDefault();
      worker?.terminate();
      worker = null;
      for (const [id, f] of [...esperando]) f({ id, ok: false, motivo: "worker caído" });
      esperando.clear();
    };
  } catch {
    worker = null;
  }
  return worker;
}

function preparar(arte: Blob, lado: number): Promise<Respuesta | null> {
  const w = elWorker();
  if (!w) return Promise.resolve(null);
  return new Promise((ok) => {
    const id = sigId++;
    esperando.set(id, ok);
    w.postMessage({ id, arte, lado });
  });
}

/* ── Caché en memoria ───────────────────────────────────────────────── */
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

/** `pantalla`: lado con el que el logo se VE (px de dispositivo, escalón de
 *  `pantallaParaVista`); el motor engruesa hilo, relieve y sombra a esa escala. */
export type OpcionesVista = {
  hilos?: readonly string[] | undefined;
  anchoMm?: number | undefined;
  lado: number;
  pantalla?: number | undefined;
};
/** Escalón (potencia de 2, 32–2048) del lado en pantalla: pocos valores para que la caché pegue. */
export function pantallaParaVista(pxEnPantalla: number, dpr = 1): number {
  const px = Math.max(1, pxEnPantalla) * Math.max(1, dpr);
  return Math.min(2048, Math.max(32, 2 ** Math.round(Math.log2(px))));
}

const LISTAS = new Map<string, VistaBordadaHD | null>();
const EN_CURSO = new Map<string, Promise<VistaBordadaHD | null | undefined>>();
const TOPE = 60;

export function llaveVistaBordada(src: string, op: OpcionesVista): string {
  return [
    huella(src),
    (op.hilos ?? []).join(","),
    op.anchoMm?.toFixed(1) ?? "",
    op.pantalla ?? "",
    op.lado,
  ].join("|");
}

/** Lo ya calculado (para pintar sin parpadeo). `undefined` = no se ha pedido. */
export function vistaBordadaLista(llave: string): VistaBordadaHD | null | undefined {
  return LISTAS.get(llave);
}

/** Para el PDF: la vista HD YA calculada de ese arte (la que se vio en
 *  pantalla), la de mayor resolución entre las listas; `null` si no hay
 *  ninguna (el PDF no pide renders nuevos: dibuja el arte de siempre). */
export function mejorVistaBordadaLista(src: string): VistaBordadaHD | null {
  const pre = `${huella(src)}|`;
  let mejor: VistaBordadaHD | null = null;
  for (const [k, v] of LISTAS) {
    if (!v || !k.startsWith(pre)) continue;
    if (!mejor || Math.max(v.ancho, v.alto) > Math.max(mejor.ancho, mejor.alto)) mejor = v;
  }
  return mejor;
}

function blobDeDataUrl(u: string): Blob {
  const coma = u.indexOf(",");
  const cabeza = u.slice(5, coma);
  const tipo = cabeza.split(";")[0] || "image/png";
  const cuerpo = u.slice(coma + 1);
  if (!cabeza.includes(";base64")) return new Blob([decodeURIComponent(cuerpo)], { type: tipo });
  const bin = atob(cuerpo);
  const b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return new Blob([b], { type: tipo });
}

async function blobPorImagen(url: string): Promise<Blob | null> {
  const img = new Image();
  if (!url.startsWith("blob:")) img.crossOrigin = "anonymous";
  img.src = url;
  try {
    await img.decode();
  } catch {
    return null;
  }
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext("2d");
  if (!g || !c.width || !c.height) return null;
  g.drawImage(img, 0, 0);
  return new Promise((ok) => c.toBlob((b) => ok(b), "image/png"));
}

async function medir(url: string): Promise<{ w: number; h: number }> {
  const img = new Image();
  img.src = url;
  await img.decode().catch(() => undefined);
  return { w: img.naturalWidth || 1, h: img.naturalHeight || 1 };
}

/** `senal`: quien la pide ya no la va a mostrar (se desmontó). Cuando ya
 *  nadie la espera, el trabajo se cancela —en la cola o en el motor— y NO se
 *  guarda en la caché: si se vuelve a pedir, se calcula. Una cancelada
 *  resuelve `undefined` («todavía no hay»), no `null` («no se pudo»). */
export function vistaBordada(
  src: string,
  op: OpcionesVista,
  senal?: AbortSignal,
): Promise<VistaBordadaHD | null | undefined> {
  const llave = llaveVistaBordada(src, op);
  if (LISTAS.has(llave)) return Promise.resolve(LISTAS.get(llave) ?? null);
  if (senal) {
    if (senal.aborted) return Promise.resolve(undefined);
    INTERES.set(llave, (INTERES.get(llave) ?? 0) + 1);
    senal.addEventListener("abort", () => soltarInteres(llave), { once: true });
  }
  const hay = EN_CURSO.get(llave);
  if (hay) return hay;
  const corte = new AbortController();
  if (senal) CANCELAR.set(llave, corte);
  const cancelada = Symbol("cancelada");
  const p = turno(async (): Promise<VistaBordadaHD | null | typeof cancelada> => {
    if (corte.signal.aborted) return cancelada;
    try {
      /* La CSP (connect-src 'self') no deja `fetch` ni a un data: URL ni al
       * blob de logotipos del NT: el data: se decodifica aquí y lo demás se
       * lee como IMAGEN (img-src sí lo permite), igual que BordadoRealista. */
      const arte = src.startsWith("data:") ? blobDeDataUrl(src) : await blobPorImagen(src);
      if (!arte) return null;
      const r = await preparar(arte, op.lado);
      if (corte.signal.aborted) return cancelada;
      if (!r || !r.ok || r.camino === "ninguno" || !r.png) return null;
      let png = r.png;
      if (r.camino === "motor") {
        const motor = await import("./motor-hd").catch(() => null);
        if (!motor) return null;
        png = (
          await motor.renderBordadoHD(
            r.png,
            {
              ladoMayor: op.lado,
              ...(op.anchoMm ? { anchoMm: op.anchoMm } : {}),
              ...(op.hilos?.length ? { hilos: [...op.hilos] } : {}),
              ...(op.pantalla ? { ladoPantalla: op.pantalla } : {}),
            },
            { senal: corte.signal },
          )
        ).blob;
      }
      const url = URL.createObjectURL(png);
      const { w, h } = await medir(url);
      return { url, clase: r.clase, camino: r.camino, ancho: w, alto: h };
    } catch {
      return corte.signal.aborted ? cancelada : null;
    }
  }).then((v): VistaBordadaHD | null | undefined => {
    if (EN_CURSO.get(llave) === p) EN_CURSO.delete(llave);
    if (CANCELAR.get(llave) === corte) CANCELAR.delete(llave);
    if (v === cancelada) return undefined;
    LISTAS.set(llave, v);
    podar();
    return v;
  });
  EN_CURSO.set(llave, p);
  return p;
}

/* ── Referencias: una URL que un componente montado sigue mostrando no se
 * revoca. Cada <LogoBordadoHD> retiene su llave mientras está montado; la
 * poda sólo saca (y revoca) entradas sin nadie que las muestre. ─────────── */
const REFS = new Map<string, number>();
export function retenerVista(llave: string): () => void {
  REFS.set(llave, (REFS.get(llave) ?? 0) + 1);
  let suelto = false;
  return () => {
    if (suelto) return;
    suelto = true;
    const n = (REFS.get(llave) ?? 1) - 1;
    if (n > 0) REFS.set(llave, n);
    else REFS.delete(llave);
    podar();
  };
}
/** Cuántos componentes muestran esa llave (para pruebas). */
export function referenciasDeVista(llave: string): number {
  return REFS.get(llave) ?? 0;
}
function podar(): void {
  if (LISTAS.size <= TOPE) return;
  for (const [k, v] of LISTAS) {
    if (LISTAS.size <= TOPE) break;
    if (REFS.get(k)) continue;
    LISTAS.delete(k);
    if (v) URL.revokeObjectURL(v.url);
  }
}

/** De la paleta del mapa de hilos ({r,g,b}) a #rrggbb para el motor. */
export function hilosHex(
  paleta: ReadonlyArray<{ r: number; g: number; b: number }> | undefined,
): string[] | undefined {
  if (!paleta?.length) return undefined;
  const h = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, "0");
  return paleta.map((c) => `#${h(c.r)}${h(c.g)}${h(c.b)}`);
}
