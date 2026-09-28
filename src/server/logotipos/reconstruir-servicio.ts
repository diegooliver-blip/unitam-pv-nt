import { MAX_DATA_URL_DEL_RELEVO } from "@/lib/relay-logo";
import type { ConfigDeImagenIA } from "@/lib/entorno-servidor";
import type {
  CodigoDeFalloDeImagen,
  EntradaDeReconstruccion,
  RespuestaDeReconstruccion,
} from "./reconstruir-contrato";

export type { CodigoDeFalloDeImagen, EntradaDeReconstruccion, RespuestaDeReconstruccion };

/* LA RECONSTRUCCIÓN DEL LOGOTIPO POR UN MODELO DE IMAGEN · la parte de servidor.
 *
 * SÓLO CUANDO LA FOTO NO ALCANZÓ. El pipeline del logotipo corre SIEMPRE
 * primero y en el dispositivo (cero dólares). Nada más cuando termina en
 * `volver-a-tomar` la pantalla llama a `reconstruirLogotipo` (`reconstruir.ts`)
 * con la foto; lo que regresa vuelve a pasar por EL MISMO pipeline y por la
 * compuerta de `reconstruccion-fidelidad.ts`, y el cliente tiene que decir
 * «Usar este». Aquí sólo se habla con el proveedor.
 *
 * Este módulo no importa nada de TanStack: la función de servidor lo envuelve,
 * y el eval (`evals/datos/reglas-reconstruccion-ia.ts`) lo corre directo.
 *
 * NUNCA SE REGISTRA la imagen ni la llave. La línea de log lleva proveedor,
 * modelo, milisegundos, resultado, intentos y los dos identificadores de
 * petición (el nuestro y el del proveedor, si lo manda). */

/* ═══ LAS INSTRUCCIONES ═══════════════════════════════════════════════════
 *
 * En inglés: los dos modelos (Gemini 3 Pro Image y GPT Image) siguen mejor las
 * restricciones negativas en inglés, y el texto del logotipo NO se traduce
 * —se pide copiarlo letra por letra, en el idioma que venga—.
 *
 * Lo que pide, y por qué:
 *  · EL MISMO logotipo, no uno «mejor»: el texto «letter by letter exactly as
 *    in the photo» (es la frase que recomienda la guía de Gemini), mismas
 *    formas, colores y proporciones. Lo que regresa se compara contra la foto
 *    (silueta, bordes, paleta) y un rediseño se rechaza.
 *  · De frente, plano, centrado, fondo blanco puro: es lo que el pipeline
 *    separa sin dudar (fondo liso desde las orillas).
 *  · Sin tela, sombras, perspectiva ni elementos agregados: todo eso es lo que
 *    hizo fallar la foto.
 *  · Si algo no se lee, lo más parecido posible, SIN INVENTAR: una letra
 *    inventada es peor que una borrosa, porque la borrosa se nota. */
export const INSTRUCCIONES_DE_RECONSTRUCCION = [
  "This is a customer photo of a logo that will be embroidered. Reproduce EXACTLY the same logo, as a clean flat digital artwork.",
  "Keep the text letter by letter exactly as in the photo (do not translate, correct or change spelling), and keep the same shapes, the same colors, the same line thickness and the same proportions.",
  "Output: the logo only, front-facing, flat, centered, on a pure white (#FFFFFF) background, high resolution.",
  "Remove the fabric, wrinkles, shadows, reflections and perspective. Do not add any element, border, background, mockup, text or effect. Do not restyle, modernize or simplify the design.",
  "If some part is illegible, keep it as close as possible to what is visible rather than inventing new content.",
].join(" ");

/* ═══ EL PUERTO ═══════════════════════════════════════════════════════════ */

export type ImagenDeEntrada = {
  bytes: Uint8Array;
  mime: "image/png" | "image/jpeg" | "image/webp";
};

export type ImagenReconstruida = {
  png: Uint8Array;
  mime: string;
  modelo: string;
  proveedor: string;
  /** Id de la petición del lado del proveedor, si lo manda (para soporte). */
  idDelProveedor?: string;
  /** Marca de agua que el proveedor declara poner (Gemini: SynthID). */
  marcaDeAgua?: string;
  /** Tokens que reporta el proveedor (OpenAI `usage`), para seguir el costo. */
  uso?: UsoDelProveedor;
};

export type UsoDelProveedor = {
  entrada: number | null;
  salida: number | null;
  total: number | null;
};

export interface ProveedorDeImagen {
  readonly nombre: string;
  readonly modelo: string;
  reconstruir(imagen: ImagenDeEntrada, instrucciones: string): Promise<ImagenReconstruida>;
}

const MENSAJE_DE_FALLO: Record<CodigoDeFalloDeImagen, string> = {
  "tiempo-agotado": "El servicio de imagen tardó demasiado.",
  "rechazado-por-el-proveedor": "El servicio de imagen no quiso procesar esta foto.",
  "sin-imagen": "El servicio de imagen no devolvió ninguna imagen.",
  "limite-del-proveedor": "El servicio de imagen está saturado.",
  "proveedor-caido": "El servicio de imagen no respondió bien.",
  "peticion-invalida": "El servicio de imagen no aceptó la petición.",
  red: "No se pudo hablar con el servicio de imagen.",
  "respuesta-demasiado-grande": "La imagen reconstruida pesa demasiado para regresar.",
  "sin-saldo": "La cuenta del servicio de imagen no tiene saldo.",
};

/** Error de un adaptador. Su mensaje NUNCA lleva la llave ni la respuesta
 *  cruda del proveedor: sólo el código y el estado HTTP. */
export class ErrorDeProveedorDeImagen extends Error {
  override name = "ErrorDeProveedorDeImagen";
  constructor(
    readonly codigo: CodigoDeFalloDeImagen,
    readonly estado?: number,
    readonly idDelProveedor?: string,
    /** Sólo en `red`: el código del sistema (`ECONNRESET`,
     *  `SELF_SIGNED_CERT_IN_CHAIN`…). Nunca un mensaje libre. */
    readonly causa?: string,
  ) {
    super(`${codigo}${estado ? ` (HTTP ${estado})` : ""}`);
  }
}

const reintentable = (e: unknown) =>
  e instanceof ErrorDeProveedorDeImagen &&
  (e.codigo === "proveedor-caido" || e.codigo === "limite-del-proveedor");

/* ── utilidades ─────────────────────────────────────────────────────────── */

export function aBase64(b: Uint8Array): string {
  return Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString("base64");
}
export function deBase64(s: string): Uint8Array {
  return new Uint8Array(Buffer.from(s, "base64"));
}

export function imagenDeDataUrl(dataUrl: string): ImagenDeEntrada {
  const coma = dataUrl.indexOf(",");
  const mime = dataUrl.slice(5, dataUrl.indexOf(";")) as ImagenDeEntrada["mime"];
  return { bytes: deBase64(dataUrl.slice(coma + 1)), mime };
}

/** Ancho y alto de un PNG, del bloque IHDR. `null` si no es PNG. */
export function medidasDePng(b: Uint8Array): { ancho: number; alto: number } | null {
  if (b.length < 24 || b[0] !== 0x89 || b[1] !== 0x50 || b[2] !== 0x4e || b[3] !== 0x47)
    return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { ancho: v.getUint32(16), alto: v.getUint32(20) };
}

function mimeDeBytes(b: Uint8Array): string {
  if (medidasDePng(b)) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return "application/octet-stream";
}

function codigoDeEstado(estado: number): CodigoDeFalloDeImagen {
  if (estado === 429) return "limite-del-proveedor";
  if (estado >= 500) return "proveedor-caido";
  return "peticion-invalida";
}

/** `fetch` con tope de tiempo. Traduce el aborto y la red caída a códigos. */
async function pedir(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  hacerFetch: typeof fetch,
): Promise<Response> {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), timeoutMs);
  try {
    return await hacerFetch(url, { ...init, signal: control.signal });
  } catch (e) {
    if (control.signal.aborted) throw new ErrorDeProveedorDeImagen("tiempo-agotado");
    const codigo = (e as { cause?: { code?: unknown } }).cause?.code;
    throw new ErrorDeProveedorDeImagen(
      "red",
      undefined,
      undefined,
      typeof codigo === "string" && /^[A-Z0-9_]{2,40}$/.test(codigo) ? codigo : undefined,
    );
  } finally {
    clearTimeout(reloj);
  }
}

/* ═══ GEMINI · Nano Banana ═════════════════════════════════════════════════
 *
 * Verificado el 2026-09-28 en https://ai.google.dev/gemini-api/docs/image-generation
 * (y https://ai.google.dev/gemini-api/docs/interactions):
 *
 *   POST https://generativelanguage.googleapis.com/v1beta/interactions
 *   x-goog-api-key: <llave>
 *   { model, input: [{type:"image", mime_type, data}, {type:"text", text}],
 *     response_format: {type:"image", mime_type:"image/png", image_size:"1K"} }
 *
 * Con `response_format` de imagen contesta sólo la imagen, sin texto. La
 * respuesta trae `steps[]`; la imagen buena es el ÚLTIMO bloque `type:"image"`
 * de los pasos `model_output` (los pasos `thought` traen imágenes intermedias
 * que no se cobran y no se usan). `image_size` va con K mayúscula. La
 * proporción por omisión sigue a la de la foto de entrada. `generateContent`
 * sigue soportado, pero la guía recomienda Interactions para lo nuevo.
 *
 * Modelos (misma página): `gemini-3.1-flash-image` (Nano Banana 2, POR
 * OMISIÓN), `gemini-3.1-flash-lite-image` (el más barato, sólo 1K),
 * `gemini-3-pro-image` (Nano Banana Pro, premium). Toda salida lleva la marca
 * de agua invisible SynthID: se registra en la procedencia. */
export const MODELO_GEMINI_POR_OMISION = "gemini-3.1-flash-image";

/** Costo por imagen de salida a 1K, en dólares (página de precios oficial de
 *  Gemini, 2026-09). No hay capa gratuita para los modelos de imagen. Es
 *  ESTIMADO: el proveedor cobra también los tokens de entrada. */
export const COSTO_ESTIMADO_USD: Readonly<Record<string, number>> = {
  "gemini-3.1-flash-lite-image": 0.0336,
  "gemini-3.1-flash-image": 0.067,
  "gemini-3-pro-image": 0.134,
};

type BloqueGemini = { type?: string; data?: string; mime_type?: string };
type PasoGemini = { type?: string; content?: BloqueGemini[] };

/** La última imagen que no es pensamiento, en cualquiera de las formas que
 *  documenta la API (pasos, salidas o el atajo `output_image`). */
export function imagenDeLaInteraccion(cuerpo: unknown): string | null {
  const c = (cuerpo ?? {}) as {
    steps?: PasoGemini[];
    outputs?: BloqueGemini[];
    output_image?: { data?: string };
  };
  const deLosPasos = (c.steps ?? [])
    .filter((p) => p.type === "model_output")
    .flatMap((p) => p.content ?? [])
    .filter((b) => b.type === "image" && b.data);
  if (deLosPasos.length) return deLosPasos[deLosPasos.length - 1]!.data!;
  const deLasSalidas = (c.outputs ?? []).filter((b) => b.type === "image" && b.data);
  if (deLasSalidas.length) return deLasSalidas[deLasSalidas.length - 1]!.data!;
  return c.output_image?.data ?? null;
}

export class ProveedorGemini implements ProveedorDeImagen {
  readonly nombre = "gemini";
  readonly marcaDeAgua = "SynthID";
  constructor(
    private readonly llave: string,
    readonly modelo: string = MODELO_GEMINI_POR_OMISION,
    private readonly timeoutMs = 90_000,
    private readonly hacerFetch: typeof fetch = fetch,
  ) {}

  async reconstruir(imagen: ImagenDeEntrada, instrucciones: string): Promise<ImagenReconstruida> {
    const r = await pedir(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",
        headers: { "x-goog-api-key": this.llave, "content-type": "application/json" },
        body: JSON.stringify({
          model: this.modelo,
          input: [
            { type: "image", mime_type: imagen.mime, data: aBase64(imagen.bytes) },
            { type: "text", text: instrucciones },
          ],
          /* 1K: sobra para el pipeline, es el tamaño que dan los tres modelos
           * y deja la respuesta muy por debajo del tope que puede regresar a
           * la tablet. */
          response_format: { type: "image", mime_type: "image/png", image_size: "1K" },
        }),
      },
      this.timeoutMs,
      this.hacerFetch,
    );
    const idDelProveedor = r.headers.get("x-request-id") ?? undefined;
    if (!r.ok) {
      const texto = r.status === 400 ? await r.text().catch(() => "") : "";
      throw new ErrorDeProveedorDeImagen(
        /SAFETY|PROHIBITED|BLOCK/i.test(texto)
          ? "rechazado-por-el-proveedor"
          : codigoDeEstado(r.status),
        r.status,
        idDelProveedor,
      );
    }
    const cuerpo = (await r.json().catch(() => null)) as unknown;
    const datos = imagenDeLaInteraccion(cuerpo);
    if (!datos) {
      const bloqueo = /SAFETY|PROHIBITED|BLOCKED/i.test(JSON.stringify(cuerpo ?? {}));
      throw new ErrorDeProveedorDeImagen(
        bloqueo ? "rechazado-por-el-proveedor" : "sin-imagen",
        r.status,
        idDelProveedor,
      );
    }
    const png = deBase64(datos);
    return {
      png,
      mime: mimeDeBytes(png),
      modelo: this.modelo,
      proveedor: this.nombre,
      marcaDeAgua: this.marcaDeAgua,
      ...(idDelProveedor ? { idDelProveedor } : {}),
    };
  }
}

/* ═══ OPENAI · Images edit ═════════════════════════════════════════════════
 *
 * Verificado el 2026-09-28 en
 * https://developers.openai.com/api/reference/resources/images/methods/edit
 * (y la guía …/api/docs/guides/image-generation?api=image, que recomienda
 * gpt-image-2.5-sunburst para editar): `POST https://api.openai.com/v1/images/edits`,
 * multipart con `model`, `image[]`, `prompt`, `size` («auto» o WxH),
 * `quality` (low|medium|high|xhigh|max|auto), `background`
 * (transparent|opaque|auto), `input_fidelity` (high|low), `output_format`
 * (png|jpeg|webp) y `n`; responde `data[0].b64_json` y `usage`
 * (input_tokens, output_tokens, total_tokens, *_details).
 *
 * Por omisión gpt-image-2.5-sunburst: fidelidad antes que velocidad. Calidad
 * «medium» (decisión del 2026-09-28: el pipeline trabaja a ≤ 1600 px y la
 * compuerta mide a 128; «high» cuesta más sin cambiar lo que se mide). */
export const MODELO_OPENAI_POR_OMISION = "gpt-image-2.5-sunburst";

export class ProveedorOpenAI implements ProveedorDeImagen {
  readonly nombre = "openai";
  constructor(
    private readonly llave: string,
    readonly modelo: string = MODELO_OPENAI_POR_OMISION,
    private readonly timeoutMs = 90_000,
    private readonly hacerFetch: typeof fetch = fetch,
  ) {}

  async reconstruir(imagen: ImagenDeEntrada, instrucciones: string): Promise<ImagenReconstruida> {
    const forma = new FormData();
    forma.append("model", this.modelo);
    const ext = imagen.mime === "image/png" ? "png" : imagen.mime === "image/webp" ? "webp" : "jpg";
    forma.append("image[]", new Blob([imagen.bytes.slice()], { type: imagen.mime }), `foto.${ext}`);
    forma.append("prompt", instrucciones);
    forma.append("size", "auto");
    forma.append("quality", "medium");
    /* «high»: es un logotipo; se pide conservar el dibujo de la entrada. */
    forma.append("input_fidelity", "high");
    /* Opaco: el prompt pide fondo blanco y el pipeline separa el fondo él
     * mismo; un alfa del proveedor sería una decisión de fondo ajena. */
    forma.append("background", "opaque");
    forma.append("output_format", "png");
    forma.append("n", "1");
    const r = await pedir(
      "https://api.openai.com/v1/images/edits",
      { method: "POST", headers: { authorization: `Bearer ${this.llave}` }, body: forma },
      this.timeoutMs,
      this.hacerFetch,
    );
    const idDelProveedor = r.headers.get("x-request-id") ?? undefined;
    if (!r.ok) {
      /* 400 con `moderation_blocked` / `content_policy_violation`: se rechazó.
       * 429 con `insufficient_quota` (visto el 2026-09-28 en la prueba real:
       * `credit_balance_exhausted`) NO es saturación: reintentar no sirve. */
      const texto = r.status === 400 || r.status === 429 ? await r.text().catch(() => "") : "";
      throw new ErrorDeProveedorDeImagen(
        /moderation|content_policy|safety/i.test(texto)
          ? "rechazado-por-el-proveedor"
          : /insufficient_quota|credit_balance|billing/i.test(texto)
            ? "sin-saldo"
            : codigoDeEstado(r.status),
        r.status,
        idDelProveedor,
      );
    }
    const cuerpo = (await r.json().catch(() => null)) as {
      data?: { b64_json?: string }[];
      usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number };
    } | null;
    const datos = cuerpo?.data?.[0]?.b64_json;
    if (!datos) throw new ErrorDeProveedorDeImagen("sin-imagen", r.status, idDelProveedor);
    const png = deBase64(datos);
    const u = cuerpo?.usage;
    return {
      png,
      mime: mimeDeBytes(png),
      modelo: this.modelo,
      proveedor: this.nombre,
      ...(idDelProveedor ? { idDelProveedor } : {}),
      ...(u
        ? {
            uso: {
              entrada: u.input_tokens ?? null,
              salida: u.output_tokens ?? null,
              total: u.total_tokens ?? null,
            },
          }
        : {}),
    };
  }
}

/* ═══ SIMULADO · para pruebas ══════════════════════════════════════════════
 *
 * Determinista y sin red. Devuelve la imagen que se le dé (`fixture`), o la
 * función que la elige a partir de la entrada. `null` = «no tengo nada para
 * esta foto», y el servicio lo contesta como `no-disponible`: así el resto de
 * las pruebas de interfaz, con sus fotos, se comportan como con el servicio
 * apagado.
 *
 * DESDE EL ENTORNO (`IMAGEN_IA_PROVEEDOR=simulado` + `IMAGEN_IA_SIMULADO_DIR`)
 * elige el archivo `<ancho>x<alto>.png` de esa carpeta según las medidas del
 * PNG que llegó (la pantalla siempre manda el PNG de `normalizarImagen`). Es un
 * gancho de prueba y así se declara: en producción no se configura. */
export class ProveedorSimulado implements ProveedorDeImagen {
  readonly nombre = "simulado";
  readonly modelo = "simulado-fixture";
  constructor(
    private readonly fixture:
      Uint8Array | ((entrada: ImagenDeEntrada) => Promise<Uint8Array | null> | Uint8Array | null),
  ) {}

  async reconstruir(imagen: ImagenDeEntrada): Promise<ImagenReconstruida> {
    const png = typeof this.fixture === "function" ? await this.fixture(imagen) : this.fixture;
    if (!png) throw new SinFixture();
    return { png, mime: mimeDeBytes(png), modelo: this.modelo, proveedor: this.nombre };
  }
}

export class SinFixture extends Error {
  override name = "SinFixture";
}

export function simuladoDesdeCarpeta(dir: string): ProveedorSimulado {
  return new ProveedorSimulado(async (entrada) => {
    const m = medidasDePng(entrada.bytes);
    if (!m) return null;
    const { readFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    try {
      return new Uint8Array(await readFile(join(dir, `${m.ancho}x${m.alto}.png`)));
    } catch {
      return null;
    }
  });
}

/* ═══ EL SERVICIO ══════════════════════════════════════════════════════════ */

export type LineaDeLog = {
  evento: "reconstruccion-ia";
  requestId: string;
  proveedor: string;
  modelo: string;
  ms: number;
  resultado: RespuestaDeReconstruccion["tipo"];
  codigo?: string;
  intentos: number;
  motivo: string;
  idDelProveedor?: string;
  /** Dólares estimados de la llamada (`COSTO_ESTIMADO_USD`); `null` si el
   *  modelo no tiene precio cargado o no se sabe si se cobró. Nunca la llave
   *  ni la imagen. */
  costoEstimadoUsd: number | null;
  /** Tokens reportados por el proveedor, si los reporta. */
  uso?: UsoDelProveedor;
  /** En una falla de red, el código del sistema. */
  causa?: string;
};

export type DependenciasDelServicio = {
  config: ConfigDeImagenIA;
  requestId: string;
  /** Inyectable para pruebas; por omisión, del entorno. */
  proveedor?: ProveedorDeImagen | null;
  registrar?: (l: LineaDeLog) => void;
  esperar?: (ms: number) => Promise<void>;
};

/** El proveedor que dice el entorno, o `null` con el porqué. */
export function proveedorDelEntorno(
  c: ConfigDeImagenIA,
): { proveedor: ProveedorDeImagen } | { sinProveedor: string } {
  switch (c.proveedor) {
    case "gemini":
      return c.gemini
        ? { proveedor: new ProveedorGemini(c.gemini.llave, c.gemini.modelo, c.timeoutMs) }
        : { sinProveedor: "IMAGEN_IA_PROVEEDOR=gemini sin GEMINI_API_KEY" };
    case "openai":
      return c.openai
        ? { proveedor: new ProveedorOpenAI(c.openai.llave, c.openai.modelo, c.timeoutMs) }
        : { sinProveedor: "IMAGEN_IA_PROVEEDOR=openai sin OPENAI_API_KEY" };
    case "simulado":
      return c.simuladoDir
        ? { proveedor: simuladoDesdeCarpeta(c.simuladoDir) }
        : { sinProveedor: "IMAGEN_IA_PROVEEDOR=simulado sin IMAGEN_IA_SIMULADO_DIR" };
    default:
      return { sinProveedor: "apagado" };
  }
}

const registrarPorOmision = (l: LineaDeLog) =>
  console.log(JSON.stringify({ nivel: l.resultado === "fallo" ? "warn" : "info", ...l }));

/** Atiende una petición ya validada por zod. Nunca lanza por el proveedor:
 *  toda falla vuelve como `fallo` con su código, y la pantalla sigue con
 *  «Necesitamos otra foto». */
export async function atenderReconstruccion(
  entrada: EntradaDeReconstruccion,
  d: DependenciasDelServicio,
): Promise<RespuestaDeReconstruccion> {
  const registrar = d.registrar ?? registrarPorOmision;
  const esperar = d.esperar ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const t0 = Date.now();
  const elegido =
    d.proveedor !== undefined
      ? d.proveedor
        ? { proveedor: d.proveedor }
        : { sinProveedor: "apagado" }
      : proveedorDelEntorno(d.config);

  if ("sinProveedor" in elegido) {
    if (elegido.sinProveedor !== "apagado")
      console.error(`[reconstruccion-ia] configuración incompleta: ${elegido.sinProveedor}.`);
    registrar({
      evento: "reconstruccion-ia",
      requestId: d.requestId,
      proveedor: d.config.proveedor,
      modelo: "",
      ms: Date.now() - t0,
      resultado: "no-disponible",
      intentos: 0,
      motivo: entrada.motivo,
      costoEstimadoUsd: 0,
    });
    return {
      tipo: "no-disponible",
      motivo: elegido.sinProveedor === "apagado" ? "apagado" : "sin-configurar",
    };
  }

  const p = elegido.proveedor;
  const imagen = imagenDeDataUrl(entrada.imagen);
  const pistas: string[] = [];
  if (entrada.pistas?.texto)
    pistas.push(
      `Hint from the store clerk (use only if it matches the photo): the logo text reads "${entrada.pistas.texto.replace(/["\\]/g, "")}".`,
    );
  if (entrada.pistas?.colores?.length)
    pistas.push(`Colors measured on the photo: ${entrada.pistas.colores.join(", ")}.`);
  const instrucciones = [INSTRUCCIONES_DE_RECONSTRUCCION, ...pistas].join(" ");

  let intentos = 0;
  let ultimoError: unknown = null;
  /* UN reintento, sólo en 5xx/429: cada intento cuesta dinero. */
  while (intentos < 2) {
    intentos++;
    try {
      const r = await p.reconstruir(imagen, instrucciones);
      const dataUrl = `data:${r.mime === "application/octet-stream" ? "image/png" : r.mime};base64,${aBase64(r.png)}`;
      if (dataUrl.length > MAX_DATA_URL_DEL_RELEVO)
        throw new ErrorDeProveedorDeImagen("respuesta-demasiado-grande");
      const ms = Date.now() - t0;
      registrar({
        evento: "reconstruccion-ia",
        requestId: d.requestId,
        proveedor: r.proveedor,
        modelo: r.modelo,
        ms,
        resultado: "reconstruida",
        intentos,
        motivo: entrada.motivo,
        /* Un reintento sólo sigue a un 5xx/429, que no generó imagen. */
        costoEstimadoUsd: COSTO_ESTIMADO_USD[r.modelo] ?? null,
        ...(r.uso ? { uso: r.uso } : {}),
        ...(r.idDelProveedor ? { idDelProveedor: r.idDelProveedor } : {}),
      });
      return {
        tipo: "reconstruida",
        imagen: dataUrl,
        proveedor: r.proveedor,
        modelo: r.modelo,
        ms,
        marcaDeAgua: r.marcaDeAgua ?? null,
      };
    } catch (e) {
      ultimoError = e;
      if (e instanceof SinFixture) break;
      if (!reintentable(e) || intentos >= 2) break;
      await esperar(1_000);
    }
  }

  const ms = Date.now() - t0;
  if (ultimoError instanceof SinFixture) {
    registrar({
      evento: "reconstruccion-ia",
      requestId: d.requestId,
      proveedor: p.nombre,
      modelo: p.modelo,
      ms,
      resultado: "no-disponible",
      intentos,
      motivo: entrada.motivo,
      costoEstimadoUsd: 0,
    });
    return { tipo: "no-disponible", motivo: "sin-fixture" };
  }
  const codigo: CodigoDeFalloDeImagen =
    ultimoError instanceof ErrorDeProveedorDeImagen ? ultimoError.codigo : "red";
  registrar({
    evento: "reconstruccion-ia",
    requestId: d.requestId,
    proveedor: p.nombre,
    modelo: p.modelo,
    ms,
    resultado: "fallo",
    codigo,
    intentos,
    motivo: entrada.motivo,
    /* Una falla puede haberse cobrado (una imagen que no regresó por pesada):
     * no se sabe, y se dice `null` en vez de cero. */
    costoEstimadoUsd: null,
    ...(ultimoError instanceof ErrorDeProveedorDeImagen && ultimoError.idDelProveedor
      ? { idDelProveedor: ultimoError.idDelProveedor }
      : {}),
    ...(ultimoError instanceof ErrorDeProveedorDeImagen && ultimoError.causa
      ? { causa: ultimoError.causa }
      : {}),
  });
  return { tipo: "fallo", codigo, mensaje: MENSAJE_DE_FALLO[codigo] };
}
