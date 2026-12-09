/* POSICIÓN POCO USADA + LAS 3 AL SOLTAR (Diego, 9-dic-2026).
 *
 * (B) «Agrega una alarma de revisar posición en dado caso de que una posición
 * sea una posición poco usada, para evitar errores y confirmar 2 veces.»
 * (A) «Las primeras 3 que me salgan sean las ÚNICAS que me salgan… todas las
 * demás, escóndelas en un botón de "Más posiciones".»
 *
 * Módulo PURO. «Poco usada» es un DATO con procedencia, no una intuición:
 *
 *   FUENTE: datos-reales/derivados/uso-por-prenda-6m.json — COUNT(*) de
 *   pvPedKitLog por genérico de 10 + línea+sublínea+posición, 6 meses
 *   (2026-04-26 a 2026-10-26), sin PRUEBAS: 301 prendas, 423 118 bordados.
 *
 *   CRITERIO, en este orden:
 *   0. Una PRINCIPAL del tipo de prenda (`clavesPrincipalesDelTipo`, decisión
 *      «principales primero» del 18-nov) NUNCA es poco usada.
 *   1. PRENDA — si el genérico de 10 tiene ≥ MUESTRA_MINIMA bordados en la
 *      ventana: es poco usada si sus usos son < UMBRAL_DE_PARTE del total de
 *      la prenda (menos de 1 de cada 100; 0 usos también).
 *   2. CLASE — si la prenda no junta la muestra: lo mismo contra la suma de
 *      los genéricos de su clase del catálogo (`PRENDAS[].clase`; sin
 *      catálogo, la familia = 2 primeros caracteres del SKU).
 *   3. HUECO DECLARADO — ni la prenda ni su clase juntan la muestra: no hay
 *      frecuencia que sostenga nada; se aplica la regla más conservadora que
 *      los datos sí sostienen: «no es principal» ⇒ se pide revisarla.
 *
 *   POR QUÉ 1 % Y 30 (medido sobre el mismo JSON, 9-dic-2026): en las 201
 *   prendas con ≥ 30 bordados, 4 926 de 7 071 pares prenda×posición (70 %)
 *   quedan bajo el 1 % y juntos son 40 823 de 422 262 bordados (9.7 %): la
 *   alarma suena en ≈1 de cada 10 colocaciones históricas, no en todas. Con
 *   2 % serían 13 %; con 5 %, 22 %. Ya exentas las principales (eval):
 *   4 875 pares y 39 397 bordados (9.3 %). Las 100 prendas con < 30 bordados suman
 *   856 (0.2 %): ahí 1 % sería menos de un tercio de bordado, por eso caen a
 *   la clase. Cambiar el umbral = cambiar las dos constantes y la eval.
 *
 *   LO QUE LA PANTALLA RESALTA NO SUENA (9-dic-2026, cierre): las 3 que quedan
 *   en azul claro al soltar un logotipo son la recomendación de la pantalla;
 *   escoger una con `{ resaltada: true }` nunca pide confirmar (nivel
 *   «recomendada»). Sin esto la contradicción era la regla, no la excepción:
 *   medido en la eval sobre las zonas del ERP de las prendas con historial,
 *   casi todas tenían alguna de sus 3 primeras bajo el 1 %. La alarma queda
 *   para lo que está tras «Más posiciones» (y los demás caminos) y cumple el
 *   criterio.
 *
 *   EL TEXTO SE MIDE CONTRA EL TEXTO (mismo cierre). El JSON SÍ trae las
 *   posiciones de texto (pvPedKitLog guarda LG006A/LG007A con su cve_posic):
 *   363 claves, 31 639 de 423 118 bordados (7.5 %). Medidas contra TODOS los
 *   bordados de la prenda casi ninguna llega al 1 %: sonaba en 7 562 de sus
 *   31 639 colocaciones reales (24 %; hoy 781, 2.5 %; sólo logotipo: 31 835 de
 *   390 673, 8.1 %) y en 9 de cada 10 posiciones de texto
 *   que una prenda ofrece. Una posición de texto (la descripción del ERP dice
 *   NOM/CARGO/TEXTO, `esPosicionDeTexto`, la misma regla del NT) se compara
 *   sólo contra los bordados de TEXTO de la prenda; sin muestra, contra los de
 *   su clase; y sin dato NO suena (no hay con qué llamarla rara: el ERP la
 *   ofrece como normal para LG006A/LG007A). No aplica la regla conservadora
 *   del logotipo. */
import porPrendaJson from "../../../datos-reales/derivados/uso-por-prenda-6m.json";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { esPosicionDeTexto } from "@/lib/erp/textos-bordados";
import { posicionDelCatalogo } from "@/lib/menu-del-punto";
import { clavesPrincipalesDelTipo } from "@/lib/posicion-principal";

/** Menos de esta parte de los bordados de la prenda (o de su clase). */
export const UMBRAL_DE_PARTE = 0.01;
/** Bordados mínimos en la ventana para que un nivel opine. */
export const MUESTRA_MINIMA = 30;

export const FUENTE_DE_POCO_USADA =
  "REAL: COUNT(*) de pvPedKitLog por prenda y posición, 6 meses " +
  "(datos-reales/derivados/uso-por-prenda-6m.json)";

export type NivelDePocoUsada = "principal" | "recomendada" | "prenda" | "clase" | "sin-datos";

export type VeredictoDePosicion = {
  pocoUsada: boolean;
  /** Qué nivel decidió. `sin-datos` = hueco declarado (regla conservadora). */
  nivel: NivelDePocoUsada;
  /** Usos de la clave en el nivel que decidió; null sin datos o principal. */
  usos: number | null;
  /** Bordados totales del nivel que decidió; null sin datos o principal. */
  total: number | null;
  /** Texto corto para la pantalla, con su número. */
  motivo: string;
};

type Usos = Record<string, Record<string, number>>;
const META = porPrendaJson._meta as { pendiente: boolean; desde: string; hasta: string };
const POR_GENERICO = porPrendaJson.usos as Usos;

const sumar = (u: Record<string, number>) => Object.values(u).reduce((a, b) => a + b, 0);

let claseDeGenerico: Map<string, string> | null = null;
function claseDe(sku: string): string {
  if (!claseDeGenerico) {
    claseDeGenerico = new Map();
    for (const p of PRENDAS) {
      const g = p.sku.slice(0, 10).toUpperCase();
      if (p.clase && !claseDeGenerico.has(g)) claseDeGenerico.set(g, p.clase.trim().toUpperCase());
    }
  }
  const g = sku.trim().toUpperCase().slice(0, 10);
  return claseDeGenerico.get(g) ?? `FAMILIA:${g.slice(0, 2)}`;
}

let porClase: Map<string, Record<string, number>> | null = null;
function usosDeLaClase(clase: string): Record<string, number> {
  if (!porClase) {
    porClase = new Map();
    for (const [g, usos] of Object.entries(POR_GENERICO)) {
      const c = claseDe(g);
      const m = porClase.get(c) ?? {};
      for (const [k, n] of Object.entries(usos)) m[k] = (m[k] ?? 0) + n;
      porClase.set(c, m);
    }
  }
  return porClase.get(clase) ?? {};
}

const deCada = (usos: number, total: number, que = "bordados") =>
  usos === 0
    ? `sin un solo bordado de ${total.toLocaleString("es-MX")}`
    : `${usos.toLocaleString("es-MX")} de ${total.toLocaleString("es-MX")} ${que}`;

/** ¿La clave es una posición de TEXTO? La regla del NT: lo dice su descripción
 *  (`UscImagenPrendaPosicion.cs:295-309`). Sin posición en el catálogo, no. */
export function esClaveDeTexto(sku: string, clave: string): boolean {
  const p = posicionDelCatalogo(clave.trim().toUpperCase(), sku.trim().toUpperCase());
  return p ? esPosicionDeTexto(p.descripcion) : false;
}

const soloTexto = (g: string, usos: Record<string, number>) =>
  Object.fromEntries(Object.entries(usos).filter(([k]) => esClaveDeTexto(g, k)));

let textoPorClase: Map<string, Record<string, number>> | null = null;
function textoDeLaClase(clase: string): Record<string, number> {
  if (!textoPorClase) {
    textoPorClase = new Map();
    for (const [g, usos] of Object.entries(POR_GENERICO)) {
      const c = claseDe(g);
      const m = textoPorClase.get(c) ?? {};
      for (const [k, n] of Object.entries(soloTexto(g, usos))) m[k] = (m[k] ?? 0) + n;
      textoPorClase.set(c, m);
    }
  }
  return textoPorClase.get(clase) ?? {};
}

/** ¿La posición `clave` es poco usada en la prenda `sku`? Determinista: sólo
 *  depende del JSON de usos, del catálogo y de la tabla de principales. */
export function posicionPocoUsada(
  sku: string,
  clave: string,
  /** `resaltada`: la pantalla la ofrece como recomendada (las 3 al soltar). */
  opciones: { resaltada?: boolean } = {},
): VeredictoDePosicion {
  const S = sku.trim().toUpperCase();
  const C = clave.trim().toUpperCase();
  if (opciones.resaltada)
    return {
      pocoUsada: false,
      nivel: "recomendada",
      usos: null,
      total: null,
      motivo: "Es una de las posiciones que la pantalla recomienda al soltar.",
    };
  if (clavesPrincipalesDelTipo(S).has(C) || clavesPrincipalesDelTipo(sku).has(clave))
    return {
      pocoUsada: false,
      nivel: "principal",
      usos: null,
      total: null,
      motivo: "Es una posición principal de este tipo de prenda.",
    };
  const deTexto = esClaveDeTexto(S, C);
  const G = S.slice(0, 10);
  const niveles: ["prenda" | "clase", Record<string, number>][] = META.pendiente
    ? []
    : deTexto
      ? [
          ["prenda", soloTexto(G, POR_GENERICO[G] ?? {})],
          ["clase", textoDeLaClase(claseDe(S))],
        ]
      : [
          ["prenda", POR_GENERICO[G] ?? {}],
          ["clase", usosDeLaClase(claseDe(S))],
        ];
  for (const [nivel, usosDelNivel] of niveles) {
    const total = sumar(usosDelNivel);
    if (total < MUESTRA_MINIMA) continue;
    const usos = usosDelNivel[C] ?? 0;
    const pocoUsada = usos / total < UMBRAL_DE_PARTE;
    const donde = nivel === "prenda" ? "esta prenda" : "las prendas de su clase";
    return {
      pocoUsada,
      nivel,
      usos,
      total,
      motivo: `En ${donde}: ${deCada(usos, total, deTexto ? "textos bordados" : "bordados")} en 6 meses.`,
    };
  }
  /* Texto sin historial de texto: no hay dato que la llame rara; no suena. */
  if (deTexto)
    return {
      pocoUsada: false,
      nivel: "sin-datos",
      usos: null,
      total: null,
      motivo: "Posición de texto sin historial suficiente; el ERP la ofrece como normal.",
    };
  return {
    pocoUsada: true,
    nivel: "sin-datos",
    usos: null,
    total: null,
    motivo: "No es una posición principal y no hay historial suficiente de esta prenda.",
  };
}

/* ── (A) LAS 3 AL SOLTAR ─────────────────────────────────────────────────── */

/** Cuántas subposiciones quedan a la vista al soltar un logotipo. */
export const TOPE_AL_SOLTAR = 3;

/** Parte la lista YA ORDENADA (no se reordena nada aquí): las 3 primeras a la
 *  vista y el resto tras «Más posiciones». Si la posición `actual` del
 *  logotipo está entre las ocultas, nace desplegado. Con 3 o menos no hay
 *  botón (`ocultas` vacío). */
export function tresAlSoltar<T extends { clave: string }>(
  ordenadas: readonly T[],
  actual?: string | null,
): { visibles: T[]; ocultas: T[]; naceDesplegado: boolean } {
  const visibles = ordenadas.slice(0, TOPE_AL_SOLTAR);
  const ocultas = ordenadas.slice(TOPE_AL_SOLTAR);
  return {
    visibles,
    ocultas,
    naceDesplegado: actual != null && ocultas.some((x) => x.clave === actual),
  };
}

/* ── LO YA CONFIRMADO NO SE VUELVE A PREGUNTAR ───────────────────────────── */

/* Confirmada (o escogida de las resaltadas) una vez para esa partida + SKU +
 * clave, no vuelve a preguntar mientras el pedido siga en pantalla: mover el
 * bordado y regresarlo no repite la alarma. Vive en memoria (se va al
 * recargar); el id de la partida es único, así que no pasa de un pedido a otro. */
const confirmadas = new Set<string>();
const llaveDe = (partidaId: string, sku: string, clave: string) =>
  `${partidaId}|${sku.trim().toUpperCase()}|${clave.trim().toUpperCase()}`;

export function recordarPosicionConfirmada(partidaId: string, sku: string, clave: string) {
  confirmadas.add(llaveDe(partidaId, sku, clave));
}
export function posicionYaConfirmada(partidaId: string, sku: string, clave: string): boolean {
  return confirmadas.has(llaveDe(partidaId, sku, clave));
}
/** Sólo para pruebas: olvida lo confirmado. */
export function olvidarPosicionesConfirmadas() {
  confirmadas.clear();
}
