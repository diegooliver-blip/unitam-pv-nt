/* EL VOCABULARIO DEL PROCESO DE HOY (v44 · P3, Diego 2026-11-30).
 *
 * «Algunos botones y secciones tienen títulos con palabras clave de versiones
 * anteriores, se debe de actualizar para que todo el proceso tenga lógica.»
 *
 * Un concepto, un término. Este módulo es la fuente de los textos de los
 * conceptos del glosario (`docs/glosario.md`): los componentes los leen de
 * aquí en vez de escribir su propia versión, y el barandal
 * (`evals/datos/reglas-vocabulario.ts`, `npm run datos:probar:vocabulario`)
 * falla si un término obsoleto vuelve a aparecer en un texto visible.
 *
 * Reglas de redacción: tuteo cortés, frases cortas, botones verbo + objeto,
 * los títulos dicen dónde estás, mayúscula sólo al inicio. Los nombres de
 * identificadores, testids y claves de datos (`carrito-partida`,
 * `Partida.express`, `vaciar-carrito`…) NO cambian: no se ven.
 */

/** Textos de los conceptos del glosario. */
export const TEXTOS = {
  /** El panel donde se juntan las prendas (antes «Carrito»). */
  pedido: {
    nombre: "Pedido",
    abrir: "Ver el pedido",
    cerrar: "Cerrar el pedido",
    vaciar: "Vaciar pedido",
    vaciado: "Se vació el pedido.",
    agregar: "Agregar al pedido",
    verYContinuar: "Ver pedido y continuar",
    seguirAgregando: "Seguir agregando",
    quitar: (prenda: string) => `Quitar ${prenda} del pedido`,
    agregado: (prenda: string, piezas: number) =>
      `Agregado al pedido · ${prenda} · ${piezas} ${piezas === 1 ? "pieza" : "piezas"}`,
    vacioTitulo: "Todavía no hay prendas en el pedido",
  },
  /** El elemento que se borda; la técnica es «bordado». */
  logotipo: {
    nombre: "Logotipo",
    personalizar: "Personalizar logotipo",
    /** El botón del pie del pedido cuando hay prendas que esperan su logotipo. */
    personalizarFaltan: (n: number) =>
      `Personalizar logotipo (${n} ${n === 1 ? "falta" : "faltan"})`,
    numero: (n: number) => `Logotipo ${n}`,
  },
  /** La marca de entrega rápida del ERP (`@pSuperFast`). Diego, 2026-11-30:
   *  «el pedido se llama super fast» (antes «Super Fast», 2026-10-08). */
  fast: {
    nombre: "Super Fast",
  },
  /** Procedencia honesta, en lenguaje de mostrador. Nunca «DEMO». */
  procedencia: {
    porConfirmar: "por confirmar",
    porConfirmarDetalle: (que: string) =>
      `${que}: dato por confirmar, todavía sin fuente de UNITAM.`,
    precioEstimado: "precio estimado",
    fotoDeReferencia: "foto de referencia",
  },
  /** Los dos momentos del pedido. */
  momentos: {
    armar: "Armar",
    cerrar: "Cerrar",
    inicio: "Inicio",
  },
} as const;

/** Un término que ya no se usa en un texto visible. `patron` se busca en el
 *  texto que ve la persona (no en identificadores). */
export interface TerminoObsoleto {
  concepto: string;
  patron: RegExp;
  usar: string;
}

/** Palabra completa también junto a letras con acento: el «\b» de JavaScript
 *  trata «á» como separador y encontraría «logo» dentro de «catálogo». */
const palabra = (fuente: string, banderas = "i"): RegExp =>
  new RegExp(String.raw`(?<![\p{L}\p{N}_])(?:${fuente})(?![\p{L}\p{N}_])`, `${banderas}u`);

export const TERMINOS_OBSOLETOS: readonly TerminoObsoleto[] = [
  { concepto: "Pedido", patron: palabra("carrito"), usar: "«Pedido»" },
  { concepto: "Pedido", patron: palabra("checkout"), usar: "«Cerrar» / «Pagar ahora»" },
  {
    concepto: "Personalizar logotipo",
    patron: palabra("personalizar (?:el )?bordado"),
    usar: "«Personalizar logotipo»",
  },
  {
    concepto: "Personalizar logotipo",
    patron: palabra("editar (?:el |un )?(?:bordado|logotipo nuevo)"),
    usar: "«Personalizar logotipo»",
  },
  {
    concepto: "Personalizar logotipo",
    patron: palabra("personaliza con tu logo"),
    usar: "«Personalizar logotipo»",
  },
  { concepto: "Logotipo", patron: palabra("logos?"), usar: "«logotipo»" },
  { concepto: "Super Fast", patron: palabra("express"), usar: "«Super Fast»" },
  { concepto: "Super Fast", patron: palabra("pedido fast"), usar: "«Super Fast»" },
  { concepto: "Procedencia", patron: palabra("DEMO|demo", ""), usar: "«por confirmar»" },
  { concepto: "Procedencia", patron: palabra("demostración"), usar: "«por confirmar»" },
  { concepto: "Inicio", patron: palabra("bienvenida"), usar: "«Inicio»" },
  {
    concepto: "Hoja de la prenda",
    patron: palabra("volver a la ficha"),
    usar: "«Atrás · Prendas»",
  },
  { concepto: "Editar logotipo", patron: palabra("portal(?! del SAT)"), usar: "«Editar logotipo»" },
  {
    concepto: "Pasos",
    patron: palabra("paso [0-9]"),
    usar: "el nombre del momento («Prendas», «Personalizar logotipo», «Cerrar»…)",
  },
  {
    concepto: "Pasos",
    patron: palabra(String.raw`cliente\s*→\s*prendas\s*→\s*bordado`),
    usar: "los momentos «Armar» y «Cerrar»",
  },
  {
    concepto: "Español",
    patron: palabra("preview|loading|submit|upload|cart|step"),
    usar: "la palabra en español",
  },
  {
    concepto: "Versión",
    patron: palabra("v[0-9]{2}", ""),
    usar: "nada: el número de versión no se ve",
  },
];

/** ¿Este texto visible trae un término obsoleto? Devuelve el primero. */
export function terminoObsoletoEn(texto: string): TerminoObsoleto | null {
  for (const t of TERMINOS_OBSOLETOS) if (t.patron.test(texto)) return t;
  return null;
}
