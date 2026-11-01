/* El pre-análisis de la foto · antes de separar fondo, antes de medir.
 *
 * POR QUÉ EXISTE. Todo lo que viene después —`separarDelFondo`, el contorno, el
 * encaje en el aro, el trazo del vector— da por hecho que la imagen ES el
 * logotipo: un arte más o menos centrado, sobre un fondo más o menos parejo,
 * derecho. Eso es verdad para un PNG que manda el cliente y es mentira para lo
 * que llega de verdad por WhatsApp: una tarjeta de presentación fotografiada
 * de ladito sobre el escritorio, el pecho de una playera con la sombra del
 * celular encima, una pantalla con su marco negro, un logotipo de un
 * centímetro en medio de una foto de tres mil píxeles. La inundación desde el
 * borde de `mascara.ts` se come la mesa entera como si fuera logotipo, o se
 * detiene en la orilla de la tarjeta y mide la tarjeta. Y la medida en
 * centímetros sale de ahí.
 *
 * QUÉ HACE, EN ESTE ORDEN.
 *   1. Diagnostica: exposición, contraste, ruido, nitidez del borde, dominante
 *      de color, iluminación dispareja, reflejo, fondo revuelto, tamaño del
 *      logotipo dentro de la foto, giro y perspectiva.
 *   2. Encuentra el logotipo por CONEXIÓN, no por color: parte la foto en
 *      superficies parejas y busca la superficie (tarjeta, papel, pantalla,
 *      tela) que ENCIERRA algo. Lo encerrado es el logotipo. Es la misma idea de
 *      `mascara.ts` —fondo es lo que se alcanza caminando—, aplicada un nivel
 *      más arriba.
 *   3. Si esa superficie es un rectángulo visto de lado, lo endereza con una
 *      homografía y recupera la proporción REAL con el método de Zhang y He
 *      (estimando la focal de la cámara), no promediando lados: promediar lados
 *      estira el logotipo, y estirar el logotipo es alterar una forma del
 *      cliente.
 *   4. Recorta con margen dentro del soporte, corrige iluminación y dominante,
 *      quita ruido conservando bordes, y lleva el recorte a un tamaño útil.
 *   5. Dice qué hizo, con qué confianza, y cuando la foto no alcanza lo dice
 *      con lo que hay que volver a tomar. En ese caso NO entrega un recorte: la
 *      foto sigue intacta y el resto del pipeline trabaja sobre ella, como hoy.
 *
 * LO QUE NO HACE, A PROPÓSITO.
 *   · No usa CLAHE ni ecualización por teselas. Una ecualización local cambia el
 *     tono de una misma tinta según la tesela en la que caiga, y el trazo
 *     vectorial la parte en dos capas: eso es "fundir o partir colores". La
 *     iluminación se corrige con UNA superficie suave (cuadrática) ajustada
 *     sólo sobre el soporte, con la misma ganancia para los tres canales.
 *   · No endereza un logotipo por su forma si no hay soporte que lo pruebe,
 *     salvo que los trazos del propio logotipo tengan una dirección dominante
 *     clarísima (texto, barras). Un logotipo diseñado inclinado es del cliente.
 *   · No gira 90° ni voltea: sin leer el texto no hay forma honesta de saber
 *     cuál es el derecho. Eso sigue siendo el `giro` del estudio.
 *   · No quita fondo: eso es de `mascara.ts`, que ya lo hace bien cuando la
 *     imagen es el logotipo con aire alrededor — que es justo lo que sale de
 *     aquí. Duplicarlo daría dos máscaras del mismo logotipo.
 *
 * LOS UMBRALES ESTÁN CALIBRADOS CONTRA EL BANCO SINTÉTICO
 * (`evals/logos-de-prueba/fotos-malas/`), no contra fotos reales de mostrador:
 * todavía no hay. Son punto de partida declarado, no cifra de campo. El README
 * de esa carpeta dice cómo agregar fotos reales y volver a medir.
 *
 * MÓDULO PURO. Sin canvas ni DOM: recibe los bytes ya leídos, con la forma de
 * `ImageData`, y devuelve otros. El lado del navegador vive en
 * `pre-analisis-navegador.ts`. */

import { LADO_DEL_ERP } from "@/lib/logo-imagen";

/* ── 1. El contrato ──────────────────────────────────────────────────────── */

export type ImagenRgba = { data: Uint8ClampedArray; width: number; height: number };
export type Caja = { x: number; y: number; ancho: number; alto: number };
export type Punto = { x: number; y: number };
/** Sup-izq, sup-der, inf-der, inf-izq, en píxeles de la foto original. */
export type Esquinas = readonly [Punto, Punto, Punto, Punto];

export type VeredictoDeFoto = "apta" | "con-reservas" | "volver-a-tomar";

export type IdProblema =
  | "logo-no-encontrado"
  | "logo-muy-chico"
  | "logo-chico"
  | "borrosa"
  | "algo-borrosa"
  | "muy-oscura"
  | "oscura"
  | "quemada"
  | "reflejo"
  | "reflejo-leve"
  | "poco-contraste"
  | "sombra-dura"
  | "mucho-ruido"
  | "otras-figuras"
  | "proporcion-aproximada"
  | "sin-referencia"
  | "ubicado-por-la-red"
  | "ubicado-por-contraste"
  | "oscura-con-grano";

export type Problema = {
  id: IdProblema;
  severidad: "aviso" | "alto";
  /** Qué pasa, en palabras de mostrador. */
  que: string;
  /** Qué hacer con el celular para que salga bien. `null` si no hace falta
   *  volver a tomarla. */
  volverATomar: string | null;
};

export type Hecho = { id: string; que: string };

export type Diagnostico = {
  anchoPx: number;
  altoPx: number;
  /** Luminancia de la foto entera, 0–255. */
  exposicion: { media: number; p2: number; p98: number; quemados: number; negros: number };
  /** p98 − p2 de la luminancia. */
  contraste: number;
  /** Desviación del ruido estimada (Immerkær), en niveles de 0–255, medida en
   *  el recorte a resolución nativa. */
  ruido: number;
  /** Ancho del borde estimado en píxeles del lienzo de trabajo (350 px): ~0.8
   *  es un borde de archivo digital; arriba de ~3 ya no hay letra que salvar.
   *  `null` si no hubo borde con contraste suficiente para medirlo. */
  sigmaDelBorde: number | null;
  /** Ganancias por canal que neutralizarían el soporte. `null` si el soporte no
   *  es neutro (una playera de color no se "corrige" a gris). */
  dominante: { r: number; g: number; b: number } | null;
  /** Cociente entre la zona más iluminada y la más oscura del soporte. 1 = pareja. */
  iluminacion: number;
  /** Residuo de la iluminación que una superficie suave no explica (sombra dura). */
  sombraDura: number;
  /** Parte del recorte que es brillo especular sobre el logotipo. */
  reflejo: number;
  /** 0–1: qué tanto de la foto es textura o desorden fuera del logotipo. */
  fondoComplejo: number;
  /** Caja del logotipo en la foto original y qué parte de la foto ocupa. */
  logo: { caja: Caja | null; ladoMayorPx: number; parteDeLaFoto: number };
  soporte: { tipo: "rectangulo" | "superficie" | "ninguno"; esquinas: Esquinas | null };
  /** Giro detectado, en grados (positivo = horario en la foto). */
  giroGrados: number | null;
  fuenteDelGiro: "soporte" | "trazos" | "ninguna";
  /** Cuánto se aparta de 90° la esquina más deformada del soporte. */
  perspectivaGrados: number | null;
};

export type PreAnalisis = {
  diagnostico: Diagnostico;
  veredicto: VeredictoDeFoto;
  /** 0–1, producto de lo que se pudo verificar. */
  confianza: number;
  /** Lo que se le hizo a la imagen, en orden. Vacío si no se tocó. */
  hecho: Hecho[];
  problemas: Problema[];
  /** `true` si `imagen` es un recorte corregido; `false` si es la foto intacta. */
  aplicado: boolean;
  /** Presente sólo si se dejó sin tocar A PROPÓSITO porque no es una foto (v10):
   *  `alfa` = ya trae transparencia; `digital` = arte plano de computadora. */
  intacto?: "alfa" | "digital";
  /** Lo que sigue al pipeline. */
  imagen: ImagenRgba;
  /** Dónde quedó el logotipo dentro de `imagen`. */
  cajaEnSalida: Caja | null;
  /** Una línea para la bitácora del ajuste. */
  resumen: string;
};

/* ── 2. Los umbrales con nombre ─────────────────────────────────────────── */

/** Lado del análisis. La geometría se decide aquí y se aplica a resolución
 *  nativa: 512 px bastan para ver dónde está una tarjeta. */
export const LADO_DE_ANALISIS = 512;
/** Un arte plano exportado de computadora: sus `COLORES_DE_ARTE_PLANO` colores
 *  exactos más frecuentes cubren al menos `COBERTURA_DE_ARTE_PLANO` de los
 *  píxeles (lo demás es la orilla suavizada). Una foto —ruido, luz, desenfoque,
 *  JPEG— reparte sus píxeles entre miles de colores. */
export const COLORES_DE_ARTE_PLANO = 16;
export const COBERTURA_DE_ARTE_PLANO = 0.95;
/** Ancho de orilla (px del lienzo de 350) de un archivo digital: ~0.8–1. */
export const SIGMA_DE_ARCHIVO_DIGITAL = 1.2;

/** Qué parte de los píxeles cubren los `cuantos` colores exactos más
 *  frecuentes. Pasando de 65 536 colores deja de contar y devuelve 0: eso ya
 *  es una foto. */
/** EL ARTE DIGITAL QUE PASÓ POR JPEG. Un logotipo bajado de internet o
 *  mandado por WhatsApp ya no junta sus píxeles en pocos colores exactos (el
 *  JPEG los reparte), pero su MARCO sigue siendo un solo color liso: el lienzo
 *  blanco, negro o gris donde se dibujó. Una foto nunca: la escena, la tela o
 *  el grano del sensor no dejan el perímetro entero de un color. Devuelve qué
 *  fracción del perímetro (2 px de ancho) cae a menos de `DISTANCIA_DEL_MARCO`
 *  de su mediana, y su dispersión media. */
export const DISTANCIA_DEL_MARCO = 18;
export const MARCO_LISO = 0.88;
/** El borde de un arte digital tras el JPEG: más suave que el archivo limpio, más
 *  duro que una foto borrosa. */
export const SIGMA_DE_JPEG_DIGITAL = 2;
export const RUIDO_MAXIMO_DEL_MARCO = 2.5;
export function marcoLiso(foto: ImagenRgba): { parte: number; ruido: number } {
  const { width: W, height: H, data } = foto;
  const px: number[][] = [];
  const toma = (x: number, y: number) => {
    const o = (y * W + x) * 4;
    px.push([data[o]!, data[o + 1]!, data[o + 2]!]);
  };
  for (let b = 0; b < 2; b += 1) {
    for (let x = 0; x < W; x += 1) {
      toma(x, b);
      toma(x, H - 1 - b);
    }
    for (let y = 2; y < H - 2; y += 1) {
      toma(b, y);
      toma(W - 1 - b, y);
    }
  }
  const med = [0, 1, 2].map((k) => {
    const v = px.map((p) => p[k]!).sort((a, b) => a - b);
    return v[v.length >> 1]!;
  });
  let cerca = 0;
  let suma = 0;
  for (const p of px) {
    const d = Math.hypot(p[0]! - med[0]!, p[1]! - med[1]!, p[2]! - med[2]!);
    if (d < DISTANCIA_DEL_MARCO) {
      cerca += 1;
      suma += d;
    }
  }
  return { parte: cerca / Math.max(1, px.length), ruido: suma / Math.max(1, cerca) };
}

/** LOS CUADRITOS DE «TRANSPARENCIA» QUEMADOS EN EL JPG. Un PNG con alfa que
 *  alguien capturó de pantalla o exportó mal llega con el tablero gris/blanco
 *  pintado: no es escena, es el lienzo. Se reconoce en el marco (dos grises
 *  neutros y claros, cada uno ≥ 20 % del perímetro, juntos ≥ 90 %) y se
 *  inunda DESDE LA ORILLA a blanco sólo lo que es de esos dos tonos: lo de
 *  adentro del logotipo no se toca. `null` si no hay tablero. */
export function sinCuadritos(foto: ImagenRgba): ImagenRgba | null {
  const { width: W, height: H, data } = foto;
  if (W < 32 || H < 32) return null;
  const neutro = (o: number) =>
    Math.max(data[o]!, data[o + 1]!, data[o + 2]!) -
      Math.min(data[o]!, data[o + 1]!, data[o + 2]!) <=
    14;
  const lum = (o: number) => (data[o]! + data[o + 1]! + data[o + 2]!) / 3;
  const marco: number[] = [];
  for (let x = 0; x < W; x += 1) marco.push(x, (H - 1) * W + x);
  for (let y = 1; y < H - 1; y += 1) marco.push(y * W, y * W + W - 1);
  const hist = new Array<number>(256).fill(0);
  let neutros = 0;
  for (const i of marco)
    if (neutro(i * 4)) {
      hist[Math.round(lum(i * 4))]! += 1;
      neutros += 1;
    }
  if (neutros < 0.9 * marco.length) return null;
  // Los dos tonos: los dos picos de más de 20 %, separados 8–70 niveles, ambos claros.
  const picos: number[] = [];
  for (let v = 0; v < 256; v += 1) {
    let s = 0;
    for (let d = -3; d <= 3; d += 1) s += hist[v + d] ?? 0;
    if (s >= 0.2 * marco.length && !picos.some((p) => Math.abs(p - v) < 8)) picos.push(v);
  }
  if (picos.length !== 2) return null;
  const [a, b] = picos as [number, number];
  if (Math.min(a, b) < 150 || Math.abs(a - b) < 8 || Math.abs(a - b) > 70) return null;
  const piso = Math.min(a, b) - 12;
  const esLienzo = (i: number) => neutro(i * 4) && lum(i * 4) >= piso;
  const visto = new Uint8Array(W * H);
  const pila: number[] = [];
  for (const i of marco)
    if (!visto[i] && esLienzo(i)) {
      visto[i] = 1;
      pila.push(i);
    }
  while (pila.length) {
    const i = pila.pop()!;
    const x = i % W;
    const y = (i - x) / W;
    for (const j of [
      x > 0 ? i - 1 : -1,
      x < W - 1 ? i + 1 : -1,
      y > 0 ? i - W : -1,
      y < H - 1 ? i + W : -1,
    ])
      if (j >= 0 && !visto[j] && esLienzo(j)) {
        visto[j] = 1;
        pila.push(j);
      }
  }
  const out = new Uint8ClampedArray(data);
  for (let i = 0; i < W * H; i += 1)
    if (visto[i]) {
      out[i * 4] = 255;
      out[i * 4 + 1] = 255;
      out[i * 4 + 2] = 255;
    }
  return { data: out, width: W, height: H };
}

function coberturaDeColoresPrincipales(foto: ImagenRgba, cuantos: number): number {
  const cuenta = new Map<number, number>();
  const d = foto.data;
  for (let i = 0; i < d.length; i += 4) {
    const c = (d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!;
    cuenta.set(c, (cuenta.get(c) ?? 0) + 1);
    if (cuenta.size > 65536) return 0;
  }
  const principales = [...cuenta.values()].sort((a, b) => b - a).slice(0, cuantos);
  return principales.reduce((s, v) => s + v, 0) / Math.max(1, foto.width * foto.height);
}

/** Tope del recorte que sale. Por encima no gana nada el lienzo de 350 px ni el
 *  arte de 4 000 (`LADO_MAXIMO_DEL_ARTE`): un recorte de celular ampliado no
 *  tiene más detalle. */
export const LADO_MAXIMO_DE_SALIDA = 2400;
/** El recorte se lleva, como mínimo, al lienzo de trabajo del ERP. Ampliar no
 *  agrega detalle, y se declara; pero trazar un contorno sobre 90 px da
 *  escalones que después se miden como forma. */
export const LADO_MINIMO_DE_SALIDA = LADO_DEL_ERP;
/** Lado mayor del logotipo EN LA FOTO por debajo del cual no hay letra que
 *  salvar: se pide acercarse. */
export const LADO_MINIMO_DEL_LOGO_PX = 90;
/** Por debajo de éste, se trabaja pero con reservas. */
export const LADO_JUSTO_DEL_LOGO_PX = 300;
/** Ancho de borde (px del lienzo de 350) a partir del cual la foto está suave. */
export const SIGMA_BORDE_SUAVE = 1.15;
/** A partir de éste, borrosa: las letras delgadas ya se fundieron.
 *  Era 1.9 hasta el 2026-09-28. Medido en el banco de 120 fotos sintéticas de
 *  logotipos de producción: 6 de cada 7 rechazos por «borrosa» medían 1.94–2.31
 *  y el logotipo se recuperaba entero (IoU de caja 0.80–0.94); la foto
 *  realmente inservible (σ 16 px, `muy-borrosa`) mide 2.79 y las movidas
 *  extremas 5.7–8.9. Entre `SIGMA_BORDE_SUAVE` y éste se trabaja «con
 *  reservas». */
export const SIGMA_BORDE_BORROSO = 2.5;
/** Por debajo de este p98 de luminancia la foto no tiene señal que aclarar. */
export const P98_SIN_SENAL = 18;
/** Con p98 bajo, se exige al menos este rango (p98 − p2) para aclararla: con
 *  él, la ganancia de la búsqueda (×5 a lo más) deja un contraste de ~60. */
export const RANGO_MINIMO_EN_LO_OSCURO = 12;
/** Por debajo de este p98 (en la caja del logotipo) el recorte se aclara con
 *  una ganancia pareja antes de quitar el fondo. */
export const P98_PARA_ACLARAR = 70;
/** TINTA MÁS CLARA QUE EL SOPORTE (I4c). «Niveles» sube el soporte a blanco
 *  cuando el p90 de la caja no lo rebasa; pero si el renglón claro ocupa menos
 *  del 10 % de la caja (letra blanca sobre tela gris: tela-oscura 02, 03, 06,
 *  10), el p90 es la tela, la ganancia ×1.5–1.9 quema la letra contra la tela y
 *  `separarDelFondoRobusto` ya no la ve: la máscara se queda sólo con el
 *  símbolo. Si el p99 de la caja pasa al soporte por más de este margen (en
 *  luminancia), la ganancia se topa para que ese p99 no rebase `tope`.
 *  Conmutador sólo para medir antes/después. Juez:
 *  `evals/datos/reglas-vector-tinta-clara-sobre-tela.ts`. */
export const TINTA_CLARA_SOBRE_EL_SOPORTE = {
  activo: true,
  margen: 30,
  tope: 250,
  nivelMinimo: 1.3,
};
/** Una «caja del logotipo» que llena la foto en los dos sentidos no es un
 *  logotipo: es el revoltijo de la escena agrupado (medido: la mesa con
 *  lápices sin logotipo, y un logotipo de 40 px perdido en ella). */
export const PARTE_DE_LA_FOTO_QUE_NO_ES_LOGO = 0.97;
/** Margen del recorte alrededor del logotipo, en fracción de su lado mayor. */
export const MARGEN_DEL_RECORTE = 0.08;
/** Por debajo, el soporte se considera parejo y no se corrige la luz. */
export const ILUMINACION_PAREJA = 1.12;
/** Debajo de esto la foto no se ofrece como recorte: se pide otra. */
export const CONFIANZA_PARA_APLICAR = 0.35;
/** Con menos fondo en migajas que esto, la tinta pegada al grupo se busca
 *  también en las migajas (letras finas partidas por la segmentación). */
export const FONDO_PARA_JUNTAR_MIGAJAS = 0.2;
/** Lo más que la tinta pegada puede estirar la caja del grupo, en área. */
export const CRECIMIENTO_MAXIMO_DE_LA_CAJA = 12;
/** Px de análisis que una migaja puede estar lejos del soporte en cada dirección. */
export const ALCANCE_DEL_SOPORTE = 24;
/** Veces el umbral de tinta que una migaja tiene que despegarse del soporte. */
export const CONTRASTE_DE_LA_MIGAJA = 2.5;
/** Holgura de la franja (fila o columna) del grupo por donde se juntan las migajas. */
export const FRANJA_DEL_GRUPO = 0.25;
/** Grados entre la orilla de una superficie y los trazos para no creerle a la orilla. */
export const DESACUERDO_DE_GIRO = 10;
/** Veces el umbral del margen que una mancha se despega del soporte para contar
 *  como letra al completar la caja (la sombra y el pliegue no llegan). */
export const CONTRASTE_DE_LETRA_COMPLETA = 2.5;
/** Guarda entre la caja del logotipo y el barrido del margen, en fracción del lado mayor. */
export const GUARDA_DEL_RECORTE = 0.04;
/** UN CALADO NO ES UN SOPORTE (v9): un rectángulo de arte plano cuyo grupo
 *  encerrado tiene al menos `PARTE_CALADA` de sus píxeles a menos de
 *  `DISTANCIA_DEL_CALADO` (RGB) del color que rodea al rectángulo es una placa
 *  con figuras caladas —el logotipo—, no una tarjeta que lo lleva. */
export const DISTANCIA_DEL_CALADO = 30;
export const PARTE_CALADA = 0.5;
/** Lo de afuera es la primera región de al menos esta fracción del análisis
 *  que se cruza al salir del rectángulo (las astillas de la orilla no cuentan;
 *  con 0.002 se brincaba el marco delgado del emblema y caía en la placa). */
export const AREA_DE_LO_DE_AFUERA = 0.0002;

/* ── 3. Utilidades de píxel ─────────────────────────────────────────────── */

type Plano = { r: Float32Array; g: Float32Array; b: Float32Array; ancho: number; alto: number };

const luz = (r: number, g: number, b: number): number => 0.299 * r + 0.587 * g + 0.114 * b;
const acotar = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/** Parte de los píxeles con transparencia (alfa < 250) desde la que una imagen
 *  es ARTE YA RECORTADO, no una foto: el pre-análisis no la toca y la compuerta
 *  «¿hay logo?» no la juzga por su luz (`localizar-logotipo.ts:porQueNoEsLogo`). */
export const PARTE_CON_ALFA_DEL_ARTE = 0.02;
/** `true` si la imagen trae alfa de verdad (arte ya recortado). */
export const traeAlfa = (img: ImagenRgba): boolean =>
  fraccionConAlfa(img) >= PARTE_CON_ALFA_DEL_ARTE;

function fraccionConAlfa(img: ImagenRgba): number {
  const total = img.width * img.height;
  if (total === 0) return 0;
  let n = 0;
  for (let p = 0; p < total; p += 1) if ((img.data[p * 4 + 3] ?? 255) < 250) n += 1;
  return n / total;
}

/** Reducción por promedio de área. Sin interpolar: cada píxel de análisis es el
 *  promedio honesto del bloque de la foto que cubre. */
function reducir(img: ImagenRgba, lado: number): Plano & { escala: number } {
  const { width: W, height: H, data } = img;
  const escala = Math.min(1, lado / Math.max(W, H));
  const ancho = Math.max(1, Math.round(W * escala));
  const alto = Math.max(1, Math.round(H * escala));
  const r = new Float32Array(ancho * alto);
  const g = new Float32Array(ancho * alto);
  const b = new Float32Array(ancho * alto);
  for (let y = 0; y < alto; y += 1) {
    const y0 = Math.floor((y * H) / alto);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * H) / alto));
    for (let x = 0; x < ancho; x += 1) {
      const x0 = Math.floor((x * W) / ancho);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * W) / ancho));
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let yy = y0; yy < y1; yy += 1) {
        let i = (yy * W + x0) * 4;
        for (let xx = x0; xx < x1; xx += 1, i += 4) {
          sr += data[i]!;
          sg += data[i + 1]!;
          sb += data[i + 2]!;
        }
      }
      const n = (y1 - y0) * (x1 - x0);
      const o = y * ancho + x;
      r[o] = sr / n;
      g[o] = sg / n;
      b[o] = sb / n;
    }
  }
  return { r, g, b, ancho, alto, escala: ancho / W };
}

/** Caja de radio 1, separable. Dos pasadas ≈ gaussiana de σ≈1.1. */
function suavizar(canal: Float32Array, ancho: number, alto: number): Float32Array {
  const tmp = new Float32Array(canal.length);
  const out = new Float32Array(canal.length);
  for (let y = 0; y < alto; y += 1) {
    const f = y * ancho;
    for (let x = 0; x < ancho; x += 1) {
      const a = canal[f + Math.max(0, x - 1)]!;
      const c = canal[f + Math.min(ancho - 1, x + 1)]!;
      tmp[f + x] = (a + canal[f + x]! + c) / 3;
    }
  }
  for (let y = 0; y < alto; y += 1) {
    const a = Math.max(0, y - 1) * ancho;
    const c = Math.min(alto - 1, y + 1) * ancho;
    const f = y * ancho;
    for (let x = 0; x < ancho; x += 1) out[f + x] = (tmp[a + x]! + tmp[f + x]! + tmp[c + x]!) / 3;
  }
  return out;
}

function luminancia(p: Plano): Float32Array {
  const L = new Float32Array(p.r.length);
  for (let i = 0; i < L.length; i += 1) L[i] = luz(p.r[i]!, p.g[i]!, p.b[i]!);
  return L;
}

/** ¿EL BLANCO ES TINTA O ES LUZ? Un reflejo o una zona quemada es luz: su
 *  orilla se desvanece de a poco (la lámpara no tiene contorno). Un blanco del
 *  logotipo —letras blancas sobre caja roja, el borde de un sticker, la tinta
 *  clara sobre fondo negro— termina en una orilla dura contra la tinta vecina.
 *  Devuelve qué fracción de la orilla del brillo (píxeles ≥ `umbral` con un
 *  vecino por debajo) cae más de `CAIDA_DE_ORILLA_DURA` en ≤ 2 px. */
export const CAIDA_DE_ORILLA_DURA = 60;
export const ORILLA_DURA_ES_TINTA = 0.6;
function orillaDuraDelBrillo(
  L: Float32Array,
  aw: number,
  ah: number,
  caja: { x0: number; y0: number; x1: number; y1: number },
  umbral: number,
): number {
  let orilla = 0;
  let dura = 0;
  const x0 = Math.max(0, caja.x0);
  const y0 = Math.max(0, caja.y0);
  const x1 = Math.min(aw - 1, caja.x1);
  const y1 = Math.min(ah - 1, caja.y1);
  for (let y = y0; y <= y1; y += 1)
    for (let x = x0; x <= x1; x += 1) {
      const v = L[y * aw + x]!;
      if (v < umbral) continue;
      const borde =
        (x > 0 && L[y * aw + x - 1]! < umbral) ||
        (x < aw - 1 && L[y * aw + x + 1]! < umbral) ||
        (y > 0 && L[(y - 1) * aw + x]! < umbral) ||
        (y < ah - 1 && L[(y + 1) * aw + x]! < umbral);
      if (!borde) continue;
      orilla += 1;
      let min = v;
      for (let dy = -2; dy <= 2; dy += 1)
        for (let dx = -2; dx <= 2; dx += 1) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= aw || yy >= ah) continue;
          min = Math.min(min, L[yy * aw + xx]!);
        }
      if (v - min > CAIDA_DE_ORILLA_DURA) dura += 1;
    }
  return orilla ? dura / orilla : 0;
}

function percentil(valores: Float32Array | number[], q: number): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < valores.length; i += 1) hist[acotar(Math.round(valores[i]!), 0, 255)]! += 1;
  const meta = q * valores.length;
  let acum = 0;
  for (let v = 0; v < 256; v += 1) {
    acum += hist[v]!;
    if (acum >= meta) return v;
  }
  return 255;
}

/** Ruido por el método de Immerkær (1996), excluyendo los bordes: el ruido se
 *  mide en lo parejo, no en las letras. */
export function estimarRuido(L: Float32Array, ancho: number, alto: number): number {
  if (ancho < 3 || alto < 3) return 0;
  const medir = (tope: number): number => {
    let suma = 0;
    let n = 0;
    for (let y = 1; y < alto - 1; y += 1) {
      for (let x = 1; x < ancho - 1; x += 1) {
        const i = y * ancho + x;
        const gx = Math.abs(L[i + 1]! - L[i - 1]!);
        const gy = Math.abs(L[i + ancho]! - L[i - ancho]!);
        if (gx + gy > tope) continue;
        const c =
          L[i - ancho - 1]! -
          2 * L[i - ancho]! +
          L[i - ancho + 1]! -
          2 * L[i - 1]! +
          4 * L[i]! -
          2 * L[i + 1]! +
          L[i + ancho - 1]! -
          2 * L[i + ancho]! +
          L[i + ancho + 1]!;
        suma += Math.abs(c);
        n += 1;
      }
    }
    return n === 0 ? 0 : (Math.sqrt(Math.PI / 2) * suma) / (6 * n);
  };
  const bruto = medir(Number.POSITIVE_INFINITY);
  return medir(Math.max(20, 6 * bruto));
}

/* ── 4. Álgebra chica: homografías y mínimos cuadrados ──────────────────── */

type Matriz3 = [number, number, number, number, number, number, number, number, number];

function resolver(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((fila, i) => [...fila, b[i]!]);
  for (let c = 0; c < n; c += 1) {
    let piv = c;
    for (let f = c + 1; f < n; f += 1) if (Math.abs(M[f]![c]!) > Math.abs(M[piv]![c]!)) piv = f;
    if (Math.abs(M[piv]![c]!) < 1e-12) return null;
    [M[c], M[piv]] = [M[piv]!, M[c]!];
    for (let f = 0; f < n; f += 1) {
      if (f === c) continue;
      const k = M[f]![c]! / M[c]![c]!;
      for (let j = c; j <= n; j += 1) M[f]![j]! -= k * M[c]![j]!;
    }
  }
  return M.map((fila, i) => fila[n]! / fila[i]!);
}

/** La homografía que lleva los cuatro puntos `de` a los cuatro `a`. */
export function homografia(de: readonly Punto[], a: readonly Punto[]): Matriz3 | null {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    const { x, y } = de[i]!;
    const { x: u, y: v } = a[i]!;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = resolver(A, b);
  if (!h) return null;
  return [h[0]!, h[1]!, h[2]!, h[3]!, h[4]!, h[5]!, h[6]!, h[7]!, 1];
}

export function aplicarH(H: Matriz3, x: number, y: number): Punto {
  const w = H[6] * x + H[7] * y + H[8];
  return { x: (H[0] * x + H[1] * y + H[2]) / w, y: (H[3] * x + H[4] * y + H[5]) / w };
}

function invertir(H: Matriz3): Matriz3 | null {
  const [a, b, c, d, e, f, g, h, i] = H;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return null;
  return [
    A / det,
    -(b * i - c * h) / det,
    (b * f - c * e) / det,
    B / det,
    (a * i - c * g) / det,
    -(a * f - c * d) / det,
    C / det,
    -(a * h - b * g) / det,
    (a * e - b * d) / det,
  ];
}

const multiplicar = (A: Matriz3, B: Matriz3): Matriz3 => {
  const o = new Array<number>(9).fill(0);
  for (let f = 0; f < 3; f += 1)
    for (let c = 0; c < 3; c += 1)
      for (let k = 0; k < 3; k += 1) o[f * 3 + c]! += A[f * 3 + k]! * B[k * 3 + c]!;
  return o as Matriz3;
};

/** LA PROPORCIÓN REAL DE UN RECTÁNGULO VISTO EN PERSPECTIVA.
 *
 * Zhang y He, "Whiteboard scanning and image enhancement" (2007), §2: con el
 * punto principal en el centro de la foto y píxeles cuadrados, los cuatro
 * vértices bastan para despejar la focal y, con ella, ancho/alto del
 * rectángulo en el mundo. Promediar lados opuestos —lo que hacen casi todos
 * los "escáneres" de celular— estira el resultado en cuanto la inclinación
 * pasa de unos 20°, y aquí eso sería estirar el logotipo del cliente.
 *
 * Devuelve `null` cuando la geometría no deja despejar la focal (lados casi
 * paralelos: ahí el caso es afín y el cociente de lados SÍ es exacto; lo
 * resuelve quien llama). */
export function proporcionReal(
  esquinas: Esquinas,
  centro: Punto,
  /** Si se da, se usa esta focal en vez de despejarla. Con poca perspectiva
   *  la focal despejada es inestable (divide entre casi cero), pero la
   *  proporción con una focal razonable sigue siendo buena. */
  focalFija?: number,
): { proporcion: number; focal: number } | null {
  const [tl, tr, br, bl] = esquinas;
  // Orden del artículo: m1 sup-izq, m2 sup-der, m3 inf-izq, m4 inf-der.
  const m = [tl, tr, bl, br].map((p) => [p.x - centro.x, p.y - centro.y, 1] as const);
  const cruz = (a: readonly number[], b: readonly number[]) => [
    a[1]! * b[2]! - a[2]! * b[1]!,
    a[2]! * b[0]! - a[0]! * b[2]!,
    a[0]! * b[1]! - a[1]! * b[0]!,
  ];
  const punto = (a: readonly number[], b: readonly number[]) =>
    a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  const [m1, m2, m3, m4] = m as unknown as [
    readonly number[],
    readonly number[],
    readonly number[],
    readonly number[],
  ];
  const d2 = punto(cruz(m2, m4), m3);
  const d3 = punto(cruz(m3, m4), m2);
  if (Math.abs(d2) < 1e-9 || Math.abs(d3) < 1e-9) return null;
  const k2 = punto(cruz(m1, m4), m3) / d2;
  const k3 = punto(cruz(m1, m4), m2) / d3;
  const n2 = [k2 * m2[0]! - m1[0]!, k2 * m2[1]! - m1[1]!, k2 * m2[2]! - m1[2]!];
  const n3 = [k3 * m3[0]! - m1[0]!, k3 * m3[1]! - m1[1]!, k3 * m3[2]! - m1[2]!];
  const den = n2[2]! * n3[2]!;
  let f2: number;
  if (focalFija !== undefined) f2 = focalFija * focalFija;
  else {
    if (Math.abs(den) < 1e-9) return null;
    f2 = -(n2[0]! * n3[0]! + n2[1]! * n3[1]!) / den;
  }
  if (!(f2 > 0)) return null;
  const a = (n2[0]! ** 2 + n2[1]! ** 2) / f2 + n2[2]! ** 2;
  const b = (n3[0]! ** 2 + n3[1]! ** 2) / f2 + n3[2]! ** 2;
  if (!(a > 0 && b > 0)) return null;
  return { proporcion: Math.sqrt(a / b), focal: Math.sqrt(f2) };
}

/** Superficie cuadrática en ln(luz), por mínimos cuadrados. */
type Superficie = (x: number, y: number) => number;
function ajustarSuperficie(
  xs: number[],
  ys: number[],
  vs: number[],
  ancho: number,
  alto: number,
): Superficie | null {
  const base = (x: number, y: number) => {
    const u = (x / ancho) * 2 - 1;
    const v = (y / alto) * 2 - 1;
    return [1, u, v, u * u, u * v, v * v];
  };
  const AtA = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
  const Atb = new Array<number>(6).fill(0);
  for (let k = 0; k < vs.length; k += 1) {
    const f = base(xs[k]!, ys[k]!);
    for (let i = 0; i < 6; i += 1) {
      Atb[i]! += f[i]! * vs[k]!;
      for (let j = 0; j < 6; j += 1) AtA[i]![j]! += f[i]! * f[j]!;
    }
  }
  const c = resolver(AtA, Atb);
  if (!c) return null;
  return (x, y) => {
    const f = base(x, y);
    let s = 0;
    for (let i = 0; i < 6; i += 1) s += c[i]! * f[i]!;
    return s;
  };
}

/* ── 5. Partir la foto en superficies parejas ───────────────────────────── */

type Region = {
  area: number;
  r: number;
  g: number;
  b: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  enElBorde: number;
};

/** Crecimiento de regiones: un vecino entra si se parece al píxel del que se
 *  viene (paso) Y no se aleja demasiado de la superficie que se está
 *  recorriendo (luz en escala logarítmica —una sombra es un factor, no una
 *  resta— y cromaticidad, que la sombra casi no mueve). Es `mascara.ts`
 *  aplicado a toda la foto, con la misma pila explícita. */
function segmentar(B: Plano, paso: number): { etiquetas: Int32Array; regiones: Region[] } {
  const { ancho, alto } = B;
  const N = ancho * alto;
  const lnL = new Float32Array(N);
  const c1 = new Float32Array(N);
  const c2 = new Float32Array(N);
  for (let i = 0; i < N; i += 1) {
    const r = B.r[i]!;
    const g = B.g[i]!;
    const b = B.b[i]!;
    lnL[i] = Math.log(luz(r, g, b) + 8);
    const s = r + g + b + 30;
    c1[i] = (255 * (r - g)) / s;
    c2[i] = (255 * ((r + g) / 2 - b)) / s;
  }
  /* LA BARDA. Comparar sólo contra el vecino deja pasar una orilla suave: la
   * hoja contra la pared, después de reducir y suavizar, es una rampa de cuatro
   * o cinco píxeles y cada escalón de la rampa cabe en la tolerancia. La
   * diferencia a dos píxeles de distancia sí la ve entera. Un píxel sobre una
   * barda no se une a nadie; queda como orilla, que es lo que es. */
  const barda = new Float32Array(N);
  for (let y = 1; y < alto - 1; y += 1) {
    for (let x = 1; x < ancho - 1; x += 1) {
      const i = y * ancho + x;
      const dh = Math.hypot(
        B.r[i + 1]! - B.r[i - 1]!,
        B.g[i + 1]! - B.g[i - 1]!,
        B.b[i + 1]! - B.b[i - 1]!,
      );
      const dv = Math.hypot(
        B.r[i + ancho]! - B.r[i - ancho]!,
        B.g[i + ancho]! - B.g[i - ancho]!,
        B.b[i + ancho]! - B.b[i - ancho]!,
      );
      barda[i] = Math.max(dh, dv);
    }
  }
  const TOPE_DE_BARDA = 2.2 * paso;
  const etiquetas = new Int32Array(N).fill(-1);
  const regiones: Region[] = [];
  const pila = new Int32Array(N);
  const paso2 = paso * paso;
  const TOL_LN = 0.9;
  const TOL_CROMA = 14;

  for (let semilla = 0; semilla < N; semilla += 1) {
    if (etiquetas[semilla] !== -1) continue;
    const id = regiones.length;
    const reg: Region = {
      area: 0,
      r: 0,
      g: 0,
      b: 0,
      x0: ancho,
      y0: alto,
      x1: -1,
      y1: -1,
      enElBorde: 0,
    };
    let sLn = 0;
    let sC1 = 0;
    let sC2 = 0;
    let tope = 0;
    pila[tope++] = semilla;
    etiquetas[semilla] = id;
    while (tope > 0) {
      const p = pila[--tope]!;
      const x = p % ancho;
      const y = (p - x) / ancho;
      reg.area += 1;
      reg.r += B.r[p]!;
      reg.g += B.g[p]!;
      reg.b += B.b[p]!;
      sLn += lnL[p]!;
      sC1 += c1[p]!;
      sC2 += c2[p]!;
      if (x < reg.x0) reg.x0 = x;
      if (x > reg.x1) reg.x1 = x;
      if (y < reg.y0) reg.y0 = y;
      if (y > reg.y1) reg.y1 = y;
      if (x === 0 || y === 0 || x === ancho - 1 || y === alto - 1) reg.enElBorde += 1;
      const mLn = sLn / reg.area;
      const mC1 = sC1 / reg.area;
      const mC2 = sC2 / reg.area;
      const vecinos = [
        x > 0 ? p - 1 : -1,
        x < ancho - 1 ? p + 1 : -1,
        y > 0 ? p - ancho : -1,
        y < alto - 1 ? p + ancho : -1,
      ];
      for (const q of vecinos) {
        if (q < 0 || etiquetas[q] !== -1) continue;
        const dr = B.r[q]! - B.r[p]!;
        const dg = B.g[q]! - B.g[p]!;
        const db = B.b[q]! - B.b[p]!;
        if (dr * dr + dg * dg + db * db > paso2) continue;
        if (barda[q]! > TOPE_DE_BARDA) continue;
        if (Math.abs(lnL[q]! - mLn) > TOL_LN) continue;
        if (Math.hypot(c1[q]! - mC1, c2[q]! - mC2) > TOL_CROMA) continue;
        etiquetas[q] = id;
        pila[tope++] = q;
      }
    }
    reg.r /= reg.area;
    reg.g /= reg.area;
    reg.b /= reg.area;
    regiones.push(reg);
  }
  return { etiquetas, regiones };
}

/* ── 6. Lo encerrado por cada superficie ────────────────────────────────── */

type Hueco = { area: number; x0: number; y0: number; x1: number; y1: number; pixeles: number[] };

/** Marca lo que NO se alcanza desde el marco de la foto sin pisar la región:
 *  eso es lo que la región encierra. Devuelve la máscara y sus piezas. */
function huecosDe(
  etiquetas: Int32Array,
  id: number,
  ancho: number,
  alto: number,
): { dentro: Uint8Array; piezas: Hueco[] } {
  const N = ancho * alto;
  const fuera = new Uint8Array(N);
  const pila = new Int32Array(N);
  let tope = 0;
  const sembrar = (p: number) => {
    if (etiquetas[p] === id || fuera[p]) return;
    fuera[p] = 1;
    pila[tope++] = p;
  };
  for (let x = 0; x < ancho; x += 1) {
    sembrar(x);
    sembrar((alto - 1) * ancho + x);
  }
  for (let y = 0; y < alto; y += 1) {
    sembrar(y * ancho);
    sembrar(y * ancho + ancho - 1);
  }
  while (tope > 0) {
    const p = pila[--tope]!;
    const x = p % ancho;
    if (x > 0) sembrar(p - 1);
    if (x < ancho - 1) sembrar(p + 1);
    if (p >= ancho) sembrar(p - ancho);
    if (p < N - ancho) sembrar(p + ancho);
  }
  const dentro = new Uint8Array(N);
  for (let p = 0; p < N; p += 1) if (etiquetas[p] !== id && !fuera[p]) dentro[p] = 1;

  const visto = new Uint8Array(N);
  const piezas: Hueco[] = [];
  for (let s = 0; s < N; s += 1) {
    if (!dentro[s] || visto[s]) continue;
    const h: Hueco = { area: 0, x0: ancho, y0: alto, x1: -1, y1: -1, pixeles: [] };
    tope = 0;
    pila[tope++] = s;
    visto[s] = 1;
    while (tope > 0) {
      const p = pila[--tope]!;
      const x = p % ancho;
      const y = (p - x) / ancho;
      h.area += 1;
      h.pixeles.push(p);
      if (x < h.x0) h.x0 = x;
      if (x > h.x1) h.x1 = x;
      if (y < h.y0) h.y0 = y;
      if (y > h.y1) h.y1 = y;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= ancho || yy >= alto) continue;
          const q = yy * ancho + xx;
          if (dentro[q] && !visto[q]) {
            visto[q] = 1;
            pila[tope++] = q;
          }
        }
      }
    }
    piezas.push(h);
  }
  return { dentro, piezas };
}

/* ── 7. ¿La superficie es un rectángulo? ────────────────────────────────── */

function cascaronConvexo(puntos: Punto[]): Punto[] {
  const p = [...puntos].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const giro = (o: Punto, a: Punto, b: Punto) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const abajo: Punto[] = [];
  for (const q of p) {
    while (abajo.length >= 2 && giro(abajo[abajo.length - 2]!, abajo[abajo.length - 1]!, q) <= 0)
      abajo.pop();
    abajo.push(q);
  }
  const arriba: Punto[] = [];
  for (let i = p.length - 1; i >= 0; i -= 1) {
    const q = p[i]!;
    while (
      arriba.length >= 2 &&
      giro(arriba[arriba.length - 2]!, arriba[arriba.length - 1]!, q) <= 0
    )
      arriba.pop();
    arriba.push(q);
  }
  abajo.pop();
  arriba.pop();
  return [...abajo, ...arriba];
}

const areaPoligono = (q: readonly Punto[]): number => {
  let s = 0;
  for (let i = 0; i < q.length; i += 1) {
    const a = q[i]!;
    const b = q[(i + 1) % q.length]!;
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
};

/** El cuadrilátero de área máxima inscrito en el cascarón: se arranca con los
 *  cuatro puntos extremos en diagonal y se mueve cada esquina mientras crezca. */
function cuadrilateroDe(cascaron: Punto[]): Esquinas | null {
  if (cascaron.length < 4) return null;
  const extremo = (f: (p: Punto) => number) =>
    cascaron.reduce((m, p, i) => (f(p) > f(cascaron[m]!) ? i : m), 0);
  const idx = [
    extremo((p) => -p.x - p.y),
    extremo((p) => p.x - p.y),
    extremo((p) => p.x + p.y),
    extremo((p) => -p.x + p.y),
  ];
  if (new Set(idx).size < 4) return null;
  const area = (ix: number[]) => areaPoligono(ix.map((i) => cascaron[i]!));
  let mejor = area(idx);
  for (let vuelta = 0; vuelta < 6; vuelta += 1) {
    let mejoro = false;
    for (let k = 0; k < 4; k += 1) {
      for (let c = 0; c < cascaron.length; c += 1) {
        if (idx.includes(c)) continue;
        const prueba = [...idx];
        prueba[k] = c;
        const a = area(prueba);
        if (a > mejor * 1.0005) {
          // Conservar el orden cíclico: la esquina nueva tiene que caer entre sus vecinas.
          const orden = [...prueba].sort((x, y) => x - y);
          const rot = orden.indexOf(prueba[0]!);
          const ciclico = [0, 1, 2, 3].every((j) => orden[(rot + j) % 4] === prueba[j]);
          const cicloInverso = [0, 1, 2, 3].every((j) => orden[(rot - j + 8) % 4] === prueba[j]);
          if (!ciclico && !cicloInverso) continue;
          mejor = a;
          idx[k] = c;
          mejoro = true;
        }
      }
    }
    if (!mejoro) break;
  }
  const q = idx.map((i) => cascaron[i]!);
  // Ordenar sup-izq, sup-der, inf-der, inf-izq.
  const porSuma = [...q].sort((a, b) => a.x + a.y - (b.x + b.y));
  const tl = porSuma[0]!;
  const br = porSuma[3]!;
  const resto = q.filter((p) => p !== tl && p !== br);
  if (resto.length !== 2) return null;
  const [p1, p2] = resto as [Punto, Punto];
  const tr = p1.x - p1.y > p2.x - p2.y ? p1 : p2;
  const bl = tr === p1 ? p2 : p1;
  return [tl, tr, br, bl];
}

/** LAS ESQUINAS SE SACAN DE LAS ORILLAS, NO DEL CASCARÓN. El cascarón convexo
 *  pasa por encima de una mano que tapa una esquina y la esquina queda donde
 *  termina la mano. Se ajusta una recta a cada orilla —sólo con los puntos del
 *  tramo central, que son orilla de verdad— y las esquinas son el cruce de dos
 *  rectas vecinas. Eso además da precisión de subpíxel. */
function refinarCuadrilatero(q: Esquinas, borde: readonly Punto[]): Esquinas {
  type Recta = { px: number; py: number; dx: number; dy: number };
  const rectas: Recta[] = [];
  for (let k = 0; k < 4; k += 1) {
    const a = q[k]!;
    const b = q[(k + 1) % 4]!;
    const largo = Math.hypot(b.x - a.x, b.y - a.y);
    let recta: Recta = { px: a.x, py: a.y, dx: (b.x - a.x) / largo, dy: (b.y - a.y) / largo };
    for (const banda of [3, 1.5]) {
      const puntos = borde.filter((p) => {
        const t = ((p.x - recta.px) * recta.dx + (p.y - recta.py) * recta.dy) / largo;
        const d = Math.abs(-(p.x - recta.px) * recta.dy + (p.y - recta.py) * recta.dx);
        return t > -0.4 && t < 1.4 && d < banda && Math.abs(t - 0.5) < 0.4;
      });
      if (puntos.length < 8) break;
      let mx = 0;
      let my = 0;
      for (const p of puntos) {
        mx += p.x;
        my += p.y;
      }
      mx /= puntos.length;
      my /= puntos.length;
      let sxx = 0;
      let sxy = 0;
      let syy = 0;
      for (const p of puntos) {
        sxx += (p.x - mx) ** 2;
        sxy += (p.x - mx) * (p.y - my);
        syy += (p.y - my) ** 2;
      }
      const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      let dx = Math.cos(ang);
      let dy = Math.sin(ang);
      if (dx * recta.dx + dy * recta.dy < 0) {
        dx = -dx;
        dy = -dy;
      }
      recta = { px: mx, py: my, dx, dy };
    }
    rectas.push(recta);
  }
  const cruce = (r1: Recta, r2: Recta): Punto | null => {
    const det = r1.dx * r2.dy - r1.dy * r2.dx;
    if (Math.abs(det) < 1e-6) return null;
    const t = ((r2.px - r1.px) * r2.dy - (r2.py - r1.py) * r2.dx) / det;
    return { x: r1.px + t * r1.dx, y: r1.py + t * r1.dy };
  };
  const ladoMin = Math.min(
    ...[0, 1, 2, 3].map((k) =>
      Math.hypot(q[(k + 1) % 4]!.x - q[k]!.x, q[(k + 1) % 4]!.y - q[k]!.y),
    ),
  );
  const nuevas: Punto[] = [];
  for (let k = 0; k < 4; k += 1) {
    const c = cruce(rectas[(k + 3) % 4]!, rectas[k]!);
    if (!c || Math.hypot(c.x - q[k]!.x, c.y - q[k]!.y) > 0.2 * ladoMin) return q;
    nuevas.push(c);
  }
  return nuevas as unknown as Esquinas;
}

const angulo = (a: Punto, b: Punto, c: Punto): number => {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const cos = (v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y));
  return (Math.acos(acotar(cos, -1, 1)) * 180) / Math.PI;
};

/* ── 8. La dirección dominante de los trazos ────────────────────────────── */

/** Histograma de orientación de gradiente, módulo 90°. Texto y barras dan un
 *  pico limpio; un escudo redondo no da ninguno, y entonces no se gira. */
function direccionDominante(
  L: Float32Array,
  ancho: number,
  caja: { x0: number; y0: number; x1: number; y1: number },
  incluir: (i: number) => boolean = () => true,
): { grados: number; fuerza: number } | null {
  const bins = new Float64Array(90);
  let total = 0;
  for (let y = Math.max(1, caja.y0); y <= Math.min(caja.y1, L.length / ancho - 2); y += 1) {
    for (let x = Math.max(1, caja.x0); x <= Math.min(caja.x1, ancho - 2); x += 1) {
      const i = y * ancho + x;
      if (!incluir(i)) continue;
      const gx =
        L[i - ancho + 1]! +
        2 * L[i + 1]! +
        L[i + ancho + 1]! -
        L[i - ancho - 1]! -
        2 * L[i - 1]! -
        L[i + ancho - 1]!;
      const gy =
        L[i + ancho - 1]! +
        2 * L[i + ancho]! +
        L[i + ancho + 1]! -
        L[i - ancho - 1]! -
        2 * L[i - ancho]! -
        L[i - ancho + 1]!;
      const m = Math.hypot(gx, gy);
      if (m < 40) continue;
      let a = (Math.atan2(gy, gx) * 180) / Math.PI;
      a = ((a % 90) + 90) % 90;
      bins[Math.floor(a) % 90]! += m;
      total += m;
    }
  }
  if (total === 0) return null;
  let mejor = 0;
  let mejorV = -1;
  for (let k = 0; k < 90; k += 1) {
    const v = bins[(k + 89) % 90]! + 2 * bins[k]! + bins[(k + 1) % 90]!;
    if (v > mejorV) {
      mejorV = v;
      mejor = k;
    }
  }
  const media = (4 * total) / 90;
  const a = bins[(mejor + 89) % 90]!;
  const c = bins[(mejor + 1) % 90]!;
  const b = bins[mejor]!;
  const sub = a + c - 2 * b === 0 ? 0 : (0.5 * (a - c)) / (a - 2 * b + c);
  let grados = mejor + 0.5 + sub;
  if (grados >= 45) grados -= 90;
  return { grados, fuerza: mejorV / media };
}

/** `direccionDominante` sobre la foto a resolución nativa, dentro de una caja.
 *  Si la caja es enorme se lee con zancada, para no pasar de ~1.5 M píxeles. */
function direccionEnFoto(foto: ImagenRgba, caja: Caja): { grados: number; fuerza: number } | null {
  const zancada = Math.max(1, Math.floor(Math.sqrt((caja.ancho * caja.alto) / 1.5e6)));
  const x0 = Math.max(0, Math.floor(caja.x));
  const y0 = Math.max(0, Math.floor(caja.y));
  const ancho = Math.floor((Math.min(foto.width, Math.ceil(caja.x + caja.ancho)) - x0) / zancada);
  const alto = Math.floor((Math.min(foto.height, Math.ceil(caja.y + caja.alto)) - y0) / zancada);
  if (ancho < 5 || alto < 5) return null;
  const L = new Float32Array(ancho * alto);
  for (let y = 0; y < alto; y += 1)
    for (let x = 0; x < ancho; x += 1) {
      const o = ((y0 + y * zancada) * foto.width + x0 + x * zancada) * 4;
      L[y * ancho + x] = luz(foto.data[o]!, foto.data[o + 1]!, foto.data[o + 2]!);
    }
  return direccionDominante(suavizar(L, ancho, alto), ancho, {
    x0: 0,
    y0: 0,
    x1: ancho - 1,
    y1: alto - 1,
  });
}

/* ── 9. Muestreo y filtros sobre la salida ──────────────────────────────── */

function muestrear(img: ImagenRgba, x: number, y: number, out: number[]): void {
  const { width: W, height: H, data } = img;
  const fx = acotar(x - 0.5, 0, W - 1);
  const fy = acotar(y - 0.5, 0, H - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(W - 1, x0 + 1);
  const y1 = Math.min(H - 1, y0 + 1);
  const ax = fx - x0;
  const ay = fy - y0;
  for (let c = 0; c < 3; c += 1) {
    const a = data[(y0 * W + x0) * 4 + c]!;
    const b = data[(y0 * W + x1) * 4 + c]!;
    const d = data[(y1 * W + x0) * 4 + c]!;
    const e = data[(y1 * W + x1) * 4 + c]!;
    out[c] = (a * (1 - ax) + b * ax) * (1 - ay) + (d * (1 - ax) + e * ax) * ay;
  }
}

/** Bilateral 5×5: promedia sólo con vecinos del mismo tono. Un borde de letra
 *  salta mucho más que el ruido y por eso no se promedia con el fondo. */
function bilateral(img: ImagenRgba, sigmaRango: number): ImagenRgba {
  const { width: W, height: H, data } = img;
  const out = new Uint8ClampedArray(data.length);
  const pesoEsp: number[] = [];
  for (let dy = -2; dy <= 2; dy += 1)
    for (let dx = -2; dx <= 2; dx += 1)
      pesoEsp.push(Math.exp(-(dx * dx + dy * dy) / (2 * 1.3 * 1.3)));
  const k = -1 / (2 * sigmaRango * sigmaRango);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = (y * W + x) * 4;
      const r0 = data[i]!;
      const g0 = data[i + 1]!;
      const b0 = data[i + 2]!;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sw = 0;
      let n = 0;
      for (let dy = -2; dy <= 2; dy += 1) {
        const yy = acotar(y + dy, 0, H - 1);
        for (let dx = -2; dx <= 2; dx += 1, n += 1) {
          const xx = acotar(x + dx, 0, W - 1);
          const j = (yy * W + xx) * 4;
          const dr = data[j]! - r0;
          const dg = data[j + 1]! - g0;
          const db = data[j + 2]! - b0;
          const w = pesoEsp[n]! * Math.exp(k * ((dr * dr + dg * dg + db * db) / 3));
          sr += w * data[j]!;
          sg += w * data[j + 1]!;
          sb += w * data[j + 2]!;
          sw += w;
        }
      }
      out[i] = sr / sw;
      out[i + 1] = sg / sw;
      out[i + 2] = sb / sw;
      out[i + 3] = 255;
    }
  }
  return { data: out, width: W, height: H };
}

/** Promedio de caja (radio `r`) sólo entre píxeles a menos de `T` del color del
 *  soporte `S`. Los que se alejan más —la tinta— no se promedian ni se usan
 *  para promediar a otros. Es lineal: no deja mesetas como el bilateral. */
function alisarSoporte(
  img: ImagenRgba,
  S: readonly [number, number, number],
  T: number,
  r: number,
): ImagenRgba {
  const { width: W, height: H, data } = img;
  const N = W * H;
  /* Quién es soporte se decide sobre una versión suavizada: con grano fuerte,
   * un píxel de soporte puede caer lejos de S por puro ruido y quedarse sin
   * alisar, que es justo la mota que había que quitar. */
  const canales = [0, 1, 2].map((c) => {
    const f = new Float32Array(N);
    for (let p = 0; p < N; p += 1) f[p] = data[p * 4 + c]!;
    return suavizar(suavizar(f, W, H), W, H);
  });
  const m = new Uint8Array(N);
  for (let p = 0; p < N; p += 1) {
    const d = Math.hypot(canales[0]![p]! - S[0], canales[1]![p]! - S[1], canales[2]![p]! - S[2]);
    if (d < T) m[p] = 1;
  }
  // Tablas acumuladas (integral) de color y conteo, sólo con los del soporte.
  const W1 = W + 1;
  const acum = [
    new Float64Array(W1 * (H + 1)),
    new Float64Array(W1 * (H + 1)),
    new Float64Array(W1 * (H + 1)),
  ];
  const cuenta = new Float64Array(W1 * (H + 1));
  for (let y = 0; y < H; y += 1) {
    let f0 = 0;
    let f1 = 0;
    let f2 = 0;
    let fc = 0;
    for (let x = 0; x < W; x += 1) {
      const p = y * W + x;
      if (m[p]) {
        f0 += data[p * 4]!;
        f1 += data[p * 4 + 1]!;
        f2 += data[p * 4 + 2]!;
        fc += 1;
      }
      const o = (y + 1) * W1 + x + 1;
      acum[0]![o] = acum[0]![o - W1]! + f0;
      acum[1]![o] = acum[1]![o - W1]! + f1;
      acum[2]![o] = acum[2]![o - W1]! + f2;
      cuenta[o] = cuenta[o - W1]! + fc;
    }
  }
  const out = new Uint8ClampedArray(data);
  const suma = (t: Float64Array, x0: number, y0: number, x1: number, y1: number) =>
    t[y1 * W1 + x1]! - t[y0 * W1 + x1]! - t[y1 * W1 + x0]! + t[y0 * W1 + x0]!;
  for (let y = 0; y < H; y += 1) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(H, y + r + 1);
    for (let x = 0; x < W; x += 1) {
      const p = y * W + x;
      if (!m[p]) continue;
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(W, x + r + 1);
      const n = suma(cuenta, x0, y0, x1, y1);
      if (n <= 0) continue;
      out[p * 4] = suma(acum[0]!, x0, y0, x1, y1) / n;
      out[p * 4 + 1] = suma(acum[1]!, x0, y0, x1, y1) / n;
      out[p * 4 + 2] = suma(acum[2]!, x0, y0, x1, y1) / n;
    }
  }
  return { data: out, width: W, height: H };
}

function luminanciaDe(img: ImagenRgba): Float32Array {
  const L = new Float32Array(img.width * img.height);
  for (let p = 0; p < L.length; p += 1)
    L[p] = luz(img.data[p * 4]!, img.data[p * 4 + 1]!, img.data[p * 4 + 2]!);
  return L;
}

/** EL ANCHO DEL BORDE, MEDIDO. Un escalón de contraste C desenfocado con σ
 *  tiene pendiente máxima C / (σ·√(2π)); se toma la pendiente típica de los
 *  bordes más fuertes y se despeja σ. Se mide sobre el recorte llevado al
 *  lienzo de trabajo (350 px), que es la resolución a la que se va a trazar. */
export function anchoDelBorde(img: ImagenRgba): number | null {
  const lado = Math.max(img.width, img.height);
  const escala = LADO_DEL_ERP / lado;
  const p = reducirOAmpliar(img, escala);
  const L = luminancia(p);
  const { ancho, alto } = p;
  const C = percentil(L, 0.97) - percentil(L, 0.03);
  if (C < 40) return null;
  const grads: number[] = [];
  for (let y = 1; y < alto - 1; y += 1) {
    for (let x = 1; x < ancho - 1; x += 1) {
      const i = y * ancho + x;
      const gx =
        L[i - ancho + 1]! +
        2 * L[i + 1]! +
        L[i + ancho + 1]! -
        L[i - ancho - 1]! -
        2 * L[i - 1]! -
        L[i + ancho - 1]!;
      const gy =
        L[i + ancho - 1]! +
        2 * L[i + ancho]! +
        L[i + ancho + 1]! -
        L[i - ancho - 1]! -
        2 * L[i - ancho]! -
        L[i - ancho + 1]!;
      grads.push(Math.hypot(gx, gy) / 8);
    }
  }
  if (grads.length < 50) return null;
  grads.sort((a, b) => b - a);
  const top = grads.slice(0, Math.max(10, Math.floor(grads.length * 0.01)));
  const g = top[Math.floor(top.length / 2)]!;
  if (!(g > 0)) return null;
  return C / (g * Math.sqrt(2 * Math.PI));
}

function reducirOAmpliar(img: ImagenRgba, escala: number): Plano {
  if (escala <= 1) return reducir(img, Math.max(img.width, img.height) * escala);
  const ancho = Math.max(1, Math.round(img.width * escala));
  const alto = Math.max(1, Math.round(img.height * escala));
  const r = new Float32Array(ancho * alto);
  const g = new Float32Array(ancho * alto);
  const b = new Float32Array(ancho * alto);
  const px = [0, 0, 0];
  for (let y = 0; y < alto; y += 1) {
    for (let x = 0; x < ancho; x += 1) {
      muestrear(img, (x + 0.5) / escala, (y + 0.5) / escala, px);
      const o = y * ancho + x;
      r[o] = px[0]!;
      g[o] = px[1]!;
      b[o] = px[2]!;
    }
  }
  return { r, g, b, ancho, alto };
}

/* ── 10. El análisis ────────────────────────────────────────────────────── */

type Candidato = {
  id: number;
  soporte: "rectangulo" | "superficie";
  esquinas: Esquinas | null;
  dentro: Uint8Array;
  piezas: Hueco[];
  grupo: Hueco[];
  otras: Hueco[];
  puntaje: number;
  caja: { x0: number; y0: number; x1: number; y1: number };
};

const DEL_PROBLEMA: Record<IdProblema, Omit<Problema, "id">> = {
  "logo-no-encontrado": {
    severidad: "alto",
    que: "No se encontró el logotipo en la foto: no hay una superficie pareja que lo rodee.",
    volverATomar:
      "Toma la foto de frente, con el logotipo al centro ocupando al menos un tercio de la foto y con aire alrededor, sin que toque la orilla.",
  },
  "logo-muy-chico": {
    severidad: "alto",
    que: "El logotipo sale demasiado chico en la foto: no hay píxeles suficientes para distinguir las letras.",
    volverATomar: "Acércate hasta que el logotipo llene casi toda la pantalla del celular.",
  },
  "logo-chico": {
    severidad: "aviso",
    que: "El logotipo sale chico en la foto; se amplió, pero ampliar no agrega detalle.",
    volverATomar: "Si puedes, acércate más: que el logotipo ocupe la mitad de la foto.",
  },
  borrosa: {
    severidad: "alto",
    que: "La foto está movida o desenfocada: las orillas de las letras ya se fundieron.",
    volverATomar:
      "Apoya el celular o los codos, toca la pantalla sobre el logotipo para enfocar y espera a que se vea nítido antes de disparar.",
  },
  "algo-borrosa": {
    severidad: "aviso",
    que: "La foto está un poco suave: el contorno se trazó, pero los detalles finos pueden no salir.",
    volverATomar: "Si el logotipo tiene letras chicas, vuelve a tomarla enfocando sobre él.",
  },
  "muy-oscura": {
    severidad: "alto",
    que: "La foto está tan oscura que no se distingue la tinta del fondo.",
    volverATomar: "Tómala con más luz: junto a una ventana o bajo una lámpara, sin flash directo.",
  },
  oscura: {
    severidad: "aviso",
    que: "La foto estaba oscura; se aclaró, pero los colores pueden no ser exactos.",
    volverATomar: null,
  },
  quemada: {
    severidad: "alto",
    que: "Hay partes quemadas por la luz: el blanco se comió parte del logotipo.",
    volverATomar: "Aléjate de la luz directa o apaga el flash.",
  },
  reflejo: {
    severidad: "alto",
    que: "Un reflejo de luz tapa parte del logotipo.",
    volverATomar:
      "Inclina un poco la tarjeta o el celular para que el brillo no caiga sobre el logotipo, y apaga el flash.",
  },
  "reflejo-leve": {
    severidad: "aviso",
    que: "Hay un reflejo cerca del logotipo; se trabajó, pero revisa que no falte una parte.",
    volverATomar: null,
  },
  "poco-contraste": {
    severidad: "aviso",
    que: "El logotipo casi no se distingue del fondo donde está.",
    volverATomar:
      "Si tienes el logotipo sobre otro fondo (una tarjeta blanca, una hoja), fotografía ése.",
  },
  "sombra-dura": {
    severidad: "aviso",
    que: "Hay una sombra marcada sobre el logotipo; se emparejó la luz, pero una sombra con orilla no se quita del todo.",
    volverATomar: "Muévete para que tu sombra o la del celular no caiga sobre el logotipo.",
  },
  "mucho-ruido": {
    severidad: "aviso",
    que: "La foto tiene mucho grano (poca luz o zoom digital); se limpió conservando las orillas.",
    volverATomar: "Con más luz y sin zoom digital sale más limpia.",
  },
  "otras-figuras": {
    severidad: "aviso",
    que: "Hay otras figuras sobre el mismo soporte que quedaron fuera del recorte. Si son parte del logotipo, recórtalo a mano.",
    volverATomar: null,
  },
  "sin-referencia": {
    severidad: "aviso",
    que: "El logotipo está sobre tela, sin un rectángulo que sirva de referencia: el giro se corrigió, pero si la foto se tomó en ángulo la perspectiva no se puede verificar y la proporción puede venir deformada.",
    volverATomar:
      "Toma la foto de frente, con el celular paralelo a la tela; si puedes, pon una tarjeta junto al logotipo.",
  },
  "ubicado-por-la-red": {
    severidad: "aviso",
    que: "El localizador clásico no encontró el logotipo; lo ubicó el detector de logotipos y el recorte salió de ahí. Revisa que sea el logotipo completo y no otra cosa de la foto.",
    volverATomar:
      "Si no es el logotipo, vuelve a tomar la foto de frente, con el logotipo al centro y aire alrededor.",
  },
  "oscura-con-grano": {
    severidad: "alto",
    que: "La foto está oscura y con grano: el recorte puede no ser el logotipo completo, y un recorte equivocado es peor que volver a tomarla.",
    volverATomar:
      "Tómala con más luz: junto a una ventana o bajo una lámpara, sin flash directo ni zoom digital.",
  },
  "ubicado-por-contraste": {
    severidad: "aviso",
    que: "Ni el localizador clásico ni el detector encontraron el logotipo; se ubicó por lo que se distingue del fondo que lo rodea. Revisa que sea el logotipo completo y no otra cosa de la foto.",
    volverATomar:
      "Si no es el logotipo, vuelve a tomar la foto de frente, con el logotipo al centro y aire alrededor.",
  },
  "proporcion-aproximada": {
    severidad: "aviso",
    que: "La perspectiva se corrigió, pero la proporción ancho/alto es aproximada: revisa que el logotipo no se vea estirado.",
    volverATomar: "Tomada de frente, la proporción sale exacta.",
  },
};

export const problema = (id: IdProblema): Problema => ({ id, ...DEL_PROBLEMA[id] });

function sinTocar(
  foto: ImagenRgba,
  diagnostico: Diagnostico,
  extra: Partial<PreAnalisis>,
): PreAnalisis {
  return {
    diagnostico,
    veredicto: "apta",
    confianza: 1,
    hecho: [],
    problemas: [],
    aplicado: false,
    imagen: foto,
    cajaEnSalida: null,
    resumen: "",
    ...extra,
  };
}

function diagnosticoVacio(foto: ImagenRgba): Diagnostico {
  return {
    anchoPx: foto.width,
    altoPx: foto.height,
    exposicion: { media: 0, p2: 0, p98: 0, quemados: 0, negros: 0 },
    contraste: 0,
    ruido: 0,
    sigmaDelBorde: null,
    dominante: null,
    iluminacion: 1,
    sombraDura: 0,
    reflejo: 0,
    fondoComplejo: 0,
    logo: { caja: null, ladoMayorPx: 0, parteDeLaFoto: 0 },
    soporte: { tipo: "ninguno", esquinas: null },
    giroGrados: null,
    fuenteDelGiro: "ninguna",
    perspectivaGrados: null,
  };
}

export type OpcionesDePreAnalisis = {
  /** Para los evals: cuenta los candidatos y las medidas intermedias. */
  depurar?: (mensaje: string) => void;
  inspeccionar?: (etiquetas: Int32Array, ancho: number, alto: number) => void;
  /** LA CAJA QUE PROPUSO EL DETECTOR (`detector-logotipo.ts`), en px de `foto`.
   *  No es un recorte: sólo cambia QUÉ grupo de lo encerrado se elige. Sin
   *  pista se prefiere lo del centro de la foto; con pista, lo que cae dentro
   *  de ella, y los pedazos del logotipo que la red vio juntos se toman juntos.
   *  El soporte, la perspectiva, la luz y el veredicto siguen saliendo de la
   *  foto, igual que sin red. */
  pista?: Caja;
  /** Centro óptico y focal de la cámara, en px de `foto`. Hace falta cuando
   *  `foto` es un pedazo de la foto original: el centro óptico se queda donde
   *  estaba. Por omisión, el centro de `foto` y la focal de un celular. */
  camara?: { centro: Punto; focal: number };
};

/** Qué tanto un grupo de lo encerrado es «lo que la red vio»: que caiga dentro
 *  de la pista (con 10 % de holgura) y que la llene. Un grupo fuera vale casi
 *  nada; una mota adentro, poco; el logotipo entero, 1. */
function coincidenciaConPista(
  c: { x0: number; y0: number; x1: number; y1: number },
  p: { x0: number; y0: number; x1: number; y1: number },
): number {
  const hx = 0.1 * (p.x1 - p.x0);
  const hy = 0.1 * (p.y1 - p.y0);
  const ix = Math.min(c.x1 + 1, p.x1 + hx) - Math.max(c.x0, p.x0 - hx);
  const iy = Math.min(c.y1 + 1, p.y1 + hy) - Math.max(c.y0, p.y0 - hy);
  const inter = ix > 0 && iy > 0 ? ix * iy : 0;
  const areaC = (c.x1 - c.x0 + 1) * (c.y1 - c.y0 + 1);
  const areaP = Math.max(1, (p.x1 - p.x0) * (p.y1 - p.y0));
  const dentro = inter / Math.max(1, areaC);
  const llena = Math.min(1, inter / areaP);
  return Math.max(0.02, dentro * Math.sqrt(llena));
}

/** EL PRE-ANÁLISIS. Recibe la foto tal como llegó y devuelve lo que sigue al
 *  pipeline, con su diagnóstico. Nunca lanza por una foto mala: la foto mala es
 *  un resultado, no un error. */
export function preAnalizar(foto: ImagenRgba, opciones: OpcionesDePreAnalisis = {}): PreAnalisis {
  const r = analizar(
    foto,
    opciones,
    0,
    opciones.camara ?? {
      centro: { x: foto.width / 2, y: foto.height / 2 },
      focal: FOCAL_DE_CELULAR * Math.max(foto.width, foto.height),
    },
  );
  if (!r.aplicado && r.veredicto !== "volver-a-tomar") return r;
  /* LO DIGITAL PLANO NO SE TOCA NI SE RECHAZA. Un arte exportado de
   * computadora con colores planos junta casi todos sus píxeles en unos
   * cuantos colores exactos (lo demás es la orilla suavizada); cualquier foto,
   * aun sintética con desenfoque o JPEG, los reparte entre miles. Sin esta puerta, un arte con mucho margen se «acercaba» y
   * ampliaba —y la medida del lienzo de 350 px salía inflada— y un blanco
   * DENTRO del arte se leía como reflejo y se rechazaba. De ese arte se
   * encarga `mascara.ts`. Una imagen diminuta sí se sigue rechazando. */
  const d = r.diagnostico;
  const digital =
    foto.width >= 32 &&
    foto.height >= 32 &&
    coberturaDeColoresPrincipales(foto, COLORES_DE_ARTE_PLANO) >= COBERTURA_DE_ARTE_PLANO &&
    (d.sigmaDelBorde === null || d.sigmaDelBorde < SIGMA_DE_ARCHIVO_DIGITAL);
  /* …o el mismo arte después de un JPEG: marco liso de un solo color. Ahí el
   * logotipo es TODO lo que no es el lienzo, por su orilla exterior (la caja
   * roja de Supreme, el contorno rojo de Snickers): recortarlo a la caja de la
   * red dejaba fuera su borde. Borroso sigue sin pasar. */
  const marco = marcoLiso(foto);
  const digitalConJpeg =
    !digital &&
    foto.width >= 32 &&
    foto.height >= 32 &&
    marco.parte >= MARCO_LISO &&
    marco.ruido < RUIDO_MAXIMO_DEL_MARCO &&
    (d.sigmaDelBorde === null || d.sigmaDelBorde < SIGMA_DE_JPEG_DIGITAL);
  opciones.depurar?.(
    `marco ${marco.parte.toFixed(3)} ruido ${marco.ruido.toFixed(2)} sigma ${d.sigmaDelBorde}`,
  );
  if (!digital && !digitalConJpeg) return r;
  return sinTocar(foto, d, {
    intacto: "digital",
    confianza: 1,
    resumen: "Arte digital de colores planos, no una foto: no se tocó.",
  });
}

/** La focal de la cámara principal de un celular, en múltiplos del lado mayor
 *  de la foto: 26 mm equivalentes sobre un sensor 4:3 dan ≈ 0.9–1.2. Sólo se
 *  usa cuando la foto no deja despejarla. */
export const FOCAL_DE_CELULAR = 1.05;

type Camara = { centro: Punto; focal: number };

function recortarVentana(
  foto: ImagenRgba,
  v: { x: number; y: number; ancho: number; alto: number },
): ImagenRgba {
  const data = new Uint8ClampedArray(v.ancho * v.alto * 4);
  for (let y = 0; y < v.alto; y += 1) {
    const o = ((y + v.y) * foto.width + v.x) * 4;
    data.set(foto.data.subarray(o, o + v.ancho * 4), y * v.ancho * 4);
  }
  return { data, width: v.ancho, height: v.alto };
}

function analizar(
  foto: ImagenRgba,
  opciones: OpcionesDePreAnalisis,
  nivel: 0 | 1,
  camara: Camara,
): PreAnalisis {
  const depurar = opciones.depurar ?? (() => {});
  const diag = diagnosticoVacio(foto);
  const W = foto.width;
  const H = foto.height;
  if (W < 8 || H < 8) {
    return sinTocar(foto, diag, {
      veredicto: "volver-a-tomar",
      confianza: 0,
      problemas: [problema("logo-no-encontrado")],
      resumen: "La imagen es demasiado chica para analizarla.",
    });
  }

  /* EL ARTE QUE YA TRAE ALFA NO ES UNA FOTO. Alguien ya lo recortó; tocarlo aquí
   * sólo podría empeorarlo. */
  if (traeAlfa(foto)) {
    return sinTocar(foto, diag, {
      intacto: "alfa",
      resumen: "El arte ya viene recortado con transparencia: no se tocó.",
    });
  }

  const A = reducir(foto, LADO_DE_ANALISIS);
  const { ancho: aw, alto: ah } = A;
  const N = aw * ah;
  const sA = A.escala;
  const L = luminancia(A);

  diag.exposicion = {
    media: L.reduce((s, v) => s + v, 0) / N,
    p2: percentil(L, 0.02),
    p98: percentil(L, 0.98),
    quemados: L.reduce((s, v) => s + (v >= 250 ? 1 : 0), 0) / N,
    negros: L.reduce((s, v) => s + (v <= 8 ? 1 : 0), 0) / N,
  };
  diag.contraste = diag.exposicion.p98 - diag.exposicion.p2;

  /* PARA BUSCAR, LA FOTO SE ACLARA; PARA ENTREGAR, NO TODAVÍA. Una foto de
   * noche tiene toda la escena comprimida en los primeros 80 niveles: la orilla
   * de la tarjeta contra el escritorio es un escalón de 40 que el grano
   * disimula. Con la misma ganancia en los tres canales la escena recupera su
   * contraste y la búsqueda deja de depender de la luz. La corrección de color
   * que sí se entrega se decide aparte, abajo. */
  const ganA = acotar(235 / Math.max(1, diag.exposicion.p98), 1, 5);
  const An: Plano =
    ganA === 1
      ? A
      : {
          r: A.r.map((v) => v * ganA),
          g: A.g.map((v) => v * ganA),
          b: A.b.map((v) => v * ganA),
          ancho: aw,
          alto: ah,
        };
  const B: Plano = {
    r: suavizar(suavizar(An.r, aw, ah), aw, ah),
    g: suavizar(suavizar(An.g, aw, ah), aw, ah),
    b: suavizar(suavizar(An.b, aw, ah), aw, ah),
    ancho: aw,
    alto: ah,
  };
  const ruidoAnalisis = estimarRuido(luminancia(B), aw, ah);
  const paso = acotar(3.5 * ruidoAnalisis, 7, 16);
  const { etiquetas, regiones } = segmentar(B, paso);
  opciones.inspeccionar?.(etiquetas, aw, ah);

  /* Fondo revuelto: qué parte de la foto cae en superficies diminutas. */
  let enMigajas = 0;
  for (let p = 0; p < N; p += 1) if (regiones[etiquetas[p]!]!.area < N * 0.001) enMigajas += 1;
  diag.fondoComplejo = enMigajas / N;

  /* ── Los candidatos: toda superficie grande que encierre algo ──────────── */
  const huecoMinimo = Math.max(3, Math.round(N * 0.00004));
  const orden = regiones
    .map((r, id) => ({ r, id }))
    .filter(({ r }) => r.area >= N * 0.002)
    .sort((a, b) => b.r.area - a.r.area)
    .slice(0, 24);

  const candidatos: Candidato[] = [];
  const cx = aw / 2;
  const cy = ah / 2;
  const semiDiagonal = Math.hypot(aw, ah) / 2;
  /* La pista de la red, en px de análisis. */
  const pistaA = opciones.pista
    ? {
        x0: opciones.pista.x * sA,
        y0: opciones.pista.y * sA,
        x1: (opciones.pista.x + opciones.pista.ancho) * sA,
        y1: (opciones.pista.y + opciones.pista.alto) * sA,
      }
    : null;

  for (const { r, id } of orden) {
    const tocaBorde = r.enElBorde > 0;
    const { dentro, piezas: todas } = huecosDe(etiquetas, id, aw, ah);
    /* Lo encerrado que cuenta tiene cuerpo: las astillas de un píxel de ancho a
     * lo largo de una orilla son la rampa del antialias entre dos superficies,
     * no un logotipo. No se borran de la imagen; sólo no guían la búsqueda. */
    const piezas = todas.filter(
      (h) => h.area >= huecoMinimo && h.area / Math.max(h.x1 - h.x0 + 1, h.y1 - h.y0 + 1) >= 2,
    );
    if (piezas.length === 0) continue;

    /* ¿Es un rectángulo? Sólo se pregunta si la superficie entera está en la
     * foto: una tarjeta cortada por la orilla no da cuatro esquinas honestas. */
    let esquinas: Esquinas | null = null;
    if (r.enElBorde <= 2) {
      const borde: Punto[] = [];
      let llena = 0;
      for (let p = 0; p < N; p += 1) {
        const esta = etiquetas[p] === id || dentro[p] === 1;
        if (!esta) continue;
        llena += 1;
        const x = p % aw;
        const y = (p - x) / aw;
        const orilla =
          x === 0 ||
          y === 0 ||
          x === aw - 1 ||
          y === ah - 1 ||
          !(etiquetas[p - 1] === id || dentro[p - 1] === 1) ||
          !(etiquetas[p + 1] === id || dentro[p + 1] === 1) ||
          !(etiquetas[p - aw] === id || dentro[p - aw] === 1) ||
          !(etiquetas[p + aw] === id || dentro[p + aw] === 1);
        if (orilla) borde.push({ x: x + 0.5, y: y + 0.5 });
      }
      const q = cuadrilateroDe(cascaronConvexo(borde));
      if (q) {
        const aq = areaPoligono(q);
        const angulos = [
          angulo(q[3], q[0], q[1]),
          angulo(q[0], q[1], q[2]),
          angulo(q[1], q[2], q[3]),
          angulo(q[2], q[3], q[0]),
        ];
        const lados = [0, 1, 2, 3].map((k) =>
          Math.hypot(q[(k + 1) % 4]!.x - q[k]!.x, q[(k + 1) % 4]!.y - q[k]!.y),
        );
        const ladoMin = Math.min(...lados);
        const cuadra = llena / aq;
        if (cuadra > 0.9 && cuadra < 1.1 && angulos.every((a) => a > 45 && a < 135) && ladoMin > 12)
          esquinas = refinarCuadrilatero(q, borde);
      }
    }
    if (!tocaBorde && !esquinas) continue; // ni rectángulo ni superficie de fondo: es parte de algo.

    /* Agrupar lo encerrado: las letras de una palabra están cerca unas de
     * otras; una mancha en la esquina de la tarjeta, no. */
    const diag0 = Math.hypot(r.x1 - r.x0, r.y1 - r.y0);
    const hueco = Math.max(3, 0.06 * diag0);
    const pesoDe = (h: Hueco) => h.area;
    const grupos: Hueco[][] = [];
    const lista = [...piezas].sort((a, b) => b.area - a.area).slice(0, 400);
    const padre = lista.map((_, i) => i);
    const raiz = (i: number): number => (padre[i] === i ? i : (padre[i] = raiz(padre[i]!)));
    for (let i = 0; i < lista.length; i += 1) {
      for (let j = i + 1; j < lista.length; j += 1) {
        const a = lista[i]!;
        const b = lista[j]!;
        const dx = Math.max(0, Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1));
        const dy = Math.max(0, Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1));
        if (Math.hypot(dx, dy) <= hueco) padre[raiz(i)] = raiz(j);
      }
    }
    const porRaiz = new Map<number, Hueco[]>();
    lista.forEach((h, i) => {
      const k = raiz(i);
      porRaiz.set(k, [...(porRaiz.get(k) ?? []), h]);
    });
    grupos.push(...porRaiz.values());
    /* CON PISTA, LO QUE LA RED VIO JUNTO VA JUNTO. Un ícono y un texto
     * separados más que un «hueco» son dos grupos para la proximidad, pero si
     * los dos caen dentro de la caja de la red son un solo logotipo. */
    if (pistaA) {
      const cajaDe = (g: Hueco[]) => ({
        x0: Math.min(...g.map((h) => h.x0)),
        y0: Math.min(...g.map((h) => h.y0)),
        x1: Math.max(...g.map((h) => h.x1)),
        y1: Math.max(...g.map((h) => h.y1)),
      });
      const adentro = grupos.filter((g) => {
        const c = cajaDe(g);
        const hx = 0.1 * (pistaA.x1 - pistaA.x0);
        const hy = 0.1 * (pistaA.y1 - pistaA.y0);
        return (
          c.x0 >= pistaA.x0 - hx &&
          c.y0 >= pistaA.y0 - hy &&
          c.x1 <= pistaA.x1 + hx &&
          c.y1 <= pistaA.y1 + hy
        );
      });
      if (adentro.length > 1) {
        const junto = adentro.flat();
        for (const g of adentro) grupos.splice(grupos.indexOf(g), 1);
        grupos.push(junto);
      }
    }

    let mejor: { grupo: Hueco[]; puntaje: number; caja: Candidato["caja"] } | null = null;
    for (const grupo of grupos) {
      const caja = {
        x0: Math.min(...grupo.map((h) => h.x0)),
        y0: Math.min(...grupo.map((h) => h.y0)),
        x1: Math.max(...grupo.map((h) => h.x1)),
        y1: Math.max(...grupo.map((h) => h.y1)),
      };
      const areaCaja = (caja.x1 - caja.x0 + 1) * (caja.y1 - caja.y0 + 1);
      const masa = grupo.reduce((s, h) => s + pesoDe(h), 0);
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (const h of grupo)
        for (const p of h.pixeles) {
          sr += An.r[p]!;
          sg += An.g[p]!;
          sb += An.b[p]!;
        }
      const contraste = Math.hypot(sr / masa - r.r, sg / masa - r.g, sb / masa - r.b);
      const d =
        Math.hypot((caja.x0 + caja.x1) / 2 - cx, (caja.y0 + caja.y1) / 2 - cy) / semiDiagonal;
      const centro = pistaA ? coincidenciaConPista(caja, pistaA) : Math.exp(-((d / 0.5) ** 2));
      const tamano = Math.min(1, areaCaja / (N * 0.0008)) * (areaCaja > N * 0.8 ? 0.2 : 1);
      const puntaje =
        centro * tamano * Math.min(1, contraste / 40) * Math.sqrt(Math.min(1, masa / (N * 0.002)));
      if (!mejor || puntaje > mejor.puntaje) mejor = { grupo, puntaje, caja };
    }
    if (!mejor) continue;
    depurar(
      `  región ${id}: grupo ${mejor.grupo.map((h) => `${h.area}@${h.x0},${h.y0}-${h.x1},${h.y1}`).join(" ")}`,
    );
    const masaMejor = mejor.grupo.reduce((s, h) => s + h.area, 0);
    const otras = grupos
      .filter((g) => g !== mejor.grupo)
      .flat()
      .filter((h) => h.area >= masaMejor * 0.1);
    candidatos.push({
      id,
      soporte: esquinas ? "rectangulo" : "superficie",
      esquinas,
      dentro,
      piezas,
      grupo: mejor.grupo,
      otras,
      puntaje: mejor.puntaje * (esquinas ? 1.15 : 1),
      caja: mejor.caja,
    });
  }

  /* EL SOPORTE MÁS ADENTRO GANA. La mesa encierra la tarjeta y la tarjeta
   * encierra el logotipo: si un rectángulo llena casi todo un hueco de otra
   * superficie, esa otra superficie queda descartada como soporte. */
  for (const c of candidatos)
    depurar(
      `candidato región ${c.id} (${regiones[c.id]!.area} px, borde ${regiones[c.id]!.enElBorde}) ${c.soporte} puntaje ${c.puntaje.toFixed(3)} caja ${JSON.stringify(c.caja)} piezas ${c.piezas.length}`,
    );
  /* UN CALADO NO ES UN SOPORTE (lógica v9). En arte digital plano, una placa
   * de color con figuras caladas (lo de adentro es del color de lo que rodea
   * la placa) es el LOGOTIPO, no una tarjeta que lo lleve. Como rectángulo,
   * cada nivel del emblema (placa → marco → núcleo) descartaba al de afuera
   * por «el soporte más adentro gana» y quedaba el hueco del centro (30 × 30
   * px en un logo de 1100 × 200: «demasiado chico»). Mismo principio que
   * `ORILLA_DE_LA_TELA`: lo claro de adentro con el color de afuera es hueco.
   * Sólo en arte plano: en foto, una tarjeta blanca con logo negro sobre una
   * mesa negra sí es soporte. */
  /* El color de afuera es el de la superficie grande que se encuentra al
   * salir del rectángulo en las cuatro direcciones: la orilla suavizada (la
   * barda) deja la caja de la región unos píxeles adentro de la real, así que
   * mirar justo afuera de su caja todavía cae en el mismo color. */
  const regionGrande = N * AREA_DE_LO_DE_AFUERA;
  const fueraDe = (id: number): Region | null => {
    const r = regiones[id]!;
    const mx = Math.round((r.x0 + r.x1) / 2);
    const my = Math.round((r.y0 + r.y1) / 2);
    const vistos = new Map<number, number>();
    const caminar = (x: number, y: number, dx: number, dy: number) => {
      for (; x >= 0 && y >= 0 && x < aw && y < ah; x += dx, y += dy) {
        const e = etiquetas[y * aw + x]!;
        if (e === id || e < 0 || regiones[e]!.area < regionGrande) continue;
        vistos.set(e, (vistos.get(e) ?? 0) + 1);
        return;
      }
    };
    caminar(r.x1 + 1, my, 1, 0);
    caminar(r.x0 - 1, my, -1, 0);
    caminar(mx, r.y1 + 1, 0, 1);
    caminar(mx, r.y0 - 1, 0, -1);
    const [e] = [...vistos.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
    return e === undefined ? null : regiones[e]!;
  };
  /* Calado: de lo encerrado que NO es del color del rectángulo (su tinta y la
   * orilla), la mayor parte es del color de afuera. */
  const esCalado = (c: Candidato): boolean => {
    if (!c.esquinas) return false;
    const propio = regiones[c.id]!;
    const afuera = fueraDe(c.id);
    if (!afuera) return false;
    const cerca = (p: number, q: { r: number; g: number; b: number }) =>
      Math.hypot(An.r[p]! - q.r, An.g[p]! - q.g, An.b[p]! - q.b) < DISTANCIA_DEL_CALADO;
    let ajenos = 0;
    let iguales = 0;
    for (const h of c.grupo)
      for (const p of h.pixeles) {
        if (cerca(p, propio)) continue;
        ajenos += 1;
        if (cerca(p, afuera)) iguales += 1;
      }
    depurar(`  ¿calado? región ${c.id}: ${iguales} de ${ajenos} del color de afuera`);
    return ajenos > 0 && iguales / ajenos >= PARTE_CALADA;
  };
  if (
    candidatos.some(esCalado) &&
    coberturaDeColoresPrincipales(foto, COLORES_DE_ARTE_PLANO) >= COBERTURA_DE_ARTE_PLANO
  ) {
    const sinCalados = candidatos.filter((c) => !esCalado(c));
    if (sinCalados.length > 0) {
      depurar(`calados descartados: ${candidatos.length - sinCalados.length}`);
      candidatos.splice(0, candidatos.length, ...sinCalados);
    }
  }
  const vigentes = candidatos.filter((externo) => {
    return !candidatos.some((interno) => {
      if (interno === externo || !interno.esquinas) return false;
      const r = regiones[interno.id]!;
      // ¿El rectángulo interno cae dentro de lo que encierra el externo?
      let adentro = 0;
      let llenaInterna = 0;
      for (let p = 0; p < N; p += 1) {
        if (etiquetas[p] !== interno.id && interno.dentro[p] !== 1) continue;
        llenaInterna += 1;
        if (externo.dentro[p] === 1) adentro += 1;
      }
      if (llenaInterna === 0 || adentro / llenaInterna < 0.95) return false;
      // ¿Y lo llena? (si no, el externo encierra más cosas: una placa con marco)
      const pieza = externo.piezas.find(
        (h) => h.x0 <= r.x0 && h.y0 <= r.y0 && h.x1 >= r.x1 && h.y1 >= r.y1,
      );
      return pieza !== undefined && llenaInterna / pieza.area >= 0.85;
    });
  });

  const elegido = vigentes.sort((a, b) => b.puntaje - a.puntaje)[0];
  if (!elegido || elegido.puntaje < 0.05) {
    return sinTocar(foto, diag, {
      veredicto: "volver-a-tomar",
      confianza: 0,
      problemas: [problema("logo-no-encontrado")],
      resumen: "No se encontró el logotipo en la foto; sigue la foto sin tocar.",
    });
  }

  const regionSoporte = regiones[elegido.id]!;
  const hecho: Hecho[] = [];
  const problemas: Problema[] = [];
  let confianza = Math.min(1, 0.55 + elegido.puntaje * 0.5);

  /* ── La tinta fina que la segmentación suavizada pudo tragarse ──────────
   * Un cuerno de venado de dos píxeles, después del suavizado, se parece lo
   * bastante a la tarjeta como para unirse a ella. Si la caja se sacara sólo
   * de lo encerrado, el recorte lo cortaría. Se busca, sin suavizar, todo lo
   * que se aleje del color del soporte cerca del grupo, y la caja lo abarca. */
  /* La luz del soporte, como superficie suave en ln(luz). Se ajusta antes de
   * refinar la caja: con una sombra encima, la mitad oscura de la tarjeta se
   * aleja del color medio lo mismo que una tinta, y sin esto la caja se
   * estiraba hasta la tarjeta entera. */
  const xs: number[] = [];
  const ys: number[] = [];
  const vs: number[] = [];
  for (let p = 0; p < N; p += 3) {
    if (etiquetas[p] !== elegido.id) continue;
    const x = p % aw;
    xs.push(x + 0.5);
    ys.push((p - x) / aw + 0.5);
    vs.push(Math.log(L[p]! + 8));
  }
  const campo = vs.length >= 12 ? ajustarSuperficie(xs, ys, vs, aw, ah) : null;
  let campoMin = Number.POSITIVE_INFINITY;
  let campoMax = Number.NEGATIVE_INFINITY;
  const residuos: number[] = [];
  if (campo) {
    for (let k = 0; k < vs.length; k += 1) {
      const f = campo(xs[k]!, ys[k]!);
      if (f < campoMin) campoMin = f;
      if (f > campoMax) campoMax = f;
      residuos.push(Math.abs(vs[k]! - f));
    }
    residuos.sort((a, b) => a - b);
    diag.iluminacion = Math.exp(campoMax - campoMin);
    diag.sombraDura = residuos[Math.floor(residuos.length * 0.95)] ?? 0;
  }
  let campoMedio = 0;
  for (const v of vs) campoMedio += v;
  campoMedio /= Math.max(1, vs.length);
  /** El color que tendría el soporte en ese punto, con su luz. */
  const luzLocal = (x: number, y: number): number =>
    campo ? Math.exp(campo(x + 0.5, y + 0.5) - campoMedio) : 1;

  const cajaA = { ...elegido.caja };
  const tintaFina: number[] = [];
  /* LA PALABRA JUNTO AL ÍCONO. En una foto real de celular las letras finas
   * no quedan encerradas por el soporte: la segmentación las parte en migajas
   * de uno o dos píxeles que se tocan con el reflejo o la orilla y así dejan de
   * ser «hueco». Sólo el ícono sólido llegaba al grupo (foto de caja con logo
   * de 8 % del cuadro: se recortaba el ícono y la palabra se perdía). Por eso
   * la tinta que sigue pegada a la caja se busca también en las migajas, y se
   * repite mientras la caja crezca: la palabra se junta letra por letra. Nunca
   * con fondo revuelto (ahí las migajas son la textura), sólo sobre una
   * superficie (una tarjeta ya encierra sus letras) y nunca más allá de
   * `CRECIMIENTO_MAXIMO_DE_LA_CAJA` veces el área del grupo. */
  /* Migaja suelta: su región es diminuta y no toca otra superficie grande
   * que no sea el soporte (la orla de una figura vecina también es migaja,
   * pero es de esa figura, no del logotipo). */
  const esMigaja = (p: number) => {
    if (regiones[etiquetas[p]!]!.area >= N * 0.001) return false;
    const x = p % aw;
    const y = (p - x) / aw;
    for (let dy = -2; dy <= 2; dy += 1)
      for (let dx = -2; dx <= 2; dx += 1) {
        const qx = x + dx;
        const qy = y + dy;
        if (qx < 0 || qy < 0 || qx >= aw || qy >= ah) continue;
        const e = etiquetas[qy * aw + qx]!;
        if (e !== elegido.id && regiones[e]!.area >= N * 0.001) return false;
      }
    return true;
  };
  /* Y rodeada por el soporte: de las cuatro direcciones, al menos tres llegan
   * al soporte a menos de `ALCANCE_DEL_SOPORTE` px, y dos de ellas son
   * opuestas (lo ya juntado en la caja cuenta como soporte: la palabra sigue
   * al ícono). La orilla de la tarjeta contra la mano también es migaja, pero
   * del otro lado no hay tarjeta. */
  const rodeadaPorElSoporte = (x: number, y: number) => {
    const llega: boolean[] = [];
    for (const [ux, uy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      let lados = 0;
      for (let k = 1; k <= ALCANCE_DEL_SOPORTE; k += 1) {
        const qx = x + ux * k;
        const qy = y + uy * k;
        if (qx < 0 || qy < 0 || qx >= aw || qy >= ah) break;
        const enLaCaja = qx >= cajaA.x0 && qx <= cajaA.x1 && qy >= cajaA.y0 && qy <= cajaA.y1;
        if (etiquetas[qy * aw + qx] === elegido.id || enLaCaja) {
          lados = 1;
          break;
        }
      }
      llega.push(lados === 1);
    }
    const [der, izq, abajo, arriba] = llega;
    return llega.filter(Boolean).length >= 3 && ((der && izq) || (abajo && arriba));
  };
  const conMigajas =
    nivel === 0 &&
    elegido.soporte === "superficie" &&
    diag.fondoComplejo < FONDO_PARA_JUNTAR_MIGAJAS;
  const areaGrupo = (cajaA.x1 - cajaA.x0 + 1) * (cajaA.y1 - cajaA.y0 + 1);
  const diagGrupo = Math.hypot(cajaA.x1 - cajaA.x0, cajaA.y1 - cajaA.y0);
  const grupo0 = { ...cajaA };
  const yaEsTinta = new Uint8Array(N);
  for (let pasada = 0; pasada < (conMigajas ? 16 : 1); pasada += 1) {
    const antes = cajaA.x0 - cajaA.y0 * 7919 + cajaA.x1 * 31 + cajaA.y1 * 131;
    const ext = Math.round(0.25 * Math.max(cajaA.x1 - cajaA.x0, cajaA.y1 - cajaA.y0)) + 2;
    const x0 = Math.max(0, cajaA.x0 - ext);
    const y0 = Math.max(0, cajaA.y0 - ext);
    const x1 = Math.min(aw - 1, cajaA.x1 + ext);
    const y1 = Math.min(ah - 1, cajaA.y1 + ext);
    const umbral = Math.max(38, 5 * ruidoAnalisis * 3);
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const p = y * aw + x;
        if (yaEsTinta[p]) continue;
        // la primera pasada, lo que se atribuyó al soporte; las demás, las migajas
        if (
          pasada === 0 ? etiquetas[p] !== elegido.id : !(esMigaja(p) && rodeadaPorElSoporte(x, y))
        )
          continue;
        const e = luzLocal(x, y);
        const d = Math.hypot(
          An.r[p]! - e * regionSoporte.r,
          An.g[p]! - e * regionSoporte.g,
          An.b[p]! - e * regionSoporte.b,
        );
        if (d < umbral) continue;
        /* En una migaja, tinta de verdad: el pliegue o la sombra de la caja
         * también se despegan del soporte, pero no tanto como una letra. */
        if (etiquetas[p] !== elegido.id && d < CONTRASTE_DE_LA_MIGAJA * umbral) continue;
        /* Y que sea un rasgo, no luz: una tinta —por delgada que sea— se
         * despega de su propio vecindario; una sombra no, cambia parejo. */
        const dLocal = Math.hypot(An.r[p]! - B.r[p]!, An.g[p]! - B.g[p]!, An.b[p]! - B.b[p]!);
        if (dLocal < Math.max(12, umbral / 3)) continue;
        // Que tenga vecinos iguales: un píxel suelto de ruido no estira la caja.
        let vecinos = 0;
        for (const q of [p - 1, p + 1, p - aw, p + aw]) {
          if (q < 0 || q >= N) continue;
          const dq = Math.hypot(
            An.r[q]! - e * regionSoporte.r,
            An.g[q]! - e * regionSoporte.g,
            An.b[q]! - e * regionSoporte.b,
          );
          if (dq >= umbral) vecinos += 1;
        }
        if (vecinos < 2) continue;
        // Y que esté pegado a la caja actual (a un "hueco" de distancia).
        const dx = Math.max(0, cajaA.x0 - x, x - cajaA.x1);
        const dy = Math.max(0, cajaA.y0 - y, y - cajaA.y1);
        /* Las migajas se juntan de letra en letra: el alcance es el del grupo
         * original, no el de la caja ya estirada. */
        const diagDelAlcance =
          pasada === 0 ? Math.hypot(cajaA.x1 - cajaA.x0, cajaA.y1 - cajaA.y0) : diagGrupo;
        if (Math.hypot(dx, dy) > 0.06 * diagDelAlcance + 3) continue;
        /* Y en la franja del grupo: la palabra va a un lado del ícono o debajo,
         * no en diagonal (así se colaba la orilla de otra figura). */
        if (pasada > 0) {
          const my = FRANJA_DEL_GRUPO * (grupo0.y1 - grupo0.y0 + 1);
          const mx = FRANJA_DEL_GRUPO * (grupo0.x1 - grupo0.x0 + 1);
          const enFila = y >= grupo0.y0 - my && y <= grupo0.y1 + my;
          const enColumna = x >= grupo0.x0 - mx && x <= grupo0.x1 + mx;
          if (!enFila && !enColumna) continue;
        }
        const nx0 = Math.min(cajaA.x0, x);
        const nx1 = Math.max(cajaA.x1, x);
        const ny0 = Math.min(cajaA.y0, y);
        const ny1 = Math.max(cajaA.y1, y);
        if ((nx1 - nx0 + 1) * (ny1 - ny0 + 1) > CRECIMIENTO_MAXIMO_DE_LA_CAJA * areaGrupo) continue;
        cajaA.x0 = nx0;
        cajaA.x1 = nx1;
        cajaA.y0 = ny0;
        cajaA.y1 = ny1;
        yaEsTinta[p] = 1;
        tintaFina.push(p);
      }
    }
    if (cajaA.x0 - cajaA.y0 * 7919 + cajaA.x1 * 31 + cajaA.y1 * 131 === antes && pasada > 0) break;
  }
  if (tintaFina.length)
    depurar(`tinta junto a la caja: ${tintaFina.length} px, caja ${JSON.stringify(cajaA)}`);

  const cajaFoto: Caja = {
    x: cajaA.x0 / sA,
    y: cajaA.y0 / sA,
    ancho: (cajaA.x1 - cajaA.x0 + 1) / sA,
    alto: (cajaA.y1 - cajaA.y0 + 1) / sA,
  };
  if (
    nivel === 0 &&
    elegido.soporte === "superficie" &&
    cajaFoto.ancho >= PARTE_DE_LA_FOTO_QUE_NO_ES_LOGO * W &&
    cajaFoto.alto >= PARTE_DE_LA_FOTO_QUE_NO_ES_LOGO * H
  ) {
    return sinTocar(foto, diag, {
      veredicto: "volver-a-tomar",
      confianza: 0,
      problemas: [problema("logo-no-encontrado")],
      resumen:
        "Lo único que se encontró llena la foto de orilla a orilla: es la escena, no un logotipo.",
    });
  }
  diag.logo = {
    caja: cajaFoto,
    ladoMayorPx: Math.max(cajaFoto.ancho, cajaFoto.alto),
    parteDeLaFoto: (cajaFoto.ancho * cajaFoto.alto) / (W * H),
  };
  diag.soporte = {
    tipo: elegido.soporte,
    esquinas: elegido.esquinas
      ? (elegido.esquinas.map((p) => ({ x: p.x / sA, y: p.y / sA })) as unknown as Esquinas)
      : null,
  };

  /* ── Logotipo chico en foto grande: se acerca y se vuelve a mirar ────────
   * A 512 px de análisis, un logotipo de 240 px en una foto de 1 400 son 90
   * píxeles: la caja sale con error de dos o tres píxeles de la foto por lado,
   * y las esquinas de la tarjeta igual. Se recorta la zona (la tarjeta entera
   * con aire, o tres logotipos alrededor si no hay tarjeta) y se analiza otra
   * vez, ahora con toda la resolución de análisis puesta ahí. Una sola vez. */
  const ladoEnAnalisis = Math.max(cajaA.x1 - cajaA.x0, cajaA.y1 - cajaA.y0);
  if (nivel === 0 && sA < 0.85 && ladoEnAnalisis < 170) {
    let v: { x0: number; y0: number; x1: number; y1: number };
    if (diag.soporte.esquinas) {
      const xs = diag.soporte.esquinas.map((p) => p.x);
      const ys = diag.soporte.esquinas.map((p) => p.y);
      const mx = 0.08 * (Math.max(...xs) - Math.min(...xs));
      const my = 0.08 * (Math.max(...ys) - Math.min(...ys));
      v = {
        x0: Math.min(...xs) - mx,
        y0: Math.min(...ys) - my,
        x1: Math.max(...xs) + mx,
        y1: Math.max(...ys) + my,
      };
    } else {
      const lado = diag.logo.ladoMayorPx * 1.6;
      const c = { x: cajaFoto.x + cajaFoto.ancho / 2, y: cajaFoto.y + cajaFoto.alto / 2 };
      v = { x0: c.x - lado, y0: c.y - lado, x1: c.x + lado, y1: c.y + lado };
    }
    const ventana = {
      x: Math.max(0, Math.floor(v.x0)),
      y: Math.max(0, Math.floor(v.y0)),
      ancho: 0,
      alto: 0,
    };
    ventana.ancho = Math.min(W, Math.ceil(v.x1)) - ventana.x;
    ventana.alto = Math.min(H, Math.ceil(v.y1)) - ventana.y;
    if (ventana.ancho >= 32 && ventana.alto >= 32 && ventana.ancho * ventana.alto < 0.7 * W * H) {
      /* La ventana es un pedazo de la MISMA foto: el centro óptico se queda
       * donde estaba, no en el centro de la ventana. */
      const opcionesCerca: OpcionesDePreAnalisis = opciones.pista
        ? {
            ...opciones,
            pista: {
              ...opciones.pista,
              x: opciones.pista.x - ventana.x,
              y: opciones.pista.y - ventana.y,
            },
          }
        : opciones;
      const cerca = analizar(recortarVentana(foto, ventana), opcionesCerca, 1, {
        centro: { x: camara.centro.x - ventana.x, y: camara.centro.y - ventana.y },
        focal: camara.focal,
      });
      const cajaCerca = cerca.diagnostico.logo.caja;
      if (cajaCerca) {
        const d2 = cerca.diagnostico;
        d2.anchoPx = W;
        d2.altoPx = H;
        d2.exposicion = diag.exposicion;
        d2.contraste = diag.contraste;
        d2.fondoComplejo = diag.fondoComplejo;
        d2.logo = {
          caja: { ...cajaCerca, x: cajaCerca.x + ventana.x, y: cajaCerca.y + ventana.y },
          ladoMayorPx: d2.logo.ladoMayorPx,
          parteDeLaFoto: (cajaCerca.ancho * cajaCerca.alto) / (W * H),
        };
        if (d2.soporte.esquinas)
          d2.soporte.esquinas = d2.soporte.esquinas.map((p) => ({
            x: p.x + ventana.x,
            y: p.y + ventana.y,
          })) as unknown as Esquinas;
        if (cerca.aplicado)
          cerca.hecho.unshift({
            id: "acercamiento",
            que: `El logotipo ocupaba poco de la foto: se volvió a analizar de cerca, en la zona de ${ventana.ancho} × ${ventana.alto} px donde está.`,
          });
        return cerca.aplicado ? cerca : { ...cerca, imagen: foto };
      }
    }
  }

  /* ── ¿Es el arte digital de siempre? Entonces no se toca. ──────────────
   * Soporte que llega a la orilla, parejo, sin ruido, sin luz dispareja: es
   * un PNG o JPG hecho en computadora. `mascara.ts` ya sabe tratarlo y
   * cualquier cosa que se le haga aquí sólo puede moverlo. */

  const ruidoFoto = estimarRuido(luminanciaDe(foto), W, H);
  const esDigital =
    nivel === 0 &&
    regionSoporte.enElBorde >= 0.9 * (2 * (aw + ah) - 4) &&
    ruidoFoto < 1.5 &&
    diag.iluminacion < 1.03 &&
    diag.sombraDura < 0.02 &&
    elegido.otras.length === 0 &&
    /* Un arte digital tiene orillas nítidas. Una foto MUY movida también sale
     * sin grano y con luz pareja —el desenfoque se come el ruido— y pasaba
     * por «arte digital limpio» sin veredicto (medido: σ 18 px sobre tela
     * blanca, «apta» con confianza 1). */
    (() => {
      const s = anchoDelBorde(foto);
      return s !== null && s < SIGMA_BORDE_SUAVE;
    })();
  if (esDigital) {
    diag.ruido = ruidoFoto;
    return sinTocar(foto, diag, {
      confianza: 1,
      resumen: "Arte digital limpio: fondo parejo, sin ruido ni luz dispareja. No se tocó.",
    });
  }

  /* ── La geometría: de la salida a la foto, en una sola matriz ─────────── */
  const aFoto = (p: Punto): Punto => ({ x: p.x / sA, y: p.y / sA });
  let cajaSalida: { x0: number; y0: number; x1: number; y1: number };
  let limite: { x0: number; y0: number; x1: number; y1: number };
  let deshacer: Matriz3; // foto → marco enderezado

  const pixelesLogo: Punto[] = [];
  for (const h of elegido.grupo) {
    for (const p of h.pixeles) {
      const x = p % aw;
      pixelesLogo.push(aFoto({ x: x + 0.5, y: (p - x) / aw + 0.5 }));
    }
  }
  // La tinta fina también cuenta: es lo que la caja no puede cortar.
  for (const p of tintaFina) {
    const x = p % aw;
    pixelesLogo.push(aFoto({ x: x + 0.5, y: (p - x) / aw + 0.5 }));
  }

  const cajaEn = (T: Matriz3) => {
    let x0 = Number.POSITIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;
    for (const p of pixelesLogo) {
      const q = aplicarH(T, p.x, p.y);
      if (q.x < x0) x0 = q.x;
      if (q.y < y0) y0 = q.y;
      if (q.x > x1) x1 = q.x;
      if (q.y > y1) y1 = q.y;
    }
    const m = 0.5 / sA;
    return { x0: x0 - m, y0: y0 - m, x1: x1 + m, y1: y1 + m };
  };

  const IDENTIDAD: Matriz3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  let enderezado = false;

  if (elegido.esquinas) {
    const q = elegido.esquinas.map(aFoto) as unknown as Esquinas;
    const [tl, tr, br, bl] = q;
    const angulos = [
      angulo(bl, tl, tr),
      angulo(tl, tr, br),
      angulo(tr, br, bl),
      angulo(br, bl, tl),
    ];
    const perspectiva = Math.max(...angulos.map((a) => Math.abs(a - 90)));
    const giro =
      (Math.atan2(tr.y - tl.y + (br.y - bl.y), tr.x - tl.x + (br.x - bl.x)) * 180) / Math.PI;
    diag.perspectivaGrados = perspectiva;
    diag.giroGrados = giro;
    diag.fuenteDelGiro = "soporte";

    const arriba = Math.hypot(tr.x - tl.x, tr.y - tl.y);
    const abajo = Math.hypot(br.x - bl.x, br.y - bl.y);
    const izq = Math.hypot(bl.x - tl.x, bl.y - tl.y);
    const der = Math.hypot(br.x - tr.x, br.y - tr.y);
    const ancho = Math.max(arriba, abajo);

    if (perspectiva < 0.6 && Math.abs(giro) < 0.5) {
      // Ya está de frente: recortar sin remuestrear, que remuestrear también suaviza.
      deshacer = IDENTIDAD;
    } else {
      let proporcion = (arriba + abajo) / (izq + der);
      /* La focal se despeja de la foto cuando la perspectiva alcanza para
       * hacerlo; si sale fuera de lo que da un celular (0.5–2 veces la focal de
       * su cámara principal), se usa la de siempre. Con perspectiva leve la
       * focal casi no pesa en la proporción; con perspectiva fuerte y focal
       * adivinada, se avisa. */
      const zhang = proporcionReal(q, camara.centro);
      const focalPlausible =
        zhang !== null && zhang.focal > 0.5 * camara.focal && zhang.focal < 2 * camara.focal;
      const conFocal = proporcionReal(
        q,
        camara.centro,
        focalPlausible ? zhang.focal : camara.focal,
      );
      if (conFocal) proporcion = conFocal.proporcion;
      if (!focalPlausible && perspectiva >= 8) {
        problemas.push(problema("proporcion-aproximada"));
        confianza *= 0.85;
      }
      const alto = ancho / proporcion;
      const Hq = homografia(
        [
          { x: 0, y: 0 },
          { x: ancho, y: 0 },
          { x: ancho, y: alto },
          { x: 0, y: alto },
        ],
        [tl, tr, br, bl],
      );
      const inv = Hq ? invertir(Hq) : null;
      if (Hq && inv) {
        deshacer = inv;
        enderezado = true;
        hecho.push({
          id: "perspectiva",
          que:
            perspectiva >= 3
              ? `Se enderezó la perspectiva del soporte (${perspectiva.toFixed(0)}° de deformación, ${giro.toFixed(1)}° de giro), con la proporción real despejada de la cámara.`
              : `Se enderezó el giro del soporte (${giro.toFixed(1)}°).`,
        });
      } else {
        deshacer = IDENTIDAD;
      }
    }
    // El recorte no sale del soporte: fuera de la tarjeta ya es mesa.
    const esquinasEnMarco = q.map((p) => aplicarH(deshacer, p.x, p.y));
    /* Hacia adentro de la orilla un poco más que el error de la esquina (medio
     * píxel de análisis) para que no se asome la mesa. */
    const adentro = 2 + 1.5 / sA + 0.01 * Math.min(ancho, (izq + der) / 2);
    limite = {
      x0: Math.max(...[esquinasEnMarco[0]!.x, esquinasEnMarco[3]!.x]) + adentro,
      y0: Math.max(...[esquinasEnMarco[0]!.y, esquinasEnMarco[1]!.y]) + adentro,
      x1: Math.min(...[esquinasEnMarco[1]!.x, esquinasEnMarco[2]!.x]) - adentro,
      y1: Math.min(...[esquinasEnMarco[2]!.y, esquinasEnMarco[3]!.y]) - adentro,
    };
  } else {
    deshacer = IDENTIDAD;
    /* PRIMERO LAS ORILLAS DEL SOPORTE. Una hoja que se sale de la foto no da
     * cuatro esquinas, pero sus orillas rectas siguen diciendo cuánto está
     * girada: se lee la dirección de la orilla exterior del soporte, no la del
     * logotipo. Sólo si el soporte no tiene orilla (una playera que llena la
     * foto) se recurre a los trazos del logotipo. */
    const Ln = luminancia(B);
    const idS = elegido.id;
    const perimetro = 2 * (aw + ah) - 4;
    const conOrilla = regionSoporte.enElBorde < 0.9 * perimetro;
    const orillaDelSoporte = (i: number) => {
      if (etiquetas[i] !== idS) return false;
      const x = i % aw;
      if (x < 2 || x > aw - 3 || i < 2 * aw || i >= N - 2 * aw) return false;
      for (const q of [i - 1, i + 1, i - aw, i + aw])
        if (etiquetas[q] !== idS && elegido.dentro[q] !== 1) return true;
      return false;
    };
    const dirSoporte = conOrilla
      ? direccionDominante(Ln, aw, { x0: 0, y0: 0, x1: aw - 1, y1: ah - 1 }, orillaDelSoporte)
      : null;
    /* Los trazos se leen a resolución NATIVA: a 512 px un logotipo de 300 px
     * de ancho da un pico de orientación con error de un grado, y un grado en
     * un logotipo ancho ya mueve las letras de la orilla medio trazo. */
    const dirTrazos = direccionEnFoto(foto, cajaFoto);
    /* UNA SUPERFICIE NO ES UNA TARJETA. Sin cuatro esquinas, la orilla del
     * soporte es lo que la rodea (los dedos, el pliegue de una caja, la figura
     * vecina) y puede dar un pico fuerte que no es el giro. Si los trazos del
     * logotipo dicen otra cosa con la misma fuerza, mandan los trazos. Medido:
     * caja de cartón en la mano, orilla a 36°, «Kingston» a 2°; se acostaba. */
    const soporteContradicho =
      elegido.soporte === "superficie" &&
      dirSoporte !== null &&
      dirTrazos !== null &&
      dirTrazos.fuerza >= 3 &&
      Math.abs(dirSoporte.grados - dirTrazos.grados) > DESACUERDO_DE_GIRO;
    const porSoporte = dirSoporte !== null && dirSoporte.fuerza >= 3 && !soporteContradicho;
    const dir = porSoporte ? dirSoporte : dirTrazos;
    if (dir) {
      diag.giroGrados = dir.grados;
      diag.fuenteDelGiro = porSoporte ? "soporte" : "trazos";
    }
    /* Sin soporte que lo pruebe, sólo se gira si los trazos lo gritan: pico
     * de orientación tres veces arriba del promedio. Un logotipo inclinado a
     * propósito suele no tener ese pico, y si lo tiene, queda dicho en la
     * bitácora para que se deshaga. */
    /* Más de 30° no se endereza solo: a 45° la dirección módulo 90 es ambigua y
     * un error ahí acuesta el logotipo. */
    if (
      dir &&
      Math.abs(dir.grados) >= (porSoporte ? 1 : 2) &&
      /* Por las orillas del soporte, hasta 45°: la foto de mostrador se toma
       * más o menos derecha, así que de las dos lecturas módulo 90 la menor es
       * la verdadera. Medido: una tarjeta girada 29° y vista de ladito da 40°
       * en sus orillas, y con el tope de 30° salía sin enderezar. */
      Math.abs(dir.grados) <= (porSoporte ? 45 : 30) &&
      dir.fuerza >= 3
    ) {
      const c = {
        x: cajaFoto.x + cajaFoto.ancho / 2,
        y: cajaFoto.y + cajaFoto.alto / 2,
      };
      const t = (-dir.grados * Math.PI) / 180;
      const cos = Math.cos(t);
      const sin = Math.sin(t);
      deshacer = [
        cos,
        -sin,
        c.x - cos * c.x + sin * c.y,
        sin,
        cos,
        c.y - sin * c.x - cos * c.y,
        0,
        0,
        1,
      ];
      enderezado = true;
      if (porSoporte) {
        hecho.push({
          id: "giro",
          que: `Se enderezó ${dir.grados.toFixed(1)}° siguiendo las orillas rectas del soporte.`,
        });
      } else {
        hecho.push({
          id: "giro",
          que: `Se enderezó ${dir.grados.toFixed(1)}° siguiendo la dirección de los trazos del propio logotipo (no hay soporte rectangular que lo confirme). Si el logotipo es inclinado a propósito, gíralo de regreso.`,
        });
        confianza *= 0.9;
      }
    }
    limite = { x0: 0, y0: 0, x1: W, y1: H };
    if (enderezado) {
      const marco = [
        aplicarH(deshacer, 0, 0),
        aplicarH(deshacer, W, 0),
        aplicarH(deshacer, W, H),
        aplicarH(deshacer, 0, H),
      ];
      limite = {
        x0: Math.min(...marco.map((p) => p.x)),
        y0: Math.min(...marco.map((p) => p.y)),
        x1: Math.max(...marco.map((p) => p.x)),
        y1: Math.max(...marco.map((p) => p.y)),
      };
    }
  }

  const cajaMarco = cajaEn(deshacer);
  const lado = Math.max(cajaMarco.x1 - cajaMarco.x0, cajaMarco.y1 - cajaMarco.y0);
  const margen = Math.max(4, MARGEN_DEL_RECORTE * lado);
  cajaSalida = {
    x0: Math.max(limite.x0, cajaMarco.x0 - margen),
    y0: Math.max(limite.y0, cajaMarco.y0 - margen),
    x1: Math.min(limite.x1, cajaMarco.x1 + margen),
    y1: Math.min(limite.y1, cajaMarco.y1 + margen),
  };
  if (cajaSalida.x1 - cajaSalida.x0 < 4 || cajaSalida.y1 - cajaSalida.y0 < 4) {
    cajaSalida = { x0: cajaMarco.x0, y0: cajaMarco.y0, x1: cajaMarco.x1, y1: cajaMarco.y1 };
  }

  const ladoNativo = Math.max(cajaSalida.x1 - cajaSalida.x0, cajaSalida.y1 - cajaSalida.y0);
  let k = 1;
  if (ladoNativo < LADO_MINIMO_DE_SALIDA) k = Math.min(4, LADO_MINIMO_DE_SALIDA / ladoNativo);
  if (ladoNativo > LADO_MAXIMO_DE_SALIDA) k = LADO_MAXIMO_DE_SALIDA / ladoNativo;
  const anchoOut = Math.max(1, Math.round((cajaSalida.x1 - cajaSalida.x0) * k));
  const altoOut = Math.max(1, Math.round((cajaSalida.y1 - cajaSalida.y0) * k));
  const aMarco: Matriz3 = [1 / k, 0, cajaSalida.x0, 0, 1 / k, cajaSalida.y0, 0, 0, 1];
  const rehacer = invertir(deshacer) ?? IDENTIDAD;
  const M: Matriz3 = multiplicar(rehacer, aMarco); // salida → foto

  if (k > 1.05)
    hecho.push({
      id: "ampliado",
      que: `El recorte medía ${Math.round(ladoNativo)} px de lado y se amplió a ${Math.round(ladoNativo * k)} para el lienzo de trabajo. Ampliar no agrega detalle.`,
    });

  /* ── La luz: una superficie suave, sólo sobre el soporte ──────────────── */
  const corregirLuz = campo !== null && diag.iluminacion >= ILUMINACION_PAREJA;
  const meta = campoMax;

  /* El color del soporte ya con la luz pareja, y si es neutro, su dominante. */
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let sn = 0;
  for (let p = 0; p < N; p += 2) {
    if (etiquetas[p] !== elegido.id) continue;
    const x = p % aw;
    const y = (p - x) / aw;
    const g = corregirLuz && campo ? Math.exp(meta - campo(x + 0.5, y + 0.5)) : 1;
    sr += A.r[p]! * g;
    sg += A.g[p]! * g;
    sb += A.b[p]! * g;
    sn += 1;
  }
  sr /= Math.max(1, sn);
  sg /= Math.max(1, sn);
  sb /= Math.max(1, sn);
  const Ls = luz(sr, sg, sb);
  /* ¿EL SOPORTE ES BLANCO BAJO UNA LUZ DE COLOR, O ES DE COLOR? Con una sola
   * foto no se puede saber del todo. Dos pistas: si el soporte ya es casi gris,
   * es neutro; y si TODA la escena trae la misma dominante que el soporte
   * (y el soporte no es toda la escena), la dominante es de la luz. Una playera
   * verde que llena la foto no pasa ninguna de las dos: no se vuelve gris. */
  const razonSoporte = Math.max(sr, sg, sb) / Math.max(1, Math.min(sr, sg, sb));
  let er = 0;
  let eg = 0;
  let eb = 0;
  for (let p = 0; p < N; p += 1) {
    er += A.r[p]!;
    eg += A.g[p]!;
    eb += A.b[p]!;
  }
  const Le = Math.max(1, luz(er, eg, eb));
  const Lsn = Math.max(1, Ls);
  const mismaDominante =
    Math.max(
      Math.abs(sr / Lsn - er / Le),
      Math.abs(sg / Lsn - eg / Le),
      Math.abs(sb / Lsn - eb / Le),
    ) < 0.12;
  const neutro =
    Ls > 25 &&
    (razonSoporte < 1.25 || (mismaDominante && razonSoporte < 1.9 && regionSoporte.area < 0.6 * N));

  /* ¿El soporte es lo más claro de alrededor del logotipo? Sólo entonces se
   * puede subir a blanco sin quemar una tinta clara encima de él. */
  const lumsCaja: number[] = [];
  for (let y = cajaA.y0; y <= cajaA.y1; y += 1)
    for (let x = cajaA.x0; x <= cajaA.x1; x += 1) lumsCaja.push(L[y * aw + x]!);
  const lumsSoporte = Ls;
  const p90Caja = lumsCaja.length ? percentil(lumsCaja, 0.9) : 255;
  const soporteEsLoMasClaro = lumsSoporte * (corregirLuz ? 1 : 1) >= p90Caja - 12;

  let ganancia = [1, 1, 1];
  if (neutro) {
    const wb = [Ls / Math.max(1, sr), Ls / Math.max(1, sg), Ls / Math.max(1, sb)];
    const hayDominante = Math.max(...wb) / Math.min(...wb) > 1.06;
    diag.dominante = { r: wb[0]!, g: wb[1]!, b: wb[2]! };
    let nivel = soporteEsLoMasClaro && Ls < 222 ? 235 / Ls : 1;
    const p99Caja = lumsCaja.length ? percentil(lumsCaja, 0.99) : 0;
    if (
      TINTA_CLARA_SOBRE_EL_SOPORTE.activo &&
      nivel >= TINTA_CLARA_SOBRE_EL_SOPORTE.nivelMinimo &&
      p99Caja > Ls + TINTA_CLARA_SOBRE_EL_SOPORTE.margen
    )
      nivel = Math.max(1, Math.min(nivel, TINTA_CLARA_SOBRE_EL_SOPORTE.tope / p99Caja));
    ganancia = wb.map((w) => acotar((hayDominante ? w : 1) * nivel, 0.25, 6));
    if (hayDominante)
      hecho.push({
        id: "balance",
        que: "Se quitó la dominante de color de la luz, tomando el soporte como blanco o gris.",
      });
    if (nivel > 1.05)
      hecho.push({
        id: "niveles",
        que: `Se aclaró la foto (×${nivel.toFixed(2)}, igual en los tres canales) hasta dejar el soporte en blanco.`,
      });
  }
  /* LO OSCURO SE ACLARA PAREJO, aunque el soporte sea de color. Una playera
   * verde de noche no se vuelve gris (eso sería inventar su color), pero sí
   * se lleva su zona más clara a un nivel útil con UNA ganancia para los tres
   * canales: sin esto el recorte llegaba a `mascara.ts` con toda la tinta
   * comprimida en 40 niveles. SÓLO EN LO MUY OSCURO (p98 de la caja < 70):
   * medido en el banco, aclarar fotos de p98 80–130 hacía que `mascara.ts`
   * se comiera la tinta gris sobre tela (IoU de silueta 0.35–0.65 → 0.01–0.03);
   * en las de p98 ~40 la recupera (0.01 → 0.35). */
  {
    const p98Caja = lumsCaja.length ? percentil(lumsCaja, 0.98) : 255;
    const actual = p98Caja * Math.max(...ganancia);
    if (actual < P98_PARA_ACLARAR) {
      const g = acotar(200 / Math.max(1, actual), 1, 4);
      if (g > 1.05) {
        ganancia = ganancia.map((v) => acotar(v * g, 0.25, 6));
        hecho.push({
          id: "exposicion",
          que: `La foto estaba oscura: se aclaró ×${g.toFixed(2)}, igual en los tres canales.`,
        });
      }
    }
  }
  if (corregirLuz)
    hecho.push({
      id: "iluminacion",
      que: `Se emparejó la luz del soporte (la zona más oscura tenía ${Math.round((1 - 1 / diag.iluminacion) * 100)} % menos luz), con la misma ganancia para los tres colores.`,
    });

  /* ── Remuestrear la salida ──────────────────────────────────────────── */
  const out = new Uint8ClampedArray(anchoOut * altoOut * 4);
  const esSoporte = new Uint8Array(anchoOut * altoOut);
  const px = [0, 0, 0];
  for (let v = 0; v < altoOut; v += 1) {
    for (let u = 0; u < anchoOut; u += 1) {
      const s = aplicarH(M, u + 0.5, v + 0.5);
      muestrear(foto, s.x, s.y, px);
      let g = 1;
      if (corregirLuz && campo) g = Math.exp(meta - campo(s.x * sA, s.y * sA));
      const o = (v * anchoOut + u) * 4;
      out[o] = px[0]! * g * ganancia[0]!;
      out[o + 1] = px[1]! * g * ganancia[1]!;
      out[o + 2] = px[2]! * g * ganancia[2]!;
      out[o + 3] = 255;
      const ax = Math.floor(s.x * sA);
      const ay = Math.floor(s.y * sA);
      if (ax > 0 && ay > 0 && ax < aw - 1 && ay < ah - 1) {
        const q = ay * aw + ax;
        if (
          etiquetas[q] === elegido.id &&
          etiquetas[q - 1] === elegido.id &&
          etiquetas[q + 1] === elegido.id &&
          etiquetas[q - aw] === elegido.id &&
          etiquetas[q + aw] === elegido.id
        )
          esSoporte[v * anchoOut + u] = 1;
      }
    }
  }
  let salida: ImagenRgba = { data: out, width: anchoOut, height: altoOut };

  /* La textura del soporte —la trama de una tela, el grano de un papel—: la
   * diferencia media entre vecinos que son soporte los dos. Para `mascara.ts`
   * una trama es un campo minado: cada hilo es un escalón y la inundación se
   * detiene en todos. Se mide aquí y se alisa abajo con el mismo filtro que el
   * ruido, que no promedia a través de las orillas de la tinta. */
  let textura = 0;
  const escalones = (img: ImagenRgba): number => {
    let n = 0;
    let altos = 0;
    const d = img.data;
    for (let v = 0; v < altoOut - 1; v += 1)
      for (let u = 0; u < anchoOut - 1; u += 1) {
        const i = v * anchoOut + u;
        if (!esSoporte[i]) continue;
        for (const j of [i + 1, i + anchoOut]) {
          if (!esSoporte[j]) continue;
          n += 1;
          const dist = Math.hypot(
            d[i * 4]! - d[j * 4]!,
            d[i * 4 + 1]! - d[j * 4 + 1]!,
            d[i * 4 + 2]! - d[j * 4 + 2]!,
          );
          if (dist > 10) altos += 1;
        }
      }
    return n > 50 ? altos / n : 0;
  };
  {
    const Lo = luminanciaDe(salida);
    let suma = 0;
    let n = 0;
    for (let v = 0; v < altoOut; v += 1)
      for (let u = 0; u < anchoOut - 1; u += 1) {
        const i = v * anchoOut + u;
        if (!esSoporte[i] || !esSoporte[i + 1]) continue;
        suma += Math.abs(Lo[i + 1]! - Lo[i]!);
        n += 1;
      }
    textura = n > 50 ? suma / n / 1.128 / Math.max(1, k) : 0;
  }

  /* ── El ruido: medido en el recorte, quitado sin tocar orillas ────────── */
  const ruido = estimarRuido(luminanciaDe(salida), anchoOut, altoOut) / Math.max(1, k);
  diag.ruido = ruido;
  const grano = Math.max(ruido, textura);
  /* Lo que decide si hay que alisar no es el número de la textura sino si la
   * inundación de `mascara.ts` podrá cruzar el soporte: ella se detiene en
   * cualquier escalón de más de 12 entre vecinos. Se cuentan esos escalones. */
  const escalonesAntes = escalones(salida);
  depurar(
    `ruido ${ruido.toFixed(2)} textura ${textura.toFixed(2)} k ${k.toFixed(2)} soporte ${esSoporte.reduce((x, v) => x + v, 0)} px`,
  );
  if (grano > 3.5 || escalonesAntes > 0.003) {
    salida = bilateral(salida, acotar(2.5 * grano * Math.max(1, k), 8, 60));
    /* El bilateral repetido deja "mesetas": parches planos separados por
     * saltos de 15 a 30, y en cada salto la inundación de `mascara.ts` se
     * detiene. Así que el soporte se alisa aparte, con un promedio lineal
     * que sólo mezcla píxeles que ya se parecen al soporte. La tinta —lo que
     * se aleja del soporte— ni entra al promedio ni se toca. */
    let sr2 = 0;
    let sg2 = 0;
    let sb2 = 0;
    let sn2 = 0;
    for (let i = 0; i < esSoporte.length; i += 1) {
      if (!esSoporte[i]) continue;
      sr2 += salida.data[i * 4]!;
      sg2 += salida.data[i * 4 + 1]!;
      sb2 += salida.data[i * 4 + 2]!;
      sn2 += 1;
    }
    if (sn2 > 50) {
      const S = [sr2 / sn2, sg2 / sn2, sb2 / sn2] as const;
      const T = acotar(10 + 3 * grano * Math.max(1, k), 20, 45);
      for (let pasada = 0; pasada < 2 && escalones(salida) > 0.003; pasada += 1)
        salida = alisarSoporte(salida, S, T, 3);
    }
    hecho.push({
      id: "ruido",
      que:
        textura > ruido
          ? `Se alisó la textura del soporte (σ≈${textura.toFixed(1)}) con un filtro que no promedia a través de las orillas de la tinta.`
          : `Se quitó el grano (σ≈${ruido.toFixed(1)}) con un filtro que no promedia a través de las orillas.`,
    });
    if (ruido > 20) {
      problemas.push(problema("mucho-ruido"));
      confianza *= 0.9;
    }
  }

  depurar(`escalones antes ${escalonesAntes.toFixed(4)} después ${escalones(salida).toFixed(4)}`);
  /* ── El margen es soporte, o no es margen ──────────────────────────────
   * Entre la caja del logotipo y la orilla del recorte sólo debería haber
   * soporte. Si una fila o columna de esa franja trae algo muy distinto —la
   * orilla de la mesa que se asoma porque la esquina de la tarjeta se estimó
   * un píxel afuera—, se recorta ahí. Nunca se entra a la caja del logotipo. */
  {
    let sr3 = 0;
    let sg3 = 0;
    let sb3 = 0;
    let sn3 = 0;
    for (let i = 0; i < esSoporte.length; i += 1) {
      if (!esSoporte[i]) continue;
      sr3 += salida.data[i * 4]!;
      sg3 += salida.data[i * 4 + 1]!;
      sb3 += salida.data[i * 4 + 2]!;
      sn3 += 1;
    }
    if (sn3 > 50) {
      const S = [sr3 / sn3, sg3 / sn3, sb3 / sn3];
      const T = Math.max(60, 4 * grano);
      const W0 = salida.width;
      const H0 = salida.height;
      const lejos = (u: number, v: number) => {
        const o = (v * W0 + u) * 4;
        return (
          Math.hypot(
            salida.data[o]! - S[0]!,
            salida.data[o + 1]! - S[1]!,
            salida.data[o + 2]! - S[2]!,
          ) > T
        );
      };
      const caja = {
        x0: Math.floor((cajaMarco.x0 - cajaSalida.x0) * k),
        y0: Math.floor((cajaMarco.y0 - cajaSalida.y0) * k),
        x1: Math.ceil((cajaMarco.x1 - cajaSalida.x0) * k),
        y1: Math.ceil((cajaMarco.y1 - cajaSalida.y0) * k),
      };
      /* LA CAJA ABARCA LETRAS ENTERAS. La caja se estimó a 512 px; la cola de
       * una «n» o el ® pueden asomar unos píxeles fuera, y el barrido de abajo
       * los tomaba por basura del margen y cortaba ahí (foto real: «Kingston»
       * sin su última «n»). Se completa por ejes: a lo ancho, con la tinta de
       * la franja central de filas de la caja; a lo alto, con la de la franja
       * central de columnas. Así el pliegue o la figura vecina que tocan la
       * punta de una letra por arriba no arrastran la caja. Una mancha que
       * llega a la orilla del recorte entra desde afuera y no se sigue. Y el
       * barrido nunca entra a la guarda: `GUARDA_DEL_RECORTE` del lado mayor. */
      const antes = { ...caja };
      {
        const T2 = CONTRASTE_DE_LETRA_COMPLETA * T;
        const fuerte = (u: number, v: number) => {
          const o = (v * W0 + u) * 4;
          return (
            Math.hypot(
              salida.data[o]! - S[0]!,
              salida.data[o + 1]! - S[1]!,
              salida.data[o + 2]! - S[2]!,
            ) > T2
          );
        };
        const w = antes.x1 - antes.x0;
        const h = antes.y1 - antes.y0;
        // a lo ancho: columnas fuera de la caja con tinta en la franja central, contiguas
        const fv0 = Math.max(0, Math.round(antes.y0 + 0.15 * h));
        const fv1 = Math.min(H0 - 1, Math.round(antes.y1 - 0.15 * h));
        const conTintaCol = (u: number) => {
          for (let v = fv0; v <= fv1; v += 1) if (fuerte(u, v)) return true;
          return false;
        };
        const fu0 = Math.max(0, Math.round(antes.x0 + 0.15 * w));
        const fu1 = Math.min(W0 - 1, Math.round(antes.x1 - 0.15 * w));
        const conTintaFila = (v: number) => {
          for (let u = fu0; u <= fu1; u += 1) if (fuerte(u, v)) return true;
          return false;
        };
        const avanzar = (
          desde: number,
          paso: 1 | -1,
          fin: number,
          tiene: (i: number) => boolean,
        ) => {
          let i = desde;
          while (i + paso !== fin + paso && tiene(i + paso)) i += paso;
          // Llegó a la orilla del recorte: viene de afuera, no se sigue.
          return i === fin ? desde : i;
        };
        caja.x1 = Math.max(caja.x1, avanzar(Math.min(W0 - 1, antes.x1), 1, W0 - 1, conTintaCol));
        caja.x0 = Math.min(caja.x0, avanzar(Math.max(0, antes.x0), -1, 0, conTintaCol));
        caja.y1 = Math.max(caja.y1, avanzar(Math.min(H0 - 1, antes.y1), 1, H0 - 1, conTintaFila));
        caja.y0 = Math.min(caja.y0, avanzar(Math.max(0, antes.y0), -1, 0, conTintaFila));
        if (
          caja.x0 !== antes.x0 ||
          caja.y0 !== antes.y0 ||
          caja.x1 !== antes.x1 ||
          caja.y1 !== antes.y1
        ) {
          const dx0 = (caja.x0 - antes.x0) / k;
          const dy0 = (caja.y0 - antes.y0) / k;
          const dx1 = (caja.x1 - antes.x1) / k;
          const dy1 = (caja.y1 - antes.y1) / k;
          cajaMarco.x0 += dx0;
          cajaMarco.y0 += dy0;
          cajaMarco.x1 += dx1;
          cajaMarco.y1 += dy1;
          /* En la foto, la misma corrección (aproximada si quedó giro; el
           * recorte es el exacto). */
          if (diag.logo.caja) {
            const c = diag.logo.caja;
            diag.logo.caja = {
              x: c.x + dx0,
              y: c.y + dy0,
              ancho: c.ancho - dx0 + dx1,
              alto: c.alto - dy0 + dy1,
            };
            diag.logo.ladoMayorPx = Math.max(diag.logo.caja.ancho, diag.logo.caja.alto);
            diag.logo.parteDeLaFoto = (diag.logo.caja.ancho * diag.logo.caja.alto) / (W * H);
          }
          depurar(`letras completas: caja ${JSON.stringify(antes)} → ${JSON.stringify(caja)}`);
        }
        const guarda = Math.max(
          6,
          GUARDA_DEL_RECORTE * Math.max(caja.x1 - caja.x0, caja.y1 - caja.y0),
        );
        caja.x0 = Math.max(0, Math.floor(caja.x0 - guarda));
        caja.y0 = Math.max(0, Math.floor(caja.y0 - guarda));
        caja.x1 = Math.min(W0, Math.ceil(caja.x1 + guarda));
        caja.y1 = Math.min(H0, Math.ceil(caja.y1 + guarda));
      }
      const sucia = (n: number) => n >= 3;
      let arriba = 0;
      for (let v = 0; v < Math.min(H0, caja.y0); v += 1) {
        let n = 0;
        for (let u = 0; u < W0; u += 1) if (lejos(u, v)) n += 1;
        if (sucia(n)) arriba = v + 1;
      }
      let abajo = H0;
      for (let v = H0 - 1; v > Math.max(caja.y1, arriba); v -= 1) {
        let n = 0;
        for (let u = 0; u < W0; u += 1) if (lejos(u, v)) n += 1;
        if (sucia(n)) abajo = v;
      }
      let izquierda = 0;
      for (let u = 0; u < Math.min(W0, caja.x0); u += 1) {
        let n = 0;
        for (let v = arriba; v < abajo; v += 1) if (lejos(u, v)) n += 1;
        if (sucia(n)) izquierda = u + 1;
      }
      let derecha = W0;
      for (let u = W0 - 1; u > Math.max(caja.x1, izquierda); u -= 1) {
        let n = 0;
        for (let v = arriba; v < abajo; v += 1) if (lejos(u, v)) n += 1;
        if (sucia(n)) derecha = u;
      }
      if (arriba > 0 || izquierda > 0 || abajo < H0 || derecha < W0) {
        const w = derecha - izquierda;
        const h = abajo - arriba;
        if (w >= 8 && h >= 8) {
          salida = recortarVentana(salida, { x: izquierda, y: arriba, ancho: w, alto: h });
          cajaSalida = {
            x0: cajaSalida.x0 + izquierda / k,
            y0: cajaSalida.y0 + arriba / k,
            x1: cajaSalida.x0 + derecha / k,
            y1: cajaSalida.y0 + abajo / k,
          };
          depurar(`margen sucio recortado: ${arriba} ${W0 - derecha} ${H0 - abajo} ${izquierda}`);
        }
      }
    }
  }

  /* ── Lo que se mide después de corregir ──────────────────────────────── */
  diag.sigmaDelBorde = anchoDelBorde(salida);

  // Reflejo: brillo por encima del soporte, dentro de la caja del logotipo.
  {
    let brillo = 0;
    for (const v of lumsCaja) if (v >= Math.max(245, Ls + 22)) brillo += 1;
    diag.reflejo = lumsCaja.length ? brillo / lumsCaja.length : 0;
  }
  /* El brillo de orilla dura es tinta blanca del logotipo, no luz: no cuenta
   * como reflejo ni como quemada (ver `orillaDuraDelBrillo`). */
  const brilloEsTinta =
    orillaDuraDelBrillo(L, aw, ah, cajaA, Math.max(245, Ls + 22)) >= ORILLA_DURA_ES_TINTA;
  const quemadoEsTinta = orillaDuraDelBrillo(L, aw, ah, cajaA, 252) >= ORILLA_DURA_ES_TINTA;
  depurar(
    `brillo: reflejo ${diag.reflejo.toFixed(3)} tinta ${brilloEsTinta} quemado-tinta ${quemadoEsTinta}`,
  );

  const cajaEnSalida: Caja = {
    x: (cajaMarco.x0 - cajaSalida.x0) * k,
    y: (cajaMarco.y0 - cajaSalida.y0) * k,
    ancho: (cajaMarco.x1 - cajaMarco.x0) * k,
    alto: (cajaMarco.y1 - cajaMarco.y0) * k,
  };
  hecho.unshift({
    id: "recorte",
    que: `Se ubicó el logotipo sobre ${elegido.soporte === "rectangulo" ? "un soporte rectangular (tarjeta, hoja o pantalla)" : "la superficie que lo rodea"} y se recortó con margen: ${Math.round(diag.logo.ladoMayorPx)} px de lado en la foto de ${W} × ${H}.`,
  });

  /* ── El veredicto ───────────────────────────────────────────────────── */
  if (diag.logo.ladoMayorPx < LADO_MINIMO_DEL_LOGO_PX) {
    problemas.push(problema("logo-muy-chico"));
    confianza *= 0.3;
  } else if (diag.logo.ladoMayorPx < LADO_JUSTO_DEL_LOGO_PX) {
    problemas.push(problema("logo-chico"));
    confianza *= 0.85;
  }
  const sigma = diag.sigmaDelBorde;
  if (sigma !== null && sigma > SIGMA_BORDE_BORROSO) {
    problemas.push(problema("borrosa"));
    confianza *= 0.3;
  } else if (sigma !== null && sigma > SIGMA_BORDE_SUAVE) {
    problemas.push(problema("algo-borrosa"));
    confianza *= 0.85;
  }
  /* MUY OSCURA ES SIN SEÑAL, no «poca luz». Antes bastaba p98 < 45; medido en
   * el banco: 4 fotos de noche con p98 41–44 y rango 30 se ubicaban y
   * recuperaban (IoU de caja 0.57–0.91) y se rechazaban. Con la ganancia
   * pareja de abajo salen «con reservas» (`oscura`). */
  if (
    diag.exposicion.p98 < P98_SIN_SENAL ||
    (diag.exposicion.p98 < 45 && diag.contraste < RANGO_MINIMO_EN_LO_OSCURO)
  ) {
    problemas.push(problema("muy-oscura"));
    confianza *= 0.3;
  } else if (diag.exposicion.p98 < 120 || diag.exposicion.media < 55) {
    problemas.push(problema("oscura"));
    confianza *= 0.9;
  }
  if (brilloEsTinta) {
    /* nada: es diseño */
  } else if (diag.reflejo > 0.12) {
    problemas.push(problema("reflejo"));
    confianza *= 0.3;
  } else if (diag.reflejo > 0.02) {
    problemas.push(problema("reflejo-leve"));
    confianza *= 0.85;
  }
  {
    let quemados = 0;
    for (const v of lumsCaja) if (v >= 252) quemados += 1;
    if (!quemadoEsTinta && lumsCaja.length && quemados / lumsCaja.length > 0.3 && Ls < 240) {
      problemas.push(problema("quemada"));
      confianza *= 0.4;
    }
  }
  if (sigma === null) {
    problemas.push(problema("poco-contraste"));
    confianza *= 0.7;
  }
  if (diag.sombraDura > 0.18) {
    problemas.push(problema("sombra-dura"));
    confianza *= 0.9;
  }
  /* SIN RECTÁNGULO NO HAY REFERENCIA, tenga textura o no. Antes sólo se
   * avisaba sobre tela (`textura > 2`), y un logotipo impreso en una lona lisa
   * fotografiada de ladito salía «apta» con la proporción sin verificar
   * (`natural-lona`, banco de fotos malas, 2026-09-25). */
  if (elegido.soporte === "superficie") {
    problemas.push(problema("sin-referencia"));
    confianza *= 0.9;
  }
  if (elegido.otras.length > 0) {
    problemas.push(problema("otras-figuras"));
    confianza *= 0.85;
  }

  confianza = acotar(confianza, 0, 1);
  const alto = problemas.some((p) => p.severidad === "alto");
  const veredicto: VeredictoDeFoto =
    alto || confianza < CONFIANZA_PARA_APLICAR
      ? "volver-a-tomar"
      : problemas.length
        ? "con-reservas"
        : "apta";

  if (veredicto === "volver-a-tomar") {
    /* LA FOTO NO ALCANZA: no se ofrece el recorte. Se devuelve la foto tal
     * como llegó, con el diagnóstico, y la pantalla dice qué volver a tomar. */
    return {
      diagnostico: diag,
      veredicto,
      confianza,
      hecho: [],
      problemas,
      aplicado: false,
      imagen: foto,
      cajaEnSalida: null,
      resumen: `La foto no alcanza: ${
        problemas
          .filter((p) => p.severidad === "alto")
          .map((p) => p.que)
          .join(" ") || "no se pudo ubicar el logotipo con seguridad."
      }`,
    };
  }

  return {
    diagnostico: diag,
    veredicto,
    confianza,
    hecho,
    problemas,
    aplicado: true,
    imagen: salida,
    cajaEnSalida,
    resumen: `Pre-análisis: ${hecho.map((h) => h.id).join(", ")}. Confianza ${(confianza * 100).toFixed(0)} %${problemas.length ? `; ${problemas.length} aviso(s)` : ""}.`,
  };
}
