/* Núcleo PURO de la vía HD local: quitar fondo (IS-Net) + super-resolución ×4
 * (Real-ESRGAN) por mosaicos. Orden: ×4 primero, fondo después. El runtime se INYECTA (`EjecutorOnnx`):
 * onnxruntime-web en el worker de la tablet, onnxruntime-node en el banco.
 * Así el navegador y el eval corren exactamente el mismo código.
 *
 * LA FORMA DEL LOGOTIPO MANDA. La máscara de IA no tiene la última palabra
 * sobre los blancos internos (pan de Burger King, foto 06 de la bitácora): se
 * compara contra `separarDelFondoRobusto` —la máscara del pipeline, que NO se
 * modifica— y todo hueco que la IA abrió DENTRO del logotipo (fondo de IA que
 * no toca la orilla) donde el pipeline ve logotipo se CONSERVA opaco. Lo que se
 * conservó y lo que difiere en la orilla se DECLARA en `diferencias` para que
 * la compuerta decida. */

import { separarDelFondoRobusto } from "@/lib/vector/contraformas";
import type { ImagenRgba } from "@/lib/vector/pre-analisis";

export type TensorHd = { data: Float32Array; dims: readonly number[] };
export type EjecutorOnnx = (entrada: Float32Array, forma: readonly number[]) => Promise<TensorHd>;

export type PasoHd = {
  paso: "quitar-fondo" | "super-resolucion" | "comparar-mascara";
  modelo: string;
  ms: number;
};

export type DiferenciasDeMascara = {
  /** Píxeles (a la resolución de entrada) que el pipeline llama logotipo y la
   *  IA llamó fondo DENTRO de la figura: blanco interno que la IA borraba. */
  blancoInternoQueLaIaBorraba: number;
  /** De esos, cuántos se devolvieron opacos (todos si `conservarBlancosInternos`). */
  blancoInternoConservado: number;
  /** Logotipo para el pipeline, fondo para la IA, pegado a la orilla. */
  logoQueLaIaQuitoEnLaOrilla: number;
  /** Fondo para el pipeline, logotipo para la IA. */
  fondoQueLaIaConservo: number;
  /** Fracción del área de logotipo del pipeline que la IA borraba por dentro. */
  fraccionBlancoInterno: number;
  /** IoU de las dos máscaras. */
  iou: number;
  metodoDelPipeline: string;
};

export type OpcionesHd = {
  quitarFondo?: boolean;
  escala?: number;
  ladoMaximoEntrada?: number;
  conservarBlancosInternos?: boolean;
  onProgreso?: (p: { paso: string; avance: number }) => void;
  /** Se llama tras el primer mosaico con la proyección del total en ms; si
   *  devuelve un motivo, se aborta con `noDisponible`. */
  vigilarTiempo?: (msProyectado: number) => string | null;
  señal?: AbortSignal;
};

export type ResultadoNucleo = {
  rgba: Uint8ClampedArray;
  ancho: number;
  alto: number;
  pasos: PasoHd[];
  entrada: { ancho: number; alto: number; reducida: boolean };
  diferencias: DiferenciasDeMascara | null;
};

export class NoDisponible extends Error {
  constructor(public motivo: string) {
    super(motivo);
  }
}

export const LADO_ISNET = 1024;
export const MOSAICO = 128;
export const SOLAPE = 16;

const ahora = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
const revisar = (s?: AbortSignal) => {
  if (s?.aborted) throw new DOMException("cancelado", "AbortError");
};

/** Bilineal RGBA → RGBA a W×H (para recortar entrada y para el «antes» del banco). */
export function escalarBilineal(img: ImagenRgba, W: number, H: number): ImagenRgba {
  const out = new Uint8ClampedArray(W * H * 4);
  const sx = img.width / W,
    sy = img.height / H;
  for (let y = 0; y < H; y += 1) {
    const fy = Math.min(img.height - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy),
      y1 = Math.min(img.height - 1, y0 + 1),
      wy = fy - y0;
    for (let x = 0; x < W; x += 1) {
      const fx = Math.min(img.width - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx),
        x1 = Math.min(img.width - 1, x0 + 1),
        wx = fx - x0;
      for (let c = 0; c < 4; c += 1) {
        const a = img.data[(y0 * img.width + x0) * 4 + c]!,
          b = img.data[(y0 * img.width + x1) * 4 + c]!,
          d = img.data[(y1 * img.width + x0) * 4 + c]!,
          e = img.data[(y1 * img.width + x1) * 4 + c]!;
        out[(y * W + x) * 4 + c] =
          (a * (1 - wx) + b * wx) * (1 - wy) + (d * (1 - wx) + e * wx) * wy;
      }
    }
  }
  return { data: out, width: W, height: H };
}

/** Bilineal de un plano float (máscara) a W×H. */
function escalarPlano(p: Float32Array, w: number, h: number, W: number, H: number): Float32Array {
  const out = new Float32Array(W * H);
  const sx = w / W,
    sy = h / H;
  for (let y = 0; y < H; y += 1) {
    const fy = Math.min(h - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy),
      y1 = Math.min(h - 1, y0 + 1),
      wy = fy - y0;
    for (let x = 0; x < W; x += 1) {
      const fx = Math.min(w - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx),
        x1 = Math.min(w - 1, x0 + 1),
        wx = fx - x0;
      out[y * W + x] =
        (p[y0 * w + x0]! * (1 - wx) + p[y0 * w + x1]! * wx) * (1 - wy) +
        (p[y1 * w + x0]! * (1 - wx) + p[y1 * w + x1]! * wx) * wy;
    }
  }
  return out;
}

/** Preproceso de rembg `dis_general_use`: estirar a 1024², dividir entre el
 *  máximo, restar media (0.485, 0.456, 0.406), desviación 1. */
export function aTensorIsnet(img: ImagenRgba): Float32Array {
  const r = escalarBilineal(img, LADO_ISNET, LADO_ISNET);
  const n = LADO_ISNET * LADO_ISNET;
  let max = 1;
  for (let i = 0; i < n; i += 1)
    for (let c = 0; c < 3; c += 1) max = Math.max(max, r.data[i * 4 + c]!);
  const media = [0.485, 0.456, 0.406];
  const t = new Float32Array(3 * n);
  for (let i = 0; i < n; i += 1)
    for (let c = 0; c < 3; c += 1) t[c * n + i] = r.data[i * 4 + c]! / max - media[c]!;
  return t;
}

/** Salida de IS-Net → máscara suave [0,1] al tamaño de la imagen (min-max, como rembg). */
export function mascaraIsnet(salida: TensorHd, W: number, H: number): Float32Array {
  const n = LADO_ISNET * LADO_ISNET;
  const d = salida.data.subarray(0, n);
  let mi = Infinity,
    ma = -Infinity;
  for (const v of d) {
    if (v < mi) mi = v;
    if (v > ma) ma = v;
  }
  const rango = ma - mi || 1;
  const norm = new Float32Array(n);
  for (let i = 0; i < n; i += 1) norm[i] = (d[i]! - mi) / rango;
  return escalarPlano(norm, LADO_ISNET, LADO_ISNET, W, H);
}

/** Compara la máscara de IA con la del pipeline; devuelve las diferencias y la
 *  lista de píxeles de blanco interno (fondo de IA encerrado + logo del pipeline). */
export function compararMascaras(
  img: ImagenRgba,
  ia: Float32Array,
): { diferencias: DiferenciasDeMascara; internos: Uint8Array } {
  const { width: W, height: H } = img;
  const sep = separarDelFondoRobusto(img);
  const pipe = sep.mascara;
  const n = W * H;
  // Fondo de IA conectado a la orilla (inundación 4-vecinos).
  const alOrilla = new Uint8Array(n);
  const pila: number[] = [];
  const sembrar = (i: number) => {
    if (!alOrilla[i] && ia[i]! < 0.5) {
      alOrilla[i] = 1;
      pila.push(i);
    }
  };
  for (let x = 0; x < W; x += 1) {
    sembrar(x);
    sembrar((H - 1) * W + x);
  }
  for (let y = 0; y < H; y += 1) {
    sembrar(y * W);
    sembrar(y * W + W - 1);
  }
  while (pila.length) {
    const i = pila.pop()!;
    const x = i % W,
      y = (i / W) | 0;
    if (x > 0) sembrar(i - 1);
    if (x < W - 1) sembrar(i + 1);
    if (y > 0) sembrar(i - W);
    if (y < H - 1) sembrar(i + W);
  }
  const internos = new Uint8Array(n);
  let interno = 0,
    orilla = 0,
    extra = 0,
    inter = 0,
    union = 0,
    logoPipe = 0;
  for (let i = 0; i < n; i += 1) {
    const p = pipe[i] === true,
      a = ia[i]! >= 0.5;
    if (p) logoPipe += 1;
    if (p && a) inter += 1;
    if (p || a) union += 1;
    if (p && !a) {
      if (alOrilla[i]) orilla += 1;
      else {
        interno += 1;
        internos[i] = 1;
      }
    }
    if (!p && a) extra += 1;
  }
  return {
    internos,
    diferencias: {
      blancoInternoQueLaIaBorraba: interno,
      blancoInternoConservado: 0,
      logoQueLaIaQuitoEnLaOrilla: orilla,
      fondoQueLaIaConservo: extra,
      fraccionBlancoInterno: logoPipe ? interno / logoPipe : 0,
      iou: union ? inter / union : 1,
      metodoDelPipeline: sep.metodo,
    },
  };
}

/** Super-resolución por mosaicos con solape: cada mosaico se corre con un
 *  margen de `SOLAPE` px y sólo se pega su centro, así no quedan costuras. */
export async function superResolver(
  img: ImagenRgba,
  correr: EjecutorOnnx,
  escala: number,
  op: Pick<OpcionesHd, "onProgreso" | "vigilarTiempo" | "señal"> = {},
): Promise<Float32Array> {
  const { width: W, height: H } = img;
  const OW = W * escala,
    OH = H * escala;
  const out = new Float32Array(3 * OW * OH);
  const cols = Math.ceil(W / MOSAICO),
    filas = Math.ceil(H / MOSAICO);
  const total = cols * filas;
  let hechos = 0;
  const t0 = ahora();
  for (let ty = 0; ty < filas; ty += 1)
    for (let tx = 0; tx < cols; tx += 1) {
      revisar(op.señal);
      const x0 = tx * MOSAICO,
        y0 = ty * MOSAICO;
      const x1 = Math.min(W, x0 + MOSAICO),
        y1 = Math.min(H, y0 + MOSAICO);
      const px0 = Math.max(0, x0 - SOLAPE),
        py0 = Math.max(0, y0 - SOLAPE);
      const px1 = Math.min(W, x1 + SOLAPE),
        py1 = Math.min(H, y1 + SOLAPE);
      const tw = px1 - px0,
        th = py1 - py0,
        tn = tw * th;
      const t = new Float32Array(3 * tn);
      for (let y = 0; y < th; y += 1)
        for (let x = 0; x < tw; x += 1) {
          const s = ((py0 + y) * W + px0 + x) * 4;
          for (let c = 0; c < 3; c += 1) t[c * tn + y * tw + x] = img.data[s + c]! / 255;
        }
      const r = await correr(t, [1, 3, th, tw]);
      const rw = tw * escala,
        rn = rw * th * escala;
      for (let y = (y0 - py0) * escala; y < (y1 - py0) * escala; y += 1)
        for (let x = (x0 - px0) * escala; x < (x1 - px0) * escala; x += 1) {
          const oy = py0 * escala + y,
            ox = px0 * escala + x;
          for (let c = 0; c < 3; c += 1)
            out[c * OW * OH + oy * OW + ox] = r.data[c * rn + y * rw + x]!;
        }
      hechos += 1;
      op.onProgreso?.({ paso: "super-resolucion", avance: hechos / total });
      if (hechos === 1 && op.vigilarTiempo) {
        const motivo = op.vigilarTiempo((ahora() - t0) * total);
        if (motivo) throw new NoDisponible(motivo);
      }
    }
  return out;
}

/** SANGRADO DE COLOR (v2, 2026-10-07). El arte limpio trae RGB arbitrario
 *  bajo el alfa 0 (negro o blanco). Si se le pasa así a Real-ESRGAN, el modelo
 *  mezcla la tinta con ese fondo en la orilla (halos). Se aplana: cada píxel
 *  transparente toma el color de la tinta opaca más cercana (dilatación por
 *  anillos, `px` pasos, 8-vecinos); lo que quede lejos de toda tinta toma el
 *  color medio de la tinta (fondo neutro). El alfa se ignora aquí. */
export function sangrarColor(img: ImagenRgba, px = 8): ImagenRgba {
  const { width: W, height: H, data } = img;
  const n = W * H;
  const out = new Uint8ClampedArray(data);
  const lleno = new Uint8Array(n);
  let sr = 0,
    sg = 0,
    sb = 0,
    cuenta = 0;
  for (let i = 0; i < n; i += 1)
    if (data[i * 4 + 3]! >= 128) {
      lleno[i] = 1;
      sr += data[i * 4]!;
      sg += data[i * 4 + 1]!;
      sb += data[i * 4 + 2]!;
      cuenta += 1;
    }
  let frontera: number[] = [];
  for (let i = 0; i < n; i += 1) if (!lleno[i]) frontera.push(i);
  for (let paso = 0; paso < px && frontera.length; paso += 1) {
    const nuevos: [number, number, number, number][] = [];
    const resto: number[] = [];
    for (const i of frontera) {
      const x = i % W,
        y = (i / W) | 0;
      let r = 0,
        g = 0,
        b = 0,
        k = 0;
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx,
            yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const j = yy * W + xx;
          if (lleno[j] !== 1) continue;
          r += out[j * 4]!;
          g += out[j * 4 + 1]!;
          b += out[j * 4 + 2]!;
          k += 1;
        }
      if (k) nuevos.push([i, r / k, g / k, b / k]);
      else resto.push(i);
    }
    for (const [i, r, g, b] of nuevos) {
      out[i * 4] = r;
      out[i * 4 + 1] = g;
      out[i * 4 + 2] = b;
      lleno[i] = 1;
    }
    frontera = resto;
  }
  const mr = cuenta ? sr / cuenta : 128,
    mg = cuenta ? sg / cuenta : 128,
    mb = cuenta ? sb / cuenta : 128;
  for (const i of frontera) {
    out[i * 4] = mr;
    out[i * 4 + 1] = mg;
    out[i * 4 + 2] = mb;
  }
  for (let i = 0; i < n; i += 1) out[i * 4 + 3] = 255;
  return { data: out, width: W, height: H };
}

/** Alfa ×escala por SEPARADO del color: interpolación suave del alfa del arte
 *  y umbral suave (smoothstep 0.25–0.75) para que la orilla quede limpia y
 *  antialiasada sin engordar ni adelgazar el trazo (el 0.5 se conserva). */
export function escalarAlfa(img: ImagenRgba, OW: number, OH: number): Float32Array {
  const { width: W, height: H } = img;
  const a = new Float32Array(W * H);
  for (let i = 0; i < W * H; i += 1) a[i] = img.data[i * 4 + 3]! / 255;
  const ag = escalarPlano(a, W, H, OW, OH);
  for (let i = 0; i < ag.length; i += 1) {
    const t = Math.min(1, Math.max(0, (ag[i]! - 0.25) / 0.5));
    ag[i] = t * t * (3 - 2 * t);
  }
  return ag;
}

const tieneAlfaReal = (img: ImagenRgba) => {
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i]! < 250) return true;
  return false;
};

/** Error tipado: dice en qué paso falló. */
export class ErrorHd extends Error {
  constructor(
    public paso: PasoHd["paso"] | "entrada",
    public causa: unknown,
  ) {
    super(`${paso}: ${causa instanceof Error ? causa.message : String(causa)}`);
  }
}

async function enPaso<T>(paso: ErrorHd["paso"], f: () => Promise<T> | T): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (e instanceof NoDisponible || e instanceof ErrorHd) throw e;
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ErrorHd(paso, e);
  }
}

/** ORDEN (Diego, 2026-10-07): primero ×4, DESPUÉS el fondo: IS-Net ve la
 *  imagen ya limpia de bloques JPEG y da orillas más limpias. Como la imagen
 *  HD excede la entrada del modelo (1024²), se reduce para calcular la
 *  MÁSCARA y la máscara se reescala (bilineal = suavizada) sobre la HD.
 *  Todo en memoria; nada toca disco. */
export async function mejorarConEjecutores(
  original: ImagenRgba,
  ejec: { fondo?: EjecutorOnnx | undefined; superres: EjecutorOnnx; modeloSuperres?: string },
  op: OpcionesHd = {},
): Promise<ResultadoNucleo> {
  const escala = op.escala ?? 4;
  const tope = op.ladoMaximoEntrada ?? 1024;
  const pasos: PasoHd[] = [];
  if (!original.width || !original.height) throw new ErrorHd("entrada", new Error("imagen vacía"));
  const k = Math.min(1, tope / Math.max(original.width, original.height));
  const img =
    k < 1
      ? escalarBilineal(
          original,
          Math.max(1, Math.round(original.width * k)),
          Math.max(1, Math.round(original.height * k)),
        )
      : original;
  const { width: W, height: H } = img;
  const OW = W * escala,
    OH = H * escala,
    on = OW * OH;

  // 1. Super-resolución SÓLO del color, sobre el arte aplanado con sangrado
  //    (sin alfa: el modelo nunca ve el fondo transparente).
  const conAlfa = tieneAlfaReal(img);
  const color = conAlfa ? sangrarColor(img) : img;
  let t = ahora();
  const rgb = await enPaso("super-resolucion", () =>
    superResolver(color, ejec.superres, escala, op),
  );
  pasos.push({
    paso: "super-resolucion",
    modelo: ejec.modeloSuperres ?? "realesr",
    ms: ahora() - t,
  });
  const hd: ImagenRgba = { data: new Uint8ClampedArray(on * 4), width: OW, height: OH };
  for (let i = 0; i < on; i += 1) {
    hd.data[i * 4] = rgb[i]! * 255;
    hd.data[i * 4 + 1] = rgb[on + i]! * 255;
    hd.data[i * 4 + 2] = rgb[2 * on + i]! * 255;
    hd.data[i * 4 + 3] = 255;
  }

  // 2. Alfa: el del arte limpio escalado aparte (camino por omisión), o —sólo
  //    con `quitarFondo` explícito (LOGO_HD_FONDO_IA=1)— la máscara de IS-Net.
  let diferencias: DiferenciasDeMascara | null = null;
  if (conAlfa) {
    const ag = escalarAlfa(img, OW, OH);
    for (let i = 0; i < on; i += 1) hd.data[i * 4 + 3] = ag[i]! * 255;
  } else if (op.quitarFondo === true && ejec.fondo) {
    revisar(op.señal);
    op.onProgreso?.({ paso: "quitar-fondo", avance: 0 });
    t = ahora();
    const fondo = ejec.fondo;
    const m1024 = await enPaso("quitar-fondo", async () => {
      const sal = await fondo(aTensorIsnet(hd), [1, 3, LADO_ISNET, LADO_ISNET]);
      return mascaraIsnet(sal, LADO_ISNET, LADO_ISNET);
    });
    pasos.push({ paso: "quitar-fondo", modelo: "isnet-general-use", ms: ahora() - t });
    revisar(op.señal);
    t = ahora();
    // La comparación se hace a la resolución de ENTRADA, contra el pipeline intacto.
    const cmp = await enPaso("comparar-mascara", () =>
      compararMascaras(img, escalarPlano(m1024, LADO_ISNET, LADO_ISNET, W, H)),
    );
    const ag = escalarPlano(m1024, LADO_ISNET, LADO_ISNET, OW, OH);
    const conservar = op.conservarBlancosInternos !== false;
    for (let y = 0; y < OH; y += 1)
      for (let x = 0; x < OW; x += 1) {
        const i = y * OW + x;
        const interno =
          conservar && cmp.internos[((y / escala) | 0) * W + ((x / escala) | 0)] === 1;
        hd.data[i * 4 + 3] = interno ? 255 : ag[i]! * 255;
      }
    if (conservar)
      cmp.diferencias.blancoInternoConservado = cmp.diferencias.blancoInternoQueLaIaBorraba;
    diferencias = cmp.diferencias;
    pasos.push({ paso: "comparar-mascara", modelo: "separarDelFondoRobusto", ms: ahora() - t });
    op.onProgreso?.({ paso: "quitar-fondo", avance: 1 });
  }
  return {
    rgba: hd.data,
    ancho: OW,
    alto: OH,
    pasos,
    entrada: { ancho: W, alto: H, reducida: k < 1 },
    diferencias,
  };
}

/** Nitidez: varianza del laplaciano (4-vecinos) sobre la luminancia. */
export function varianzaLaplaciano(img: ImagenRgba): number {
  const { width: W, height: H, data } = img;
  const g = new Float32Array(W * H);
  for (let i = 0; i < W * H; i += 1)
    g[i] = 0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!;
  let s = 0,
    s2 = 0,
    n = 0;
  for (let y = 1; y < H - 1; y += 1)
    for (let x = 1; x < W - 1; x += 1) {
      const i = y * W + x;
      const l = g[i - 1]! + g[i + 1]! + g[i - W]! + g[i + W]! - 4 * g[i]!;
      s += l;
      s2 += l * l;
      n += 1;
    }
  if (!n) return 0;
  const m = s / n;
  return s2 / n - m * m;
}
