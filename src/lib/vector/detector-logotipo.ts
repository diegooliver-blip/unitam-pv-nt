/* El detector de logotipos · la red propone dónde está, el pre-análisis decide.
 *
 * POR QUÉ EXISTE. El localizador clásico de `pre-analisis.ts` encuentra el
 * logotipo por CONEXIÓN: busca una superficie pareja (tarjeta, hoja, tela) que
 * encierre algo. Cuando esa superficie no existe —el logotipo pintado en una
 * pared con textura, la fachada de un local, un volante lleno de cosas— no hay
 * nada que lo rodee y dice «no se encontró». Una red entrenada para ver
 * logotipos no necesita esa superficie: mira la forma.
 *
 * DE DÓNDE SALE. El enfoque y los datos son los de DeepLogo (satojkovic, MIT):
 * un SSD sobre FlickrLogos-27. DeepLogo conoce 27 marcas famosas y los clientes
 * de UNITAM traen logotipos propios, así que aquí se usa una variante AGNÓSTICA
 * DE CLASE —una sola clase, «logotipo»—, entrenada con torchvision (BSD) y
 * exportada a ONNX int8. La procedencia completa está en
 * `conocimiento/logotipo/09-detector-de-logotipos.md`.
 *
 * QUÉ HACE ESTE ARCHIVO. Sólo la parte pura: llevar la foto al tensor de
 * entrada (estirada o con letterbox, según el contrato), leer las salidas de la red (UNA sola función de
 * adaptación al contrato), fusionar cajas del mismo logotipo, suprimir
 * duplicados y ordenar. No importa ningún runtime: quien ejecuta la red se
 * inyecta como `Ejecutor`. En el navegador es onnxruntime-web
 * (`detector-logotipo-navegador.ts`); en los evals, onnxruntime-node. Así las
 * dos rutas corren EXACTAMENTE el mismo código antes y después de la red.
 *
 * LO QUE NO HACE, A PROPÓSITO. No recorta, no endereza, no corrige luz: eso ya
 * lo hace bien el pre-análisis, con perspectiva real y con la honestidad de
 * decir «vuelve a tomarla». La red sólo le dice DÓNDE mirar. Una caja de la red
 * nunca se entrega como recorte por sí sola.
 *
 * COSTO: cero dólares. Corre en el dispositivo; lo que cuesta es la descarga
 * del modelo y del wasm (una vez, en la subida del logotipo) y los
 * milisegundos, que se miden. */

import type { Caja, ImagenRgba } from "@/lib/vector/pre-analisis";

/* ── 1. El contrato con la red ──────────────────────────────────────────── */

/** Cómo se lleva la foto al cuadrado de entrada. `letterbox` conserva la
 *  proporción y rellena; `estirar` deforma (lo que hace torchvision por dentro
 *  si nadie le dice otra cosa). La red tiene que haberse entrenado igual. */
export type Relleno = "letterbox" | "estirar";

export type ContratoDelDetector = {
  /** Qué versión del contrato es, para la bitácora. */
  version: string;
  /** Lado del cuadrado de entrada, px. Entrada float32 NCHW 1×3×lado×lado. */
  lado: number;
  relleno: Relleno;
  /** Color del relleno del letterbox, 0..1 (el mismo con el que se entrenó). */
  valorDeRelleno: number;
  /** RGB en 0..1, y luego (v − media) / desviación por canal. */
  media: readonly [number, number, number];
  desviacion: readonly [number, number, number];
  /** Nombre del tensor de entrada; `null` = el primero que declare el modelo. */
  entrada: string | null;
  salidas: { cajas: string; scores: string; etiquetas: string | null };
  /** `xyxy-normalizado`: 0..1 respecto del cuadrado de entrada.
   *  `xyxy-entrada`: píxeles del cuadrado de entrada. */
  formatoDeCaja: "xyxy-normalizado" | "xyxy-entrada";
  /** La etiqueta que significa «logotipo». `null` = toda detección cuenta. */
  claseLogotipo: number | null;
};

/** EL CONTRATO DEL ENTRENAMIENTO (`CONTRATO.md` del detector, «formato fijo»):
 *  torchvision `ssdlite320_mobilenet_v3_large`, 2 clases (fondo, logotipo),
 *  ONNX opset 17. Entrada `input` float32 NCHW 1×3×320×320, RGB en 0..1, la
 *  foto ESTIRADA a 320 × 320 (así entrenó torchvision; la normalización va
 *  dentro del grafo). Salidas `boxes` [1,3234,4] xyxy normalizado a la foto y
 *  `scores` [1,3234] (probabilidad de «logotipo»), SIN etiquetas y SIN NMS: el
 *  postproceso es `depurar`. Si el contrato cambia, se cambia AQUÍ y sólo aquí. */
export const CONTRATO_DEL_DETECTOR: ContratoDelDetector = {
  version: "ssdlite320-mobilenetv3 · 1 clase · contrato 2026-09-25",
  lado: 320,
  relleno: "estirar",
  valorDeRelleno: 0,
  media: [0, 0, 0],
  desviacion: [1, 1, 1],
  entrada: "input",
  salidas: { cajas: "boxes", scores: "scores", etiquetas: null },
  formatoDeCaja: "xyxy-normalizado",
  claseLogotipo: null,
};

/* ── 2. Los umbrales con nombre ─────────────────────────────────────────── */

/* Los del postproceso son los del contrato (§4), los mismos de torchvision con
 * los que se midió la red: candidatos desde 0.05, los 200 mejores, NMS 0.45,
 * a lo más 20. */
/** Por debajo de esto una propuesta de la red ni se considera. */
export const SCORE_MINIMO_DE_PROPUESTA = 0.05;
/** Cuántas propuestas entran a la supresión. */
export const PROPUESTAS_A_SUPRIMIR = 200;
/** Dos cajas con IoU mayor son la misma detección: se queda la de más score. */
export const IOU_DE_SUPRESION = 0.45;
/** Cuántas cajas se exponen como mucho. */
export const MAXIMO_DE_CAJAS = 20;
/** A partir de esto la red «encontró un logotipo con confianza» y su caja guía
 *  al pre-análisis; debajo, se declara y manda el localizador clásico. Es el
 *  `UMBRAL_RECOMENDADO` del contrato (mejor F1 en la prueba de FlickrLogos-27).
 *  OJO, MEDIDO: en fotos inservibles (muy borrosa, logotipo diminuto) la red da
 *  0.38–0.45. El score NO decide «volver a tomar»: eso lo decide el
 *  pre-análisis, siempre. */
export const SCORE_PARA_GUIAR = 0.3;
/** Después de suprimir, la caja que queda se afina con las que suprimió y se le
 *  parecían más que esto (promedio pesado por score). La red da varias cajas
 *  casi iguales por logotipo y el promedio es más estable que cualquiera. */
export const IOU_DE_FUSION = 0.6;
/** Una caja metida casi entera en otra de más score es un pedazo del mismo
 *  logotipo (el ícono dentro del logotipo completo): se absorbe. */
export const CONTENCION_DE_PEDAZO = 0.85;

/* ── 3. Tipos ───────────────────────────────────────────────────────────── */

/** Una detección, en píxeles de la foto que entró. */
export type Deteccion = { caja: Caja; score: number; etiqueta: number };

/** Cómo quedó la foto dentro del cuadrado de entrada. */
export type Letterbox = {
  lado: number;
  /** px de entrada por px de foto, en cada eje. */
  escalaX: number;
  escalaY: number;
  /** Relleno a la izquierda y arriba, px de entrada. */
  padX: number;
  padY: number;
  anchoFoto: number;
  altoFoto: number;
};

/** Un tensor tal como lo devuelve cualquier runtime de ONNX. */
export type TensorCrudo = {
  data: ArrayLike<number | bigint>;
  dims: readonly number[];
};
export type SalidaCruda = Record<string, TensorCrudo>;

/** Quien corre la red. Recibe el tensor de entrada y devuelve las salidas por
 *  nombre. Se inyecta: este archivo no sabe de onnxruntime. */
export type Ejecutor = (entrada: Float32Array, forma: readonly number[]) => Promise<SalidaCruda>;

/* ── 4. De la foto al tensor ────────────────────────────────────────────── */

export function calcularLetterbox(
  ancho: number,
  alto: number,
  contrato: ContratoDelDetector = CONTRATO_DEL_DETECTOR,
): Letterbox {
  const L = contrato.lado;
  if (contrato.relleno === "estirar") {
    return {
      lado: L,
      escalaX: L / ancho,
      escalaY: L / alto,
      padX: 0,
      padY: 0,
      anchoFoto: ancho,
      altoFoto: alto,
    };
  }
  const s = L / Math.max(ancho, alto);
  return {
    lado: L,
    escalaX: s,
    escalaY: s,
    padX: (L - ancho * s) / 2,
    padY: (L - alto * s) / 2,
    anchoFoto: ancho,
    altoFoto: alto,
  };
}

/** La foto al tensor NCHW del contrato. Al reducir, PROMEDIA el área que cae en
 *  cada píxel de entrada (hasta 4×4 muestras bilineales): muestrear un solo
 *  punto de una foto de 2 400 px para llevarla a 320 da un tensor con alias
 *  que la red no vio al entrenar. */
export function aTensor(
  foto: ImagenRgba,
  contrato: ContratoDelDetector = CONTRATO_DEL_DETECTOR,
): { datos: Float32Array; forma: [1, 3, number, number]; letterbox: Letterbox } {
  const lb = calcularLetterbox(foto.width, foto.height, contrato);
  const L = lb.lado;
  const plano = L * L;
  const datos = new Float32Array(3 * plano);
  const [m0, m1, m2] = contrato.media;
  const [d0, d1, d2] = contrato.desviacion;
  const relleno = [
    (contrato.valorDeRelleno - m0) / d0,
    (contrato.valorDeRelleno - m1) / d1,
    (contrato.valorDeRelleno - m2) / d2,
  ];
  const W = foto.width;
  const H = foto.height;
  const d = foto.data;
  // Muestras por eje: tantas como píxeles de foto caben en uno de entrada, hasta 4.
  const nx = Math.max(1, Math.min(4, Math.round(1 / lb.escalaX)));
  const ny = Math.max(1, Math.min(4, Math.round(1 / lb.escalaY)));
  const bilineal = (x: number, y: number, c: number): number => {
    const xc = Math.min(W - 1, Math.max(0, x - 0.5));
    const yc = Math.min(H - 1, Math.max(0, y - 0.5));
    const x0 = Math.floor(xc);
    const y0 = Math.floor(yc);
    const x1 = Math.min(W - 1, x0 + 1);
    const y1 = Math.min(H - 1, y0 + 1);
    const fx = xc - x0;
    const fy = yc - y0;
    const a = d[(y0 * W + x0) * 4 + c]!;
    const b = d[(y0 * W + x1) * 4 + c]!;
    const e = d[(y1 * W + x0) * 4 + c]!;
    const f = d[(y1 * W + x1) * 4 + c]!;
    return (a * (1 - fx) + b * fx) * (1 - fy) + (e * (1 - fx) + f * fx) * fy;
  };
  for (let v = 0; v < L; v += 1) {
    for (let u = 0; u < L; u += 1) {
      const i = v * L + u;
      // Centro del píxel de entrada, en coordenadas de la foto.
      const xf0 = (u - lb.padX) / lb.escalaX;
      const yf0 = (v - lb.padY) / lb.escalaY;
      const xf1 = (u + 1 - lb.padX) / lb.escalaX;
      const yf1 = (v + 1 - lb.padY) / lb.escalaY;
      if (xf1 <= 0 || yf1 <= 0 || xf0 >= W || yf0 >= H) {
        datos[i] = relleno[0]!;
        datos[plano + i] = relleno[1]!;
        datos[2 * plano + i] = relleno[2]!;
        continue;
      }
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < ny; sy += 1) {
        const y = yf0 + ((sy + 0.5) / ny) * (yf1 - yf0);
        for (let sx = 0; sx < nx; sx += 1) {
          const x = xf0 + ((sx + 0.5) / nx) * (xf1 - xf0);
          r += bilineal(x, y, 0);
          g += bilineal(x, y, 1);
          b += bilineal(x, y, 2);
        }
      }
      const n = nx * ny * 255;
      datos[i] = (r / n - m0) / d0;
      datos[plano + i] = (g / n - m1) / d1;
      datos[2 * plano + i] = (b / n - m2) / d2;
    }
  }
  return { datos, forma: [1, 3, L, L], letterbox: lb };
}

/* ── 5. La adaptación: de lo que devuelve la red a detecciones en la foto ── */

const numero = (v: number | bigint | undefined): number =>
  typeof v === "bigint" ? Number(v) : (v ?? 0);

/** LA ÚNICA FUNCIÓN QUE CONOCE LA FORMA DE LAS SALIDAS. Si el entrenamiento
 *  cambia el contrato (otro nombre, otro formato de caja, un lote extra en la
 *  primera dimensión), se ajusta aquí y nada más.
 *
 *  Devuelve las detecciones en píxeles de la foto original, recortadas a la
 *  foto, sin filtrar por score ni suprimir: de eso se encarga `depurar`. */
export function adaptarSalida(
  salida: SalidaCruda,
  lb: Letterbox,
  contrato: ContratoDelDetector = CONTRATO_DEL_DETECTOR,
): Deteccion[] {
  const cajas = salida[contrato.salidas.cajas];
  const scores = salida[contrato.salidas.scores];
  if (!cajas || !scores) {
    throw new Error(
      `El modelo no devolvió «${contrato.salidas.cajas}» y «${contrato.salidas.scores}» (devolvió: ${Object.keys(salida).join(", ") || "nada"}).`,
    );
  }
  const etiquetas = contrato.salidas.etiquetas ? salida[contrato.salidas.etiquetas] : undefined;
  // [N,4] o [1,N,4]: el número de cajas es el total entre cuatro.
  const n = Math.min(Math.floor(cajas.data.length / 4), scores.data.length);
  const k = contrato.formatoDeCaja === "xyxy-normalizado" ? lb.lado : 1;
  const W = lb.anchoFoto;
  const H = lb.altoFoto;
  const fuera: Deteccion[] = [];
  for (let i = 0; i < n; i += 1) {
    const score = numero(scores.data[i]);
    if (!Number.isFinite(score)) continue;
    const etiqueta = etiquetas ? numero(etiquetas.data[i]) : 1;
    if (contrato.claseLogotipo !== null && etiqueta !== contrato.claseLogotipo) continue;
    const ax = (numero(cajas.data[i * 4]) * k - lb.padX) / lb.escalaX;
    const ay = (numero(cajas.data[i * 4 + 1]) * k - lb.padY) / lb.escalaY;
    const bx = (numero(cajas.data[i * 4 + 2]) * k - lb.padX) / lb.escalaX;
    const by = (numero(cajas.data[i * 4 + 3]) * k - lb.padY) / lb.escalaY;
    const x0 = Math.max(0, Math.min(W, Math.min(ax, bx)));
    const y0 = Math.max(0, Math.min(H, Math.min(ay, by)));
    const x1 = Math.max(0, Math.min(W, Math.max(ax, bx)));
    const y1 = Math.max(0, Math.min(H, Math.max(ay, by)));
    if (x1 - x0 < 1 || y1 - y0 < 1) continue;
    fuera.push({ caja: { x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 }, score, etiqueta });
  }
  return fuera;
}

/* ── 6. Geometría de cajas ──────────────────────────────────────────────── */

const area = (c: Caja): number => Math.max(0, c.ancho) * Math.max(0, c.alto);

function interseccion(a: Caja, b: Caja): number {
  const w = Math.min(a.x + a.ancho, b.x + b.ancho) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.alto, b.y + b.alto) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

export function iou(a: Caja, b: Caja): number {
  const i = interseccion(a, b);
  const u = area(a) + area(b) - i;
  return u > 0 ? i / u : 0;
}

/** Qué parte de `a` cae dentro de `b`. */
export function contencion(a: Caja, b: Caja): number {
  const aa = area(a);
  return aa > 0 ? interseccion(a, b) / aa : 0;
}

/** Supresión de no-máximos, por score. */
export function suprimir(dets: readonly Deteccion[], umbral = IOU_DE_SUPRESION): Deteccion[] {
  const orden = [...dets].sort((a, b) => b.score - a.score);
  const quedan: Deteccion[] = [];
  for (const d of orden) {
    if (quedan.some((q) => iou(q.caja, d.caja) > umbral)) continue;
    quedan.push(d);
  }
  return quedan;
}

/** Fusión de cajas: cada ganadora de la supresión se promedia con las
 *  candidatas que se le parecen más que `umbral`, pesadas por score. El score
 *  sigue siendo el de la ganadora: la fusión mueve la caja, no la confianza. */
export function fusionar(
  ganadoras: readonly Deteccion[],
  candidatas: readonly Deteccion[],
  umbral = IOU_DE_FUSION,
): Deteccion[] {
  return ganadoras.map((g) => {
    const grupo = candidatas.filter((c) => c === g || iou(c.caja, g.caja) > umbral);
    if (!grupo.includes(g)) grupo.push(g);
    const peso = grupo.reduce((s, d) => s + d.score, 0);
    const prom = (f: (c: Caja) => number) =>
      grupo.reduce((s, d) => s + f(d.caja) * d.score, 0) / peso;
    const x0 = prom((c) => c.x);
    const y0 = prom((c) => c.y);
    const x1 = prom((c) => c.x + c.ancho);
    const y1 = prom((c) => c.y + c.alto);
    return {
      caja: { x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 },
      score: g.score,
      etiqueta: g.etiqueta,
    };
  });
}

/** Un pedazo metido en una caja de más score es parte de ese logotipo. */
export function absorberPedazos(
  dets: readonly Deteccion[],
  umbral = CONTENCION_DE_PEDAZO,
): Deteccion[] {
  const orden = [...dets].sort((a, b) => b.score - a.score);
  return orden.filter(
    (d, i) => !orden.slice(0, i).some((mayor) => contencion(d.caja, mayor.caja) >= umbral),
  );
}

/** De las detecciones crudas a la lista que se expone: el postproceso del
 *  contrato (filtrar, 200 mejores, NMS, 20), más la fusión con las suprimidas
 *  y la absorción de pedazos. Ordenada por score. */
export function depurar(dets: readonly Deteccion[], conFusion = true): Deteccion[] {
  const candidatas = dets
    .filter((d) => d.score >= SCORE_MINIMO_DE_PROPUESTA)
    .sort((a, b) => b.score - a.score)
    .slice(0, PROPUESTAS_A_SUPRIMIR);
  const ganadoras = suprimir(candidatas);
  const finas = conFusion ? fusionar(ganadoras, candidatas) : ganadoras;
  return absorberPedazos(finas).slice(0, MAXIMO_DE_CAJAS);
}

/* ── 7. La etapa entera ─────────────────────────────────────────────────── */

/** Foto → tensor → red → detecciones ordenadas por score. Lanza si la red
 *  falla: quien la llama decide caer al clásico y lo declara. */
export async function detectarLogotipos(
  foto: ImagenRgba,
  ejecutar: Ejecutor,
  contrato: ContratoDelDetector = CONTRATO_DEL_DETECTOR,
  conFusion = true,
): Promise<Deteccion[]> {
  const { datos, forma, letterbox } = aTensor(foto, contrato);
  const salida = await ejecutar(datos, forma);
  return depurar(adaptarSalida(salida, letterbox, contrato), conFusion);
}

/* ── 8. Lo que declara el resultado ─────────────────────────────────────── */

/** Por qué no se usó la red, en palabras de bitácora. */
export type MotivoSinRed =
  | "sin-modelo"
  | "sin-wasm"
  | "sin-red"
  | "error-de-inferencia"
  | "tiempo-agotado"
  | "cargando"
  | "sin-detecciones"
  | "desacuerdo"
  | "sin-navegador";

export const QUE_DICE_EL_MOTIVO: Record<MotivoSinRed, string> = {
  "sin-modelo":
    "El modelo del detector no está publicado en este sitio; se usó el localizador clásico.",
  "sin-wasm":
    "El navegador no pudo cargar el motor de la red (wasm); se usó el localizador clásico.",
  "sin-red": "No hubo red para descargar el detector; se usó el localizador clásico.",
  "error-de-inferencia": "La red falló al leer la foto; se usó el localizador clásico.",
  "tiempo-agotado":
    "El detector no terminó de cargar (se dio por colgado): esta foto salió sólo con el localizador clásico.",
  cargando:
    "El detector todavía se estaba descargando y el localizador clásico ya había encontrado el logotipo con seguridad: no se le esperó (la próxima foto ya lo tendrá).",
  "sin-detecciones":
    "La red no encontró un logotipo con confianza suficiente; se usó el localizador clásico.",
  desacuerdo:
    "La red propuso una zona que el pre-análisis no pudo confirmar; se usó lo que encontró el localizador clásico.",
  "sin-navegador": "Fuera del navegador no hay detector; se usó el localizador clásico.",
};

/** Qué detector ubicó el logotipo, con qué score y en qué caja (px de la foto
 *  que se leyó). `cajas` son TODAS las propuestas de la red, por score. */
export type DeteccionDeclarada = {
  detector: "red" | "clasico";
  /** Score de la red para la caja elegida; `null` si mandó el clásico. */
  score: number | null;
  /** Caja del logotipo en la foto. Con la red, la que ella propuso; con el
   *  clásico, la que él encontró (o `null` si no encontró nada). */
  caja: Caja | null;
  cajas: Deteccion[];
  /** Por qué no se usó la red; `null` si se usó. */
  motivo: MotivoSinRed | null;
  /** Una línea para la bitácora. */
  resumen: string;
  contrato: string;
};
