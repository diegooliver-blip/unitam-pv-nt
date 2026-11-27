import { POSICIONES, posicionesDelModelo, type PosicionDelCatalogo } from "@/lib/ajuste-logo";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { motivoSinPosiciones } from "@/lib/mapa-de-posiciones";

/* QUÉ POSICIONES ADMITE ESTA PRENDA · la puerta única.
 *
 * ── EL DEFECTO QUE ESTO CIERRA ─────────────────────────────────────────────
 *
 * `Paso3Bordado.tsx` montaba el estudio del bordado con el modelo ESCRITO A
 * MANO: `modelo="PLCGCCFJ62"`, un Polo Caballero concreto. Daba igual que el
 * cliente hubiera pedido una bata clínica, una filipina o una gorra: la medida
 * máxima, el aro, la clave de tamaño y EL PRECIO salían de las posiciones de
 * ese polo.
 *
 * El mismo valor existe en la ruta de demostración, y allá sí se llama
 * `MODELO_DEMO` (`AjusteDelLogotipo.tsx:70`). En el flujo real del pedido iba
 * sin etiqueta, así que nadie podía saber que estaba ahí.
 *
 * ── LO QUE NO SE PUEDE ARREGLAR DESDE AQUÍ, Y HAY QUE DECIRLO ──────────────
 *
 * Volcado real de `pvuPosicionPrenda` (2026-10-02): 5 782 posiciones de 113
 * tipos de prenda. Medido contra el catálogo de producto alcanza para 498 de
 * las 512 prendas; las otras 14 (7 de calzado, 6 hospitalarias JQCS…, 1 blusa)
 * no tienen ni una posición real. Antes del volcado eran 494 sin posiciones.
 *
 * Este módulo NO las inventa. Lo que hace es dejar de mentir: cuando la prenda
 * no tiene posiciones propias lo dice, nombra la prenda, y marca la medida
 * como no verificada para que la pantalla la enseñe así. El hueco está
 * declarado en `MASTER-DATOS-REALES.md §8 #1` y lo cierra el vaciado de
 * `pvuPosicionPrenda` para los demás tipos de prenda.
 *
 * ── Y LA TALLA IMPORTA ─────────────────────────────────────────────────────
 *
 * La medida de una posición no es un número: es un número POR TALLA. `03-CV`
 * (manga derecha a lo largo) admite aro de 11 cm en CH, 0M, 0L, XL y 2L, y de
 * 13 solo en 3L. Preguntar por la posición sin decir la talla solo puede
 * contestar con la menor —la única que se puede prometer sin saberla—, y eso
 * es lo que hace `POSICIONES_BORDADO`. Aquí, cuando la talla se conoce, se
 * contesta con la de verdad.
 */

/** El genérico con el que el catálogo de posiciones indexa: los primeros 10
 *  caracteres del SKU. Los 11 genéricos del volcado miden exactamente 10, y el
 *  SKU real mide 13 (modelo + color). */
export function genericoDeSku(sku: string): string {
  return sku.trim().toUpperCase().slice(0, 10);
}

/** De dónde salieron las posiciones que se están ofreciendo. */
export type OrigenDeLasPosiciones =
  /** Del catálogo real del ERP, para ESTA prenda. Es el único caso confiable. */
  | "catalogo-de-la-prenda"
  /** El ERP no tiene posiciones cargadas para esta prenda. No se ofrece
   *  ninguna medida como verificada. */
  | "sin-datos";

export type PosicionesDeLaPrenda = {
  posiciones: readonly PosicionDelCatalogo[];
  origen: OrigenDeLasPosiciones;
  /** Qué hay que saber antes de prometerle una medida al cliente. `null`
   *  cuando no hay nada que advertir. */
  aviso: string | null;
  /** `true` si la medida que salga de aquí NO está respaldada por el catálogo
   *  de esta prenda. La pantalla tiene que enseñarlo. */
  medidaSinVerificar: boolean;
  generico: string;
  /** La clase de prenda del catálogo (PT_PLAYERA, PT_BATA…), si se conoce. */
  clase: string | null;
  descripcion: string | null;
};

/** Las sublíneas que no son bordado: 05 es Impreso DTF y 09 Vinil Reflejante.
 *  `UscPosicionesEdit.cs:583-591` — «la sublinea Impreso DTF y Vinil
 *  Reflejante no acepta medidas en Diametros». No hay bastidor que montar. */
export const SUBLINEAS_QUE_NO_SE_BORDAN = ["05", "09"] as const;

/** La técnica de Gorra en el ERP. `UscManualMedidas.cs:615-635` exige que un
 *  logotipo de esta técnica lleve al menos una posición de clase PT_GORRA. */
export const TECNICA_GORRA = 5;

/** Lo que ve la colaboradora cuando la prenda no tiene catálogo de posiciones. */
export const AVISO_SIN_POSICIONES = "Esta prenda no tiene posiciones dadas de alta en el ERP.";

/** Qué posiciones admite esta prenda, dicho con todas sus letras.
 *
 *  `sku` es el SKU real de la partida, no un genérico ni un modelo de
 *  ejemplo. Si llega vacío se contesta «sin datos», que es la verdad. */
let calculandoMotivo = false;
type PrendaIndexada = { sku: string; clase: string; descripcion: string };
/* ÍNDICE POR SKU (rendimiento, 27-nov): el estudio pregunta por la prenda en
 * cada render y en cada arrastre; recorrer las ~600 prendas normalizando cada
 * SKU era la función más cara del paso 3. Se arma una vez; gana la primera
 * prenda con ese SKU, igual que `find`. */
let prendasPorSku: Map<string, PrendaIndexada> | null = null;
function prendaPorSku(sku: string): PrendaIndexada | undefined {
  if (!prendasPorSku) {
    prendasPorSku = new Map();
    for (const p of PRENDAS as readonly PrendaIndexada[]) {
      const k = p.sku.trim().toUpperCase();
      if (!prendasPorSku.has(k)) prendasPorSku.set(k, p);
    }
  }
  return prendasPorSku.get(sku.trim().toUpperCase());
}
export function posicionesDeLaPrenda(
  sku: string,
  opciones: { soloBordado?: boolean } = {},
): PosicionesDeLaPrenda {
  const generico = genericoDeSku(sku);
  const prenda = prendaPorSku(sku);
  const clase = prenda?.clase ?? null;
  const descripcion = prenda?.descripcion ?? null;

  const base = generico ? posicionesDelModelo(generico) : [];
  const posiciones = opciones.soloBordado
    ? base.filter((p) => !(SUBLINEAS_QUE_NO_SE_BORDAN as readonly string[]).includes(p.sublinea))
    : base;

  if (posiciones.length === 0) {
    /* El MOTIVO real (2026-11-18): sin tipo en el ERP, todas fuera del filtro
     * del NT… (`motivoSinPosiciones`, mapa-de-posiciones.ts), no sólo el aviso
     * genérico. Guarda de reentrada: el motivo vuelve a preguntar por la prenda. */
    let motivo: string | null = null;
    if (!calculandoMotivo) {
      calculandoMotivo = true;
      try {
        motivo = motivoSinPosiciones(sku);
      } finally {
        calculandoMotivo = false;
      }
    }
    return {
      posiciones: [],
      origen: "sin-datos",
      medidaSinVerificar: true,
      generico,
      clase,
      descripcion,
      /* «Esta prenda no tiene posiciones dadas de alta en el ERP» (Diego,
       * 2026-10-08): el estudio ya no ofrece genéricas en su lugar. */
      aviso:
        `${AVISO_SIN_POSICIONES} ` +
        (motivo ? `${motivo} ` : "") +
        `El catálogo de posiciones del ERP no tiene posiciones para ${descripcion ?? `el modelo ${generico || "(sin SKU)"}`}` +
        ` (volcado de pvuPosicionPrenda, 2026-10-02: ${coberturaDePosiciones().prendasConPosiciones} de ` +
        `${coberturaDePosiciones().prendasTotales} prendas cubiertas). ` +
        `La medida que se calcule aquí NO está verificada contra esta prenda: confírmala antes de cerrar.`,
    };
  }

  return {
    posiciones,
    origen: "catalogo-de-la-prenda",
    medidaSinVerificar: false,
    generico,
    clase,
    descripcion,
    aviso: null,
  };
}

/** La medida de una posición EN ESA TALLA, que es la que de verdad manda.
 *
 *  `null` cuando esa posición no tiene medida tabulada para esa talla — pasa:
 *  de las 131 posiciones, solo 20 están tabuladas en las nueve tallas, y 46
 *  solo en cinco. Devolver la de otra talla sería inventar. */
export function medidaEnTalla(
  posicion: PosicionDelCatalogo,
  talla: string,
): { anchoCm: number | null; altoCm: number | null; diametroCm: number | null } | null {
  const m = (posicion.medidas as Record<string, unknown>)[talla.trim().toUpperCase()] as
    { ancho?: number | null; alto?: number | null; diametro?: number | null } | undefined;
  if (!m) return null;
  return {
    anchoCm: m.ancho ?? null,
    altoCm: m.alto ?? null,
    diametroCm: m.diametro ?? null,
  };
}

/** `true` si esta posición cambia de medida según la talla. Solo 1 de las 131
 *  lo hace hoy (`03-CV`), pero el ERP modela la medida por talla y el día que
 *  llegue el vaciado completo serán muchas más. */
export function variaPorTalla(posicion: PosicionDelCatalogo): boolean {
  const vals = Object.values(posicion.medidas as Record<string, Record<string, number | null>>);
  if (vals.length < 2) return false;
  return (["ancho", "alto", "diametro"] as const).some(
    (c) => new Set(vals.map((v) => v[c] ?? null)).size > 1,
  );
}

/** Lo que el ERP rechazaría de esta elección de posiciones.
 *
 *  Hoy solo cubre la regla de gorra, que es la única del código del ERP que se
 *  puede comprobar con lo que tenemos. `UscManualMedidas.cs:615-635`. */
export function reparosDeLaEleccion(
  tecnica: number,
  elegidas: readonly PosicionDelCatalogo[],
): string[] {
  const reparos: string[] = [];
  if (tecnica === TECNICA_GORRA) {
    /* El ERP exige al menos una posición de gorra para esta técnica. Desde el
     * volcado real (2026-10-02) el catálogo sí trae posiciones de gorra (36),
     * pero una prenda que no es gorra no ofrece ninguna: decirlo antes de cobrar. */
    const hayGorra = elegidas.some((p) => /GORRA/i.test(p.descripcion));
    if (!hayGorra) {
      reparos.push(
        "El ERP exige al menos una posición de gorra para un logotipo de esta técnica, y " +
          "ninguna de las posiciones elegidas lo es. " +
          "Este logotipo se rechazaría al darlo de alta.",
      );
    }
  }
  return reparos;
}

/** Cuánto del catálogo de producto está cubierto por posiciones reales. Se
 *  calcula, no se escribe: el día que llegue el vaciado de las demás prendas,
 *  este número sube solo. */
type Cobertura = {
  prendasConPosiciones: number;
  prendasTotales: number;
  posicionesEnElCatalogo: number;
  tiposDePrendaCubiertos: string[];
};
let coberturaCalculada: Cobertura | null = null;
export function coberturaDePosiciones(): Cobertura {
  if (coberturaCalculada) return coberturaCalculada;
  const prendas = PRENDAS as readonly { sku: string }[];
  const conPos = prendas.filter((p) => posicionesDelModelo(genericoDeSku(p.sku)).length > 0);
  const tipos = new Set(
    (POSICIONES as readonly { tipoPrenda?: string }[])
      .map((p) => p.tipoPrenda ?? "")
      .filter(Boolean),
  );
  coberturaCalculada = {
    prendasConPosiciones: conPos.length,
    prendasTotales: prendas.length,
    posicionesEnElCatalogo: POSICIONES.length,
    tiposDePrendaCubiertos: [...tipos].sort(),
  };
  return coberturaCalculada;
}

/* ═══════════════════════════════════════════════════════════════════════════
 * LAS PARTES QUE LA PANTALLA NO OFRECÍA
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * El flujo rápido ofrece cinco encuadres —pecho izquierdo, pecho derecho,
 * espalda, manga y frente centrado— sacados por moda de las 131 posiciones
 * (`POSICIONES_PREVIA` en `bordado.ts`). Esa reducción tenía sentido: nadie
 * elige entre 131 claves de pie frente a un cliente.
 *
 * Pero se llevó por delante cuatro partes enteras de la prenda. CUELLO,
 * PUÑO, COSTADO y la PARTE BAJA DEL FRENTE existen en el catálogo del ERP, con
 * su medida y su instrucción de taller, y en la pantalla no se podían ni tocar.
 * Si alguien pedía un bordado en el cuello, no había dónde decirlo.
 *
 * Esto las devuelve, sin tocar las cinco de siempre: se añaden DESPUÉS, cada
 * una con su posición más usada del catálogo de ESA prenda. Nada se inventa —si
 * la prenda no tiene posiciones de cuello, no aparece el botón de cuello.
 */

import {
  clasificar,
  NOMBRE_DE_REGION,
  ORDEN_DE_REGIONES,
  type IdRegion,
} from "@/lib/regiones-de-bordado";

/** Las cinco que el flujo rápido ya ofrece por su cuenta. No se repiten. */
const YA_OFRECIDAS: readonly IdRegion[] = ["pecho", "espalda", "manga"];

export type ParteDeLaPrenda = {
  region: IdRegion;
  nombre: string;
  /** La posición más usada de esa región en esta prenda: la que se elige al
   *  tocar el botón. Su clave es la del catálogo real. */
  clave: string;
  descripcion: string;
  /** Cuántas posiciones de esa región tiene esta prenda. */
  cuantas: number;
  /** La medida representativa, en cm. `null` si no está tabulada. */
  maxCm: number | null;
  /** `true` si ninguna de sus posiciones se puede bordar (todas impresas). */
  soloImpreso: boolean;
};

/** Las partes de la prenda que el flujo rápido NO ofrece hoy, con su posición
 *  representativa. Vacío cuando la prenda no tiene posiciones propias. */
export function partesQueFaltan(sku: string): ParteDeLaPrenda[] {
  const todas = posicionesDeLaPrenda(sku).posiciones;
  if (todas.length === 0) return [];

  const porRegion = new Map<IdRegion, PosicionDelCatalogo[]>();
  for (const p of todas) {
    const { region } = clasificar(p.descripcion, p.especificacion ?? "");
    if (YA_OFRECIDAS.includes(region) || region === "sin-region") continue;
    const lista = porRegion.get(region) ?? [];
    lista.push(p);
    porRegion.set(region, lista);
  }

  const partes: ParteDeLaPrenda[] = [];
  for (const region of ORDEN_DE_REGIONES) {
    const lista = porRegion.get(region);
    if (!lista || lista.length === 0) continue;
    /* La representativa es la MÁS USADA del catálogo: es la que la sucursal
     * pide de verdad, no la primera que aparece en el archivo. */
    /* La representativa se elige por cuántas TALLAS tiene tabuladas: una
     * posición cubierta en las nueve es la que la sucursal usa de verdad; una
     * con cinco es un caso de borde. El catálogo derivado no trae el conteo de
     * usos, así que la cobertura de tallas es el mejor sustituto disponible. */
    const rep = [...lista].sort(
      (a, b) => Object.keys(b.medidas).length - Object.keys(a.medidas).length,
    )[0]!;
    const medidas = Object.values(rep.medidas as Record<string, Record<string, number | null>>);
    const primera = medidas[0];
    partes.push({
      region,
      nombre: NOMBRE_DE_REGION[region],
      clave: `${rep.linea}${rep.sublinea}${rep.clave}`,
      descripcion: rep.descripcion,
      cuantas: lista.length,
      maxCm: primera ? (primera["diametro"] ?? primera["ancho"] ?? null) : null,
      soloImpreso: lista.every((p) =>
        (SUBLINEAS_QUE_NO_SE_BORDAN as readonly string[]).includes(p.sublinea),
      ),
    });
  }
  return partes;
}
