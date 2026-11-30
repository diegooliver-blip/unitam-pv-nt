import type { PrendaBuscable } from "@/lib/busqueda-semantica";

/* 40 CONSULTAS DE MOSTRADOR (v45 · búsqueda semántica).
 *
 * Escritas como las teclea una colaboradora en la tablet: sin acentos, en
 * palabras completas (no con las abreviaturas del ERP), con nombres de uso
 * («uniforme de cocina», «pijama quirúrgica») y con errores de dedo. Cada una
 * dice qué prenda REAL del catálogo es la correcta, por su descripción del ERP,
 * su familia o su género: es lo que se cuenta como acierto en los primeros 5.
 *
 * `tipo` sólo agrupa el reporte: «exacta» ya la resuelve el texto de hoy (que
 * no se rompa), «palabras» usa palabras completas donde el ERP abrevia,
 * «uso» describe para qué es, «dedo» trae un error de tecleo. */

export type Consulta = {
  q: string;
  tipo: "exacta" | "palabras" | "uso" | "dedo";
  es: (p: PrendaBuscable) => boolean;
};

const d = (p: PrendaBuscable) => p.descripcion.toUpperCase();
const re = (r: RegExp) => (p: PrendaBuscable) => r.test(d(p));
const dama = (p: PrendaBuscable) => p.genero === "Dama" || /\bDAMA\b/.test(d(p));
const caballero = (p: PrendaBuscable) => p.genero === "Caballero" || /\bCAB\b/.test(d(p));
const clase = (c: string) => (p: PrendaBuscable) => p.clase === c;
/** Sin nombre en el ERP (la descripción es el modelo): cuenta por su familia. */
const deFamilia = (c: string) => (p: PrendaBuscable) =>
  p.clase === c && p.descripcion.trim().toUpperCase() === p.sku;
const color = (c: RegExp) => (p: PrendaBuscable) => c.test(p.color.toUpperCase()) || c.test(d(p));

export const CONSULTAS: readonly Consulta[] = [
  // Ya las resuelve el texto de hoy: no se pueden romper.
  {
    q: "polo azul marino dama",
    tipo: "exacta",
    es: (p) => /POLO/.test(d(p)) && color(/AZUL MARINO/)(p) && dama(p),
  },
  { q: "filipina", tipo: "exacta", es: re(/FILIPINA/) },
  { q: "blusa bambu", tipo: "exacta", es: re(/BLUSA.*BAMB/) },
  { q: "dry action", tipo: "exacta", es: re(/DRY ACTION/) },
  { q: "camisa oxford", tipo: "exacta", es: re(/CAMISA.*OXFORD/) },
  {
    q: "playera negra caballero",
    tipo: "exacta",
    es: (p) => /PLAY/.test(d(p)) && color(/NEGRO/)(p) && caballero(p),
  },
  { q: "polo manga larga", tipo: "exacta", es: re(/POLO.*\bML\b|\bML\b.*POLO/) },
  { q: "camisa de vestir", tipo: "exacta", es: re(/CAMISA DE VESTIR/) },
  { q: "pescador", tipo: "exacta", es: re(/PESCADOR/) },
  { q: "polo rosa", tipo: "exacta", es: (p) => /POLO/.test(d(p)) && color(/ROSA/)(p) },

  // Palabras completas donde el ERP abrevia.
  { q: "camisa de mezclilla manga larga", tipo: "palabras", es: re(/CAMISA.*MEZCLILLA/) },
  { q: "overol con reflejante", tipo: "palabras", es: re(/OVEROL.*C\/CINT REF/) },
  { q: "bata de laboratorio", tipo: "palabras", es: re(/BATA LAB/) },
  { q: "pantalon de mezclilla", tipo: "palabras", es: re(/PANT.*MEZCLILLA/) },
  { q: "pantalon industrial", tipo: "palabras", es: re(/PANT IND/) },
  { q: "camisa industrial", tipo: "palabras", es: re(/CAMISA IND/) },
  { q: "playera cuello redondo", tipo: "palabras", es: re(/PLAY(ERA)? C\/RED/) },
  { q: "bata de doctor", tipo: "palabras", es: re(/BATA LARGA PARA DR/) },
  { q: "pantalon de dama", tipo: "palabras", es: (p) => /PANT/.test(d(p)) && dama(p) },
  { q: "overol sin reflejante", tipo: "palabras", es: re(/OVEROL.*S\/CINT REF/) },

  // Para qué es, no cómo se llama.
  { q: "uniforme de cocina", tipo: "uso", es: re(/FILIPINA|MANDIL|CHEF|CASACA|TURBANTE/) },
  {
    q: "uniforme de enfermera",
    tipo: "uso",
    es: (p) => clase("PT_HOSPITA")(p) || /ENFERMERA/.test(d(p)),
  },
  {
    q: "pijama quirurgica",
    tipo: "uso",
    es: (p) => /QUIR[UÚ]RGICO/.test(d(p)) || deFamilia("PT_HOSPITA")(p),
  },
  { q: "gorro de cocinero", tipo: "uso", es: re(/GORRO CHEF|TURBANTE/) },
  { q: "mandil para mesero", tipo: "uso", es: re(/MANDIL.*MESERO|MESERO.*MANDIL/) },
  { q: "chamarra impermeable", tipo: "uso", es: re(/PLASTIFICAD|RESISTENTE AL AGUA|ROMPEVIENTOS/) },
  { q: "overol antiflama", tipo: "uso", es: re(/IGNIFUG/) },
  { q: "botas de seguridad", tipo: "uso", es: (p) => clase("PT_CALZADO")(p) },
  { q: "sudadera con capucha", tipo: "uso", es: re(/SUDADERA/) },
  { q: "uniforme de camarista", tipo: "uso", es: re(/CAMARISTA/) },
  { q: "cachucha", tipo: "uso", es: (p) => clase("PT_GORRA")(p) },
  { q: "delantal", tipo: "uso", es: re(/MANDIL/) },
  { q: "short de caballero", tipo: "uso", es: re(/BERMUDA/) },
  {
    q: "uniforme medico",
    tipo: "uso",
    es: (p) => clase("PT_HOSPITA")(p) || /BATA LARGA PARA DR/.test(d(p)),
  },

  // Errores de dedo.
  { q: "plaera", tipo: "dedo", es: (p) => /PLAY/.test(d(p)) || deFamilia("PT_PLAYERA")(p) },
  { q: "chamara", tipo: "dedo", es: (p) => /CHAMARRA/.test(d(p)) || deFamilia("PT_CHAMARR")(p) },
  { q: "filipna", tipo: "dedo", es: re(/FILIPINA/) },
  { q: "overrol", tipo: "dedo", es: clase("PT_OVEROL") },
  { q: "camiza oxford", tipo: "dedo", es: re(/CAMISA.*OXFORD/) },
  { q: "mezclila", tipo: "dedo", es: re(/MEZCLILLA/) },
];
