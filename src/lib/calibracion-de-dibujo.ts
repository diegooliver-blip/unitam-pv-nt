import { PRENDAS } from "@/lib/catalogo-oficial";
import { normalizarClase } from "@/lib/erp/familia";
import { genericoDeSku, posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import type { PosicionDelMapa, VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import type { PosicionPrevia } from "@/lib/bordado";

/* CALIBRACIÓN DEL DIBUJO POR FAMILIA · dato de PRESENTACIÓN, no de negocio.
 *
 * Las coordenadas de `mapa-de-posiciones.ts` se midieron sobre la polo
 * (`PLCSTPCJ6316C-*.webp`). Una gorra que recibe su posición correcta del ERP
 * (`replicar-por-equivalencia.ts`, p. ej. 0803M1 «ENFRENTE LADO IZQUIERDO»)
 * caía en la fila «Pecho izquierdo» y se PINTABA en el pecho de una camisa
 * que no existe: el logotipo flotaba sobre el fondo blanco (Diego, 2026-10-15).
 *
 * Aquí cada familia (`clase` del catálogo) dice, por REGIÓN DEL ERP de la
 * posición (`idRegion` de pvuPosicionPrenda), en qué vista de SU foto se ve y
 * dónde cae: {x, y, ancho} en % de la caja 3:4 de composición (la foto 2:3 con
 * `object-cover`: la franja central). Qué posición se elige NO cambia aquí; eso
 * es del ERP. Esto sólo decide dónde se dibuja.
 *
 * ── CÓMO SE MIDIÓ ──────────────────────────────────────────────────────────
 *
 * Silueta de cada foto (píxeles distintos al fondo blanco, fila por fila) y
 * lectura de la foto: costuras, ojillos y visera. Conversión de la foto 2:3 a
 * la caja 3:4: x igual; y_caja = (y_foto·1.5 − 0.0833) / 1.3333. La eval
 * `evals/datos/reglas-calibracion-por-familia.ts` vuelve a medir las fotos y
 * exige que cada punto (y su caja) caiga sobre la tela.
 *
 * ── PARA AGREGAR UNA FAMILIA ───────────────────────────────────────────────
 *
 * 1. Lista sus regiones: `posicionesDeLaPrenda(sku).posiciones[].idRegion`.
 * 2. Mide la foto de frente/espalda/lados de un modelo con foto de esa clase.
 * 3. Agrega `CALIBRACION[clase]` con `medidaSobre` y las regiones; la eval la
 *    recorre sola. Sin entrada, la familia se dibuja como hasta hoy (camisa).
 *
 * Calibradas: PT_GORRA, PT_CAMISA, PT_BLUSA, PT_BATA. Filipina no es clase
 * propia del catálogo (vive en PT_RESTAUR). Pendientes: pantalón, overol, chamarra…
 */

export type PuntoCalibrado = {
  vista: VistaDeLaPrenda;
  xPct: number;
  yPct: number;
  anchoMaxPct: number;
  /** Qué parte de la prenda es, como la lee mostrador. */
  zona: string;
};

export type CalibracionDeFamilia = {
  nombre: string;
  /** Fotos sobre las que se midió (sin extensión, en `public/prendas/`). */
  medidaSobre: readonly string[];
  fecha: string;
  regiones: Readonly<Record<number, PuntoCalibrado>>;
};

export const CALIBRACION: Readonly<Record<string, CalibracionDeFamilia>> = {
  /* Gorra de seis gajos, foto de tres cuartos con la visera a la derecha: se
   * ve el lado DERECHO de quien la usa (gajo lateral a la izquierda de la
   * foto, costura a x≈27 %, gajo frontal derecho 27–57 %, el izquierdo en
   * escorzo hasta ≈76 %). Corona de y≈29 % a 60 % de la foto; visera debajo.
   * La espalda: corona 23–56 %, abertura del ajustador abajo al centro. */
  PT_GORRA: {
    nombre: "Gorra",
    medidaSobre: [
      "GOCSTP0A2801U-frente",
      "GOCSTP0A2801U-espalda",
      "GOCSSR0A2845U-frente",
      "GOCSSR0A2850U-frente",
      "GOCSTPSA2808U-frente",
      "GOCSTPSA2808U-espalda",
    ],
    fecha: "2026-10-15",
    regiones: {
      414: { vista: "Frente", xPct: 42, yPct: 45.5, anchoMaxPct: 13, zona: "Frente lado derecho" },
      415: { vista: "Frente", xPct: 64, yPct: 44.4, anchoMaxPct: 8, zona: "Frente lado izquierdo" },
      416: { vista: "Frente", xPct: 55, yPct: 43.3, anchoMaxPct: 16, zona: "Frente centrado" },
      417: { vista: "Frente", xPct: 15, yPct: 46.6, anchoMaxPct: 9, zona: "Lado derecho" },
      418: { vista: "Espalda", xPct: 17, yPct: 46.6, anchoMaxPct: 9, zona: "Lado izquierdo" },
      419: { vista: "Espalda", xPct: 50, yPct: 38.8, anchoMaxPct: 22, zona: "Parte de atrás" },
    },
  },

  /* ── CAMISA · BLUSA · BATA (2026-10-15) ─────────────────────────────────
   * Camisa: CACSML0B5501C (negra, ML) y CAISML0A3810C. Torso x 20–80 %,
   * cuello y 8–16 %, bolsa izquierda (derecha de la foto) x 58–79 %,
   * y 33–50 % de la caja; bastilla y≈92 %. Lateral: manga del hombro (y≈20 %)
   * al puño (y≈84–88 %). Blusa (BLCSML0B5501D, BLCSML0A2245D): misma
   * silueta, torso x 26–74 %. Bata (BAISTC0A3810U, BAISMC0C4210U): cuatro
   * bolsas, superiores y 31–50 %, inferiores y 62–86 %; solapa y 16–22 %.
   * Cada región del ERP cae en la zona que dice su descripción
   * (pvuPosicionPrenda, por mayoría de sus claves). */
  PT_CAMISA: familia(
    "Camisa",
    ["CACSML0B5501C", "CAISML0A3810C"],
    {
      pechoIzq: { vista: "Frente", xPct: 68, yPct: 28, anchoMaxPct: 14, zona: "Pecho izquierdo" },
      pechoDer: { vista: "Frente", xPct: 32, yPct: 30, anchoMaxPct: 14, zona: "Pecho derecho" },
      bolsaIzq: { vista: "Frente", xPct: 68, yPct: 42, anchoMaxPct: 12, zona: "Bolsa izquierda" },
      bajoBolsaIzq: { vista: "Frente", xPct: 68, yPct: 57, anchoMaxPct: 12, zona: "Bajo la bolsa" },
      bajoDer: { vista: "Frente", xPct: 34, yPct: 80, anchoMaxPct: 12, zona: "Parte baja derecha" },
      cuelloIzq: { vista: "Frente", xPct: 57, yPct: 15, anchoMaxPct: 5, zona: "Cuello izquierdo" },
      cuelloDer: { vista: "Frente", xPct: 43, yPct: 15, anchoMaxPct: 5, zona: "Cuello derecho" },
      cuelloAtras: {
        vista: "Espalda",
        xPct: 50,
        yPct: 10,
        anchoMaxPct: 6,
        zona: "Atrás del cuello",
      },
      espaldaAlta: { vista: "Espalda", xPct: 50, yPct: 21, anchoMaxPct: 20, zona: "Espalda alta" },
      espaldaCentro: { vista: "Espalda", xPct: 50, yPct: 38, anchoMaxPct: 26, zona: "Espalda" },
      espaldaBaja: { vista: "Espalda", xPct: 50, yPct: 72, anchoMaxPct: 20, zona: "Espalda baja" },
      mangaIzq: {
        vista: "Lateral izquierdo",
        xPct: 58,
        yPct: 30,
        anchoMaxPct: 10,
        zona: "Manga izquierda",
      },
      mangaDer: {
        vista: "Lateral derecho",
        xPct: 42,
        yPct: 30,
        anchoMaxPct: 10,
        zona: "Manga derecha",
      },
      punoIzq: {
        vista: "Lateral izquierdo",
        xPct: 52,
        yPct: 86,
        anchoMaxPct: 6,
        zona: "Puño izquierdo",
      },
      punoDer: {
        vista: "Lateral derecho",
        xPct: 50,
        yPct: 86,
        anchoMaxPct: 6,
        zona: "Puño derecho",
      },
    },
    {
      mangaIzq: [61, 371, 635, 717, 732, 828],
      mangaDer: [62, 372, 636, 718, 731, 829],
      espaldaAlta: [69, 70, 76, 77, 648, 649, 723, 728, 834],
      espaldaCentro: [835],
      pechoIzq: [71, 78, 639, 715, 734, 826],
      pechoDer: [72, 79, 83, 640, 644, 716, 733, 827],
      cuelloIzq: [73, 637, 657, 722, 729, 830],
      cuelloDer: [74, 391, 638, 719, 730, 831],
      cuelloAtras: [75, 577, 647, 725, 726, 836],
      punoIzq: [80, 575, 641, 720, 832],
      punoDer: [81, 576, 642, 721, 833],
      bolsaIzq: [82, 643],
      bajoBolsaIzq: [84, 645, 736],
      bajoDer: [86, 646, 735],
      espaldaBaja: [724, 727],
    },
  ),
  PT_BLUSA: familia(
    "Blusa",
    ["BLCSML0B5501D", "BLCSML0A2245D"],
    {
      pechoIzq: { vista: "Frente", xPct: 66, yPct: 30, anchoMaxPct: 13, zona: "Pecho izquierdo" },
      pechoDer: { vista: "Frente", xPct: 34, yPct: 30, anchoMaxPct: 13, zona: "Pecho derecho" },
      bajoBolsaIzq: { vista: "Frente", xPct: 65, yPct: 57, anchoMaxPct: 12, zona: "Bajo la bolsa" },
      bajoDer: { vista: "Frente", xPct: 36, yPct: 78, anchoMaxPct: 12, zona: "Parte baja derecha" },
      cuelloIzq: { vista: "Frente", xPct: 57, yPct: 15, anchoMaxPct: 5, zona: "Cuello izquierdo" },
      cuelloDer: { vista: "Frente", xPct: 43, yPct: 15, anchoMaxPct: 5, zona: "Cuello derecho" },
      cuelloAtras: {
        vista: "Espalda",
        xPct: 50,
        yPct: 10,
        anchoMaxPct: 6,
        zona: "Atrás del cuello",
      },
      espaldaAlta: { vista: "Espalda", xPct: 50, yPct: 22, anchoMaxPct: 20, zona: "Espalda alta" },
      espaldaBaja: { vista: "Espalda", xPct: 50, yPct: 72, anchoMaxPct: 18, zona: "Espalda baja" },
      mangaIzq: {
        vista: "Lateral izquierdo",
        xPct: 58,
        yPct: 30,
        anchoMaxPct: 10,
        zona: "Manga izquierda",
      },
      mangaDer: {
        vista: "Lateral derecho",
        xPct: 42,
        yPct: 30,
        anchoMaxPct: 10,
        zona: "Manga derecha",
      },
      punoIzq: {
        vista: "Lateral izquierdo",
        xPct: 52,
        yPct: 84,
        anchoMaxPct: 6,
        zona: "Puño izquierdo",
      },
      punoDer: {
        vista: "Lateral derecho",
        xPct: 50,
        yPct: 84,
        anchoMaxPct: 6,
        zona: "Puño derecho",
      },
    },
    {
      mangaIzq: [1, 510, 773, 875],
      punoIzq: [2, 752, 784],
      mangaDer: [3, 511, 774, 874],
      punoDer: [4, 753, 783],
      pechoIzq: [5, 7, 512, 771, 786, 877],
      pechoDer: [6, 513, 772, 785, 876],
      bajoDer: [8],
      cuelloIzq: [9, 514],
      cuelloDer: [10, 515],
      cuelloAtras: [11, 751, 789],
      espaldaAlta: [12, 13, 516, 517, 779, 791, 871],
      bajoBolsaIzq: [397],
      espaldaBaja: [780, 790, 870],
    },
  ),
  PT_BATA: familia(
    "Bata",
    ["BAISTC0A3810U", "BAISMC0C4210U"],
    {
      pechoIzq: { vista: "Frente", xPct: 69, yPct: 27, anchoMaxPct: 12, zona: "Pecho izquierdo" },
      pechoDer: { vista: "Frente", xPct: 31, yPct: 27, anchoMaxPct: 12, zona: "Pecho derecho" },
      bolsaIzq: { vista: "Frente", xPct: 67, yPct: 41, anchoMaxPct: 12, zona: "Bolsa izquierda" },
      bolsaInfIzq: {
        vista: "Frente",
        xPct: 66,
        yPct: 72,
        anchoMaxPct: 12,
        zona: "Bolsa inferior izquierda",
      },
      bolsaInfDer: {
        vista: "Frente",
        xPct: 34,
        yPct: 72,
        anchoMaxPct: 12,
        zona: "Bolsa inferior derecha",
      },
      cuelloIzq: { vista: "Frente", xPct: 60, yPct: 19, anchoMaxPct: 5, zona: "Cuello izquierdo" },
      cuelloDer: { vista: "Frente", xPct: 40, yPct: 19, anchoMaxPct: 5, zona: "Cuello derecho" },
      cuelloAtras: {
        vista: "Espalda",
        xPct: 50,
        yPct: 13,
        anchoMaxPct: 6,
        zona: "Atrás del cuello",
      },
      espaldaAlta: { vista: "Espalda", xPct: 50, yPct: 22, anchoMaxPct: 20, zona: "Espalda alta" },
      espaldaCentro: { vista: "Espalda", xPct: 50, yPct: 40, anchoMaxPct: 26, zona: "Espalda" },
      mangaIzq: {
        vista: "Lateral izquierdo",
        xPct: 58,
        yPct: 32,
        anchoMaxPct: 10,
        zona: "Manga izquierda",
      },
      mangaDer: {
        vista: "Lateral derecho",
        xPct: 42,
        yPct: 32,
        anchoMaxPct: 10,
        zona: "Manga derecha",
      },
    },
    {
      mangaDer: [63, 65],
      mangaIzq: [64, 66],
      cuelloDer: [172, 182],
      cuelloAtras: [173, 183],
      espaldaAlta: [174, 184],
      espaldaCentro: [175, 185],
      pechoIzq: [177, 187],
      pechoDer: [178, 179, 188, 189],
      bolsaInfIzq: [180, 190],
      bolsaInfDer: [181, 191],
      bolsaIzq: [176, 186],
      cuelloIzq: [373, 374],
    },
  ),
};

/* Una familia medida por ZONA (lo que se ve en su foto) y cada región del ERP
 * asignada a su zona. */
function familia(
  nombre: string,
  modelos: readonly string[],
  zonas: Readonly<Record<string, PuntoCalibrado>>,
  regionesPorZona: Readonly<Record<string, readonly number[]>>,
): CalibracionDeFamilia {
  const regiones: Record<number, PuntoCalibrado> = {};
  for (const [z, ids] of Object.entries(regionesPorZona))
    for (const id of ids) regiones[id] = zonas[z]!;
  return {
    nombre,
    medidaSobre: modelos.flatMap((m) => [
      `${m}-frente`,
      `${m}-espalda`,
      `${m}-lado-izq`,
      `${m}-lado-der`,
    ]),
    fecha: "2026-10-15",
    regiones,
  };
}

/* El renglón trae el SKU con su talla (`GOCSTP0A2801U-UNI`); el modelo es el
 * prefijo, y si no, el genérico de 10 (`genericoDeSku`). */
const claseDe = (sku: string): string => {
  const s = sku.trim().toUpperCase();
  const prenda =
    PRENDAS.find((p) => p.sku.trim().toUpperCase() === s) ??
    PRENDAS.find((p) => s.startsWith(p.sku.trim().toUpperCase())) ??
    PRENDAS.find((p) => p.sku.trim().toUpperCase().startsWith(genericoDeSku(s)));
  return normalizarClase(prenda?.clase ?? "");
};

/** La calibración de la familia de este modelo; `null` si no la hay (se dibuja
 *  con las coordenadas de siempre, medidas sobre la polo). */
export function calibracionDeLaPrenda(sku: string | undefined): CalibracionDeFamilia | null {
  if (!sku) return null;
  return CALIBRACION[claseDe(sku)] ?? null;
}

/** El punto calibrado de una clave del ERP en este modelo, o `null`. */
export function puntoCalibrado(clave: string, sku: string | undefined): PuntoCalibrado | null {
  const cal = calibracionDeLaPrenda(sku);
  if (!cal || !sku) return null;
  const p = posicionesDeLaPrenda(sku).posiciones.find(
    (x) => `${x.linea}${x.sublinea}${x.clave}` === clave,
  );
  return p?.idRegion != null ? (cal.regiones[p.idRegion] ?? null) : null;
}

/** La posición con el punto de SU familia, si está calibrada. Sin calibración
 *  la devuelve igual. */
export function dibujarEnSuFamilia<P extends PosicionDelMapa>(pos: P, sku: string | undefined): P {
  const punto = puntoCalibrado(pos.clave, sku);
  if (!punto) return pos;
  const { enLateral: _sinLateral, ...resto } = pos;
  return {
    ...resto,
    vista: punto.vista,
    xPct: punto.xPct,
    yPct: punto.yPct,
    anchoMaxPct: punto.anchoMaxPct,
    giroGrados: 0,
    calibradaPara: punto.zona,
  } as unknown as P;
}

/** Las claves de `elecciones` que el mapa (medido sobre la polo) no supo
 *  resolver pero que SU familia sí tiene calibradas —p. ej. 0803EW «TEXTO LADO
 *  IZQUERDO» de la gorra—, armadas para dibujarse. Sin esto, el texto que el
 *  ERP sí acepta en la gorra no se veía en ninguna vista. */
export function calibradasSueltas(
  elecciones: Readonly<Record<string, unknown>>,
  resueltas: ReadonlySet<string>,
  sku: string | undefined,
): (PosicionPrevia & { vista: VistaDeLaPrenda; calibradaPara: string })[] {
  if (!calibracionDeLaPrenda(sku)) return [];
  return Object.keys(elecciones)
    .filter((k) => elecciones[k] && !resueltas.has(k))
    .flatMap((clave) => {
      const punto = puntoCalibrado(clave, sku);
      if (!punto) return [];
      const p = posicionesDeLaPrenda(sku!).posiciones.find(
        (x) => `${x.linea}${x.sublinea}${x.clave}` === clave,
      );
      return [
        {
          clave,
          nombre: punto.zona,
          descripcion: p?.descripcion.trim() ?? clave,
          vista: punto.vista,
          xPct: punto.xPct,
          yPct: punto.yPct,
          anchoMaxPct: punto.anchoMaxPct,
          maxCm: null,
          giroGrados: 0,
          calibradaPara: punto.zona,
        },
      ];
    });
}
