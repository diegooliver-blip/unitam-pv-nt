/* EL PUNTO DE ENTRADA ÚNICO de la foto del logotipo, del lado del navegador.
 *
 * Toda foto que sube el cliente —desde la tablet o por QR desde el celular—
 * entra por aquí, venga de la pantalla que venga:
 *
 *   recibir → pre-análisis → identificar (detector de red + localizador
 *   clásico) → recortar → quitar el fondo → centrar → vectorizar SIEMPRE →
 *   bordar (la vista con puntada) → exportar PNG transparente + SVG
 *
 * La lógica vive en piezas puras y probadas en Node (`pre-analisis.ts`,
 * `localizar-logotipo.ts`, `pipeline-logotipo.ts`, `ajuste-al-contorno.ts`,
 * `compilar.ts`); aquí sólo se lee la foto, se habla con el detector y se
 * escriben los PNG. Devuelve TODAS las etapas en imagen para que la pantalla
 * enseñe la foto original contra lo recortado, sin fondo y centrado.
 *
 * PROGRESO REAL. `opciones.onEtapa` avisa cada etapa CUANDO TERMINA DE VERDAD
 * —el pipeline es un generador (`etapasDelPipeline`) y aquí se recorre
 * cediendo el hilo entre aviso y aviso—, no todo junto al final. Cada etapa
 * recibe siempre un aviso de cierre, aunque no haya corrido (sale «fallo» y
 * dice por qué): la animación nunca se queda esperando.
 *
 * LA COMPUERTA. El SVG se rasteriza y se compara contra el recorte con
 * `medirFidelidad` antes de ofrecerse (regla 1). Si no pasa, `vectorOfrecible`
 * es `false`, `imagenes.vector` es `null` y se dice por qué; el PNG recortado
 * sigue, marcado.
 *
 * INSTRUMENTACIÓN (regla 5): pre-análisis y detector por separado, carga y
 * inferencia de la red aparte. Todo corre en el dispositivo: cero dólares. */

import type { FotoPreparada } from "@/lib/vector/pre-analisis-navegador";
import { MOTIVO_PDF } from "@/lib/vector/motivo-pdf";

/* El pre-análisis del navegador (≈80 KB) se carga al preparar la primera foto,
 * no con la pantalla del pedido. */
const prepararFoto = async (src: string): Promise<FotoPreparada> =>
  (await import("@/lib/vector/pre-analisis-navegador")).prepararFoto(src);
import { precargarDetector, estadoDelDetector } from "@/lib/vector/detector-logotipo-navegador";
import {
  etapasDelPipeline,
  LARGO_MAXIMO_DE_QUE,
  type CajaNormalizada,
  type Etapa,
  type IdEtapa,
  type LogotipoEnPixeles,
  type OpcionesDelPipeline,
  type ZonaEnElRecorte,
} from "@/lib/vector/pipeline-logotipo";
import type { ImagenRgba } from "@/lib/vector/ajuste-al-contorno";
import type { Mascara } from "@/lib/mascara";
import { rasterizarSvg } from "@/lib/vector/rasterizar";
import { prepararTrazador } from "@/lib/vector/compilar";
import { medirFidelidad } from "@/lib/compuerta-fidelidad";
import type { Fidelidad } from "@/lib/arte-vectorial";
import { conTexturaDeBordado } from "@/lib/logo-imagen";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import { LOGICA_DE_FOTOS_VERSION, type SelloDeLaLogica } from "@/lib/vector/logica-de-fotos";
import { sha256Hex } from "@/lib/evidencia-preview";
import { rgbaADataUrlPng } from "@/lib/vector/lienzo";

export { precargarDetector, estadoDelDetector, MOTIVO_PDF };

export type EstadoDelAviso = "empieza" | "hecha" | "sin-cambios" | "fallo";

/** Un aviso de progreso para la animación de la pantalla. */
export type AvisoDeEtapa = {
  id: IdEtapa | "bordar";
  estado: EstadoDelAviso;
  /** En palabras de mostrador, ≤ 70 caracteres. */
  que: string;
  /** Data URL de lo que dejó la etapa: recorte, sin fondo, centrado, el SVG
   *  (sólo si pasó la compuerta) o la vista con puntada. */
  imagen?: string;
  /** Sólo en `identificar`: la caja del logotipo, 0..1 sobre la foto original. */
  caja?: CajaNormalizada;
  /** Sólo en `quitar-fondo`, cuando la limpieza corrió sólo sobre la zona de
   *  la tinta: dónde cae esa zona, en px del recorte con fondo. Sin el campo,
   *  el PNG sin fondo mide lo mismo que el recorte. */
  desde?: ZonaEnElRecorte;
};

export type OpcionesDePreparar = OpcionesDelPipeline & {
  onEtapa?: (e: AvisoDeEtapa) => void;
  /** Cancela la corrida: en el worker lo termina; en el hilo principal se
   *  revisa entre etapas. Rechaza con `AbortError`. */
  signal?: AbortSignal;
  /** EL LOGOTIPO ANTES DEL VECTOR (Diego, 2026-10-21: «menos de 3 s»). Llega
   *  en cuanto el logotipo queda centrado —con su puntada—, antes de trazar el
   *  vector (2–3 s). Trae `vectorPendiente: true`: sin SVG, sin fidelidad, sin
   *  vector ofrecible. La promesa de `prepararLogotipo` sigue y entrega el
   *  resultado COMPLETO; quien necesita el vector (el cierre, el paquete de
   *  arte, el alta) espera ésa. Si la foto no alcanza, no llega: sólo la
   *  promesa. */
  onAntesDelVector?: (l: LogotipoPreparado) => void;
};

export type LogotipoPreparado = LogotipoEnPixeles & {
  /** Es el aviso de `onAntesDelVector`: el vector todavía se está trazando.
   *  Nunca viene en el resultado de la promesa. */
  vectorPendiente?: true;
  /** Las etapas EN IMAGEN, para enseñarlas: data URLs. */
  imagenes: {
    /** La foto tal como llegó. */
    original: string;
    /** Enderezada y recortada por el pre-análisis, con fondo. */
    recorte: string;
    /** El logotipo solo: fondo transparente, ceñido, margen parejo. Es el PNG
     *  que se exporta. `null` si la foto no alcanzó. */
    final: string | null;
    /** `final` con textura de puntada, para ENSEÑARLO y firmarlo; nunca para
     *  medir ni leer hilos. Sale del logotipo YA recortado y sin fondo, nunca
     *  de la foto cruda. `null` si no hubo final o la textura falló. */
    conPuntada: string | null;
    /** El SVG en data URL, SÓLO si pasó la compuerta de fidelidad. */
    vector: string | null;
  };
  /** El SVG en data URL, pasara o no la compuerta (ver `vectorOfrecible`). */
  svgUrl: string | null;
  fidelidad: Fidelidad | null;
  /** El vector pasó la compuerta y se puede ofrecer. */
  /** El vector pasó la compuerta CON VEREDICTO «FIEL» y se puede ofrecer
   *  como borrador. «revisar» ya no basta (decisión 2026-10-04). */
  vectorOfrecible: boolean;
  /** Versión de la lógica de fotos, sha256 de la entrada y ruta (detector +
   *  motor del trazo). Ver `conocimiento/logotipo/10-…` §5.1. */
  logica: SelloDeLaLogica;
  medicion: {
    preAnalisis: FotoPreparada["medicion"];
    detector: FotoPreparada["medicionDelDetector"];
    msTotal: number;
    dolares: 0;
  };
};

/** Todo lo que toca el navegador, aparte, para que el eval corra la misma
 *  orquestación en Node con `sharp` en vez de canvas. */
export type EntornoDePreparacion = {
  prepararFoto: (src: string) => Promise<FotoPreparada>;
  prepararTrazador: () => Promise<unknown>;
  aPng: (img: ImagenRgba) => string | Promise<string>;
  /** La vista con puntada de `img` como data URL, o `null` si no se pudo. */
  conPuntada: (img: ImagenRgba) => Promise<string | null>;
  rasterizar: (svg: string, ancho: number, alto: number) => Promise<ImagenRgba>;
  /** Cede el hilo para que la animación alcance a pintar. */
  ceder: () => Promise<void>;
  ahora: () => number;
};

/** `lienzo.ts`: `<canvas>` en el hilo principal, `OffscreenCanvas` en el worker. */
const aPng = (img: ImagenRgba): Promise<string> => rgbaADataUrlPng(img);

/** La vista con puntada: `conTexturaDeBordado` de `logo-imagen.ts`, la misma
 *  que usa el ajuste del ERP, sobre los píxeles del logotipo final (sin volver
 *  a decodificar un PNG). Si algo falla devuelve `null` y no truena. */
async function conPuntadaEnNavegador(img: ImagenRgba): Promise<string | null> {
  const vista = await conTexturaDeBordado(img);
  return vista?.png ?? null;
}

/** Un cuadro de animación y luego una tarea: así el navegador pinta de verdad
 *  antes de seguir. Con la pestaña oculta `requestAnimationFrame` no llega, y
 *  el tope de 50 ms evita que el pipeline se quede colgado esperándolo. */
function cederUnCuadro(): Promise<void> {
  return new Promise((listo) => {
    if (typeof requestAnimationFrame !== "function" || typeof document === "undefined")
      return void setTimeout(listo, 0);
    const tope = setTimeout(listo, 50);
    requestAnimationFrame(() => {
      clearTimeout(tope);
      setTimeout(listo, 0);
    });
  });
}

export const ENTORNO_DEL_NAVEGADOR: EntornoDePreparacion = {
  prepararFoto,
  prepararTrazador,
  aPng,
  conPuntada: conPuntadaEnNavegador,
  rasterizar: rasterizarSvg,
  ceder: cederUnCuadro,
  ahora: () => performance.now(),
};

/** La imagen final (y su máscara) recortadas a la caja de la tinta. */
export function alaTinta(
  arte: NonNullable<LogotipoEnPixeles["alContorno"]>,
  mascara: Mascara | undefined,
): { original: ImagenRgba; mascara: Mascara | undefined } {
  const { imagen, cajaEnSalida: c } = arte;
  const data = new Uint8ClampedArray(c.ancho * c.alto * 4);
  const m: Mascara | undefined = mascara ? new Array<boolean>(c.ancho * c.alto) : undefined;
  for (let y = 0; y < c.alto; y++) {
    const fila = (c.y + y) * imagen.width + c.x;
    data.set(imagen.data.subarray(fila * 4, (fila + c.ancho) * 4), y * c.ancho * 4);
    if (m && mascara) for (let x = 0; x < c.ancho; x++) m[y * c.ancho + x] = mascara[fila + x]!;
  }
  return { original: { data, width: c.ancho, height: c.alto }, mascara: m };
}

const svgADataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** `no-corrio` no es un estado de la animación: la etapa se cierra en falla y
 *  su `que` dice que no corrió y por qué. */
const estadoDelAviso = (e: Etapa["estado"]): EstadoDelAviso => (e === "no-corrio" ? "fallo" : e);

/** LA PANTALLA ENTRA AQUÍ. Corre en el Web Worker del pipeline
 *  (`pipeline-worker.ts`) para no congelar el hilo de la pantalla; si el
 *  navegador no tiene `Worker` u `OffscreenCanvas`, corre aquí mismo cediendo
 *  el hilo entre etapas. La salida es la misma byte a byte por las dos rutas
 *  (`e2e/pipeline-en-worker.spec.ts`). */
/* UNA SOLA CORRIDA POR IMAGEN (Diego, 2026-10-15: «debería editar la imagen
 * una sola vez»). El resultado se guarda por imagen + parámetros; pedir lo
 * mismo otra vez lo entrega al instante y repite los avisos de etapa grabados,
 * así la estación termina igual sin volver a trabajar. Sólo se guardan
 * corridas que terminaron bien; una cancelada o fallida no entra. */
const MAX_EN_CACHE = 4;
const cacheDeCorridas = new Map<string, { avisos: AvisoDeEtapa[]; r: LogotipoPreparado }>();
/** LA CORRIDA EN CURSO, por la misma llave: quien la pide mientras corre (el
 *  cierre volviendo a trazar un vector que la pantalla todavía no recibe)
 *  espera ESA corrida, no lanza otra. */
const enCurso = new Map<string, Promise<{ avisos: AvisoDeEtapa[]; r: LogotipoPreparado }>>();

function repetirAvisos(
  g: { avisos: AvisoDeEtapa[]; r: LogotipoPreparado },
  opciones: OpcionesDePreparar,
): LogotipoPreparado {
  for (const a of g.avisos) {
    try {
      opciones.onEtapa?.(a);
    } catch {
      /* La animación no tumba la entrega. */
    }
  }
  if (g.r.estado !== "volver-a-tomar") {
    try {
      opciones.onAntesDelVector?.(g.r);
    } catch {
      /* idem */
    }
  }
  return g.r;
}
let corridasDelPipeline = 0;

/** Cuántas veces corrió el pipeline DE VERDAD (sin contar las del caché). En
 *  pruebas automatizadas (`navigator.webdriver`) se publica en
 *  `window.__corridas` para comprobar que nada se relanza solo. */
export function corridasDelPipelineHastaAhora(): number {
  return corridasDelPipeline;
}

function contarCorrida(): void {
  corridasDelPipeline += 1;
  if (typeof window !== "undefined" && typeof navigator !== "undefined" && navigator.webdriver)
    (window as unknown as { __corridas?: number }).__corridas = corridasDelPipeline;
}

function llaveDeCorrida(src: string, opciones: OpcionesDePreparar): string {
  const { onEtapa: _a, signal: _b, onAntesDelVector: _c, ...resto } = opciones;
  return `${JSON.stringify(resto)}|${src}`;
}

export async function prepararLogotipo(
  src: string,
  opciones: OpcionesDePreparar = {},
): Promise<LogotipoPreparado> {
  const llave = llaveDeCorrida(src, opciones);
  const guardada = cacheDeCorridas.get(llave);
  if (guardada) return repetirAvisos(guardada, opciones);
  const corriendo = enCurso.get(llave);
  if (corriendo) return repetirAvisos(await corriendo, opciones);
  contarCorrida();
  const avisos: AvisoDeEtapa[] = [];
  const onEtapa = opciones.onEtapa;
  const promesa = prepararLogotipoSinCache(src, {
    ...opciones,
    onEtapa: (a) => {
      avisos.push(a);
      onEtapa?.(a);
    },
  }).then((r) => ({ avisos, r }));
  enCurso.set(llave, promesa);
  let r: LogotipoPreparado;
  try {
    ({ r } = await promesa);
  } finally {
    enCurso.delete(llave);
  }
  cacheDeCorridas.set(llave, { avisos, r });
  while (cacheDeCorridas.size > MAX_EN_CACHE) {
    const primera = cacheDeCorridas.keys().next().value;
    if (primera === undefined) break;
    cacheDeCorridas.delete(primera);
  }
  return r;
}

async function prepararLogotipoSinCache(
  src: string,
  opciones: OpcionesDePreparar,
): Promise<LogotipoPreparado> {
  const { pipelineEnWorkerDisponible, prepararEnWorker, FallaDelWorker } =
    await import("@/lib/vector/pipeline-en-worker");
  if (pipelineEnWorkerDisponible()) {
    try {
      return await prepararEnWorker(src, opciones);
    } catch (e) {
      /* Sólo la falla del WORKER (no arrancó, se cayó, se quedó mudo) cae al
       * hilo principal; un error del pipeline o una cancelación se propagan
       * tal cual, igual que por la ruta de respaldo. */
      if (!(e instanceof FallaDelWorker) || opciones.signal?.aborted) throw e;
      console.warn(`[pipeline] ${e.message} — sigue en el hilo principal.`);
    }
  }
  return prepararLogotipoEnHiloPrincipal(src, opciones);
}

/** La ruta de respaldo (y la de referencia para comparar contra el worker). */
export async function prepararLogotipoEnHiloPrincipal(
  src: string,
  opciones: OpcionesDePreparar = {},
): Promise<LogotipoPreparado> {
  precargarDetector();
  return prepararLogotipoCon(src, opciones, ENTORNO_DEL_NAVEGADOR);
}

function abortado(signal: AbortSignal | undefined): void {
  if (signal?.aborted)
    throw new DOMException("Se canceló la preparación del logotipo.", "AbortError");
}

/** La orquestación, con el entorno inyectado. La pantalla usa
 *  `prepararLogotipo`; esto existe para que el eval la corra en Node. */
export async function prepararLogotipoCon(
  src: string,
  opciones: OpcionesDePreparar,
  entorno: EntornoDePreparacion,
): Promise<LogotipoPreparado> {
  const { onEtapa, signal, onAntesDelVector, ...delPipeline } = opciones;
  const t0 = entorno.ahora();
  const avisar = async (a: AvisoDeEtapa) => {
    abortado(signal);
    if (onEtapa) {
      try {
        onEtapa(a);
      } catch {
        /* Una animación que truena no tumba la preparación del logotipo. */
      }
    }
    await entorno.ceder();
    abortado(signal);
  };

  await avisar({ id: "pre-analisis", estado: "empieza", que: "Revisando la foto…" });
  /* El trazador (vtracer, WASM) se carga junto con la foto: sin él,
   * `compilarVector` traza con el respaldo y lo declara. */
  let foto: FotoPreparada;
  try {
    [foto] = await Promise.all([entorno.prepararFoto(src), entorno.prepararTrazador()]);
  } catch (e) {
    const pdf = e instanceof Error && e.message === MOTIVO_PDF;
    await avisar({
      id: "pre-analisis",
      estado: "fallo",
      que: pdf
        ? "Llegó un PDF: hace falta una foto o imagen del logotipo."
        : "No se pudo leer la foto.",
    });
    throw e;
  }

  const it = etapasDelPipeline(
    { preAnalisis: foto.preAnalisis, deteccion: foto.deteccion },
    delPipeline,
  );
  let final: string | null = null;
  let avisoDelVector: Etapa | null = null;
  /* La puntada se calcula ANTES del trazo (sale del logotipo centrado, no del
   * vector) para que viaje con el aviso de `onAntesDelVector`; sus avisos de
   * etapa siguen saliendo después del vector, en el orden de siempre. */
  let puntadaTemprana: { de: ImagenRgba; png: string | null } | null = null;
  let px: LogotipoEnPixeles;
  for (;;) {
    const paso = it.next();
    if (paso.done) {
      px = paso.value;
      break;
    }
    const a = paso.value;
    if (a.tipo === "empieza") {
      const antes = a.antesDelVector;
      if (antes?.alContorno && onAntesDelVector) {
        const de = antes.alContorno.imagen;
        puntadaTemprana = { de, png: await entorno.conPuntada(de) };
        abortado(signal);
        try {
          onAntesDelVector({
            ...antes,
            vectorPendiente: true,
            imagenes: {
              original: src,
              recorte: foto.src,
              final,
              conPuntada: puntadaTemprana.png,
              vector: null,
            },
            svgUrl: null,
            fidelidad: null,
            vectorOfrecible: false,
            logica: {
              version: LOGICA_DE_FOTOS_VERSION,
              huellaDeEntrada: foto.logica?.huellaDeEntrada ?? (await sha256Hex(src)).hex,
              ruta: `${foto.logica?.ruta ?? (foto.deteccion.motivo ? `clasico:${foto.deteccion.motivo}` : "red")}+vector-pendiente`,
            },
            medicion: {
              preAnalisis: foto.medicion,
              detector: foto.medicionDelDetector,
              msTotal: entorno.ahora() - t0,
              dolares: 0,
            },
          });
        } catch {
          /* Quien escucha no tumba la preparación. */
        }
      }
      await avisar({ id: a.id, estado: "empieza", que: QUE_AL_EMPEZAR[a.id] });
      continue;
    }
    const { etapa } = a;
    /* El vector se avisa DESPUÉS de la compuerta: lo que no pasa no se enseña. */
    if (etapa.id === "vectorizar") {
      avisoDelVector = etapa;
      continue;
    }
    let imagen: string | undefined;
    if (etapa.id === "recortar" && a.imagen) imagen = foto.src;
    else if (etapa.id === "quitar-fondo" && a.imagen) imagen = await entorno.aPng(a.imagen);
    else if (etapa.id === "centrar" && a.imagen) imagen = final = await entorno.aPng(a.imagen);
    await avisar({
      id: etapa.id,
      estado: estadoDelAviso(etapa.estado),
      que: etapa.que,
      ...(imagen ? { imagen } : {}),
      ...(a.caja ? { caja: a.caja } : {}),
      ...(imagen && a.desde ? { desde: a.desde } : {}),
    });
  }

  let fidelidad: Fidelidad | null = null;
  let vectorOfrecible = false;
  if (px.svg && px.alContorno && px.compilado) {
    try {
      /* EL SVG VA CEÑIDO A LA TINTA; el PNG final lleva margen parejo. Estirar
       * el SVG sobre la imagen con margen deformaba el logotipo y la compuerta
       * descartaba vectores buenos (medido: «limpia», 1110 × 297 px contra un
       * SVG de proporción 1110 × 232, IoU 52 %). Se comparan los dos sobre la
       * caja de la tinta. */
      const { original, mascara } = alaTinta(px.alContorno, px.compilado.mascara);
      const salida = await entorno.rasterizar(px.svg, original.width, original.height);
      fidelidad = medirFidelidad({
        original,
        salida,
        paleta: px.compilado.trazo.paleta,
        ...(mascara ? { mascara } : {}),
      }).fidelidad;
      /* SÓLO «FIEL» SE OFRECE (decisión 2026-10-04): un vector «revisar» ya no se
       * marca como utilizable para el borrador ni para el alta; el resultado es
       * el recorte. La fidelidad se calcula igual; sólo cambia la compuerta. */
      vectorOfrecible = fidelidad.veredicto === "fiel";
    } catch (e) {
      fidelidad = null;
      px.motivoSinVector = `No se pudo comparar el vector contra el recorte (${
        e instanceof Error ? e.message : String(e)
      }): hay que verlo antes de ofrecerlo.`;
    }
  }
  const svgUrl = px.svg ? svgADataUrl(px.svg) : null;
  const vector = vectorOfrecible ? svgUrl : null;
  if (avisoDelVector) {
    /* Hubo trazo pero la compuerta no lo dejó pasar (o no se pudo medir): la
     * etapa se cierra en falla, en el aviso Y en `etapas`, que va al PDF. */
    if (avisoDelVector.estado === "hecha" && !vectorOfrecible) {
      avisoDelVector.estado = "fallo";
      avisoDelVector.detalle = [avisoDelVector.detalle, px.motivoSinVector, fidelidad?.motivo]
        .filter(Boolean)
        .join(" ");
      avisoDelVector.que = fidelidad
        ? "El vector no quedó fiel al logo: se entrega el PNG."
        : "No se pudo revisar el vector: se entrega el PNG.";
    }
    await avisar({
      id: "vectorizar",
      estado: estadoDelAviso(avisoDelVector.estado),
      que: avisoDelVector.que,
      ...(vector ? { imagen: vector } : {}),
    });
  }

  /* BORDAR: la vista con puntada sale del logotipo YA recortado y sin fondo. */
  let conPuntada: string | null = null;
  if (px.alContorno) {
    await avisar({ id: "bordar", estado: "empieza", que: QUE_AL_EMPEZAR.bordar });
    conPuntada =
      puntadaTemprana?.de === px.alContorno.imagen
        ? puntadaTemprana.png
        : await entorno.conPuntada(px.alContorno.imagen);
    await avisar(
      conPuntada
        ? { id: "bordar", estado: "hecha", que: "Así se vería bordado.", imagen: conPuntada }
        : { id: "bordar", estado: "fallo", que: "No se pudo dibujar la puntada: se ve el PNG." },
    );
  } else {
    await avisar({
      id: "bordar",
      estado: "fallo",
      que: "Sin logotipo no hay puntada que enseñar.",
    });
  }

  return {
    ...px,
    imagenes: {
      original: src,
      recorte: foto.src,
      final,
      conPuntada,
      vector,
    },
    svgUrl,
    fidelidad,
    vectorOfrecible,
    logica: {
      version: LOGICA_DE_FOTOS_VERSION,
      huellaDeEntrada: foto.logica?.huellaDeEntrada ?? (await sha256Hex(src)).hex,
      ruta: `${foto.logica?.ruta ?? (foto.deteccion.motivo ? `clasico:${foto.deteccion.motivo}` : "red")}+${px.compilado?.motor ?? "sin-trazo"}`,
    },
    medicion: {
      preAnalisis: foto.medicion,
      detector: foto.medicionDelDetector,
      msTotal: entorno.ahora() - t0,
      dolares: 0,
    },
  };
}

/** Lo que dice la pantalla mientras cada etapa corre. */
export const QUE_AL_EMPEZAR: Record<IdEtapa | "bordar", string> = {
  "pre-analisis": "Revisando la foto…",
  identificar: "Buscando el logotipo en la foto…",
  recortar: "Recortando el logotipo…",
  "quitar-fondo": "Quitando el fondo…",
  centrar: "Centrando el logotipo…",
  vectorizar: "Trazando el vector…",
  bordar: "Dibujando la puntada…",
};

/* ── Después de preparar: el ajuste del ERP y los hilos, sobre el logotipo ── */

/** EL AJUSTE DEL ERP SOBRE EL LOGOTIPO RECORTADO, no sobre la foto cruda.
 *
 * Corre `ajustarLogotipo` (contorno, aro, clave, vista con puntada) sobre
 * `imagenes.final`. Para que NO vuelva a correr el pre-análisis ni el detector
 * sobre el recorte —y arriesgue un recorte del recorte—, siembra la caché de
 * `prepararFoto` con el final como «ya recortado, no se tocó». El resultado
 * lleva `original` = la foto tal como llegó (R13) y el `preAnalisis` de esa
 * foto, con su caja en píxeles de ella. `null` si no hay logotipo final. */
export async function ajustarParaElErpDesde(
  logotipo: LogotipoPreparado,
  posicionClave: string,
  /** El aro de esa posición en el ERP (`aroDeTrabajoDe`); `null` = sin medida. */
  aroDeLaPosicion: number | null = null,
): Promise<import("@/lib/logo-imagen").Resultado | null> {
  const final = logotipo.imagenes.final;
  if (logotipo.estado === "volver-a-tomar" || !final || !logotipo.alContorno) return null;
  const pa = logotipo.preAnalisis;
  const { sembrarFoto } = await import("@/lib/vector/pre-analisis-navegador");
  await sembrarFoto(final, {
    src: final,
    preAnalisis: {
      ...pa,
      hecho: [],
      aplicado: false,
      imagen: logotipo.alContorno.imagen,
      cajaEnSalida: null,
      resumen: "Ya viene recortado y sin fondo del pipeline: no se vuelve a analizar.",
    },
    deteccion: logotipo.deteccion,
    medicion: { proveedor: "pre-analisis-local", ms: 0, creditos: 0, dolares: 0 },
    medicionDelDetector: {
      proveedor: "detector-logotipo-local",
      msCarga: 0,
      msInferencia: 0,
      creditos: 0,
      dolares: 0,
    },
    logica: {
      ...logotipo.logica,
      ruta: logotipo.logica.ruta.split("+")[0] ?? logotipo.logica.ruta,
    },
  });
  const { ajustarLogotipo } = await import("@/lib/logo-imagen");
  const r = await ajustarLogotipo(final, {
    tipo: 1,
    aro: "auto",
    /* Sin catálogo: los hilos se leen aparte con `leerHilosDelLogotipo`. */
    catalogoHilos: [],
    observaciones: "",
    descripcion: "",
    tecnica: "Bordado",
    posicionClave,
    aroDeLaPosicion,
    /* La medida la decide el estudio (posición × talla × tamaño), no esta
     * corrida: ver `soloElArte` en `logo-imagen.ts`. */
    soloElArte: true,
  });
  return { ...r, original: logotipo.imagenes.original, preAnalisis: pa };
}

/** LOS HILOS DEL LOGOTIPO FINAL, con el catálogo IRIS (`leerColoresDelArte`).
 *
 * Se leen del PNG final —recortado y sin fondo—, no de la foto: la mesa salía
 * como hilos. RESPALDO de bloque sólido (el mismo de `AsiLlego.tsx`): si el
 * final no trae transparencia —el logotipo llena su recorte—, la máquina de
 * color toma las esquinas como papel y no ve nada; entonces se lee el recorte
 * con fondo, y sólo si tampoco, la foto original. */
export async function leerHilosDelLogotipo(
  logotipo: LogotipoPreparado,
): Promise<MapaDeHilos | null> {
  const { leerColoresDelArte } = await import("@/lib/leer-colores");
  const fuentes = [logotipo.imagenes.final, logotipo.imagenes.recorte, logotipo.imagenes.original]
    .filter((x): x is string => Boolean(x))
    .filter((x, i, todas) => todas.indexOf(x) === i);
  let ultimo: MapaDeHilos | null = null;
  for (const f of fuentes) {
    const m = await leerColoresDelArte(f);
    if (m && m.areas.length > 0) return m;
    ultimo = m ?? ultimo;
  }
  return ultimo;
}

/** Para el eval: el largo máximo que se le exige a cada `que`. */
export { LARGO_MAXIMO_DE_QUE };
