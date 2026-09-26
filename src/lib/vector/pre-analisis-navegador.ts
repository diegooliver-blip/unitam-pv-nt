/* El pre-análisis, del lado del navegador · de un data URL a otro data URL.
 *
 * Es la única pieza del pre-análisis que necesita canvas: lee los píxeles de la
 * foto, llama a `preAnalizar` (puro, probado en Node) y, si hubo recorte,
 * vuelve a escribir un PNG. Si no lo hubo, devuelve EXACTAMENTE el mismo `src`
 * que recibió: el resto del pipeline no puede notar la diferencia entre "no
 * había nada que hacer" y "no existe el pre-análisis".
 *
 * COSTO: cero. No llama a ningún servicio; corre en el hilo del navegador. Se
 * mide el tiempo igual, porque lo que no se mide no se opera.
 *
 * DÓNDE SE ENGANCHA: al principio de `ajustarLogotipo` (`src/lib/logo-imagen.ts`),
 * antes de las observaciones y del lienzo de 350 px. Ver la nota de la entrega.
 *
 * PRIMERO LA RED, DESPUÉS EL CLÁSICO. Antes del pre-análisis corre el detector
 * de logotipos (`detector-logotipo.ts`): propone cajas y el pre-análisis refina
 * la mejor (perspectiva, luz, recorte con margen). Si el detector no carga
 * —sin modelo, sin wasm, sin red— se sigue con el localizador clásico y el
 * resultado lo declara en `deteccion`. Nunca bloquea la subida. */

import { cargarImagen } from "@/lib/estudio-logo";
import type { PreAnalisis } from "@/lib/vector/pre-analisis";
import type { DeteccionDeclarada } from "@/lib/vector/detector-logotipo";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import {
  detectarEnNavegador,
  estadoDelDetector,
  precargarDetector,
  type ResultadoDelDetector,
} from "@/lib/vector/detector-logotipo-navegador";

/** Lado mayor con el que se lee la foto. Un celular entrega 4 000 px; el
 *  recorte que sale no pasa de `LADO_MAXIMO_DE_SALIDA` (2 400), así que leer
 *  más sólo cuesta memoria y segundos en una tablet. */
export const LADO_MAXIMO_DE_ENTRADA = 2400;

export const MOTIVO_PDF =
  "Llegó un PDF, y el pre-análisis trabaja con fotos o imágenes (JPG, PNG, WEBP). Pide al cliente una captura de pantalla del logotipo o expórtalo como imagen.";

export type FotoPreparada = {
  /** Lo que sigue al pipeline: el recorte corregido como PNG, o el `src`
   *  original intacto si no se tocó. */
  src: string;
  preAnalisis: PreAnalisis;
  /** Qué detector ubicó el logotipo (`red` o `clasico`), con su score, su caja
   *  y TODAS las cajas que propuso la red, por score. Si ninguno lo encontró
   *  con confianza, `preAnalisis.veredicto` es «volver-a-tomar» y lo dice. */
  deteccion: DeteccionDeclarada;
  /** Instrumentación: proveedor, tiempo y costo. Local y gratis, pero medido. */
  medicion: { proveedor: "pre-analisis-local"; ms: number; creditos: 0; dolares: 0 };
  /** Instrumentación del detector: la carga (modelo + wasm, sólo la primera
   *  vez) y la inferencia, aparte. Corre en el dispositivo: cero dólares. */
  medicionDelDetector: {
    proveedor: "detector-logotipo-local";
    msCarga: number;
    msInferencia: number;
    creditos: 0;
    dolares: 0;
  };
};

/* UNA SOLA CORRIDA POR FOTO. `/logotipo` y Paso3 lanzan a la vez el pipeline
 * (`prepararLogotipo`) y la medición del ERP (`ajustarLogotipo`), y los dos
 * empiezan por aquí: sin esto el pre-análisis y el detector corrían dos veces
 * sobre la misma foto. Se guarda la PROMESA, así que la segunda llamada espera a
 * la primera en vez de repetirla. Es de sólo lectura: nadie muta el resultado.
 * Se guardan las dos últimas fotos; un fallo no se guarda. */
const CORRIDAS = new Map<string, Promise<FotoPreparada>>();
const CORRIDAS_GUARDADAS = 2;

export function prepararFoto(src: string): Promise<FotoPreparada> {
  const guardada = CORRIDAS.get(src);
  if (guardada) return guardada;
  const corrida = correrPrepararFoto(src);
  CORRIDAS.set(src, corrida);
  while (CORRIDAS.size > CORRIDAS_GUARDADAS) CORRIDAS.delete(CORRIDAS.keys().next().value!);
  corrida.catch(() => CORRIDAS.delete(src));
  return corrida;
}

/** SIEMBRA una corrida ya hecha para `src`. Lo usa `ajustarParaElErpDesde`:
 *  el PNG final de `prepararLogotipo` ya salió del pre-análisis de la foto
 *  original, y volver a analizarlo sería correr el detector dos veces y, peor,
 *  arriesgar un segundo recorte del recorte. */
export function sembrarFoto(src: string, foto: FotoPreparada): void {
  CORRIDAS.delete(src);
  CORRIDAS.set(src, Promise.resolve(foto));
  while (CORRIDAS.size > CORRIDAS_GUARDADAS) CORRIDAS.delete(CORRIDAS.keys().next().value!);
}

async function correrPrepararFoto(src: string): Promise<FotoPreparada> {
  if (/^data:application\/pdf/i.test(src)) throw new Error(MOTIVO_PDF);
  /* La red empieza a bajar YA, mientras se decodifica la foto: son segundos
   * que antes se perdían en fila. */
  precargarDetector();
  const t0 = performance.now();

  const img = await cargarImagen(src);
  const escala = Math.min(
    1,
    LADO_MAXIMO_DE_ENTRADA / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const ancho = Math.max(1, Math.round(img.naturalWidth * escala));
  const alto = Math.max(1, Math.round(img.naturalHeight * escala));
  const lienzo = document.createElement("canvas");
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("El navegador no dio un lienzo 2D para leer la foto.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, ancho, alto);
  const datos = ctx.getImageData(0, 0, ancho, alto);

  const foto = { data: datos.data, width: ancho, height: alto };

  /* PRIMERO EL CLÁSICO SI LA RED NO ESTÁ LISTA. La red sólo confirma o
   * rescata (`localizar-logotipo.ts`): si el clásico ya ubicó el logotipo con
   * seguridad y en una sola pieza, esperar la descarga dejaba la recepción en
   * blanco hasta 15 s sin cambiar el recorte. Se espera a la red sólo cuando
   * el clásico no lo encontró, que es cuando puede cambiar la respuesta. */
  let red: ResultadoDelDetector | null = null;
  let loc: ReturnType<typeof localizarYPreAnalizar> | null = null;
  if (estadoDelDetector().estado !== "listo") {
    const clasico = localizarYPreAnalizar(foto, null, "cargando");
    const p = clasico.preAnalisis;
    /* Seguro: lo ubicó en una sola pieza, o es arte digital / ya recortado
     * que no se toca (sin caja, sin problemas). */
    const seguro =
      p.veredicto !== "volver-a-tomar" &&
      (p.diagnostico.logo.caja !== null || (!p.aplicado && p.problemas.length === 0)) &&
      !p.problemas.some((x) => x.id === "otras-figuras");
    if (seguro) {
      loc = clasico;
      red = { ok: false, motivo: "cargando", ms: 0 };
    }
  }
  if (!loc) {
    red = await detectarEnNavegador(foto);
    loc = localizarYPreAnalizar(foto, red.ok ? red.detecciones : null, red.ok ? null : red.motivo);
  }
  const { preAnalisis, deteccion } = loc;
  const r = red!;
  if (preAnalisis.resumen) preAnalisis.resumen = `${deteccion.resumen} ${preAnalisis.resumen}`;
  else preAnalisis.resumen = deteccion.resumen;

  let salida = src;
  if (preAnalisis.aplicado) {
    const { width, height, data } = preAnalisis.imagen;
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    const cx = c.getContext("2d");
    if (!cx) throw new Error("El navegador no dio un lienzo 2D para escribir el recorte.");
    cx.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
    salida = c.toDataURL("image/png");
  }

  return {
    src: salida,
    preAnalisis,
    deteccion,
    medicion: {
      proveedor: "pre-analisis-local",
      ms: performance.now() - t0,
      creditos: 0,
      dolares: 0,
    },
    medicionDelDetector: {
      proveedor: "detector-logotipo-local",
      msCarga: r.ok ? r.msCarga : r.ms,
      msInferencia: r.ok ? r.msInferencia : 0,
      creditos: 0,
      dolares: 0,
    },
  };
}
