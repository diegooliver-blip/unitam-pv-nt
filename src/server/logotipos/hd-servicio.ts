import {
  LADO_MAXIMO_HD,
  LADO_MAXIMO_PARA_FONDO,
  MAX_BYTES_DE_RECORTE,
  MAX_BYTES_EN_LINEA,
  MENSAJE_DELEGAR,
  MENSAJE_IA,
  MENSAJE_RAPIDA,
  TIMEOUT_NIVEL_1_MS,
  type BlancoInterno,
  type CodigoDeFalloHD,
  type EntradaDeLogotipoHD,
  type ImagenHD,
  type PasoHD,
  type RespuestaDeLogotipoHD,
} from "./hd-contrato";
import {
  AVISO_REUTILIZADO,
  MENSAJE_TOPE_DIARIO,
  MENSAJE_TOPE_MENSUAL,
  anotarCorrida,
  costoDePaso,
  guardarEnCache,
  huellaHD,
  leerDeCache,
  reservarCorrida,
  type ControlHD,
} from "./hd-control";
import { sangrarColor } from "@/lib/vector/hd-local/nucleo";

/* EL LOGOTIPO EN HD · la parte de servidor (orden de Diego, 2026-10-07).
 *
 * Su base era Python (rembg + `replicate.run` de Real-ESRGAN); aquí es el SDK
 * oficial `replicate` de npm, en cascada (ver `hd-contrato.ts`):
 *
 *  v2 (2026-10-07): la entrada es el ARTE LIMPIO del pipeline (PNG RGBA ya
 *  enderezado y sin fondo), NUNCA el recorte crudo. Al modelo sólo va el
 *  COLOR, aplanado con sangrado (`sangrarColor`: la tinta se extiende sobre lo
 *  transparente para que no se mezcle con blanco en la orilla); el ALFA del
 *  arte se escala ×4 aparte (lanczos3 + umbral suave) y se aplica al color HD.
 *  Sin rembg / IS-Net por omisión: el paso de fondo de abajo sólo corre con
 *  `LOGO_HD_FONDO_IA=1` (apagado; se conserva para comparar) y sobre una
 *  entrada SIN alfa.
 *
 *  NIVEL 1 · Replicate, tope GLOBAL de 60 s con reloj inyectable:
 *    1. ESCALA ×4 del color. Variante por `REPLICATE_MODELO_ESCALA`:
 *       `general` (por omisión: «General - v3» de xinntao/realesrgan, la
 *       que mejor conservó curvas en el banco v2) o `anime6B`. Modelo por
 *       `REPLICATE_MODELO_ESCALA`, `xinntao/realesrgan` por omisión: su schema
 *       publica `version: "Anime - anime6B"` (RealESRGAN_x4plus_anime_6B, la
 *       variante para ilustración plana). La propiedad y el valor se leen del
 *       `openapi_schema` de la última versión en tiempo de ejecución; si el
 *       modelo no expone la variante → MODELO_SIN_VARIANTE (no se adivina).
 *       `lucataco/real-esrgan-anime` no existe (404 el 2026-10-07). La
 *       versión de Diego (`xinntao/real-esrgan:f121d640…`, fotográfica) queda
 *       como alternativa declarada: `REPLICATE_MODELO_ESCALA=diego`.
 *    2. FONDO después, sobre la escalada reducida a ≤ 2048 px (la máscara se
 *       lleva de vuelta al tamaño HD). `REPLICATE_MODELO_FONDO`, `cjwbw/rembg`
 *       por omisión; si su schema ofrece `isnet-general-use` (rembg para
 *       gráficos) se pide ésa. Se mide el BLANCO INTERNO que el modelo borró
 *       (blancos no conectados al borde que quedaron transparentes): se
 *       declara en la respuesta y la compuerta de la pantalla decide.
 *    Si vence el tope se cancela la predicción viva (predictions.cancel).
 *  NIVEL 2 · cualquier fallo del nivel 1 → `delegar-local`.
 *  NIVEL 3 · `forzarServidor` → sharp ×4 lanczos3, `version_rapida_sin_ia`.
 *
 * Todo en Buffers en memoria; ningún archivo temporal. El token sale sólo de
 * `process.env.REPLICATE_API_TOKEN` y se borra de todo texto que salga.
 * Este módulo no importa TanStack: `hd.ts` lo envuelve y el eval
 * (`evals/datos/reglas-logo-hd.ts`) lo corre con un cliente simulado. */

export const MODELO_ESCALA_POR_OMISION = "xinntao/realesrgan";
/** Variante del schema de xinntao/realesrgan por alias (banco v2). */
export const VARIANTES_ESCALA = {
  general: /^general - v3$/i,
  anime6B: /anime.*6b/i,
} as const;
export type VarianteEscala = keyof typeof VARIANTES_ESCALA;
export const VARIANTE_ESCALA_POR_OMISION: VarianteEscala = "general";
export const MODELO_FONDO_POR_OMISION = "cjwbw/rembg";
/** La versión exacta que dio Diego (Real-ESRGAN fotográfico). Alternativa. */
export const ESCALA_DE_DIEGO = {
  modelo: "xinntao/real-esrgan",
  version: "f121d640bd286b1f23f2f70ecbb044053d486629ac4be17ea8da316c54530e3e",
} as const;
const PAUSA_DE_SONDEO_MS = 1_000;
const MAX_BYTES_DE_DESCARGA = 64 * 1024 * 1024;

/* ═══ CONFIGURACIÓN ═══════════════════════════════════════════════════════ */

export type ConfigHD = {
  proveedor: "replicate" | "local" | "apagado";
  token: string | null;
  modeloEscala: string;
  modeloFondo: string;
  /** Variante de Real-ESRGAN dentro de `modeloEscala` (alias). */
  varianteEscala: VarianteEscala;
  /** `LOGO_HD_FONDO_IA=1`: vuelve a pasar rembg/IS-Net (apagado por omisión). */
  fondoIA: boolean;
  timeoutMs: number;
  hayBlob: boolean;
};

/** `REPLICATE_MODELO_ESCALA`: `general` | `anime6B` (alias de variante de
 *  xinntao/realesrgan), `diego`, u otro modelo `dueño/nombre` (con anime6B). */
function escalaDelEntorno(v: string | undefined): {
  modeloEscala: string;
  varianteEscala: VarianteEscala;
} {
  const alias = Object.keys(VARIANTES_ESCALA).find((k) => k.toLowerCase() === v?.toLowerCase());
  if (!v || alias)
    return {
      modeloEscala: MODELO_ESCALA_POR_OMISION,
      varianteEscala: (alias as VarianteEscala | undefined) ?? VARIANTE_ESCALA_POR_OMISION,
    };
  return { modeloEscala: v, varianteEscala: "anime6B" };
}

export function configHDDelEntorno(
  env: Record<string, string | undefined> = process.env,
): ConfigHD {
  const token = env["REPLICATE_API_TOKEN"]?.trim() || null;
  const crudo = env["LOGO_HD_PROVEEDOR"]?.trim().toLowerCase();
  const proveedor =
    crudo === "local" || crudo === "apagado" || crudo === "replicate"
      ? crudo
      : token
        ? "replicate"
        : "local";
  return {
    proveedor,
    token,
    ...escalaDelEntorno(env["REPLICATE_MODELO_ESCALA"]?.trim()),
    fondoIA: env["LOGO_HD_FONDO_IA"]?.trim() === "1",
    modeloFondo: env["REPLICATE_MODELO_FONDO"]?.trim() || MODELO_FONDO_POR_OMISION,
    timeoutMs: TIMEOUT_NIVEL_1_MS,
    hayBlob: Boolean(env["BLOB_READ_WRITE_TOKEN"]?.trim()),
  };
}

/* ═══ PUERTOS (inyectables) ═══════════════════════════════════════════════ */

export type Prediccion = {
  id: string;
  status: string;
  output?: unknown;
  error?: unknown;
  /** Segundos de hardware que Replicate cobra (`metrics.predict_time`). */
  metrics?: { predict_time?: number };
};

/** Lo que se usa del SDK `replicate` (la clase `Replicate` lo cumple). */
export type ClienteReplicate = {
  models: {
    get(
      owner: string,
      name: string,
    ): Promise<{ latest_version?: { id: string; openapi_schema?: unknown } | null }>;
  };
  predictions: {
    create(o: { version: string; input: Record<string, unknown> }): Promise<Prediccion>;
    get(id: string): Promise<Prediccion>;
    cancel(id: string): Promise<unknown>;
  };
};

export type DepsHD = {
  cliente: ClienteReplicate | null;
  /** Para descargar salidas de Replicate (sólo dominios permitidos). */
  fetch: typeof fetch;
  ahora: () => number;
  dormir: (ms: number) => Promise<void>;
  sharp: SharpMinimo | null;
  leerBlob?: ((url: string) => Promise<Buffer>) | undefined;
  guardarBlob?: ((png: Buffer) => Promise<string>) | undefined;
  log?: (linea: string) => void;
  /** Caché, topes, semáforo y bitácora (`hd-control.ts`). Sin él no hay control. */
  control?: ControlHD;
};

/** La parte de sharp que se usa (para inyectarlo en el eval). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SharpMinimo = (entrada: Buffer, opciones?: any) => any;

/* ═══ ERRORES ═════════════════════════════════════════════════════════════ */

export class ErrorHD extends Error {
  constructor(
    readonly codigo: CodigoDeFalloHD,
    readonly paso: string,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorHD";
  }
}

function limpio(texto: string, token: string | null): string {
  let t = texto.slice(0, 300);
  if (token) t = t.split(token).join("[oculto]");
  return t.replace(/r8_[A-Za-z0-9]{10,}/g, "[oculto]");
}

/* ═══ BYTES ═══════════════════════════════════════════════════════════════ */

export function formatoDe(b: Uint8Array): "png" | "jpeg" | null {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
    return "png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  return null;
}

export function descargaPermitida(url: string): boolean {
  try {
    const u = new URL(url);
    const h = u.hostname.toLowerCase();
    return (
      u.protocol === "https:" &&
      (h === "replicate.delivery" ||
        h.endsWith(".replicate.delivery") ||
        h === "replicate.com" ||
        h.endsWith(".replicate.com"))
    );
  } catch {
    return false;
  }
}

/** Sólo NUESTRO Vercel Blob (privado o público del almacén). */
export function blobPermitido(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.toLowerCase().endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
}

async function leerEntrada(e: EntradaDeLogotipoHD, deps: DepsHD): Promise<Buffer> {
  let b: Buffer;
  if (e.imagenBase64) {
    b = Buffer.from(e.imagenBase64.replace(/^data:image\/(png|jpeg);base64,/, ""), "base64");
  } else if (e.blobUrl) {
    if (!blobPermitido(e.blobUrl))
      throw new ErrorHD("BLOB_NO_PERMITIDO", "entrada", "La URL no es de nuestro Vercel Blob.");
    if (!deps.leerBlob)
      throw new ErrorHD("BLOB_NO_PERMITIDO", "entrada", "No hay Vercel Blob configurado.");
    b = await deps.leerBlob(e.blobUrl);
  } else throw new ErrorHD("ENTRADA_INVALIDA", "entrada", "Falta la imagen.");
  if (b.length > MAX_BYTES_DE_RECORTE)
    throw new ErrorHD("IMAGEN_DEMASIADO_GRANDE", "entrada", "El recorte pasa de 4 MB.");
  if (!formatoDe(b))
    throw new ErrorHD("ENTRADA_INVALIDA", "entrada", "El recorte no es un PNG/JPEG válido.");
  return b;
}

/* ═══ SCHEMA DEL MODELO ═══════════════════════════════════════════════════ */

type Propiedades = Record<
  string,
  { enum?: unknown[]; allOf?: { $ref?: string }[]; type?: string; format?: string }
>;

function propiedadesDeEntrada(schema: unknown): {
  props: Propiedades;
  enums: Record<string, unknown[]>;
} {
  const s = schema as {
    components?: { schemas?: Record<string, { properties?: Propiedades; enum?: unknown[] }> };
  };
  const comps = s?.components?.schemas ?? {};
  const props = comps["Input"]?.properties ?? {};
  const enums: Record<string, unknown[]> = {};
  for (const [k, v] of Object.entries(props)) {
    const ref = v.allOf?.[0]?.$ref?.split("/").pop();
    const lista = v.enum ?? (ref ? comps[ref]?.enum : undefined);
    if (lista) enums[k] = lista;
  }
  return { props, enums };
}

/** La propiedad de imagen (`img` o `image`) y la que elige la variante buscada. */
export function leerSchema(schema: unknown, variante: RegExp | null) {
  const { props, enums } = propiedadesDeEntrada(schema);
  const imagen = ["img", "image", "input_image"].find((k) => k in props) ?? null;
  let eleccion: { prop: string; valor: string } | null = null;
  if (variante)
    for (const [prop, lista] of Object.entries(enums)) {
      const v = lista.find((x) => typeof x === "string" && variante.test(x));
      if (typeof v === "string") {
        eleccion = { prop, valor: v };
        break;
      }
    }
  return { imagen, eleccion, tieneScale: "scale" in props, tieneFace: "face_enhance" in props };
}

const cacheDeModelos = new Map<string, { id: string; schema: unknown; hasta: number }>();
export const vaciarCacheDeModelos = () => cacheDeModelos.clear();

async function ultimaVersion(c: ClienteReplicate, modelo: string, ahora: number, paso: string) {
  const [nombre, fija] = modelo.split(":");
  const [owner, name] = (nombre ?? "").split("/");
  if (!owner || !name) throw new ErrorHD("ENTRADA_INVALIDA", paso, `Modelo mal escrito: ${modelo}`);
  const c0 = cacheDeModelos.get(modelo);
  if (c0 && c0.hasta > ahora) return c0;
  const m = await c.models.get(owner, name);
  const id = fija ?? m.latest_version?.id;
  if (!id) throw new ErrorHD("PREDICCION_FALLIDA", paso, `${nombre} no publica una versión.`);
  const r = { id, schema: m.latest_version?.openapi_schema ?? null, hasta: ahora + 3_600_000 };
  cacheDeModelos.set(modelo, r);
  return r;
}

/* ═══ NIVEL 1 · REPLICATE ═════════════════════════════════════════════════ */

class Nivel1 {
  vivas = new Set<string>();
  constructor(
    private readonly c: ClienteReplicate,
    private readonly deps: DepsHD,
    private readonly limite: number,
    private readonly token: string,
    /** predict_time por paso (control de uso); null si Replicate no lo dio. */
    readonly segundos: Record<string, number | null> = {},
  ) {}

  private restante(paso: string): number {
    const r = this.limite - this.deps.ahora();
    if (r <= 0) throw new ErrorHD("TIEMPO_AGOTADO", paso, "La IA en la nube pasó de 60 s.");
    return r;
  }

  /** Corre una predicción hasta `succeeded`; si vence el tope, la cancela. */
  async correr(version: string, input: Record<string, unknown>, paso: string): Promise<Buffer> {
    this.restante(paso);
    let p = await this.envolver(() => this.c.predictions.create({ version, input }), paso);
    this.vivas.add(p.id);
    try {
      while (p.status !== "succeeded") {
        if (p.status === "failed" || p.status === "canceled" || p.status === "aborted") {
          this.segundos[paso] = p.metrics?.predict_time ?? null;
          const e = typeof p.error === "string" ? p.error : "sin detalle";
          throw new ErrorHD("PREDICCION_FALLIDA", paso, limpio(`${p.status}: ${e}`, this.token));
        }
        await this.deps.dormir(Math.min(PAUSA_DE_SONDEO_MS, this.restante(paso)));
        this.restante(paso);
        const id = p.id;
        p = await this.envolver(() => this.c.predictions.get(id), paso);
      }
      this.vivas.delete(p.id);
      this.segundos[paso] = p.metrics?.predict_time ?? null;
      return await this.leerSalida(p.output, paso);
    } finally {
      if (this.vivas.has(p.id)) await this.cancelar();
    }
  }

  async cancelar(): Promise<void> {
    const ids = [...this.vivas];
    this.vivas.clear();
    await Promise.all(ids.map((id) => this.c.predictions.cancel(id).catch(() => undefined)));
  }

  private async envolver<T>(f: () => Promise<T>, paso: string): Promise<T> {
    try {
      return await f();
    } catch (e) {
      if (e instanceof ErrorHD) throw e;
      const st = (e as { response?: { status?: number } })?.response?.status;
      const msg = limpio(String((e as Error)?.message ?? e), this.token);
      throw new ErrorHD(st && st >= 500 ? "PROVEEDOR_CAIDO" : "PREDICCION_FALLIDA", paso, msg);
    }
  }

  /** URL, FileOutput (`.blob()`/`.url()`) o arreglo de ellos → Buffer. */
  private async leerSalida(salida: unknown, paso: string): Promise<Buffer> {
    const s = Array.isArray(salida) ? salida[salida.length - 1] : salida;
    let bytes: Buffer;
    if (typeof s === "string" || s instanceof URL) {
      const url = String(s);
      if (!descargaPermitida(url))
        throw new ErrorHD(
          "DESCARGA_NO_PERMITIDA",
          paso,
          "El resultado viene de un dominio no permitido.",
        );
      let r: Response;
      try {
        r = await this.deps.fetch(url, {
          redirect: "error",
          signal: AbortSignal.timeout(this.restante(paso)),
        });
      } catch (e) {
        if (e instanceof ErrorHD) throw e;
        throw new ErrorHD("PROVEEDOR_CAIDO", paso, "No se pudo descargar el resultado.");
      }
      if (!r.ok) throw new ErrorHD("PROVEEDOR_CAIDO", paso, `La descarga respondió ${r.status}.`);
      bytes = Buffer.from(await r.arrayBuffer());
    } else if (
      s &&
      typeof (s as { url?: unknown }).url === "function" &&
      typeof (s as { blob?: unknown }).blob === "function"
    ) {
      const fo = s as { url(): URL; blob(): Promise<Blob> };
      if (!descargaPermitida(String(fo.url())))
        throw new ErrorHD(
          "DESCARGA_NO_PERMITIDA",
          paso,
          "El resultado viene de un dominio no permitido.",
        );
      bytes = Buffer.from(await (await fo.blob()).arrayBuffer());
    } else throw new ErrorHD("SALIDA_INVALIDA", paso, "La predicción no devolvió una imagen.");
    if (bytes.length > MAX_BYTES_DE_DESCARGA)
      throw new ErrorHD("SALIDA_INVALIDA", paso, "El resultado pesa demasiado.");
    if (!formatoDe(bytes))
      throw new ErrorHD("SALIDA_INVALIDA", paso, "El resultado no es un PNG/JPEG válido.");
    return bytes;
  }
}

/** Blancos (lum ≥ 235) no conectados al borde que el fondo dejó transparentes. */
export function medirBlancoInterno(
  rgb: Uint8Array,
  alfa: Uint8Array,
  ancho: number,
  alto: number,
): BlancoInterno {
  const n = ancho * alto;
  const blanco = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgb[i * 3]!,
      g = rgb[i * 3 + 1]!,
      b = rgb[i * 3 + 2]!;
    blanco[i] = 0.299 * r + 0.587 * g + 0.114 * b >= 235 ? 1 : 0;
  }
  // Inundar desde el borde: lo blanco conectado al borde es fondo, no interno.
  const exterior = new Uint8Array(n);
  const pila: number[] = [];
  for (let x = 0; x < ancho; x++) pila.push(x, (alto - 1) * ancho + x);
  for (let y = 0; y < alto; y++) pila.push(y * ancho, y * ancho + ancho - 1);
  while (pila.length) {
    const i = pila.pop()!;
    if (i < 0 || i >= n || exterior[i] || !blanco[i]) continue;
    exterior[i] = 1;
    const x = i % ancho;
    if (x > 0) pila.push(i - 1);
    if (x < ancho - 1) pila.push(i + 1);
    pila.push(i - ancho, i + ancho);
  }
  let interno = 0;
  let eliminados = 0;
  for (let i = 0; i < n; i++) {
    if (blanco[i] && !exterior[i]) {
      interno++;
      if (alfa[i]! < 128) eliminados++;
    }
  }
  return {
    pxBlancoInterno: interno,
    pxEliminados: eliminados,
    fraccion: interno ? +(eliminados / interno).toFixed(4) : 0,
  };
}

async function nivel1(
  img: Buffer,
  config: ConfigHD,
  deps: DepsHD,
  pasos: PasoHD[],
  avisos: string[],
  segundos: Record<string, number | null> = {},
) {
  const sharp = deps.sharp;
  if (!sharp) throw new ErrorHD("SIN_SHARP", "escala", "sharp no está disponible en el servidor.");
  const c = deps.cliente!;
  const n1 = new Nivel1(c, deps, deps.ahora() + config.timeoutMs, config.token!, segundos);
  /* v2: separar el arte limpio en COLOR aplanado con sangrado + ALFA. */
  const arte = config.fondoIA ? null : await separarColorYAlfa(sharp, img);
  if (arte) img = arte.color;
  try {
    // 1 · ESCALA ×4 del color
    let t = deps.ahora();
    let versionEscala: string;
    let modeloEscala: string;
    let inputEscala: Record<string, unknown>;
    if (config.modeloEscala === "diego") {
      versionEscala = ESCALA_DE_DIEGO.version;
      modeloEscala = ESCALA_DE_DIEGO.modelo;
      inputEscala = { img: aDataUrl(img), scale: 4, face_enhance: false };
      avisos.push("escala-fotografica-de-diego");
    } else {
      const v = await ultimaVersion(c, config.modeloEscala, t, "escala");
      const s = leerSchema(
        v.schema,
        VARIANTES_ESCALA[config.varianteEscala ?? VARIANTE_ESCALA_POR_OMISION],
      );
      if (!s.eleccion || !s.imagen)
        throw new ErrorHD(
          "MODELO_SIN_VARIANTE",
          "escala",
          `${config.modeloEscala} no expone la variante ${config.varianteEscala} en su schema.`,
        );
      versionEscala = v.id;
      modeloEscala = config.modeloEscala.split(":")[0]!;
      inputEscala = { [s.imagen]: aDataUrl(img), [s.eleccion.prop]: s.eleccion.valor };
      if (s.tieneScale) inputEscala["scale"] = 4;
      if (s.tieneFace) inputEscala["face_enhance"] = false;
    }
    let hd: Buffer;
    try {
      hd = await n1.correr(versionEscala, inputEscala, "escala");
    } catch (e) {
      pasos.push({
        paso: "escala",
        proveedor: "replicate",
        modelo: `${modeloEscala}:${versionEscala}`,
        ms: deps.ahora() - t,
        estado: e instanceof ErrorHD && e.codigo === "TIEMPO_AGOTADO" ? "cancelado" : "fallo",
      });
      throw e;
    }
    pasos.push({
      paso: "escala",
      proveedor: "replicate",
      modelo: `${modeloEscala}:${versionEscala}`,
      ms: deps.ahora() - t,
      estado: "ok",
    });

    // Acota a 4096 y normaliza a RGB.
    const meta = await sharp(hd).metadata();
    if (Math.max(meta.width ?? 0, meta.height ?? 0) > LADO_MAXIMO_HD)
      avisos.push("reducida-a-4096");
    const { data: rgb, info } = await sharp(hd)
      .resize(LADO_MAXIMO_HD, LADO_MAXIMO_HD, {
        fit: "inside",
        withoutEnlargement: true,
        kernel: "lanczos3",
      })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const ancho: number = info.width;
    const alto: number = info.height;

    // 2 · ALFA del arte ×4 aparte (v2, camino por omisión): sin IA de fondo.
    if (arte) {
      const t2 = deps.ahora();
      const alfaHD = await alfaSuave(sharp, arte.alfa, arte.ancho, arte.alto, ancho, alto);
      pasos.push({
        paso: "alfa",
        proveedor: "sharp",
        modelo: "lanczos3+umbral-suave",
        ms: deps.ahora() - t2,
        estado: "ok",
      });
      const png: Buffer = await sharp(rgb, { raw: { width: ancho, height: alto, channels: 3 } })
        .joinChannel(alfaHD, { raw: { width: ancho, height: alto, channels: 1 } })
        .png()
        .toBuffer();
      return { png, ancho, alto, blancoInterno: null };
    }
    if (!config.fondoIA)
      throw new ErrorHD(
        "SIN_ALFA",
        "fondo",
        "La HD parte del arte limpio con alfa; llegó sin alfa y LOGO_HD_FONDO_IA está apagado.",
      );

    // 2' · FONDO (sólo LOGO_HD_FONDO_IA=1) sobre la escalada reducida a ≤ 2048
    t = deps.ahora();
    const vf = await ultimaVersion(c, config.modeloFondo, t, "fondo");
    const sf = leerSchema(vf.schema, /isnet-general-use/i);
    const paraFondo: Buffer = await sharp(rgb, { raw: { width: ancho, height: alto, channels: 3 } })
      .resize(LADO_MAXIMO_PARA_FONDO, LADO_MAXIMO_PARA_FONDO, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .png()
      .toBuffer();
    if (Math.max(ancho, alto) > LADO_MAXIMO_PARA_FONDO) avisos.push("fondo-sobre-2048");
    const inputFondo: Record<string, unknown> = { [sf.imagen ?? "image"]: aDataUrl(paraFondo) };
    if (sf.eleccion) inputFondo[sf.eleccion.prop] = sf.eleccion.valor;
    else avisos.push("fondo-sin-isnet");
    const modeloFondo = `${config.modeloFondo.split(":")[0]}:${vf.id}`;
    let sinFondo: Buffer;
    try {
      sinFondo = await n1.correr(vf.id, inputFondo, "fondo");
    } catch (e) {
      pasos.push({
        paso: "fondo",
        proveedor: "replicate",
        modelo: modeloFondo,
        ms: deps.ahora() - t,
        estado: e instanceof ErrorHD && e.codigo === "TIEMPO_AGOTADO" ? "cancelado" : "fallo",
      });
      throw e;
    }
    pasos.push({
      paso: "fondo",
      proveedor: "replicate",
      modelo: modeloFondo,
      ms: deps.ahora() - t,
      estado: "ok",
    });

    // La máscara vuelve al tamaño HD y se pega a los píxeles escalados.
    const alfa: Buffer = await sharp(sinFondo)
      .ensureAlpha()
      .extractChannel(3)
      .resize(ancho, alto, { fit: "fill", kernel: "lanczos3" })
      .raw()
      .toBuffer();
    const png: Buffer = await sharp(rgb, { raw: { width: ancho, height: alto, channels: 3 } })
      .joinChannel(alfa, { raw: { width: ancho, height: alto, channels: 1 } })
      .png()
      .toBuffer();
    return { png, ancho, alto, blancoInterno: medirBlancoInterno(rgb, alfa, ancho, alto) };
  } catch (e) {
    await n1.cancelar();
    throw e;
  }
}

/** v2: el arte limpio (RGBA) → color aplanado con sangrado (PNG RGB, lo que
 *  ve el modelo) + su alfa crudo. `null` si la entrada no trae alfa real. */
export async function separarColorYAlfa(sharp: SharpMinimo, img: Buffer) {
  const { data, info } = await sharp(img).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const ancho: number = info.width;
  const alto: number = info.height;
  const d = new Uint8ClampedArray(data.buffer, data.byteOffset, data.length);
  let conAlfa = false;
  for (let i = 3; i < d.length; i += 4)
    if (d[i]! < 250) {
      conAlfa = true;
      break;
    }
  if (!conAlfa) return null;
  const alfa = Buffer.alloc(ancho * alto);
  for (let i = 0; i < alfa.length; i++) alfa[i] = d[i * 4 + 3]!;
  const plano = sangrarColor({ data: d, width: ancho, height: alto });
  const color: Buffer = await sharp(Buffer.from(plano.data.buffer), {
    raw: { width: ancho, height: alto, channels: 4 },
  })
    .removeAlpha()
    .png()
    .toBuffer();
  return { color, alfa, ancho, alto };
}

/** Alfa ×N aparte: lanczos3 + umbral suave (smoothstep 0.25–0.75, el 0.5 se
 *  conserva: ni engorda ni adelgaza el trazo). */
export async function alfaSuave(
  sharp: SharpMinimo,
  alfa: Buffer,
  w: number,
  h: number,
  W: number,
  H: number,
): Promise<Buffer> {
  const g: Buffer = await sharp(alfa, { raw: { width: w, height: h, channels: 1 } })
    .resize(W, H, { fit: "fill", kernel: "lanczos3" })
    .extractChannel(0)
    .toColourspace("b-w")
    .raw()
    .toBuffer();
  const out = Buffer.alloc(W * H);
  for (let i = 0; i < out.length; i++) {
    const t = Math.min(1, Math.max(0, (g[i]! / 255 - 0.25) / 0.5));
    out[i] = Math.round(t * t * (3 - 2 * t) * 255);
  }
  return out;
}

/* ═══ NIVEL 3 · SHARP ═════════════════════════════════════════════════════ */

/** ×escala con lanczos3, sin IA; el lado mayor se acota a 4096.
 *  Recibe el ARTE LIMPIO del pipeline (PNG con alfa, «Así lo dejamos»), no el
 *  recorte con fondo: la versión rápida es ese mismo arte, más grande. El alfa
 *  se conserva y libvips remuestrea PREMULTIPLICADO (sharp lo hace solo cuando
 *  la imagen trae alfa), así el color de los píxeles transparentes —blanco,
 *  casi siempre— no se cuela como halo en el contorno. Se comprueba en
 *  `evals/datos/reglas-logo-hd.ts` («sin halo»). */
export async function escalarConSharp(sharp: SharpMinimo, img: Buffer, escala = 4) {
  const meta = await sharp(img).metadata();
  const f = Math.min(escala, LADO_MAXIMO_HD / Math.max(meta.width, meta.height));
  const ancho = Math.max(1, Math.round(meta.width * f));
  const alto = Math.max(1, Math.round(meta.height * f));
  const png: Buffer = await sharp(img)
    .ensureAlpha()
    .resize(ancho, alto, { kernel: "lanczos3", fit: "fill" })
    .png()
    .toBuffer();
  return {
    png,
    ancho,
    alto,
    anchoOriginal: meta.width as number,
    altoOriginal: meta.height as number,
  };
}

/** PNG sin paleta, máxima compresión: mismo píxel, menos bytes. */
const PNG_OPTIMIZADO = { compressionLevel: 9, palette: false, effort: 10 } as const;

/**
 * Que la HD quepa EN LÍNEA (≤ 3.5 MB): un Blob privado no lo puede leer la
 * pantalla, y entonces la compuerta no corre. 1) PNG optimizado; 2) si no
 * basta, el lado mayor baja en pasos de 10 % sin quedar por debajo de ×2 del
 * original. Cada ajuste se declara en `avisos`. Si ni así cabe, sale tal cual
 * (y `entregar` la manda a Blob con su aviso).
 */
export async function ajustarAlTope(
  sharp: SharpMinimo,
  png: Buffer,
  ancho: number,
  alto: number,
  original: { ancho: number; alto: number } | null,
  avisos: string[],
  tope = MAX_BYTES_EN_LINEA,
): Promise<{ png: Buffer; ancho: number; alto: number }> {
  if (png.length <= tope) return { png, ancho, alto };
  const opt: Buffer = await sharp(png).png(PNG_OPTIMIZADO).toBuffer();
  const mejor = opt.length < png.length ? opt : png;
  if (mejor.length <= tope) {
    avisos.push(`png-optimizado:${png.length}->${mejor.length}`);
    return { png: mejor, ancho, alto };
  }
  const minimo = original ? 2 * Math.max(original.ancho, original.alto) : 0;
  for (let f = 0.9; f > 0.05; f -= 0.1) {
    const w = Math.max(1, Math.round(ancho * f));
    const h = Math.max(1, Math.round(alto * f));
    if (Math.max(w, h) < minimo) break;
    const r: Buffer = await sharp(png)
      .resize(w, h, { kernel: "lanczos3", fit: "fill" })
      .png(PNG_OPTIMIZADO)
      .toBuffer();
    if (r.length <= tope) {
      avisos.push(`reducida-para-caber:${ancho}x${alto}->${w}x${h}`);
      return { png: r, ancho: w, alto: h };
    }
  }
  avisos.push("no-cabe-en-linea");
  return { png: mejor, ancho, alto };
}

/* ═══ EL SERVICIO ═════════════════════════════════════════════════════════ */

const aDataUrl = (b: Buffer, mime = formatoDe(b) === "jpeg" ? "image/jpeg" : "image/png") =>
  `data:${mime};base64,${b.toString("base64")}`;

export async function entregar(
  png: Buffer,
  ancho: number,
  alto: number,
  deps: DepsHD,
  avisos: string[],
  original: { ancho: number; alto: number } | null = null,
): Promise<ImagenHD> {
  if (png.length > MAX_BYTES_EN_LINEA && deps.sharp)
    ({ png, ancho, alto } = await ajustarAlTope(deps.sharp, png, ancho, alto, original, avisos));
  if (png.length > MAX_BYTES_EN_LINEA && deps.guardarBlob) {
    avisos.push("blob-privado");
    return { png: await deps.guardarBlob(png), entrega: "blob-privado", ancho, alto };
  }
  if (png.length > MAX_BYTES_EN_LINEA) avisos.push("salida-grande-sin-blob");
  return { png: aDataUrl(png, "image/png"), entrega: "data-url", ancho, alto };
}

export async function atenderLogotipoHD(
  entrada: EntradaDeLogotipoHD,
  opts: { config: ConfigHD; requestId: string; deps: DepsHD },
): Promise<RespuestaDeLogotipoHD> {
  const { config, deps } = opts;
  const inicio = deps.ahora();
  const pasos: PasoHD[] = [];
  const avisos: string[] = [];
  let bytesEntrada = 0;
  const registrar = (resultado: string, extra: Record<string, unknown> = {}) =>
    (deps.log ?? console.info)(
      `[logo-hd] ${JSON.stringify({ requestId: opts.requestId, resultado, ms: deps.ahora() - inicio, bytesEntrada, pasos, ...extra })}`,
    );

  let img: Buffer;
  try {
    img = await leerEntrada(entrada, deps);
    bytesEntrada = img.length;
  } catch (e) {
    const err =
      e instanceof ErrorHD
        ? e
        : new ErrorHD("ENTRADA_INVALIDA", "entrada", "No se pudo leer el recorte.");
    registrar("error", { codigo: err.codigo });
    return { estado: "error", codigo: err.codigo, paso: err.paso, mensaje: err.message, pasos };
  }

  // NIVEL 3 · pedido explícito.
  if (entrada.opciones?.forzarServidor) {
    if (!deps.sharp) {
      registrar("error", { codigo: "SIN_SHARP" });
      return {
        estado: "error",
        codigo: "SIN_SHARP",
        paso: "sharp-lanczos3",
        mensaje: "sharp no está disponible.",
        pasos,
      };
    }
    const t = deps.ahora();
    const r = await escalarConSharp(deps.sharp, img, 4);
    pasos.push({
      paso: "sharp-lanczos3",
      proveedor: "sharp",
      modelo: "sharp-lanczos3",
      ms: deps.ahora() - t,
      estado: "ok",
    });
    const imagen = await entregar(r.png, r.ancho, r.alto, deps, avisos, {
      ancho: r.anchoOriginal,
      alto: r.altoOriginal,
    });
    registrar("listo", { tipo: "version_rapida_sin_ia", bytesSalida: r.png.length });
    return {
      estado: "listo",
      tipoProcesamiento: "version_rapida_sin_ia",
      mensaje: MENSAJE_RAPIDA,
      imagen,
      pasos,
      blancoInterno: null,
      avisos,
    };
  }

  // CONTROL 1 · caché por huella: lo ya procesado no se vuelve a pagar.
  const control = deps.control;
  const sha = huellaHD(img, {
    escala: config.modeloEscala,
    fondo: config.modeloFondo,
    factor: 4,
  });
  if (control) {
    const hit = await leerDeCache(control.almacen, sha).catch(() => null);
    if (hit) {
      await anotarCorrida(control.almacen, deps.ahora(), { reutilizada: true }).catch(() => {});
      const imagen = await entregar(hit.png, hit.meta.ancho, hit.meta.alto, deps, avisos);
      registrar("reutilizado", { sha8: sha.slice(0, 8), almacen: control.almacen.tipo });
      return {
        estado: "listo",
        tipoProcesamiento: "ia_premium",
        mensaje: MENSAJE_IA,
        imagen,
        pasos,
        blancoInterno: hit.meta.blancoInterno,
        avisos: [AVISO_REUTILIZADO, ...avisos],
      };
    }
  }

  // NIVEL 2 directo si no hay nube (CONTROL 2 · interruptor `apagado`).
  if (config.proveedor !== "replicate" || !config.token || !deps.cliente) {
    registrar("delegar-local", { codigo: "SIN_PROVEEDOR" });
    return {
      estado: "delegar-local",
      motivo: "SIN_PROVEEDOR",
      mensaje: MENSAJE_DELEGAR,
      detalle:
        config.proveedor === "apagado" ? "LOGO_HD_PROVEEDOR=apagado" : "Falta REPLICATE_API_TOKEN.",
      pasos,
    };
  }

  // CONTROL 3 · tope diario y mensual (la corrida se reserva antes de llamar).
  // CONTROL 4 · semáforo de 2 corridas por instancia.
  let soltar: (() => void) | null = null;
  if (control) {
    let lleno: "diario" | "mensual" | null;
    try {
      lleno = await reservarCorrida(control.almacen, deps.ahora(), control.topes);
    } catch {
      lleno = "diario"; // Si no se puede contar, no se gasta.
    }
    if (lleno) {
      registrar("delegar-local", { codigo: "TOPE_DE_USO", tope: lleno });
      const n = lleno === "diario" ? control.topes.diario : control.topes.mensual;
      return {
        estado: "delegar-local",
        motivo: "TOPE_DE_USO",
        mensaje: lleno === "diario" ? MENSAJE_TOPE_DIARIO : MENSAJE_TOPE_MENSUAL,
        detalle: `Tope ${lleno}: ${n} corridas.`,
        pasos,
      };
    }
    soltar = await control.semaforo.adquirir(control.esperaSemaforoMs);
    if (!soltar) {
      // La reserva no llegó a Replicate: se anota con 0 s y $0.
      await anotarCorrida(control.almacen, deps.ahora(), {
        al: new Date(deps.ahora()).toISOString(),
        sha8: sha.slice(0, 8),
        tamañoEntrada: bytesEntrada,
        pasos: [],
        segundosDePrediccion: 0,
        costoEstimadoUsd: 0,
        resultado: "OCUPADO",
      }).catch(() => {});
      registrar("delegar-local", { codigo: "OCUPADO" });
      return {
        estado: "delegar-local",
        motivo: "OCUPADO",
        mensaje: MENSAJE_DELEGAR,
        detalle: "Hay 2 procesos de IA en curso; se usa la versión local.",
        pasos,
      };
    }
  }
  const segundos: Record<string, number | null> = {};
  // CONTROL 5 · bitácora de la corrida, sin imagen ni PII.
  const anotar = async (resultado: string) => {
    if (!control) return;
    let costo: number | null = 0;
    let total = 0;
    const pasosDeUso = pasos.map((p) => {
      const s = segundos[p.paso] ?? null;
      total += s ?? 0;
      // Un fallo sin predict_time no llegó a correr (p. ej. 402): $0.
      const c = s == null && p.estado === "fallo" ? 0 : costoDePaso(p.modelo, s);
      costo = c == null || costo == null ? null : costo + c;
      return { modelo: p.modelo, ms: p.ms, estado: p.estado, segundosDePrediccion: s };
    });
    const costoFinal: number | null = costo;
    await anotarCorrida(control.almacen, deps.ahora(), {
      al: new Date(deps.ahora()).toISOString(),
      sha8: sha.slice(0, 8),
      tamañoEntrada: bytesEntrada,
      pasos: pasosDeUso,
      segundosDePrediccion: +total.toFixed(3),
      costoEstimadoUsd: costoFinal == null ? null : +costoFinal.toFixed(6),
      resultado,
    }).catch((e) =>
      registrar("bitacora-fallo", { error: String((e as Error)?.message).slice(0, 120) }),
    );
  };

  // NIVEL 1 · si falla, NIVEL 2.
  try {
    const r = await nivel1(img, config, deps, pasos, avisos, segundos).finally(() => soltar?.());
    await anotar("ia_premium");
    if (control)
      await guardarEnCache(control.almacen, sha, r.png, {
        ancho: r.ancho,
        alto: r.alto,
        blancoInterno: r.blancoInterno,
        avisos: [...avisos],
        al: new Date(deps.ahora()).toISOString(),
      }).catch(() => avisos.push("cache-no-guardada"));
    const m0 = deps.sharp ? await deps.sharp(img).metadata() : null;
    const imagen = await entregar(
      r.png,
      r.ancho,
      r.alto,
      deps,
      avisos,
      m0?.width ? { ancho: m0.width, alto: m0.height } : null,
    );
    registrar("listo", {
      tipo: "ia_premium",
      bytesSalida: r.png.length,
      ancho: r.ancho,
      alto: r.alto,
      blancoInterno: r.blancoInterno,
    });
    return {
      estado: "listo",
      tipoProcesamiento: "ia_premium",
      mensaje: MENSAJE_IA,
      imagen,
      pasos,
      blancoInterno: r.blancoInterno,
      avisos,
    };
  } catch (e) {
    const err =
      e instanceof ErrorHD
        ? e
        : new ErrorHD(
            "PROVEEDOR_CAIDO",
            "nivel-1",
            limpio(String((e as Error)?.message ?? e), config.token),
          );
    await anotar(err.codigo);
    registrar("delegar-local", { codigo: err.codigo, paso: err.paso });
    return {
      estado: "delegar-local",
      motivo: err.codigo,
      mensaje: MENSAJE_DELEGAR,
      detalle: limpio(err.message, config.token),
      pasos,
    };
  }
}

/* ═══ LAS DEPENDENCIAS REALES ═════════════════════════════════════════════ */

export async function cargarSharp(): Promise<SharpMinimo | null> {
  try {
    return (await import("sharp")).default as unknown as SharpMinimo;
  } catch {
    return null;
  }
}

export async function clienteReplicate(token: string): Promise<ClienteReplicate> {
  const { default: Replicate } = await import("replicate");
  return new Replicate({ auth: token }) as unknown as ClienteReplicate;
}

export async function leerDeBlobPrivado(url: string): Promise<Buffer> {
  const { get } = await import("@vercel/blob");
  const g = await get(url, { access: "private", useCache: false });
  if (!g || g.statusCode !== 200)
    throw new ErrorHD("BLOB_NO_PERMITIDO", "entrada", "No se pudo leer el Blob.");
  return Buffer.from(await new Response(g.stream).arrayBuffer());
}

export async function guardarEnBlobPrivado(png: Buffer): Promise<string> {
  const { put } = await import("@vercel/blob");
  const r = await put(`logo-hd/${crypto.randomUUID()}.png`, png, {
    access: "private",
    addRandomSuffix: false,
    contentType: "image/png",
  });
  return r.url;
}
