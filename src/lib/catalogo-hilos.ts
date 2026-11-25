import archivo from "@/../datos-reales/negocio/colores-hilo.json";
import { CATALOGO_DEMO } from "@/lib/hilos-demo";
import type { Hilo } from "@/lib/logo-compilador";

/* De dónde salen los hilos que ve la trabajadora.
 *
 * EL CATÁLOGO ES REAL: los 301 colores de la carta IRIS Poliseda / Ultrabrite
 * de UNITAM, con su clave de pedido y su nombre comercial. La misma clave que
 * el ERP guarda en `pvcatcolor.cve_color`. Que sea el mismo catálogo está
 * comprobado: 1018 es FOXY RED y 1254 es INTENSE WARM RED, que son exactamente
 * los dos hilos del caso de proceso-02 donde el ERP propuso el 1254 y la
 * colaboradora corrigió al 1018.
 *
 * PERO LA CARTA NO TRAE RGB. Trae la referencia Pantone impresa, que es otra
 * cosa. Y de ahí sale la distinción que ordena este archivo:
 *
 *  - BUSCAR Y ASIGNAR A MANO necesita clave y nombre. Eso lo tenemos, real y
 *    completo. La herramienta manual corre con el catálogo de verdad.
 *  - EMPAREJAR AUTOMÁTICAMENTE necesita el color. Eso NO lo tenemos, y
 *    convertir Pantone a RGB de memoria sería inventar el dato que decide de
 *    qué color se borda. Así que lo automático sigue sobre el catálogo de
 *    prueba, marcado, hasta que llegue el RGB.
 *
 * Son dos listas porque son dos capacidades distintas, y mezclarlas haría creer
 * que el sistema puede proponer un hilo IRIS cuando todavía no puede.
 */

type FilaDelArchivo = {
  clave: string;
  nombre: string;
  pantone: string | null;
  valorColor: string | null;
  /** De dónde salió el rgb (hoy: «ERP pvcatcolor 2026-10-02»). */
  valorColorOrigen?: string;
  /** El motivo si el rgb del ERP contradice su propio nombre. */
  rgbSospechoso?: string | null;
  /** `true` = RGB ESTIMADO (orden de Diego 2026-10-07), no del ERP. */
  colorEstimado?: boolean;
  colorEstimadoDe?: "pantone" | "nombre";
  /** cve_color es la clave INTERNA del ERP, no la IRIS. */
  erp?: { cveColor: string; nombre: string; activo: boolean };
  disponible: boolean;
  revisionHumana: string;
  posicionCarta?: string;
};

/* El puente de idioma, y por qué hace falta.
 *
 * La carta IRIS imprime los nombres en inglés. La sucursal los dice en español:
 * en proceso-02 la colaboradora buscó "rojo 1018" y "naranja 1254", que en la
 * carta son FOXY RED e INTENSE WARM RED. Sin este puente, buscar "rojo" no
 * encuentra un solo hilo de los 298 y la herramienta no sirve en mostrador.
 *
 * ESTO NO ES UN DATO DEL CATÁLOGO: es una ayuda de búsqueda. No se muestra, no
 * se imprime y no viaja a producción; lo que se pide sigue siendo la clave
 * IRIS. Y no reemplaza al nombre en español que guarda el ERP en
 * `pvcatcolor.color`, que sigue pendiente (#19).
 */
const EN_ESPANOL: Readonly<Record<string, readonly string[]>> = {
  RED: ["rojo"],
  PINK: ["rosa", "rosado"],
  ROSE: ["rosa"],
  BLUE: ["azul"],
  NAVY: ["azul marino", "marino"],
  GREEN: ["verde"],
  YELLOW: ["amarillo"],
  ORANGE: ["naranja", "anaranjado"],
  PURPLE: ["morado", "purpura"],
  GREY: ["gris"],
  GRAY: ["gris"],
  BLACK: ["negro"],
  WHITE: ["blanco"],
  BROWN: ["cafe", "marron"],
  BEIGE: ["beige"],
  GOLD: ["oro", "dorado"],
  SILVER: ["plata", "plateado"],
  TAN: ["camel", "tostado"],
  TEAL: ["verde azulado"],
  AQUA: ["aqua", "turquesa"],
  TURQUOISE: ["turquesa"],
  LILAC: ["lila"],
  LAVENDAR: ["lavanda"],
  LAVENDER: ["lavanda"],
  VIOLET: ["violeta"],
  MAROON: ["guinda", "vino"],
  WINE: ["vino"],
  BURGANDY: ["borgona", "vino"],
  CHERRY: ["cereza"],
  MINT: ["menta"],
  LIME: ["lima"],
  CREME: ["crema"],
  IVORY: ["marfil"],
  COPPER: ["cobre"],
  BRONZE: ["bronce"],
  CHARCOAL: ["carbon"],
  FLESH: ["piel"],
  SKY: ["cielo"],
};

/** Los alias en español de un nombre de la carta. Se arman por palabra, así que
 *  DARK PINE GREEN trae "verde" y LT. TAN trae "camel". */
function aliasDe(nombre: string): string[] {
  const salida = new Set<string>();
  for (const palabra of nombre.toUpperCase().split(/[^A-Z]+/)) {
    for (const a of EN_ESPANOL[palabra] ?? []) salida.add(a);
  }
  return [...salida];
}

export type HiloDelCatalogo = Hilo & {
  /** Términos en español que también encuentran este hilo. Ayuda de búsqueda. */
  alias: readonly string[];
  pantone: string | null;
  disponible: boolean;
  /** `true` cuando la transcripción de la carta dejó algo en duda. */
  dudoso: boolean;
  posicionCarta: string | null;
  /** El motivo si el rgb del ERP contradice su nombre; no entra al automático. */
  rgbSospechoso: string | null;
  /** `true` cuando el rgb es ESTIMADO (por Pantone o por nombre, orden de Diego
   *  2026-10-07): se muestra con AVISO_COLOR_ESTIMADO y se confirma en el NT.
   *  No entra al emparejamiento automático. */
  colorEstimado: boolean;
  /** Nombre en español y clave interna del ERP, cuando el hilo está en pvcatcolor. */
  erp: { cveColor: string; nombre: string; activo: boolean } | null;
};

const FILAS = (archivo.colores ?? []) as FilaDelArchivo[];

/** Una clave con `?` viene de una lectura dudosa de la carta y no se puede
 *  pedir: mandarla a producción sería pedir un hilo que quizá no existe. */
const clavePedible = (c: string): boolean => c.trim() !== "" && !c.includes("?");

/** El catálogo para BUSCAR y ASIGNAR A MANO. Real, 301 renglones menos los que
 *  la carta dejó sin clave legible. */
export const CATALOGO_PARA_BUSCAR: readonly HiloDelCatalogo[] = FILAS.filter(
  /* SÓLO LOS DADOS DE ALTA EN pvcatcolor (orden de Diego, 2026-11-04): un hilo
   * IRIS sin renglón activo en el ERP no se ofrece. Reemplaza la del 07-oct
   * (mostrar los 188 con color estimado). */
  (f) => clavePedible(f.clave) && !!f.erp && f.erp.activo !== false,
).map((f) => ({
  clave: f.clave,
  nombre: f.nombre === "?" ? `(nombre ilegible en la carta) ${f.clave}` : f.nombre,
  /* `rgb` sale de pvcatcolor del ERP cruzado por clave IRIS. Si el ERP no
   * tiene ese hilo, desde el 2026-10-07 (orden de Diego) lleva un rgb
   * ESTIMADO por su Pantone o su nombre, marcado `colorEstimado`: sirve para
   * verlo, no para emparejar, y se confirma en el NT. */
  rgb: f.valorColor ?? "",
  alias: [...aliasDe(f.nombre), ...(f.erp ? [f.erp.nombre.toLowerCase()] : [])],
  pantone: f.pantone,
  disponible: f.disponible,
  dudoso: f.revisionHumana === "obligatoria_ilegible",
  posicionCarta: f.posicionCarta ?? null,
  rgbSospechoso: f.rgbSospechoso ?? null,
  colorEstimado: f.colorEstimado === true,
  erp: f.erp ?? null,
}));

/** EL NOMBRE QUE VE LA SUCURSAL: el español de `pvcatcolor.color` del ERP
 *  («ROSA 1000»); sin renglón en el ERP, el de la carta. Lo usan el estudio de
 *  hilos y el texto bordado: un solo nombre por hilo en toda la plataforma. */
export const nombreDelHilo = (h: HiloDelCatalogo): string => h.erp?.nombre ?? h.nombre;

/** Solo los que se pueden pedir hoy. Los cuatro tachados a mano en la carta
 *  siguen listados, pero aparte: que un hilo exista no quiere decir que haya. */
export const HILOS_DISPONIBLES: readonly HiloDelCatalogo[] = CATALOGO_PARA_BUSCAR.filter(
  (h) => h.disponible,
);

/** El catálogo para EMPAREJAR AUTOMÁTICAMENTE. Solo entra el hilo que trae su
 *  color: sin RGB no hay nada que comparar contra el arte. Y tampoco el de RGB
 *  SOSPECHOSO (criterio en colores-hilo.json): el ERP se equivoca mucho, y un
 *  color que contradice su nombre propondría el hilo equivocado. */
export const CATALOGO_PARA_EMPAREJAR: readonly Hilo[] = CATALOGO_PARA_BUSCAR.filter(
  (h) =>
    h.rgb !== "" && !h.colorEstimado && h.disponible && !h.rgbSospechoso && h.erp?.activo !== false,
).map((h) => ({ clave: h.clave, nombre: h.nombre, rgb: h.rgb }));

/** Lo que la pantalla dice junto a un hilo de color ESTIMADO (orden de Diego
 *  2026-10-07). */
export const AVISO_COLOR_ESTIMADO = "Algunos colores pueden variar un poco: se confirman en el NT.";
export const CUANTOS_COLOR_ESTIMADO = CATALOGO_PARA_BUSCAR.filter((h) => h.colorEstimado).length;

/** `true` cuando el automático puede correr sobre el catálogo real. */
export const SE_PUEDE_EMPAREJAR = CATALOGO_PARA_EMPAREJAR.length > 0;

/** Lo que usa la sugerencia automática: el real si ya tiene color, el de prueba
 *  si no. Quien lo use está obligado a decir cuál está usando. */
export const CATALOGO_SUGERENCIA: readonly Hilo[] = SE_PUEDE_EMPAREJAR
  ? CATALOGO_PARA_EMPAREJAR
  : CATALOGO_DEMO;

/* ═══════════════════════════════════════════════════════════════════════════
 * LAS CLAVES DE PRUEBA QUE SE PARECEN A CLAVES REALES
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `hilos-demo.ts` inventa doce hilos para que el emparejamiento automático
 * pueda correr mientras la carta no traiga los RGB. Eso está bien y está
 * declarado. Lo que NO estaba dicho es que sus claves no son claves libres:
 * SIETE de las doce existen en la carta IRIS real y ahí significan otro color.
 *
 *   1000  el demo la llama «Negro»    · la carta dice SPECIAL PINK
 *   1005  el demo la llama «Blanco»   · la carta dice SOFT TAN
 *   1147  el demo la llama «Verde»    · la carta dice SOFT CHOCOLATE
 *
 * Esas tres son las caras. Las otras cuatro (1018, 1254, 1026, 1218) casi
 * aciertan el tono —1018 es FOXY RED y el demo la llama «Rojo 1018»— porque los
 * dos primeros renglones reproducen a propósito el caso real de proceso-02.
 *
 * POR QUÉ IMPORTA. Una sugerencia demo aceptada escribe su clave en el pedido,
 * y esa clave es la que el taller va a pedir. «Bordar con el 1000» es negro
 * para quien leyó la pantalla y rosa para quien tiene la carta en la mano.
 *
 * ESTO NO CAMBIA NINGUNA CLAVE. Renombrarlas rompería la reproducción del caso
 * de proceso-02, que es la prueba que importa. Lo que hace es permitir que
 * quien las use lo diga. */

/** Las claves del catálogo de prueba que TAMBIÉN existen en la carta IRIS, con
 *  lo que cada una significa en cada lado. Se calcula: si algún día se corrigen
 *  las claves demo, esto se vacía solo. */
export const COLISIONES_CON_LA_CARTA: readonly {
  clave: string;
  enElDemo: string;
  enLaCarta: string;
}[] = CATALOGO_DEMO.flatMap((d) => {
  const real = FILAS.find((f) => f.clave === d.clave);
  return real ? [{ clave: d.clave, enElDemo: d.nombre, enLaCarta: real.nombre }] : [];
});

/** Las claves de prueba que NO existen en la carta: si una de estas llega al
 *  taller, no hay hilo que pedir. */
export const CLAVES_DEMO_FANTASMA: readonly string[] = CATALOGO_DEMO.filter(
  (d) => !FILAS.some((f) => f.clave === d.clave),
).map((d) => d.clave);

/** Qué significa esta clave en la carta real, si el nombre que trae viene del
 *  catálogo de prueba y NO coincide. `null` cuando no hay nada que advertir. */
export function avisoDeClaveDemo(clave: string): string | null {
  const c = COLISIONES_CON_LA_CARTA.find((x) => x.clave === clave);
  if (c) {
    return `La clave ${c.clave} sale del catálogo de prueba como «${c.enElDemo}», pero en la carta IRIS real es ${c.enLaCarta}. No la mandes al taller sin verificarla en la carta.`;
  }
  if (CLAVES_DEMO_FANTASMA.includes(clave)) {
    return `La clave ${clave} sale del catálogo de prueba y no existe en la carta IRIS real: no hay hilo que pedir con ese número.`;
  }
  return null;
}

/** La clave que el NT guarda para un hilo NO es la IRIS de la carta: es el
 *  `cve_color` interno de `pvcatcolor` (01, 17…). `Spu_SolLogInsertaHilos.sql`
 *  inserta `ClaveHilo` como VARCHAR(2) en `pvcatlogohil.cve_color`, y
 *  `spu_ImpresionLogotipos_Rpt.sql:148` lo cruza con `pvcatcolor.cve_color`.
 *  Una IRIS de 4 dígitos ahí se trunca a «10». `null` cuando el hilo no está
 *  en el volcado de pvcatcolor: se declara, no se inventa. */
const CVE_COLOR_POR_IRIS = new Map(
  FILAS.filter((f) => f.erp?.cveColor).map((f) => [f.clave.trim(), f.erp!.cveColor.trim()]),
);
/** La vuelta: cve_color de pvcatcolor → IRIS. Un pedido leído del ERP
 *  («Comprar otra vez», bridge/historial.ts) trae el color como cve_color
 *  («76» = IRIS 1000 ROSA en PB 10653), no como IRIS. El cruce es 1 a 1 (113
 *  cve_color sin repetir y ninguno choca con una clave IRIS). */
const IRIS_POR_CVE_COLOR = new Map([...CVE_COLOR_POR_IRIS].map(([iris, cve]) => [cve, iris]));
export const irisDeCveColor = (cveColor: string): string | null =>
  IRIS_POR_CVE_COLOR.get(cveColor.trim()) ?? null;
/** IRIS → cve_color. Si la clave YA es un cve_color de pvcatcolor (viene del
 *  ERP), se devuelve tal cual: el hilo SÍ tiene cve_color y decir «sin
 *  cve_color» sería un aviso falso (hilo 76, PB 10653, 2026-11-14). */
export const cveColorDelErp = (claveIris: string): string | null => {
  const k = claveIris.trim();
  return CVE_COLOR_POR_IRIS.get(k) ?? (IRIS_POR_CVE_COLOR.has(k) ? k : null);
};

export const CUANTOS_HILOS_REALES = CATALOGO_PARA_BUSCAR.length;
export const CUANTOS_DISPONIBLES = HILOS_DISPONIBLES.length;
export const CUANTOS_CON_COLOR = CATALOGO_PARA_EMPAREJAR.length;

export const NOMBRE_DEL_CATALOGO: string = archivo.catalogo ?? "catálogo de hilos";

/** Lo que la pantalla tiene que decir sobre la búsqueda manual. */
export const AVISO_BUSQUEDA = `Catálogo real de UNITAM: ${CUANTOS_HILOS_REALES} hilos ${NOMBRE_DEL_CATALOGO}, ${CUANTOS_DISPONIBLES} disponibles.`;

/** Lo que la pantalla tiene que decir sobre la sugerencia automática. Vacío
 *  cuando ya corre sobre el catálogo real. */
export const AVISO_SUGERENCIA = SE_PUEDE_EMPAREJAR
  ? CUANTOS_CON_COLOR < CUANTOS_DISPONIBLES
    ? `La sugerencia automática compara contra ${CUANTOS_CON_COLOR} de ${CUANTOS_DISPONIBLES} hilos: los demás no traen valor de color del ERP, o el que traen contradice su nombre. Esos se buscan por clave o nombre.`
    : ""
  : `Los hilos sugeridos son de prueba: la carta IRIS aún no trae el valor de color de sus ${CUANTOS_HILOS_REALES} hilos. Si buscas un hilo por clave o color, ese sí es real.`;
