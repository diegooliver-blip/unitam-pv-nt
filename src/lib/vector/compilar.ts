/* El compilador de una sola llamada: entra el recorte, sale `logo.svg`.
 *
 * Es la costura de las cuatro piezas, y nada más: no decide nada por su cuenta.
 * Existe para que quien llame no tenga que acordarse del orden —separar fondo,
 * trazar, medir, post-procesar— ni pueda equivocarse en él.
 *
 * MÓDULO PURO: recibe los bytes ya leídos (`ImageData`), así que corre igual en
 * el navegador y en las pruebas. La compuerta de fidelidad NO se corre aquí
 * porque necesita rasterizar el SVG, y eso sí necesita navegador
 * (`rasterizar.ts`); quien tenga canvas la corre después con
 * `medirFidelidad`. */

import { separarDelFondo, type Mascara } from "@/lib/mascara";
import {
  trazar,
  type MotorDelTrazo,
  type OpcionesDeTrazado,
  type Trazo,
} from "@/lib/vector/trazar";
import { prepararVtracer, type EstadoDelVtracer } from "@/lib/vector/vtracer-motor";
import { texturaDePuntada } from "@/lib/bordado-render";
import { medidaDelVector, type Encaje } from "@/lib/vector/medida";
import {
  limpiarRuido,
  postProcesar,
  type OpcionesDePostProceso,
  type ResultadoDePostProceso,
} from "@/lib/vector/post-proceso";

export type OpcionesDeCompilacion = OpcionesDePostProceso & {
  /** Clave de posición del catálogo, para saber en qué lienzo cabe. `null` usa
   *  el lienzo por omisión y marca la medida como no validada. */
  posicion?: string | null;
  /** `true` separa el fondo con `mascara.ts` antes de trazar. Es la decisión de
   *  la persona (`DecisionDeFondo`), no del compilador: por eso entra como
   *  parámetro y no se adivina aquí. */
  quitarFondo?: boolean;
  k?: number;
  /** Ver `OpcionesDeTrazado`: sólo para medir motores y parámetros. */
  vtracer?: OpcionesDeTrazado["vtracer"];
  soloRespaldo?: boolean;
};

export type Compilado = {
  trazo: Trazo;
  encaje: Encaje | null;
  /** `null` cuando el trazo salió vacío: sin geometría no hay SVG, y se dice. */
  resultado: ResultadoDePostProceso | null;
  mascara: Mascara | undefined;
  motivo: string;
  /** Qué motor trazó (copia de `trazo.motor`). */
  motor: MotorDelTrazo;
  /** Sólo cuando `motor` es el respaldo: por qué no trazó vtracer. */
  motivoDelRespaldo?: string;
};

/** Hasta cuántos píxeles hacia adentro de la máscara se busca el halo. Un halo
 *  de antialias mide uno o dos; con tres de tope no hay manera de que esto se
 *  coma una región clara del propio logotipo. */
export const PROFUNDIDAD_DEL_HALO = 3;
/** Qué tan parecido al fondo tiene que ser un píxel para ser halo y no tinta. */
export const PARECIDO_AL_FONDO = 55;

/** SIN HALO. `mascara.ts` detiene la inundación en el filo de cada figura y le
 *  devuelve al fondo lo que se le parece; lo que queda pegado es un anillo de
 *  uno o dos píxeles de color de fondo alrededor de cada letra. Trazado, ese
 *  anillo sale como una capa más —un contorno claro alrededor del logotipo—,
 *  que es exactamente la rebaba que Diseño tendría que borrar a mano.
 *
 *  Aquí se le quita a la máscara, y sólo eso: se camina desde AFUERA de la
 *  máscara hacia adentro, hasta `PROFUNDIDAD_DEL_HALO` píxeles, por píxeles que
 *  se parecen al fondo. Un claro ENCERRADO por el logotipo —el hueco de la «a»,
 *  un círculo blanco— no se alcanza porque para llegar habría que cruzar tinta. */
export function sinHalo(
  imagen: { data: Uint8ClampedArray; width: number; height: number },
  mascara: Mascara,
): Mascara {
  const { data, width: ancho, height: alto } = imagen;
  const N = ancho * alto;
  let fr = 0;
  let fg = 0;
  let fb = 0;
  let fn = 0;
  for (let p = 0; p < N; p += 1) {
    if (mascara[p] === true) continue;
    fr += data[p * 4]!;
    fg += data[p * 4 + 1]!;
    fb += data[p * 4 + 2]!;
    fn += 1;
  }
  if (fn === 0) return mascara;
  const F = [fr / fn, fg / fn, fb / fn];
  const pareceFondo = (p: number) =>
    Math.hypot(data[p * 4]! - F[0]!, data[p * 4 + 1]! - F[1]!, data[p * 4 + 2]! - F[2]!) <
    PARECIDO_AL_FONDO;
  const salida = [...mascara];
  let frente: number[] = [];
  for (let p = 0; p < N; p += 1) if (mascara[p] !== true) frente.push(p);
  const visto = new Uint8Array(N);
  for (const p of frente) visto[p] = 1;
  for (let paso = 0; paso < PROFUNDIDAD_DEL_HALO && frente.length; paso += 1) {
    const siguiente: number[] = [];
    for (const p of frente) {
      const x = p % ancho;
      for (const q of [x > 0 ? p - 1 : -1, x < ancho - 1 ? p + 1 : -1, p - ancho, p + ancho]) {
        if (q < 0 || q >= N || visto[q]) continue;
        visto[q] = 1;
        if (salida[q] === true && pareceFondo(q)) {
          salida[q] = false;
          siguiente.push(q);
        }
      }
    }
    frente = siguiente;
  }
  return salida;
}

export function compilarVector(
  imagen: { data: Uint8ClampedArray; width: number; height: number },
  opciones: OpcionesDeCompilacion = {},
): Compilado {
  const mascara = opciones.quitarFondo
    ? sinHalo(imagen, separarDelFondo(imagen).mascara)
    : undefined;

  const trazo = trazar(imagen.data, imagen.width, imagen.height, {
    ...(mascara ? { mascara } : {}),
    ...(opciones.k === undefined ? {} : { k: opciones.k }),
    ...(opciones.vtracer ? { vtracer: opciones.vtracer } : {}),
    ...(opciones.soloRespaldo ? { soloRespaldo: true } : {}),
  });
  const delMotor = {
    motor: trazo.motor,
    ...(trazo.motivoDelRespaldo === undefined
      ? {}
      : { motivoDelRespaldo: trazo.motivoDelRespaldo }),
  };

  /* SE LIMPIA ANTES DE MEDIR, Y ÉSE ES EL ORDEN QUE IMPORTA. La caja del vector
   * es la medida que se declara; una salpicadura de polvo en una esquina de la
   * foto la inflaría y el logotipo saldría más chico de lo que le toca. Así que
   * primero se estima la escala con la caja cruda, con ella se decide qué es
   * ruido, y la medida definitiva se toma sobre lo que quedó. El acta de la
   * primera pasada viaja al reporte: nada se quita en silencio. */
  const encajeCrudo = medidaDelVector(trazo, opciones.posicion ?? null);
  if (!encajeCrudo) {
    return {
      trazo,
      encaje: null,
      resultado: null,
      mascara,
      ...delMotor,
      motivo:
        "No se pudo vectorizar: el trazo no encontró una sola forma. El pedido sigue, pero el arte viaja marcado como sin vectorizar.",
    };
  }

  const limpio = limpiarRuido(trazo, encajeCrudo.escalaMmPorPx);
  const encaje = medidaDelVector(limpio.trazo, opciones.posicion ?? null) ?? encajeCrudo;

  /* CURVAS POR OMISIÓN. El portal del logotipo llama aquí sin decir nada de
   * curvas, y lo que Diseño recibe tiene que ser cúbicas limpias con pocos
   * nodos, no la polilínea. Ya se puede: el lector del paquete
   * (`paquete-arte/raster.ts`) y el del PDF (`pdf/svg-vectorial.ts`) leen `C`.
   * Quien quiera la polilínea pasa `curvas: false`. */
  const resultado = postProcesar(limpio.trazo, encaje, {
    ...opciones,
    curvas: opciones.curvas ?? true,
    retiradasPrevias: limpio.retiradas,
  });
  return {
    trazo: limpio.trazo,
    encaje,
    resultado,
    mascara,
    ...delMotor,
    motivo: `${resultado.capas.length} color(es), ${resultado.nodos} nodos, ${resultado.anchoMm.toFixed(1)} × ${resultado.altoMm.toFixed(1)} mm. ${encaje.motivo}`,
  };
}

/* ── Los cuatro productos del logotipo ──────────────────────────────────────
 *
 * Lo que la pantalla del portal muestra al cerrar, todo desde UNA compilación
 * (nada se recalcula por separado, para que no haya dos verdades):
 *
 *  (a) `recorte`  — el recorte del logotipo, tal cual entró a `compilarVector`
 *                   (el `01-recorte` del pipeline).
 *  (b) `aplanado` — ese recorte aplanado a la paleta de hilos: la entrada
 *                   exacta que trazó el motor (`trazo.aplanado`).
 *  (c) `bordado`  — la VISTA con efecto de bordado: `texturaDePuntada`
 *                   (`bordado-render.ts`) sobre el aplanado. Es una vista para
 *                   firmar, no el arte que se manda a digitalizar.
 *  (d) `svg`      — el vector final a tamaño real: `width`/`height` en mm y
 *                   `viewBox` en mm (`post-proceso.ts`).
 *
 * Todo en píxeles RGBA (o texto SVG): módulo puro, sin canvas. Pasar a PNG es
 * de quien pinta. Un producto que no se pudo hacer sale `null` con su motivo. */

export type ImagenRgba = { data: Uint8ClampedArray; width: number; height: number };

export type ProductosDelLogotipo = {
  recorte: ImagenRgba;
  aplanado: ImagenRgba | null;
  motivoSinAplanado?: string;
  bordado: ImagenRgba | null;
  motivoSinBordado?: string;
  svg: { svg: string; anchoMm: number; altoMm: number } | null;
  motivoSinSvg?: string;
  motor: MotorDelTrazo;
  motivoDelRespaldo?: string;
};

export function productosDelLogotipo(
  recorte: ImagenRgba,
  compilado: Compilado,
): ProductosDelLogotipo {
  const aplanado = compilado.trazo.aplanado;
  let bordado: ImagenRgba | null = null;
  let motivoSinBordado: string | undefined;
  if (!aplanado) motivoSinBordado = "Sin el aplanado no hay sobre qué pintar la puntada.";
  else {
    try {
      bordado = { ...aplanado, data: texturaDePuntada(aplanado) };
    } catch (e) {
      motivoSinBordado = `No se pudo pintar la puntada: ${e instanceof Error ? e.message : String(e)}.`;
    }
  }
  const r = compilado.resultado;
  return {
    recorte,
    aplanado,
    ...(aplanado
      ? {}
      : {
          motivoSinAplanado: "El trazo no encontró colores en el recorte: no hay nada que aplanar.",
        }),
    bordado,
    ...(motivoSinBordado ? { motivoSinBordado } : {}),
    svg: r ? { svg: r.svg, anchoMm: r.anchoMm, altoMm: r.altoMm } : null,
    ...(r ? {} : { motivoSinSvg: compilado.motivo }),
    motor: compilado.motor,
    ...(compilado.motivoDelRespaldo === undefined
      ? {}
      : { motivoDelRespaldo: compilado.motivoDelRespaldo }),
  };
}

/** Prepara el trazador (el WASM de vtracer). En el navegador hay que
 *  esperarlo ANTES de `compilarVector`; si no, el trazo sale con el respaldo
 *  y lo declara. En Node carga al instante. */
export function prepararTrazador(): Promise<EstadoDelVtracer> {
  return prepararVtracer();
}

/** Las dos cosas en una: espera el trazador, compila, y arma los cuatro
 *  productos. Es la llamada recomendada para la pantalla. */
export async function compilarLogotipo(
  recorte: ImagenRgba,
  opciones: OpcionesDeCompilacion = {},
): Promise<{ compilado: Compilado; productos: ProductosDelLogotipo }> {
  await prepararTrazador();
  const compilado = compilarVector(recorte, opciones);
  return { compilado, productos: productosDelLogotipo(recorte, compilado) };
}
