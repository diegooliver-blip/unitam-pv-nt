import { PRENDAS } from "@/lib/catalogo-oficial";
import { TORSO_MEDIDO_PCT } from "@/lib/torso-medido.generado";
import { fotoDe } from "@/lib/fotos";
import { normalizarClase } from "@/lib/erp/familia";
import { genericoDeSku, posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import type { PosicionDelMapa, VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import { topePorOmisionCm, type PosicionPrevia } from "@/lib/bordado";
import { posicionesMarcadas, vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import {
  alinearAlModelo,
  medidasDeLaVista,
  modeloDeLaFoto,
  zonaDeLaPosicion,
  type AlineadaAlModelo,
} from "@/lib/calibracion-por-modelo";
import { PCT_POR_CM_FRENTE } from "@/lib/mapa-de-posiciones";
import { cajasQueNoSePisan, despejarDeObstaculos } from "@/lib/obstaculos-de-la-prenda";
import { clavesPrincipalesDelTipo } from "@/lib/posicion-principal";
import {
  ESPALDA_BAJO_EL_CUELLO,
  parteDeModelo,
  parteDeTorso,
  puntoPorClave,
  yDelCentro,
} from "@/lib/calibracion/punto-por-clave";
import { ajusteVigente, hayAjustesEnVivo } from "@/lib/calibracion/ajustes-en-vivo";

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
 * Calibradas: PT_GORRA, PT_CAMISA, PT_BLUSA, PT_BATA, PT_CHAMARR, PT_OVEROL,
 * PT_ACCESOR (chaleco), PT_RESTAUR (filipina), PT_HOSPITA (bata de hospital y juego
 * quirúrgico) y PT_PLAYERA (regiones 18 y 19). Filipina no es clase
 * propia del catálogo (vive en PT_RESTAUR). Pendientes: pantalón y mandil (sin foto).
 *
 * MANGAS Y PUÑOS: el punto base es el del frente; `lateral` el de la foto
 * lateral. `puntoCalibrado` elige por modelo (regla única, ver `enSuVista`).
 */

export type PuntoCalibrado = {
  vista: VistaDeLaPrenda;
  xPct: number;
  yPct: number;
  anchoMaxPct: number;
  /** Qué parte de la prenda es, como la lee mostrador. */
  zona: string;
  /** REGLA ÚNICA DE MANGAS Y PUÑOS (2026-10-15): el punto base es el del
   *  FRENTE, donde se midió la manga que cuelga a los lados. Si el modelo
   *  tiene foto lateral (la manga se ve de frente) y la manga se midió ahí,
   *  este punto gana: `puntoCalibrado` lo elige por modelo. */
  lateral?: PuntoLateral;
};

/** El mismo punto medido sobre la foto lateral (`-lado-izq` / `-lado-der`). */
export type PuntoLateral = {
  vista: "Lateral izquierdo" | "Lateral derecho";
  xPct: number;
  yPct: number;
  anchoMaxPct: number;
};

const LI = "Lateral izquierdo" as const;
const LD = "Lateral derecho" as const;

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
      "CHISCAZI6510U-lado-izq",
      "CHISCAZI6510U-lado-der",
      "CHISFC0B1201U-frente",
      "CHISFC0B1201U-espalda",
      "SUCS702J4801U-frente",
      "SUCS702J4801U-espalda",
    ],
    fecha: "2026-10-15",
    regiones: {
      125: { vista: "Espalda", xPct: 50, yPct: 75, anchoMaxPct: 22, zona: "Espalda baja" },
      126: {
        vista: "Frente",
        xPct: 89,
        yPct: 45,
        anchoMaxPct: 8,
        zona: "Manga izquierda",
        lateral: { vista: LI, xPct: 60, yPct: 30, anchoMaxPct: 10 },
      },
      127: {
        vista: "Frente",
        xPct: 11,
        yPct: 45,
        anchoMaxPct: 8,
        zona: "Manga derecha",
        lateral: { vista: LD, xPct: 42, yPct: 30, anchoMaxPct: 10 },
      },
      128: {
        vista: "Frente",
        xPct: 89,
        yPct: 86,
        anchoMaxPct: 7,
        zona: "Puño izquierdo",
        lateral: { vista: LI, xPct: 55, yPct: 84, anchoMaxPct: 6 },
      },
      129: {
        vista: "Frente",
        xPct: 11,
        yPct: 86,
        anchoMaxPct: 7,
        zona: "Puño derecho",
        lateral: { vista: LD, xPct: 45, yPct: 84, anchoMaxPct: 6 },
      },
      131: { vista: "Frente", xPct: 34, yPct: 55, anchoMaxPct: 12, zona: "Sobre la bolsa derecha" },
      132: { vista: "Espalda", xPct: 50, yPct: 18, anchoMaxPct: 20, zona: "Canesú de la espalda" },
      133: {
        vista: "Frente",
        xPct: 89,
        yPct: 40,
        anchoMaxPct: 8,
        zona: "Manga izquierda arriba",
        lateral: { vista: LI, xPct: 60, yPct: 26, anchoMaxPct: 10 },
      },
      134: {
        vista: "Frente",
        xPct: 11,
        yPct: 40,
        anchoMaxPct: 8,
        zona: "Manga derecha arriba",
        lateral: { vista: LD, xPct: 42, yPct: 26, anchoMaxPct: 10 },
      },
      195: { vista: "Frente", xPct: 35, yPct: 28, anchoMaxPct: 14, zona: "Pecho derecho" },
      196: { vista: "Frente", xPct: 68, yPct: 66, anchoMaxPct: 12, zona: "Bolsa izquierda" },
      376: { vista: "Frente", xPct: 65, yPct: 28, anchoMaxPct: 14, zona: "Pecho izquierdo" },
      605: {
        vista: "Frente",
        xPct: 89,
        yPct: 45,
        anchoMaxPct: 8,
        zona: "Manga izquierda",
        lateral: { vista: LI, xPct: 60, yPct: 30, anchoMaxPct: 10 },
      },
      606: {
        vista: "Frente",
        xPct: 11,
        yPct: 45,
        anchoMaxPct: 8,
        zona: "Manga derecha",
        lateral: { vista: LD, xPct: 42, yPct: 30, anchoMaxPct: 10 },
      },
      607: { vista: "Frente", xPct: 65, yPct: 28, anchoMaxPct: 14, zona: "Pecho izquierdo" },
      608: { vista: "Frente", xPct: 35, yPct: 28, anchoMaxPct: 14, zona: "Pecho derecho" },
      609: {
        vista: "Espalda",
        xPct: 50,
        yPct: 72,
        anchoMaxPct: 22,
        zona: "Espalda sobre el resorte",
      },
      611: {
        vista: "Frente",
        xPct: 89,
        yPct: 45,
        anchoMaxPct: 8,
        zona: "Manga izquierda",
        lateral: { vista: LI, xPct: 60, yPct: 30, anchoMaxPct: 10 },
      },
      612: {
        vista: "Frente",
        xPct: 11,
        yPct: 45,
        anchoMaxPct: 8,
        zona: "Manga derecha",
        lateral: { vista: LD, xPct: 42, yPct: 30, anchoMaxPct: 10 },
      },
      613: {
        vista: "Frente",
        xPct: 89,
        yPct: 86,
        anchoMaxPct: 7,
        zona: "Puño izquierdo",
        lateral: { vista: LI, xPct: 55, yPct: 84, anchoMaxPct: 6 },
      },
      614: {
        vista: "Frente",
        xPct: 11,
        yPct: 86,
        anchoMaxPct: 7,
        zona: "Puño derecho",
        lateral: { vista: LD, xPct: 45, yPct: 84, anchoMaxPct: 6 },
      },
      615: { vista: "Frente", xPct: 65, yPct: 28, anchoMaxPct: 14, zona: "Pecho izquierdo" },
      616: { vista: "Frente", xPct: 35, yPct: 28, anchoMaxPct: 14, zona: "Pecho derecho" },
      618: { vista: "Espalda", xPct: 50, yPct: 35, anchoMaxPct: 26, zona: "Espalda centrada" },
      627: {
        vista: "Frente",
        xPct: 89,
        yPct: 45,
        anchoMaxPct: 8,
        zona: "Manga izquierda",
        lateral: { vista: LI, xPct: 60, yPct: 30, anchoMaxPct: 10 },
      },
      628: {
        vista: "Frente",
        xPct: 11,
        yPct: 45,
        anchoMaxPct: 8,
        zona: "Manga derecha",
        lateral: { vista: LD, xPct: 42, yPct: 30, anchoMaxPct: 10 },
      },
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
      "OVISMLCA6810C-lado-izq",
      "OVISMLCA6810C-lado-der",
      "OVIMLRCA2711C-frente",
      "OVIMLRCA2711C-espalda",
    ],
    fecha: "2026-10-15",
    regiones: {
      36: { vista: "Espalda", xPct: 50, yPct: 30, anchoMaxPct: 26, zona: "Espalda" },
      37: {
        vista: "Frente",
        xPct: 89,
        yPct: 42,
        anchoMaxPct: 8,
        zona: "Manga izquierda",
        lateral: { vista: LI, xPct: 50, yPct: 45, anchoMaxPct: 10 },
      },
      38: {
        vista: "Frente",
        xPct: 11,
        yPct: 42,
        anchoMaxPct: 8,
        zona: "Manga derecha",
        lateral: { vista: LD, xPct: 48, yPct: 45, anchoMaxPct: 10 },
      },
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
      138: {
        vista: "Espalda",
        xPct: 50,
        yPct: 15,
        anchoMaxPct: 20,
        zona: "Espalda bajo el cuello",
      },
      139: { vista: "Frente", xPct: 64, yPct: 85, anchoMaxPct: 12, zona: "Pierna izquierda" },
      140: { vista: "Frente", xPct: 36, yPct: 85, anchoMaxPct: 12, zona: "Pierna derecha" },
      141: {
        vista: "Espalda",
        xPct: 34,
        yPct: 85,
        anchoMaxPct: 12,
        zona: "Pierna izquierda atrás",
      },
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
      /* Región 19 «Bata Espalda» = «Espalda alta» (2026-10-23, medición sobre
       * la foto con rejilla.ts, mismo método que 907159d): en las dos fotos de
       * `medidaSobre` el cuello termina a y 6–13 % y el hombro a y≈20 %; la
       * franja bajo el cuello atrás, entre el punto del cuello (y 14) y el
       * centro (y≈39), cae a y 25, x 50, con tela de x 25 a 75. Respaldo por
       * familia: vale para toda PT_PLAYERA que traiga la región 19. */
      19: { vista: "Espalda", xPct: 50, yPct: 25, anchoMaxPct: 22, zona: "Espalda alta" },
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
      96: {
        vista: "Frente",
        xPct: 70,
        yPct: 32,
        anchoMaxPct: 14,
        zona: "Pecho izq. al ras de la cinta",
      },
      97: {
        vista: "Frente",
        xPct: 30,
        yPct: 18,
        anchoMaxPct: 14,
        zona: "Pecho der. sobre la cinta",
      },
      490: {
        vista: "Frente",
        xPct: 25,
        yPct: 56,
        anchoMaxPct: 10,
        zona: "Sobre la bolsa inferior",
      },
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
        vista: "Frente",
        xPct: 88,
        yPct: 38,
        anchoMaxPct: 6,
        zona: "Manga izquierda",
        lateral: { vista: LI, xPct: 58, yPct: 30, anchoMaxPct: 10 },
      },
      mangaDer: {
        vista: "Frente",
        xPct: 12,
        yPct: 38,
        anchoMaxPct: 6,
        zona: "Manga derecha",
        lateral: { vista: LD, xPct: 42, yPct: 30, anchoMaxPct: 10 },
      },
      punoIzq: {
        vista: "Frente",
        xPct: 91,
        yPct: 85,
        anchoMaxPct: 5,
        zona: "Puño izquierdo",
        lateral: { vista: LI, xPct: 52, yPct: 86, anchoMaxPct: 6 },
      },
      punoDer: {
        vista: "Frente",
        xPct: 9,
        yPct: 85,
        anchoMaxPct: 5,
        zona: "Puño derecho",
        lateral: { vista: LD, xPct: 50, yPct: 86, anchoMaxPct: 6 },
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
        vista: "Frente",
        xPct: 85,
        yPct: 38,
        anchoMaxPct: 6,
        zona: "Manga izquierda",
        lateral: { vista: LI, xPct: 58, yPct: 30, anchoMaxPct: 10 },
      },
      mangaDer: {
        vista: "Frente",
        xPct: 15,
        yPct: 38,
        anchoMaxPct: 6,
        zona: "Manga derecha",
        lateral: { vista: LD, xPct: 42, yPct: 30, anchoMaxPct: 10 },
      },
      punoIzq: {
        vista: "Frente",
        xPct: 88,
        yPct: 88,
        anchoMaxPct: 5,
        zona: "Puño izquierdo",
        lateral: { vista: LI, xPct: 52, yPct: 84, anchoMaxPct: 6 },
      },
      punoDer: {
        vista: "Frente",
        xPct: 12,
        yPct: 88,
        anchoMaxPct: 5,
        zona: "Puño derecho",
        lateral: { vista: LD, xPct: 50, yPct: 84, anchoMaxPct: 6 },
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
        vista: "Frente",
        xPct: 87,
        yPct: 35,
        anchoMaxPct: 6,
        zona: "Manga izquierda",
        lateral: { vista: LI, xPct: 58, yPct: 32, anchoMaxPct: 10 },
      },
      mangaDer: {
        vista: "Frente",
        xPct: 13,
        yPct: 35,
        anchoMaxPct: 6,
        zona: "Manga derecha",
        lateral: { vista: LD, xPct: 42, yPct: 32, anchoMaxPct: 10 },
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

  /* ── RESTAURANTE: filipina, casaca, bata y juego camarista (2026-10-15) ──
   * Filipinas FICB000L2802U y FICSAIRB55M2U: cuello mao y 7–15 %, pechera
   * cruzada x 35–65 %, cuerpo x 24–76 % hasta y≈90 %; mangas a los lados de la
   * foto de frente (5–24 % / 76–95 % desde y≈50 %), puño vuelto y 66–72 %.
   * Espalda lisa 21–79 % hasta y≈90 %. Mandil: sin foto propia (sus regiones
   * de «pechera» son la pechera de la filipina). Pantalón del juego (823, 824)
   * y regiones sin texto (238, 444): sin calibrar, se dibujan como hasta hoy. */
  PT_RESTAUR: familia(
    "Filipina",
    ["FICB000L2802U", "FICSAIRB55M2U"],
    {
      pechoIzq: { vista: "Frente", xPct: 66, yPct: 30, anchoMaxPct: 13, zona: "Pecho izquierdo" },
      pechoDer: { vista: "Frente", xPct: 34, yPct: 30, anchoMaxPct: 13, zona: "Pecho derecho" },
      pechera: { vista: "Frente", xPct: 50, yPct: 30, anchoMaxPct: 14, zona: "Pechera" },
      ladoIzq: {
        vista: "Frente",
        xPct: 66,
        yPct: 56,
        anchoMaxPct: 12,
        zona: "Lado izquierdo abajo",
      },
      ladoDer: { vista: "Frente", xPct: 34, yPct: 56, anchoMaxPct: 12, zona: "Lado derecho abajo" },
      cuelloIzq: { vista: "Frente", xPct: 57, yPct: 13, anchoMaxPct: 5, zona: "Cuello izquierdo" },
      cuelloDer: { vista: "Frente", xPct: 43, yPct: 13, anchoMaxPct: 5, zona: "Cuello derecho" },
      mangaIzq: {
        vista: "Frente",
        xPct: 87,
        yPct: 52,
        anchoMaxPct: 8,
        zona: "Manga izquierda",
        lateral: { vista: LI, xPct: 62, yPct: 30, anchoMaxPct: 9 },
      },
      mangaDer: {
        vista: "Frente",
        xPct: 13,
        yPct: 52,
        anchoMaxPct: 8,
        zona: "Manga derecha",
        lateral: { vista: LD, xPct: 40, yPct: 30, anchoMaxPct: 9 },
      },
      punoIzq: {
        vista: "Frente",
        xPct: 87,
        yPct: 69,
        anchoMaxPct: 7,
        zona: "Puño izquierdo",
        lateral: { vista: LI, xPct: 45, yPct: 70, anchoMaxPct: 6 },
      },
      punoDer: {
        vista: "Frente",
        xPct: 13,
        yPct: 69,
        anchoMaxPct: 7,
        zona: "Puño derecho",
        lateral: { vista: LD, xPct: 60, yPct: 70, anchoMaxPct: 6 },
      },
      cuelloAtras: {
        vista: "Espalda",
        xPct: 50,
        yPct: 13,
        anchoMaxPct: 8,
        zona: "Atrás del cuello",
      },
      espaldaAlta: { vista: "Espalda", xPct: 50, yPct: 20, anchoMaxPct: 20, zona: "Espalda alta" },
      espaldaCentro: { vista: "Espalda", xPct: 50, yPct: 32, anchoMaxPct: 26, zona: "Espalda" },
      espaldaBaja: { vista: "Espalda", xPct: 50, yPct: 80, anchoMaxPct: 20, zona: "Espalda baja" },
      espaldaBajaDer: {
        vista: "Espalda",
        xPct: 68,
        yPct: 82,
        anchoMaxPct: 10,
        zona: "Espalda baja lado derecho",
      },
    },
    {
      cuelloIzq: [54, 235, 385, 387, 437, 475, 587],
      cuelloDer: [55, 236, 386, 388, 438, 476, 588],
      espaldaBaja: [56, 285],
      espaldaBajaDer: [426],
      mangaIzq: [57, 239, 393, 395, 439, 477, 589],
      mangaDer: [58, 240, 394, 396, 440, 478, 590],
      punoIzq: [619],
      punoDer: [620],
      pechoIzq: [59, 241, 286, 289, 348, 441, 450, 479, 591, 594],
      pechoDer: [60, 243, 287, 288, 290, 347, 442, 443, 480, 593],
      pechera: [351, 483, 485, 651, 713],
      ladoIzq: [369, 392],
      ladoDer: [242, 349, 592],
      espaldaAlta: [237, 350, 382, 383, 596],
      espaldaCentro: [384, 445, 481, 597],
    },
  ),
  /* ── HOSPITAL: batas de hospital y juego quirúrgico (2026-10-15) ────────
   * Medida sobre juegos de COLOR (los BAHS* son blancos y se confunden con el
   * fondo): JQHSCBAB5510C (cuello V, sin bolsas abajo) y JQCSDCPB5546D
   * (escote corazón, bolsas inferiores y 60–82 %). Torso x 22–78 % de y≈10 %
   * a y≈88 %; mangas cortas a los lados del frente (x 3–22 % / 78–97 %,
   * y 15–38 %); en las laterales la manga se ve de frente sobre y 5–30 %
   * (la abertura oscura queda debajo, y 30–37 %). Espalda lisa hasta y≈88 %,
   * con frunce a y 47–55 % en la Venus. Las batas BAHS* comparten la silueta
   * de pecho, cuello, bolsas y espalda.
   * SIN CALIBRAR (declarado, se dibujan como hasta hoy): pantalón del juego
   * (341, 561–574, 670–683, 820, 821, 860, 861: no hay foto del pantalón),
   * puños de la bata médica (233, 234, 701, 702: sólo la bata larga blanca los
   * tiene), «bastilla / bolsa sellándola» (31) y las regiones cuyas claves
   * dicen sitios distintos o una «costura de la bata» que la foto no muestra
   * (162, 200, 668, 379, 380, 381, 812, 813, 854, 855). */
  PT_HOSPITA: familia(
    "Hospital",
    ["JQHSCBAB5510C", "JQCSDCPB5546D"],
    {
      pechoIzq: { vista: "Frente", xPct: 66, yPct: 30, anchoMaxPct: 12, zona: "Pecho izquierdo" },
      pechoDer: { vista: "Frente", xPct: 34, yPct: 30, anchoMaxPct: 12, zona: "Pecho derecho" },
      pechoCentro: { vista: "Frente", xPct: 50, yPct: 34, anchoMaxPct: 10, zona: "Bajo el pico" },
      bolsaIzq: { vista: "Frente", xPct: 66, yPct: 40, anchoMaxPct: 10, zona: "Bolsa izquierda" },
      bolsaDer: { vista: "Frente", xPct: 34, yPct: 40, anchoMaxPct: 10, zona: "Bolsa derecha" },
      bolsaInfIzq: {
        vista: "Frente",
        xPct: 66,
        yPct: 70,
        anchoMaxPct: 12,
        zona: "Bolsa inferior izquierda",
      },
      bolsaInfDer: {
        vista: "Frente",
        xPct: 34,
        yPct: 70,
        anchoMaxPct: 12,
        zona: "Bolsa inferior derecha",
      },
      bajoIzq: {
        vista: "Frente",
        xPct: 66,
        yPct: 80,
        anchoMaxPct: 10,
        zona: "Parte baja izquierda",
      },
      bajoDer: { vista: "Frente", xPct: 34, yPct: 80, anchoMaxPct: 10, zona: "Parte baja derecha" },
      cuelloIzq: { vista: "Frente", xPct: 64, yPct: 14, anchoMaxPct: 5, zona: "Cuello izquierdo" },
      cuelloDer: { vista: "Frente", xPct: 36, yPct: 14, anchoMaxPct: 5, zona: "Cuello derecho" },
      cuelloAtras: {
        vista: "Espalda",
        xPct: 50,
        yPct: 16,
        anchoMaxPct: 8,
        zona: "Atrás del cuello",
      },
      espaldaAlta: { vista: "Espalda", xPct: 50, yPct: 26, anchoMaxPct: 20, zona: "Espalda alta" },
      espaldaCentro: { vista: "Espalda", xPct: 50, yPct: 36, anchoMaxPct: 24, zona: "Espalda" },
      mangaIzq: {
        vista: "Frente",
        xPct: 87,
        yPct: 27,
        anchoMaxPct: 6,
        zona: "Manga izquierda",
        lateral: { vista: LI, xPct: 60, yPct: 18, anchoMaxPct: 10 },
      },
      mangaDer: {
        vista: "Frente",
        xPct: 13,
        yPct: 27,
        anchoMaxPct: 6,
        zona: "Manga derecha",
        lateral: { vista: LD, xPct: 44, yPct: 18, anchoMaxPct: 10 },
      },
    },
    {
      pechoIzq: [32, 52, 146, 167, 378, 538, 548, 662, 809, 815, 848, 852],
      pechoDer: [33, 51, 53, 147, 169, 539, 549, 664, 808, 814, 847, 851],
      pechoCentro: [28, 47],
      bolsaIzq: [166, 203, 554, 661],
      bolsaDer: [168, 204, 663, 370],
      bolsaInfIzq: [170, 205, 665, 546],
      bolsaInfDer: [171, 206, 666],
      bajoIzq: [34],
      bajoDer: [35],
      cuelloIzq: [377, 552],
      cuelloDer: [160, 198, 658, 553],
      cuelloAtras: [161, 199, 667],
      espaldaAlta: [145, 163, 669, 547, 557, 850],
      espaldaCentro: [48, 818],
      mangaIzq: [29, 49, 68, 164, 201, 540, 550, 659, 811, 817, 864],
      mangaDer: [30, 50, 67, 165, 202, 541, 551, 660, 810, 816, 849, 853],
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
  const punto = p?.idRegion != null ? (cal.regiones[p.idRegion] ?? null) : null;
  return punto ? enSuVista(punto, sku) : null;
}

/* REGLA ÚNICA DE MANGAS Y PUÑOS: si el modelo tiene la foto lateral de ese
 * lado (ahí la manga se ve de frente) y el punto se midió sobre ella, la manga
 * va en la lateral; si no, en el frente, donde se midió colgando. */
function enSuVista(punto: PuntoCalibrado, sku: string): PuntoCalibrado {
  if (!punto.lateral) return punto;
  return tieneVista(sku, punto.lateral.vista) ? { ...punto, ...punto.lateral } : punto;
}

/** ¿El modelo de este SKU tiene foto en esa vista? (`src/lib/fotos.ts`) */
export function tieneVista(sku: string, vista: VistaDeLaPrenda): boolean {
  const s = sku.trim().toUpperCase();
  const prenda =
    PRENDAS.find((p) => p.sku.trim().toUpperCase() === s) ??
    PRENDAS.find((p) => s.startsWith(p.sku.trim().toUpperCase()));
  const modelo = prenda?.foto || s.slice(0, 13);
  return !!fotoDe(modelo)?.vistas.some(([v]) => v === vista);
}

/** La posición con el punto de SU familia, si está calibrada, y después en el
 *  lugar medido de SU MODELO para cuello, manga y puño
 *  (`calibracion-por-modelo.ts`, 2026-10-21). Sin ninguna de las dos, la
 *  devuelve igual. */
export function dibujarEnSuFamilia<P extends PosicionDelMapa>(
  pos: P,
  sku: string | undefined,
): P & AlineadaAlModelo {
  return conAjusteEnVivo(sinPisarNada(enSuClave(dibujarSinClave(pos, sku), sku), sku), sku);
}

/** EL AJUSTE HECHO CON EL DEDO EN ESTE EQUIPO (Diego, 2026-12-16: «un botón para recalibrar en
 *  tiempo real esa prenda»): encima del punto de fábrica, el que se corrigió para este modelo ×
 *  vista × clave (`calibracion/ajustes-en-vivo.ts`). Sólo mueve DÓNDE SE DIBUJA: clave, medida,
 *  precio y lo que viaja al NT no cambian. Sin ajustes guardados devuelve el mismo objeto; en
 *  Node (evals, scripts, servidor) no hay almacén y nunca aplica. */
function conAjusteEnVivo<P extends PosicionPrevia & AlineadaAlModelo>(
  pos: P,
  sku: string | undefined,
): P & { ajusteEnVivo?: true; deFabrica?: { xPct: number; yPct: number } } {
  if (!hayAjustesEnVivo() || pos.sinLugarEnElModelo) return pos;
  const modelo = modeloDeLaFoto(sku);
  if (!modelo) return pos;
  const vista = vistaDeLaPosicion(pos);
  const a = ajusteVigente(modelo, vista, pos.clave);
  if (!a) return pos;
  const deLado = vista === "Lateral derecho" || vista === "Lateral izquierdo";
  return {
    ...pos,
    xPct: a.xPct,
    yPct: a.yPct,
    ...(deLado && pos.enLateral
      ? { enLateral: { ...pos.enLateral, xPct: a.xPct, yPct: a.yPct } }
      : {}),
    ajusteEnVivo: true,
    deFabrica:
      deLado && pos.enLateral
        ? { xPct: pos.enLateral.xPct, yPct: pos.enLateral.yPct }
        : { xPct: pos.xPct, yPct: pos.yPct },
  };
}

/** EL LOGOTIPO NO PISA NADA (Diego, 2026-11-30: «no sobre una bolsa de camisa, no sobre un
 *  cuello, no empalmado con nada»). Ya en su punto (clave del NT, modelo o familia), el logotipo
 *  al tamaño por omisión de la posición —el más grande que existe ahí, con la escala del torso de
 *  SU foto— se aparta lo mínimo de las cajas medidas de esa foto (bolsa, botones, cierre, cinta,
 *  costura, etiqueta) y del cuello (`despejarDeObstaculos`). Frente y espalda del torso; manga,
 *  puño y cuello conservan su medida a mano. Lo que la posición lleva ENCIMA por su nombre del
 *  ERP («LOGOTIPO EN BOLSA», «EN LA COSTURA») sí se pisa. Eval
 *  `reglas-calibracion-sin-choques`. */
export const LADO_MAXIMO_POR_OMISION_CM = 28;
type Despeje = { x: number; y: number; lado: number | null } | null;
const despejados = new Map<string, Despeje>();
/** Lo más chico que se busca para el canesú (cm de lado mayor). */
const LADO_MINIMO_CANESU_CM = 4;
function sinPisarNada<P extends PosicionPrevia & AlineadaAlModelo>(
  pos: P,
  sku: string | undefined,
): P & { despejadoDe?: string; ladoPorOmisionCm?: number } {
  const q = pos as P & { vista?: VistaDeLaPrenda; calibradaPara?: string };
  if (!sku || pos.sinLugarEnElModelo) return pos;
  if (q.vista !== "Frente" && q.vista !== "Espalda") return pos;
  if (zonaDeLaPosicion(q)) return pos;
  const zona = q.calibradaPara ?? pos.nombre;
  if (/^(Manga|Pu.o|Cuello|Atr.s del cuello)/i.test(zona)) return pos;
  if (pos.maxCm == null || !(pos.maxCm > 0)) return pos;
  /* Sólo las principales del tipo (las del punto verde y «Aplicar a todas», D2 18-nov): las
   * secundarias ya dicen en su nombre del ERP dónde van respecto a la bolsa o la costura
   * («ARRIBA DE LA BOLSA», «A 2 CM DE LA COSTURA») y su orden vertical es el del NT (I3, I9a). */
  if (!clavesPrincipalesDelTipo(sku).has(pos.clave)) return pos;
  /* CANESÚ DE BLUSA (Diego, 2026-11-30): por omisión el logotipo entra del alto del canesú
   * (~9 cm de lado mayor, `topePorOmisionCm`) para no pisar cuello ni costura. */
  const topeCanesu = topePorOmisionCm(pos.descripcion);
  const lado = Math.min(pos.maxCm, LADO_MAXIMO_POR_OMISION_CM, topeCanesu ?? Infinity);
  const f = escalaDelTorso(zona, sku);
  const pct =
    f != null
      ? PCT_POR_CM_FRENTE * f
      : q.calibradaPara == null
        ? PCT_POR_CM_FRENTE
        : pos.anchoMaxPct / pos.maxCm;
  const llave = `${sku}|${pos.clave}|${q.vista}|${pos.xPct}|${pos.yPct}|${lado}|${pct}`;
  let r = despejados.get(llave);
  if (r === undefined) {
    const cajas = cajasQueNoSePisan(
      medidasDeLaVista(sku, q.vista),
      q.vista,
      pos.descripcion ?? "",
      zona,
    );
    const cuello = q.vista === "Espalda" ? medidasDeLaVista(sku, "Espalda")?.cuelloAtras?.y : null;
    if (topeCanesu != null) {
      /* El canesú de la foto es una franja entre el cuello y su costura: se busca el lado mayor
       * más grande (hasta el tope, de medio en medio cm) con el que un logotipo 2:1 cabe en ella
       * sin bajar de la costura. Aquí no aplica el «4 % bajo el cuello» (I4): la caja del
       * cuello ya está en `cajas`, con su margen, y el canesú es justo esa franja. */
      r = null;
      /* La costura del canesú (horizontal, cruza el centro) se alarga hasta abajo: el
       * despeje no puede escaparse a la espalda centrada (I9a), sólo subir dentro del canesú. */
      const enElCanesu = cajas.map((c) => {
        const [x0, y0, x1, y1] = c.caja;
        return c.tipo === "costura" && x0 < pos.xPct && x1 > pos.xPct && x1 - x0 > y1 - y0
          ? { ...c, caja: [x0, y0, x1, 100] as typeof c.caja }
          : c;
      });
      for (let l = lado; l >= LADO_MINIMO_CANESU_CM - 1e-9; l -= 0.5) {
        const d = despejarDeObstaculos({ x: pos.xPct, y: pos.yPct }, l, pct, enElCanesu);
        if (!d || d.proporcion < 0.5 || d.y > pos.yPct) continue;
        r = { x: d.x, y: d.y, lado: Math.round(l * 10) / 10 };
        break;
      }
    } else {
      const d = despejarDeObstaculos({ x: pos.xPct, y: pos.yPct }, lado, pct, cajas);
      r = d && (d.x !== pos.xPct || d.y !== pos.yPct) ? { x: d.x, y: d.y, lado: null } : null;
      /* Una espalda que no es del cuello nunca sube a menos de 4 % del cuello de atrás (I4). */
      if (r && cuello != null && r.y < cuello + ESPALDA_BAJO_EL_CUELLO && r.y < pos.yPct) r = null;
      /* El del canesú («CANESÚ») nunca baja: abajo de su costura ya es la espalda centrada
       * (I9a, BLEJSCBS67S4D 08017J quedaba bajo 0803R2). */
      if (r && r.y > pos.yPct && /BATA DE LA BLUSA|CANES/i.test(pos.descripcion ?? "")) r = null;
    }
    despejados.set(llave, r);
  }
  if (!r) return pos;
  const movido = r.x !== pos.xPct || r.y !== pos.yPct;
  return {
    ...pos,
    xPct: r.x,
    yPct: r.y,
    ...(movido ? { despejadoDe: `${pos.xPct},${pos.yPct}` } : {}),
    ...(r.lado != null ? { ladoPorOmisionCm: r.lado } : {}),
  };
}

/** El lado mayor POR OMISIÓN del logotipo en esta posición y prenda (cm), o null si va al más
 *  grande que existe en ella. Canesú de blusa (Diego, 2026-11-30): el que cabe en la franja del
 *  canesú de SU foto, hasta ~9 cm; sin foto medida, el tope (`topePorOmisionCm`). El máximo del
 *  ERP de la posición no cambia. */
export function ladoPorOmisionCm(pos: PosicionDelMapa, sku: string | undefined): number | null {
  const tope = topePorOmisionCm(pos.descripcion);
  if (tope == null) return null;
  const d = sku ? (dibujarEnSuFamilia(pos, sku) as { ladoPorOmisionCm?: number }) : null;
  return d?.ladoPorOmisionCm ?? tope;
}

const ARCHIVO_DE_VISTA: Record<VistaDeLaPrenda, string> = {
  Frente: "frente",
  Espalda: "espalda",
  "Lateral derecho": "lado-der",
  "Lateral izquierdo": "lado-izq",
};

/** PUNTO POR CLAVE (ola 5 del plan v2, 2026-11-18): el punto modelo × vista × clave
 *  traducido del dibujo del NT manda sobre el de la familia y el de la región
 *  (las regiones 609 / 56 / 285 ya no deciden la altura de una clave que tiene su punto).
 *  Reglas en `calibracion/punto-por-clave.ts`. */
function enSuClave<P extends PosicionPrevia & AlineadaAlModelo>(
  pos: P,
  sku: string | undefined,
): P & { puntoPorClave?: string } {
  if (pos.sinLugarEnElModelo) return pos;
  const modelo = modeloDeLaFoto(sku);
  const q = pos as P & { vista?: VistaDeLaPrenda };
  const pk = puntoPorClave(modelo, pos.clave, q.vista);
  if (!pk) return pos;
  const deModelo = parteDeModelo(pk.parte);
  if (!deModelo && !parteDeTorso(pk.parte)) return pos;
  /* Manga, puño y hoja del cuello medidos a mano en la foto del modelo: gana la medida. */
  if (deModelo && pos.medidaEnLaFoto) return pos;
  if (!pk.hay) {
    /* Hueco honesto: sin punto del NT y sin medida del modelo no se pinta en el punto
     * genérico de la fila. Con la zona medida a mano del modelo, se queda esa. */
    // Una posición de PANTALÓN no tiene lugar en la foto de la camisola (JQ/FI), aunque la
    // zona medida a mano del modelo exista: esa zona es de la camisola.
    if (/posición de pantalón/.test(pk.motivo)) return { ...pos, sinLugarEnElModelo: pk.motivo };
    /* Espalda sin traducción (el dibujo del NT de esa clase no deja leer su marco: BACSCC,
     * JCCS…): se queda en la medida a mano del modelo, pero en la zona de SU NIVEL, no en la de
     * la región de la familia. 0801QZ «ESPALDA CENTRADO» caía en «Espalda baja» 50/80 porque la
     * región «Bajo de la Bata Espalda» de esa clase está calibrada como espalda baja. Lado
     * izquierdo/derecho: a la distancia del pecho medido de frente, en espejo (de espaldas la
     * derecha de quien la usa queda a la derecha de la imagen). */
    const zm = zonaDeNivelEnLaMedida(pk, sku);
    if (zm)
      return {
        ...pos,
        vista: "Espalda",
        xPct: zm.x,
        yPct: zm.y,
        giroGrados: 0,
        medidaEnLaFoto: `${modelo}-espalda`,
        calibradaPara: zm.zona,
      };
    /* Manga, puño y hoja del cuello sin punto (la foto no deja leer hombro o punta de esa
     * manga) y sin medida del modelo: se queda en la calibración de SU FAMILIA, que es medida
     * (no el genérico de la fila). BLEJSLBS6602D: la manga izquierda desaparecía. */
    if (deModelo && (pos as P & { calibradaPara?: string }).calibradaPara) return pos;
    return pos.medidaEnLaFoto ? pos : { ...pos, sinLugarEnElModelo: pk.motivo };
  }
  let yc = yDelCentro(pk.y, pk.borde, pos.anchoMaxPct);
  /* Espalda que no es del cuello (canesú, centro, baja) cuyo centro sube a menos de 4 % del
   * cuello de atrás medido a mano: el logo se montaría en el cuello. Pasa en canesús cortos de
   * blusa (la región «Bata» del NT es el centro del canesú: 16.6 con cuello en 12.8) y en batas
   * con el cuello cortado por la caja (BAISML0A2002U 0801FH en y 9.6). Se baja a cuello + 4 %:
   * es tope físico, no punto de relleno (I4). */
  if (pk.vista === "Espalda" && pk.parte === "espalda" && pk.nivel !== "cuello" && sku) {
    const c = medidasDeLaVista(sku, "Espalda")?.cuelloAtras?.y;
    if (c != null && yc < c + ESPALDA_BAJO_EL_CUELLO)
      yc = Math.ceil((c + ESPALDA_BAJO_EL_CUELLO) * 10) / 10;
  }
  return {
    ...pos,
    vista: pk.vista,
    xPct: r1(pk.x),
    yPct: r1(Math.min(97, Math.max(3, yc))),
    giroGrados: pk.giro,
    medidaEnLaFoto: `${modelo}-${ARCHIVO_DE_VISTA[pk.vista]}`,
    puntoPorClave: pk.origen,
  };
}
const r1 = (n: number) => Math.round(n * 10) / 10;

const ZONA_DE_NIVEL: Record<string, string> = {
  canesu: "espalda-alta",
  centro: "espalda",
  baja: "espalda-baja",
};
function zonaDeNivelEnLaMedida(
  pk: { parte: string; nivel?: string | undefined; lado?: string | undefined },
  sku: string | undefined,
): { x: number; y: number; zona: string } | null {
  if (pk.parte !== "espalda" || !pk.nivel || !sku) return null;
  const zona = ZONA_DE_NIVEL[pk.nivel];
  const z = zona ? medidasDeLaVista(sku, "Espalda")?.zonas?.[zona] : null;
  if (!zona || !z) return null;
  let x = z.x;
  if (pk.lado === "izq" || pk.lado === "der") {
    const zonaPecho = pk.lado === "der" ? "pecho-derecho" : "pecho-izquierdo";
    const pecho = medidasDeLaVista(sku, "Frente")?.zonas?.[zonaPecho];
    if (!pecho) return null;
    x = r1(100 - pecho.x);
  }
  return { x, y: z.y, zona };
}

function dibujarSinClave<P extends PosicionDelMapa>(
  pos: P,
  sku: string | undefined,
): P & AlineadaAlModelo {
  const punto = puntoCalibrado(pos.clave, sku);
  if (!punto) return alinearAlModelo(pos, sku);
  const { enLateral: _sinLateral, ...resto } = pos;
  return alinearAlModelo(
    {
      ...resto,
      vista: punto.vista,
      xPct: punto.xPct,
      yPct: punto.yPct,
      anchoMaxPct: punto.anchoMaxPct,
      giroGrados: 0,
      calibradaPara: punto.zona,
      escalaDelTorso: escalaDelTorso(punto.zona, sku),
    } as unknown as P,
    sku,
  );
}

/** ESCALA DEL TORSO MEDIDA SOBRE LA FOTO, POR FAMILIA (2026-11-13). Ancho de la
 *  silueta bajo las axilas (filas 45–55 % de la foto de frente 800×1200),
 *  medido con `sharp` sobre `public/prendas/*-frente.webp`:
 *  - PL (polo PLCSTPCJ6310C): 59.3 % del ancho → la escala de referencia
 *    `PCT_POR_CM_FRENTE` (15/13 %/cm ≈ 51.4 cm de torso). Factor 1.
 *  - CA (camisa manga corta CACSMC0A2203C / CACSMC0A2979C): 52.3–53.3 % →
 *    factor 52.8 / 59.3 ≈ 0.89, SUPONIENDO el mismo torso real que la polo
 *    (no hay medida de prenda en cm en `datos-reales/`: hueco declarado).
 *  Las demás familias (manga larga incluida) usan su torso medido en la foto
 *  desde el 2026-11-16: ver `escalaDelTorso`. */
const ESCALA_DEL_TORSO: [RegExp, number][] = [
  [/^PLCS/, 1],
  [/^CACSMC/, 52.8 / 59.3],
];
/** Factor sobre `PCT_POR_CM_FRENTE` con que se pinta una zona del torso (no
 *  manga, cuello ni puño) de una familia MEDIDA; `null` si la familia no se ha
 *  medido y manda su escala de familia (el encuadre es un TOPE de espacio, no
 *  una escala: pecho de camisa 13 cm en 9 % salía 30 % chico; Diego, 2026-11-13). */
export function escalaDelTorso(zona: string, sku: string | undefined): number | null {
  if (!sku || !/^(pecho|espalda|frente|bolsa|bajo|parte|lado)/i.test(zona.trim())) return null;
  const s = sku.trim().toUpperCase();
  const fija = ESCALA_DEL_TORSO.find(([re]) => re.test(s))?.[1];
  if (fija != null) return fija;
  /* TODAS LAS DEMÁS FAMILIAS (2026-11-16, Diego: «en la camisa se ve más
   * chico el logotipo»). Con el encuadre de su posición, el pecho izquierdo de
   * camisa ejecutiva, bata, filipina, chamarra o sudadera salía 28–35 % chico
   * contra su torso. Ahora usan el torso medido en SU foto
   * (`torso-medido.generado.ts`), o la mediana de su familia si la foto no se
   * leyó, o la de todas las medidas. SUPUESTO declarado: el torso real es el
   * de la polo de referencia (no hay medida de prenda en cm en
   * `datos-reales/`); en prendas de dama el bordado puede verse hasta ~10 %
   * más grande de lo que mide. */
  const pct = TORSO_MEDIDO_PCT[s] ?? torsoDeLaFamilia(s) ?? TORSO_MEDIANO;
  return pct / TORSO_DE_LA_POLO;
}

/** Torso de la polo de referencia (PLCSTPCJ6310C), % del ancho de su foto. */
const TORSO_DE_LA_POLO = 59.3;
const medianaDe = (xs: number[]): number => {
  const v = [...xs].sort((a, b) => a - b);
  return v[Math.floor(v.length / 2)]!;
};
const TORSO_MEDIANO = medianaDe(Object.values(TORSO_MEDIDO_PCT));
const TORSO_POR_FAMILIA = new Map<string, number>();
{
  const grupos = new Map<string, number[]>();
  for (const [k, v] of Object.entries(TORSO_MEDIDO_PCT)) {
    const f = k.slice(0, 6);
    grupos.set(f, [...(grupos.get(f) ?? []), v]);
  }
  for (const [f, vs] of grupos) TORSO_POR_FAMILIA.set(f, medianaDe(vs));
}
const torsoDeLaFamilia = (sku: string): number | null =>
  TORSO_POR_FAMILIA.get(sku.slice(0, 6)) ?? null;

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
        alinearAlModelo(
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
          sku,
        ),
      ];
    });
}

/** TODO LO QUE SE DIBUJA de un renglón, con la MISMA cuenta en todas partes
 *  (pantalla, lupa, «+» del visor, cuatro vistas, PDF y evidencia de la firma):
 *  las posiciones marcadas en su fila, puestas en su familia y en su modelo,
 *  más las que sólo su familia sabe ubicar. Reportado el 2026-10-21: sólo la
 *  pantalla calibraba; el PDF y la lupa seguían en las coordenadas de la polo.
 *  Las que la prenda no tiene (puño en manga corta) no se dibujan:
 *  `sinLugarEnLaPrenda` las da para decirlo. */
/** Las elecciones sin las estacionadas (`sinPosicion`); la misma referencia si no hay ninguna. */
function sinEstacionadas(
  elecciones: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const fuera = (e: unknown) => Boolean((e as { sinPosicion?: boolean } | null)?.sinPosicion);
  if (!Object.values(elecciones).some(fuera)) return elecciones;
  return Object.fromEntries(Object.entries(elecciones).filter(([, e]) => !fuera(e)));
}

export function posicionesParaDibujar(
  elecciones: Readonly<Record<string, unknown>>,
  sku: string | undefined,
): (PosicionPrevia & AlineadaAlModelo & { vista?: VistaDeLaPrenda; calibradaPara?: string })[] {
  /* UN LOGOTIPO «SIN POSICIÓN» NO SE PINTA (`Eleccion.sinPosicion`, calculo.ts:
   * «no se cobra, no se pinta ni sale al NT»). Su casilla es sólo donde se
   * guarda mientras se le elige lugar. Sin este filtro, la previa del grupo
   * «sin bordado» de la hoja que se firma enseñaba el logotipo estacionado
   * (2026-12-09). */
  const puestas = sinEstacionadas(elecciones);
  const marcadas = posicionesMarcadas(puestas, sku).map((p) => dibujarEnSuFamilia(p, sku));
  return [
    ...marcadas,
    /* Las que sólo su familia ubica no pasan por `dibujarEnSuFamilia`: su ajuste entra aquí. */
    ...calibradasSueltas(puestas, new Set(marcadas.map((p) => p.clave)), sku).map((p) =>
      conAjusteEnVivo(p, sku),
    ),
  ].filter((p) => !(p as AlineadaAlModelo).sinLugarEnElModelo);
}

/** Las posiciones marcadas que ESTA prenda no tiene donde llevar (puño en una
 *  manga corta), con su motivo. */
export function sinLugarEnLaPrenda(
  elecciones: Readonly<Record<string, unknown>>,
  sku: string | undefined,
): { clave: string; nombre: string; motivo: string }[] {
  return posicionesMarcadas(elecciones, sku)
    .map((p) => dibujarEnSuFamilia(p, sku))
    .filter((p) => p.sinLugarEnElModelo)
    .map((p) => ({ clave: p.clave, nombre: p.nombre, motivo: p.sinLugarEnElModelo! }));
}
