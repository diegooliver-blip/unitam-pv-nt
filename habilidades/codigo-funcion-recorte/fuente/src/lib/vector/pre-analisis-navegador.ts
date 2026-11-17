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
 * la mejor (perspectiva, luz, recorte con margen). Desde v2 de la lógica de
 * fotos SE ESPERA a que el detector termine de cargar (`esperarDetector`): la
 * ruta ya no depende de cuánto tardó en bajar. Sólo si la carga FALLA de
 * verdad —sin modelo, sin wasm, sin red, colgada— se sigue con el localizador
 * clásico, y el resultado lo declara en `deteccion` y en `logica.ruta`. */

import { contexto2D, crearLienzo, decodificarImagen, rgbaADataUrlPng } from "@/lib/vector/lienzo";
import type { PreAnalisis } from "@/lib/vector/pre-analisis";
import type { DeteccionDeclarada } from "@/lib/vector/detector-logotipo";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import {
  detectarEnNavegador,
  esperarDetector,
  precargarDetector,
  type RutaDelDetector,
} from "@/lib/vector/detector-logotipo-navegador";
import { LOGICA_DE_FOTOS_VERSION, type SelloDeLaLogica } from "@/lib/vector/logica-de-fotos";
import { sha256Hex } from "@/lib/evidencia-preview";

/** Lado mayor con el que se lee la foto. Un celular entrega 4 000 px; el
 *  recorte que sale no pasa de `LADO_MAXIMO_DE_SALIDA` (2 400), así que leer
 *  más sólo cuesta memoria y segundos en una tablet. */
export const LADO_MAXIMO_DE_ENTRADA = 2400;

import { MOTIVO_PDF } from "@/lib/vector/motivo-pdf";
export { MOTIVO_PDF };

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
  /** Con qué versión de la lógica, de qué entrada (sha256) y por qué ruta del
   *  detector salió. Opcional sólo para los entornos de prueba que arman una
   *  `FotoPreparada` a mano; `prepararFoto` siempre lo pone. */
  logica?: SelloDeLaLogica;
};

/* UNA SOLA CORRIDA POR FOTO. `/logotipo` y Paso3 lanzan a la vez el pipeline
 * (`prepararLogotipo`) y la medición del ERP (`ajustarLogotipo`), y los dos
 * empiezan por aquí: sin esto el pre-análisis y el detector corrían dos veces
 * sobre la misma foto. Se guarda la PROMESA, así que la segunda llamada espera a
 * la primera en vez de repetirla. Es de sólo lectura: nadie muta el resultado.
 *
 * LA LLAVE (v2): sha256 de la entrada + `LOGICA_DE_FOTOS_VERSION` + ruta del
 * detector. Hasta v1 la llave era el `src` solo, y una foto analizada sin red
 * seguía devolviendo esa corrida aunque la red cargara después. Ahora, si la
 * ruta cambia (la red se recuperó de una falla), es otra llave y otra corrida.
 * Se guardan las dos últimas; un fallo no se guarda. */
const CORRIDAS = new Map<string, Promise<FotoPreparada>>();
const CORRIDAS_GUARDADAS = 2;
/* Mientras se calcula la llave (hash + espera del detector), dos llamadas con
 * el mismo `src` comparten la misma promesa. */
const EN_CURSO = new Map<string, Promise<FotoPreparada>>();

/* LO SEMBRADO NO ESPERA AL DETECTOR (v44, R7). `sembrarFoto` guarda por huella
 * + versión, sin la ruta: un logotipo que ya salió recortado del pipeline (en su
 * worker) no se vuelve a analizar, así que la pantalla no tiene por qué cargar
 * otro detector sólo para armar la llave. Antes, esa espera bajaba el modelo
 * por segunda vez en el hilo principal. */
const SEMBRADAS = new Map<string, FotoPreparada>();

const llaveDe = (huella: string, ruta: RutaDelDetector | string) =>
  `${huella}|${LOGICA_DE_FOTOS_VERSION}|${ruta}`;

function guardar(llave: string, corrida: Promise<FotoPreparada>): void {
  CORRIDAS.delete(llave);
  CORRIDAS.set(llave, corrida);
  while (CORRIDAS.size > CORRIDAS_GUARDADAS) CORRIDAS.delete(CORRIDAS.keys().next().value!);
  corrida.catch(() => CORRIDAS.delete(llave));
}

export function prepararFoto(src: string): Promise<FotoPreparada> {
  const viva = EN_CURSO.get(src);
  if (viva) return viva;
  const corrida = (async () => {
    if (/^data:application\/pdf/i.test(src)) throw new Error(MOTIVO_PDF);
    /* La red empieza a bajar YA, mientras se hashea y se decodifica la foto. */
    const huella = await sha256Hex(src);
    const sembrada = SEMBRADAS.get(`${huella.hex}|${LOGICA_DE_FOTOS_VERSION}`);
    if (sembrada) return sembrada;
    precargarDetector();
    const ruta = await esperarDetector();
    const llave = llaveDe(huella.hex, ruta);
    const guardada = CORRIDAS.get(llave);
    if (guardada) return guardada;
    const nueva = correrPrepararFoto(src, {
      version: LOGICA_DE_FOTOS_VERSION,
      huellaDeEntrada: huella.hex,
      ruta,
    });
    guardar(llave, nueva);
    return nueva;
  })();
  EN_CURSO.set(src, corrida);
  void corrida.then(
    () => EN_CURSO.delete(src),
    () => EN_CURSO.delete(src),
  );
  return corrida;
}

/** SIEMBRA una corrida ya hecha para `src`. Lo usa `ajustarParaElErpDesde`:
 *  el PNG final de `prepararLogotipo` ya salió del pre-análisis de la foto
 *  original, y volver a analizarlo sería correr el detector dos veces y, peor,
 *  arriesgar un segundo recorte del recorte. Se siembra con la misma llave que
 *  que consulta `prepararFoto` ANTES de esperar al detector (sha256 + versión),
 *  y conserva el sello de la foto de la que salió. */
export async function sembrarFoto(src: string, foto: FotoPreparada): Promise<void> {
  const huella = await sha256Hex(src);
  const llave = `${huella.hex}|${LOGICA_DE_FOTOS_VERSION}`;
  SEMBRADAS.delete(llave);
  SEMBRADAS.set(llave, foto);
  while (SEMBRADAS.size > CORRIDAS_GUARDADAS) SEMBRADAS.delete(SEMBRADAS.keys().next().value!);
}

async function correrPrepararFoto(src: string, logica: SelloDeLaLogica): Promise<FotoPreparada> {
  const t0 = performance.now();

  /* `lienzo.ts`: `<canvas>` en el hilo principal, `OffscreenCanvas` en el worker. */
  const img = await decodificarImagen(src);
  const escala = Math.min(1, LADO_MAXIMO_DE_ENTRADA / Math.max(img.ancho, img.alto));
  const ancho = Math.max(1, Math.round(img.ancho * escala));
  const alto = Math.max(1, Math.round(img.alto * escala));
  const lienzo = crearLienzo(ancho, alto);
  const ctx = contexto2D(lienzo, { willReadFrequently: true });
  if (!ctx) throw new Error("El navegador no dio un lienzo 2D para leer la foto.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img.fuente, 0, 0, ancho, alto);
  const datos = ctx.getImageData(0, 0, ancho, alto);

  const foto = { data: datos.data, width: ancho, height: alto };

  /* SIEMPRE LA MISMA ORDEN (v2). La carga del detector ya terminó
   * (`esperarDetector` en `prepararFoto`): si quedó lista, corre la red y
   * luego el clásico; si falló, el clásico solo, con el motivo. Hasta v1, con
   * la red todavía bajando, se corría el clásico solo y no se le esperaba
   * («cargando»): la ruta dependía del reloj. */
  const r = await detectarEnNavegador(foto);
  const loc = localizarYPreAnalizar(foto, r.ok ? r.detecciones : null, r.ok ? null : r.motivo);
  const { preAnalisis, deteccion } = loc;
  if (preAnalisis.resumen) preAnalisis.resumen = `${deteccion.resumen} ${preAnalisis.resumen}`;
  else preAnalisis.resumen = deteccion.resumen;
  /* La ruta del sello es la que de verdad corrió (una inferencia que falla
   * después de cargar también se declara). */
  const ruta = r.ok ? "red" : `clasico:${r.motivo}`;

  let salida = src;
  if (preAnalisis.aplicado) {
    salida = await rgbaADataUrlPng(preAnalisis.imagen);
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
    logica: { ...logica, ruta },
  };
}
