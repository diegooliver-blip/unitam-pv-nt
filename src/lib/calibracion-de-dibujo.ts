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
 * Calibradas: PT_GORRA. Pendientes: bata, pantalón, overol, chamarra, filipina…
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

  /* ── Chamarra, overol y chaleco (accesorio) · medidas 2026-10-15 ──────────
   * Fotos 800×1200 a cuerpo completo de frente/espalda; las mangas cuelgan a
   * los lados de la foto de frente (franjas 3–20 % y 80–97 %), así que manga y
   * puño se dibujan en el FRENTE, sobre la manga medida. Lado del ERP = lado de
   * quien la usa: en el frente su izquierda queda a la DERECHA de la foto; en
   * la espalda, a la izquierda. La región que no se ubica sin adivinar (610
   * «A 81 CM DEL CUELLO») no se calibra: se dibuja como hasta hoy.
   * Pantalón y mandil no tienen foto propia en public/prendas/: sin calibrar. */

  /* Chamarra cazadora / rompevientos / sudadera: canesú a y≈15 %, cuerpo hasta
   * y≈90 %, bolsas de ojal a y≈63 %, gorro de la sudadera a y 6–15 %. */
  PT_CHAMARR: {
    nombre: "Chamarra",
    medidaSobre: [
      "CHISCAZI6510U-frente",
      "CHISCAZI6510U-espalda",
      "CHISFC0B1201U-frente",
      "CHISFC0B1201U-espalda",
      "SUCS702J4801U-frente",
      "SUCS702J4801U-espalda",
    ],
    fecha: "2026-10-15",
    regiones: {
      125: { vista: "Espalda", xPct: 50, yPct: 75, anchoMaxPct: 22, zona: "Espalda baja" },
      126: { vista: "Frente", xPct: 89, yPct: 45, anchoMaxPct: 8, zona: "Manga izquierda" },
      127: { vista: "Frente", xPct: 11, yPct: 45, anchoMaxPct: 8, zona: "Manga derecha" },
      128: { vista: "Frente", xPct: 89, yPct: 86, anchoMaxPct: 7, zona: "Puño izquierdo" },
      129: { vista: "Frente", xPct: 11, yPct: 86, anchoMaxPct: 7, zona: "Puño derecho" },
      131: { vista: "Frente", xPct: 34, yPct: 55, anchoMaxPct: 12, zona: "Sobre la bolsa derecha" },
      132: { vista: "Espalda", xPct: 50, yPct: 18, anchoMaxPct: 20, zona: "Canesú de la espalda" },
      133: { vista: "Frente", xPct: 89, yPct: 40, anchoMaxPct: 8, zona: "Manga izquierda arriba" },
      134: { vista: "Frente", xPct: 11, yPct: 40, anchoMaxPct: 8, zona: "Manga derecha arriba" },
      195: { vista: "Frente", xPct: 35, yPct: 28, anchoMaxPct: 14, zona: "Pecho derecho" },
      196: { vista: "Frente", xPct: 68, yPct: 66, anchoMaxPct: 12, zona: "Bolsa izquierda" },
      376: { vista: "Frente", xPct: 65, yPct: 28, anchoMaxPct: 14, zona: "Pecho izquierdo" },
      605: { vista: "Frente", xPct: 89, yPct: 45, anchoMaxPct: 8, zona: "Manga izquierda" },
      606: { vista: "Frente", xPct: 11, yPct: 45, anchoMaxPct: 8, zona: "Manga derecha" },
      607: { vista: "Frente", xPct: 65, yPct: 28, anchoMaxPct: 14, zona: "Pecho izquierdo" },
      608: { vista: "Frente", xPct: 35, yPct: 28, anchoMaxPct: 14, zona: "Pecho derecho" },
      609: { vista: "Espalda", xPct: 50, yPct: 72, anchoMaxPct: 22, zona: "Espalda sobre el resorte" },
      611: { vista: "Frente", xPct: 89, yPct: 45, anchoMaxPct: 8, zona: "Manga izquierda" },
      612: { vista: "Frente", xPct: 11, yPct: 45, anchoMaxPct: 8, zona: "Manga derecha" },
      613: { vista: "Frente", xPct: 89, yPct: 86, anchoMaxPct: 7, zona: "Puño izquierdo" },
      614: { vista: "Frente", xPct: 11, yPct: 86, anchoMaxPct: 7, zona: "Puño derecho" },
      615: { vista: "Frente", xPct: 65, yPct: 28, anchoMaxPct: 14, zona: "Pecho izquierdo" },
      616: { vista: "Frente", xPct: 35, yPct: 28, anchoMaxPct: 14, zona: "Pecho derecho" },
      618: { vista: "Espalda", xPct: 50, yPct: 35, anchoMaxPct: 26, zona: "Espalda centrada" },
      627: { vista: "Frente", xPct: 89, yPct: 45, anchoMaxPct: 8, zona: "Manga izquierda" },
      628: { vista: "Frente", xPct: 11, yPct: 45, anchoMaxPct: 8, zona: "Manga derecha" },
      629: { vista: "Frente", xPct: 35, yPct: 28, anchoMaxPct: 14, zona: "Pecho derecho" },
      630: { vista: "Frente", xPct: 65, yPct: 28, anchoMaxPct: 14, zona: "Pecho izquierdo" },
      631: { vista: "Espalda", xPct: 50, yPct: 18, anchoMaxPct: 20, zona: "Canesú de la espalda" },
      632: { vista: "Espalda", xPct: 50, yPct: 24, anchoMaxPct: 24, zona: "Espalda alta" },
      740: { vista: "Frente", xPct: 50, yPct: 28, anchoMaxPct: 16, zona: "Pecho centrado" },
      750: { vista: "Frente", xPct: 50, yPct: 12, anchoMaxPct: 10, zona: "Frente del gorro" },
    },
  },

  /* Overol: la foto corta a media pierna. Bolsas de pecho a x 59–74 % / 27–42 %
   * y y 19–38 %; cintura a y≈58 %; piernas juntas desde y≈80 % (18–82 %).
   * Mangas con cinta reflejante a y 30–34 %: el logo va debajo. */
  PT_OVEROL: {
    nombre: "Overol",
    medidaSobre: [
      "OVISMLCA6810C-frente",
      "OVISMLCA6810C-espalda",
      "OVIMLRCA2711C-frente",
      "OVIMLRCA2711C-espalda",
    ],
    fecha: "2026-10-15",
    regiones: {
      36: { vista: "Espalda", xPct: 50, yPct: 30, anchoMaxPct: 26, zona: "Espalda" },
      37: { vista: "Frente", xPct: 89, yPct: 42, anchoMaxPct: 8, zona: "Manga izquierda" },
      38: { vista: "Frente", xPct: 11, yPct: 42, anchoMaxPct: 8, zona: "Manga derecha" },
      39: { vista: "Frente", xPct: 90, yPct: 72, anchoMaxPct: 7, zona: "Puño izquierdo" },
      40: { vista: "Frente", xPct: 10, yPct: 72, anchoMaxPct: 7, zona: "Puño derecho" },
      41: { vista: "Frente", xPct: 66, yPct: 33, anchoMaxPct: 12, zona: "Bolsa izquierda" },
      42: { vista: "Frente", xPct: 66, yPct: 43, anchoMaxPct: 12, zona: "Bajo la bolsa izquierda" },
      43: { vista: "Frente", xPct: 66, yPct: 27, anchoMaxPct: 12, zona: "Pecho izquierdo" },
      44: { vista: "Frente", xPct: 35, yPct: 28, anchoMaxPct: 12, zona: "Bolsa derecha" },
      45: { vista: "Frente", xPct: 34, yPct: 43, anchoMaxPct: 12, zona: "Bajo la bolsa derecha" },
      46: { vista: "Frente", xPct: 35, yPct: 27, anchoMaxPct: 12, zona: "Pecho derecho" },
      135: { vista: "Frente", xPct: 60, yPct: 10, anchoMaxPct: 5, zona: "Cuello izquierdo" },
      136: { vista: "Frente", xPct: 40, yPct: 10, anchoMaxPct: 5, zona: "Cuello derecho" },
      137: { vista: "Espalda", xPct: 50, yPct: 8, anchoMaxPct: 10, zona: "Atrás del cuello" },
      138: { vista: "Espalda", xPct: 50, yPct: 15, anchoMaxPct: 20, zona: "Espalda bajo el cuello" },
      139: { vista: "Frente", xPct: 64, yPct: 85, anchoMaxPct: 12, zona: "Pierna izquierda" },
      140: { vista: "Frente", xPct: 36, yPct: 85, anchoMaxPct: 12, zona: "Pierna derecha" },
      141: { vista: "Espalda", xPct: 34, yPct: 85, anchoMaxPct: 12, zona: "Pierna izquierda atrás" },
      142: {
        vista: "Espalda",
        xPct: 34,
        yPct: 75,
        anchoMaxPct: 12,
        zona: "Sobre la bolsa trasera izquierda",
      },
      143: { vista: "Espalda", xPct: 66, yPct: 85, anchoMaxPct: 12, zona: "Trasera lado derecho" },
      144: { vista: "Espalda", xPct: 66, yPct: 78, anchoMaxPct: 12, zona: "Bolsa trasera derecha" },
    },
  },

  /* Playera y polo: el mapa de siempre se midió sobre esta familia y cae sobre
   * la tela de 2 polos y 2 playeras (eval, sección 2b), salvo atrás del cuello
   * (región 18, 0803B6): en la polo PLCSCTPD el cuello empieza a y≈8 % y la
   * caja de 26 % a y 12 % se salía por arriba. Se calibra SÓLO esa región. */
  PT_PLAYERA: {
    nombre: "Playera / polo",
    medidaSobre: ["PLCSTPCJ6316C-espalda", "PLCSCTPD0301C-espalda"],
    fecha: "2026-10-15",
    regiones: {
      18: { vista: "Espalda", xPct: 50, yPct: 14, anchoMaxPct: 12, zona: "Atrás del cuello" },
    },
  },

  /* Chaleco rescatista (clase accesorio): cinta reflejante alta a y 23–29 %
   * del frente, franja negra a y≈32 %, bolsa superior izquierda (derecha de la
   * foto) x 58–87 % · y 37–58 %, bolsas inferiores desde y≈59 %. */
  PT_ACCESOR: {
    nombre: "Chaleco",
    medidaSobre: [
      "CLISRG0J6411U-frente",
      "CLISRG0J6411U-espalda",
      "CLISRG0J6445U-frente",
      "CLISRG0J6445U-espalda",
    ],
    fecha: "2026-10-15",
    regiones: {
      93: { vista: "Espalda", xPct: 50, yPct: 19, anchoMaxPct: 20, zona: "Espalda sobre la cinta" },
      94: { vista: "Espalda", xPct: 50, yPct: 40, anchoMaxPct: 26, zona: "Espalda bajo la cinta" },
      95: { vista: "Frente", xPct: 73, yPct: 47, anchoMaxPct: 14, zona: "Bolsa izquierda" },
      96: { vista: "Frente", xPct: 70, yPct: 32, anchoMaxPct: 14, zona: "Pecho izq. al ras de la cinta" },
      97: { vista: "Frente", xPct: 30, yPct: 18, anchoMaxPct: 14, zona: "Pecho der. sobre la cinta" },
      490: { vista: "Frente", xPct: 25, yPct: 56, anchoMaxPct: 10, zona: "Sobre la bolsa inferior" },
    },
  },
};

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
