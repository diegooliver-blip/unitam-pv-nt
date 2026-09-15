import {
  distanciaRgb,
  hiloMasCercano,
  leerRgb,
  HILOS_SUGERIDOS_MAX,
  type Hilo,
  type Rgb,
} from "@/lib/logo-compilador";
import type { ColorCuantizado } from "@/lib/colorthief";

/* El mapa de hilos por área.
 *
 * LA REGLA QUE ORDENA ESTE ARCHIVO: un bordado no tiene un color. Tiene un mapa
 * de áreas, y cada área lleva una clave de hilo del catálogo de UNITAM.
 *
 * QUÉ ES NUEVO Y QUÉ ES DEL ERP, porque la diferencia importa para el área de
 * diseño:
 *
 *  - Del ERP: la paleta (ColorThief con sus tres constantes), el emparejamiento
 *    por distancia euclidiana en RGB crudo, el tope de 12 hilos, y la forma en
 *    que se guardan: `pvcatlogohil (cve_sucursal, cve_logo, cve_color, num)`,
 *    una LISTA NUMERADA.
 *  - Nuestro: el área. El ERP no guarda a qué parte del dibujo va cada hilo —no
 *    existe esa tabla—. El mapa por área es la función que pidió Diego (R50,
 *    R51), y por eso no se está replicando nada aquí: se está agregando.
 *
 * CONSECUENCIA DE DISEÑO. El mapa es nuestro, pero lo que viaja al NT sigue
 * siendo la lista numerada. `hilosParaElNt()` la deriva del mapa por orden de
 * primera aparición. Si el mapa se perdiera, el pedido no se rompe: se degrada
 * a lo que el ERP siempre supo.
 *
 * POR QUÉ LA CONFIANZA NO SE CALCULA EN RGB. El ERP propone con RGB crudo y se
 * equivoca —propuso naranja 1254 donde el logo llevaba rojo 1018 (R19)—. Si
 * copiáramos también su medida de "qué tan cerca quedó", copiaríamos el error
 * completo: la distancia RGB no sabe que se equivocó. La sugerencia se conserva
 * tal cual —paridad con el ERP, misma clave que propondría el sistema actual—
 * y la confianza se mide aparte, en un espacio perceptual, que sí distingue
 * "quedó igual" de "quedó en otro color". Eso es lo que manda un área a
 * revisión.
 */

/* ── 1. Agrupar los tonos del arte ───────────────────────────────────────── */

/** Dos colores separados por menos que esto son EL MISMO tono para efectos de
 *  hilo. En distancia euclidiana RGB (0–441).
 *
 *  Por qué existe: un degradado o el antialiasing de un borde producen decenas
 *  de tonos que ninguna máquina va a bordar por separado. Sin agrupar, un logo
 *  de tres colores llega con cuarenta renglones y la colaboradora los borra uno
 *  por uno, que es exactamente lo que hoy hace contra el ERP.
 *
 *  Por qué 24: es aproximadamente el 5 % del rango. Debajo de eso se cuelan
 *  tonos de antialiasing; arriba empiezan a fundirse colores que el ojo sí
 *  distingue sobre tela. No sale del ERP —el ERP no agrupa, por eso falla— y
 *  por eso es una constante con nombre y no un número suelto. */
export const UMBRAL_AGRUPACION_DE_TONOS = 24;

export type TonoDelArte = {
  /** El color representativo del grupo: el más poblado, no el promedio. Promediar
   *  un grupo inventa un color que no está en el arte. */
  color: Rgb;
  /** Píxeles muestreados que cayeron en este grupo. */
  poblacion: number;
  /** Cuántos colores de la paleta original se fundieron aquí. */
  tonosFundidos: number;
};

/** Agrupa la paleta cruda en tonos. Conserva el orden del ERP —población ×
 *  volumen descendente—, así que el primer tono sigue siendo el dominante. */
export function agruparTonos(
  paleta: readonly ColorCuantizado[],
  umbral = UMBRAL_AGRUPACION_DE_TONOS,
): TonoDelArte[] {
  const grupos: TonoDelArte[] = [];
  for (const c of paleta) {
    const cerca = grupos.find((g) => distanciaRgb(g.color, c.color) <= umbral);
    if (cerca) {
      cerca.poblacion += c.poblacion;
      cerca.tonosFundidos += 1;
      continue;
    }
    grupos.push({ color: c.color, poblacion: c.poblacion, tonosFundidos: 1 });
  }
  return grupos;
}

/* ── 2. Qué tan seguro está el sistema ───────────────────────────────────── */

/** sRGB → Lab D65. Solo para medir distancia perceptual; el color que se dibuja
 *  y la clave que se propone siguen saliendo del RGB del catálogo. */
function aLab(c: Rgb): [number, number, number] {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [lin(c.r), lin(c.g), lin(c.b)];
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** CIE76. Es la más simple de las perceptuales y basta para lo que se usa aquí:
 *  separar "quedó igual" de "quedó en otro color". */
export function distanciaPerceptual(a: Rgb, b: Rgb): number {
  const [l1, a1, b1] = aLab(a);
  const [l2, a2, b2] = aLab(b);
  return Math.sqrt((l1 - l2) ** 2 + (a1 - a2) ** 2 + (b1 - b2) ** 2);
}

/** Debajo de esto la diferencia es de matiz y nadie la va a notar sobre tela. */
export const DELTA_E_IMPERCEPTIBLE = 2.3;
/** Arriba de esto ya es otro color, y el área se manda a revisión. */
export const DELTA_E_OTRO_COLOR = 12;

export type Confianza = "alta" | "media" | "baja";

export function confianzaDe(deltaE: number): Confianza {
  if (deltaE <= DELTA_E_IMPERCEPTIBLE) return "alta";
  if (deltaE <= DELTA_E_OTRO_COLOR) return "media";
  return "baja";
}

export const requiereRevision = (c: Confianza): boolean => c === "baja";

/* ── 3. La sugerencia ────────────────────────────────────────────────────── */

export type Sugerencia = {
  /** El color tal como está en el arte. */
  colorDelArte: Rgb;
  /** El hilo que propone el sistema, con la MISMA regla que el ERP. `null`
   *  cuando el catálogo está vacío: ahí no se inventa nada. */
  hilo: Hilo | null;
  /** Distancia perceptual entre el color del arte y el hilo propuesto. */
  deltaE: number;
  confianza: Confianza;
  poblacion: number;
};

/** El catálogo real no está cargado: `datos-reales/negocio/colores-hilo.json`
 *  tiene esquema y cero filas. Quien llame con un catálogo de prueba tiene que
 *  decirlo en pantalla; esta constante es el texto. */
export const MOTIVO_CATALOGO_DEMO =
  "El catálogo real de hilos de UNITAM no está cargado. Estas claves son de un catálogo de prueba y no se pueden mandar a producción.";

/** Una sugerencia por tono, nunca una sola por logotipo.
 *
 * Contra lo que hace hoy el ERP, que propone UN color y obliga a buscar el resto
 * a mano, uno por uno. */
export function sugerirHilos(
  tonos: readonly TonoDelArte[],
  catalogo: readonly Hilo[],
  cuantos = HILOS_SUGERIDOS_MAX,
): Sugerencia[] {
  const n = Math.min(Math.max(1, Math.trunc(cuantos)), HILOS_SUGERIDOS_MAX);
  return tonos.slice(0, n).map((t) => {
    const hilo = hiloMasCercano(t.color, catalogo);
    const rgb = hilo ? leerRgb(hilo.rgb) : null;
    const deltaE = rgb ? distanciaPerceptual(t.color, rgb) : Infinity;
    return {
      colorDelArte: t.color,
      hilo,
      deltaE,
      confianza: confianzaDe(deltaE),
      poblacion: t.poblacion,
    };
  });
}

/* ── 4. El mapa ──────────────────────────────────────────────────────────── */

export type OrigenDelHilo = "sugerido" | "manual";

/** Un área del logotipo.
 *
 * QUÉ ES UN ÁREA, y por qué solo hay un modo: el logotipo se guarda como PNG
 * plano (`src/lib/logo-imagen.ts`, `src/lib/estudio-logo.ts` trabajan sobre
 * `ImageData`). No hay capas ni trazos que separar. Así que un área es una
 * REGIÓN DE COLOR de la cuantización: la trabajadora toca sobre el logo y se
 * selecciona el tono contiguo que hay debajo. No se construye un segundo modo
 * para un formato que la plataforma no maneja. */
export type AreaDelLogo = {
  /** Identificador estable del área dentro de este logotipo. */
  id: string;
  /** El color del arte que define esta área. */
  color: Rgb;
  /** Qué tanto del dibujo ocupa, para señalar las huérfanas en la vista previa. */
  poblacion: number;
  /** Clave del hilo asignado. `null` = huérfana. */
  hiloClave: string | null;
  hiloNombre: string | null;
  hiloRgb: string | null;
  origen: OrigenDelHilo;
  /** Solo tiene sentido cuando `origen` es "sugerido". */
  confianza: Confianza | null;
  deltaE: number | null;
};

export type MapaDeHilos = {
  areas: AreaDelLogo[];
  confirmado: boolean;
  /** Si las claves salieron de un catálogo de prueba. Viaja hasta el papel. */
  catalogoDemo: boolean;
};

export const mapaVacio = (): MapaDeHilos => ({ areas: [], confirmado: false, catalogoDemo: true });

/** Nace de lo automático. La herramienta manual lo corrige después; no lo
 *  reemplaza. */
export function mapaDesdeSugerencias(
  sugerencias: readonly Sugerencia[],
  catalogoDemo: boolean,
): MapaDeHilos {
  return {
    areas: sugerencias.map((s, i) => ({
      id: `area-${i + 1}`,
      color: s.colorDelArte,
      poblacion: s.poblacion,
      hiloClave: s.hilo?.clave ?? null,
      hiloNombre: s.hilo?.nombre ?? null,
      hiloRgb: s.hilo?.rgb ?? null,
      origen: "sugerido" as const,
      confianza: s.hilo ? s.confianza : null,
      deltaE: s.hilo ? s.deltaE : null,
    })),
    confirmado: false,
    catalogoDemo,
  };
}

/** Asigna un hilo A MANO a un área. Varias áreas pueden llevar el mismo hilo.
 *
 * Cualquier cambio tumba la confirmación: un mapa confirmado describe un estado
 * concreto, y heredar la firma de un estado anterior sería evidencia falsa —el
 * mismo criterio que la vista previa del bordado. */
export function asignarHilo(mapa: MapaDeHilos, areaId: string, hilo: Hilo): MapaDeHilos {
  return {
    ...mapa,
    confirmado: false,
    areas: mapa.areas.map((a) =>
      a.id === areaId
        ? {
            ...a,
            hiloClave: hilo.clave,
            hiloNombre: hilo.nombre,
            hiloRgb: hilo.rgb,
            origen: "manual" as const,
            confianza: null,
            deltaE: null,
          }
        : a,
    ),
  };
}

/** Áreas visibles sin hilo. El mapa no se confirma mientras haya una. */
export const areasHuerfanas = (mapa: MapaDeHilos): AreaDelLogo[] =>
  mapa.areas.filter((a) => a.hiloClave == null);

export type FaltaEnElMapa = { id: string; que: string };

export function faltaParaConfirmar(mapa: MapaDeHilos): FaltaEnElMapa[] {
  const out: FaltaEnElMapa[] = [];
  if (mapa.areas.length === 0) {
    out.push({ id: "sin-areas", que: "Todavía no se leyeron los colores del logotipo." });
    return out;
  }
  const huerfanas = areasHuerfanas(mapa);
  if (huerfanas.length > 0) {
    out.push({
      id: "areas-sin-hilo",
      que:
        huerfanas.length === 1
          ? "Falta el hilo de un área del logotipo."
          : `Faltan los hilos de ${huerfanas.length} áreas del logotipo.`,
    });
  }
  const claves = new Set(mapa.areas.map((a) => a.hiloClave).filter((c): c is string => c != null));
  if (claves.size > HILOS_SUGERIDOS_MAX) {
    out.push({
      id: "muchos-hilos",
      que: `Un logotipo admite hasta ${HILOS_SUGERIDOS_MAX} colores de hilo. Van ${claves.size}.`,
    });
  }
  return out;
}

export const sePuedeConfirmar = (mapa: MapaDeHilos): boolean =>
  faltaParaConfirmar(mapa).length === 0;

/** UN tap para todo el conjunto, no uno por color.
 *
 * Confirmar el mapa NO confirma ni genera el bordado: los seis taps del flujo
 * con bordado siguen intactos y esto no es ninguno de ellos. */
export function confirmarMapa(mapa: MapaDeHilos): MapaDeHilos {
  if (!sePuedeConfirmar(mapa)) return mapa;
  return { ...mapa, confirmado: true };
}

/* ── 5. Deshacer ─────────────────────────────────────────────────────────── */

export type HistorialDeMapa = { pasos: MapaDeHilos[] };

export const historialNuevo = (inicial: MapaDeHilos): HistorialDeMapa => ({ pasos: [inicial] });

export const mapaActual = (h: HistorialDeMapa): MapaDeHilos => h.pasos[h.pasos.length - 1]!;

export const hayQueDeshacer = (h: HistorialDeMapa): boolean => h.pasos.length > 1;

/** Un paso por asignación, no por sesión. */
export const conPaso = (h: HistorialDeMapa, mapa: MapaDeHilos): HistorialDeMapa => ({
  pasos: [...h.pasos, mapa],
});

/** Devuelve el área a su estado previo —sugerido o vacío—, no la borra. */
export const deshacer = (h: HistorialDeMapa): HistorialDeMapa =>
  h.pasos.length > 1 ? { pasos: h.pasos.slice(0, -1) } : h;

/* ── 6. Buscar un hilo ───────────────────────────────────────────────────── */

const sinAcentos = (t: string): string =>
  t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

/** Busca en clave Y en nombre, por contención, igual que el ERP
 *  (`Spu_SolLogObtieneColoresHilo`: `cve_color like @cadterm or color like
 *  @cadterm`), y además tolera acentos y mayúsculas, que el ERP no.
 *
 *  Por eso "1018", "rojo" y "ROJO 10" caen en el mismo hilo: el nombre del hilo
 *  ES "Rojo 1018", así que el número vive en las dos columnas.
 *
 *  ALIAS. La carta IRIS está en inglés —FOXY RED, no "Rojo 1018"— pero la
 *  sucursal y el ERP dicen el color en español. Un hilo puede traer alias para
 *  que "rojo" encuentre lo que en la carta se llama RED. Los alias son una
 *  ayuda de búsqueda, no un dato del catálogo: no se muestran ni se mandan a
 *  producción.
 *
 *  Orden del ERP: por nombre, luego por clave. */
export function buscarHilo<T extends Hilo & { alias?: readonly string[] }>(
  catalogo: readonly T[],
  termino: string,
): T[] {
  const t = sinAcentos(termino);
  if (t === "") return [...catalogo].sort(ordenDelErp);
  return catalogo
    .filter(
      (h) =>
        sinAcentos(h.clave).includes(t) ||
        sinAcentos(h.nombre).includes(t) ||
        (h.alias ?? []).some((a) => sinAcentos(a).includes(t)),
    )
    .sort(ordenDelErp);
}

const ordenDelErp = (a: Hilo, b: Hilo): number =>
  a.nombre.localeCompare(b.nombre, "es") || a.clave.localeCompare(b.clave, "es");

/* ── 7. Lo que se lleva el NT ────────────────────────────────────────────── */

export type HiloNumerado = { clave: string; nombre: string; rgb: string; num: number };

/** El mapa por área es nuestro; `pvcatlogohil` sigue siendo una lista numerada.
 *  Se deriva por orden de primera aparición y sin repetir: dos áreas con el
 *  mismo hilo son un hilo, no dos. */
export function hilosParaElNt(mapa: MapaDeHilos): HiloNumerado[] {
  const vistos = new Map<string, HiloNumerado>();
  for (const a of mapa.areas) {
    if (a.hiloClave == null || vistos.has(a.hiloClave)) continue;
    vistos.set(a.hiloClave, {
      clave: a.hiloClave,
      nombre: a.hiloNombre ?? "",
      rgb: a.hiloRgb ?? "",
      num: vistos.size + 1,
    });
  }
  return [...vistos.values()];
}

/** Cuántas áreas corrigió una persona. Diseño necesita saber en qué confiar. */
export const areasCorregidasAMano = (mapa: MapaDeHilos): number =>
  mapa.areas.filter((a) => a.origen === "manual").length;

/** Áreas cuya sugerencia quedó lejos del color del arte. */
export const areasARevisar = (mapa: MapaDeHilos): AreaDelLogo[] =>
  mapa.areas.filter(
    (a) => a.origen === "sugerido" && a.confianza != null && requiereRevision(a.confianza),
  );
