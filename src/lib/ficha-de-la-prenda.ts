import { materialLegible, nombreDeFamilia } from "@/lib/descripcion-breve";
import type { Prenda } from "@/lib/catalogo-oficial";

/* LA FICHA DE VENTA DE LA PRENDA (Diego, 2026-10-09: «que estén desplegados
 * los datos de la prenda persuadiendo al cliente, explicándole los
 * materiales, describiendo la prenda»).
 *
 * 459 de las 512 prendas no traen material, género ni manga en el catálogo,
 * pero la DESCRIPCIÓN del ERP sí los trae abreviados («CAMISA CASUAL ML
 * OXFORD USA IMPORTACION 60A/40P»). Aquí sólo se TRADUCEN esas abreviaturas;
 * la regla de `descripcion-breve.ts` sigue: ningún beneficio que la
 * descripción no diga («transpirable», «antimanchas»…) se escribe. Lo que
 * suena a venta sale de palabras del propio ERP: ABSORCIÓN HUMEDAD, STRETCH,
 * FOUR-WAY, IGNIFUGA, COOL, SOFT… Una abreviatura que no está en las tablas
 * de abajo no se adivina: simplemente no aparece. Puro. */

export type AtributoDeLaPrenda = { etiqueta: string; valor: string };
export type FichaDeLaPrenda = {
  /** Frase de venta armada sólo con atributos reales. */
  parrafo: string;
  /** Tela, composición, manga, para quién, uso. */
  atributos: AtributoDeLaPrenda[];
  /** Acabados y cualidades que la descripción del ERP nombra. */
  destacados: string[];
};

const TELA: Record<string, string> = {
  GAB: "gabardina",
  OXFORD: "oxford",
  OXFORD1: "oxford",
  MEZCLILLA: "mezclilla",
  MALLA: "malla",
  PIQUE: "piqué",
  POPELINA: "popelina",
  DRY: "tela dry",
  BAMBÚ: "fibra de bambú",
  BAMBU: "fibra de bambú",
};

const USO: Record<string, string> = {
  CASUAL: "casual",
  EJEC: "ejecutiva",
  VESTIR: "de vestir",
  IND: "industrial",
  QUIRURGICO: "quirúrgica",
  QUIRÚRGICO: "quirúrgica",
  CHEF: "para chef",
  MESERO: "para mesero",
  LAB: "de laboratorio",
  CAMARISTA: "para camarista",
  CONTRATISTA: "para contratista",
  MAQUILADORA: "para maquiladora",
};

/** Abreviaturas de la primera palabra de la descripción. */
const SUSTANTIVO: Record<string, string> = {
  PLAY: "playera",
  PANT: "pantalón",
  PANTALON: "pantalón",
  BORCEGUI: "borceguí",
};

/** Palabras del ERP que ya son una cualidad de la prenda. */
const DESTACADO: [RegExp, string][] = [
  [/\bABSORCI[OÓ]N\b/, "Absorbe la humedad"],
  [/\bFOUR-WAY\b/, "Elástica en cuatro direcciones"],
  [/\bSTRETCH\b/, "Tela con elasticidad (stretch)"],
  [/\bIGN[IÍ]FUGA\b/, "Tela ignífuga"],
  [/\bPLASTIFICAD[OA]\b/, "Acabado plastificado"],
  [/\bLIGERA\b/, "Tela ligera"],
  [/\bCOOL\b/, "Línea Cool"],
  [/\bSOFT\b/, "Línea Soft"],
  [/\bC\/CINT REF\b/, "Con cinta reflejante"],
  [/\bULTRA SUAVE\b/, "Ultra suave"],
  [/\bC\/CIERRE\b/, "Con cierre"],
  [/\bC\/BOL(SAS)?\b/, "Con bolsas"],
  [/\bBOT\s+OCULT\b/, "Botones ocultos"],
  [/\bC\/FORRO\b/, "Con forro"],
  [/\bC\/PUÑO\b/, "Con puño"],
  [/\bC\/VIVOS\b/, "Con vivos"],
  [/\bC\/GORRO\b/, "Con gorro"],
  [/\bCANGURERA\b/, "Bolsa canguro"],
  [/\bIMPORTACI[OÓ]N\b/, "Importación"],
];

/** Composición escrita en la descripción: «60A/40P», «100% ALG», «80/20 POL/ALG». */
export function composicionDeLaDescripcion(desc: string): string {
  const d = desc.toUpperCase();
  const par = /\b(\d{1,3})\/(\d{1,3})\s+(POL|ALG)\/(POL|ALG)\b/.exec(d);
  if (par) return materialLegible(`${par[1]}${par[3]}/${par[2]}${par[4]}`);
  const corta = /\b(\d{1,3}[AP]\/\d{1,3}[AP])\b/.exec(d);
  if (corta) return materialLegible(corta[1]!);
  const cien = /\b100%\s*(ALG|POL)\b/.exec(d);
  if (cien) return materialLegible(`100% ${cien[1]}`);
  return "";
}

function mangaDe(desc: string, manga: string): string {
  if (manga) return `Manga ${manga.toLowerCase()}`;
  if (/\bML\b|MANGA LARGA/.test(desc)) return "Manga larga";
  if (/\bMC\b|MANGA CORTA/.test(desc)) return "Manga corta";
  return "";
}

function publicoDe(desc: string, genero: string): string {
  if (/^(dama|caballero|unisex)$/i.test(genero))
    return genero[0]!.toUpperCase() + genero.slice(1).toLowerCase();
  if (/\bUNISEX\b/.test(desc)) return "Unisex";
  if (/\bDAMA\b|\bDRA\b/.test(desc)) return "Dama";
  if (/\bCAB\b|\bCABALLERO\b|\bDR\b/.test(desc)) return "Caballero";
  return "";
}

export function fichaDeLaPrenda(
  prenda: Pick<Prenda, "clase" | "genero" | "material" | "manga">,
  descripcion: string,
): FichaDeLaPrenda {
  const desc = descripcion.toUpperCase();
  const palabras = desc.split(/\s+/);
  const tela = palabras.map((p) => TELA[p]).find(Boolean) ?? "";
  const uso =
    palabras.map((p) => USO[p]).find(Boolean) ?? (/\bTIPO POLO\b/.test(desc) ? "tipo polo" : "");
  const composicion = materialLegible(prenda.material) || composicionDeLaDescripcion(desc);
  const manga = mangaDe(desc, prenda.manga);
  const publico = publicoDe(desc, prenda.genero);
  const familia = nombreDeFamilia(prenda.clase);
  const destacados = [...new Set(DESTACADO.filter(([re]) => re.test(desc)).map(([, t]) => t))];

  const atributos: AtributoDeLaPrenda[] = (
    [
      ["Tela", tela && tela[0]!.toUpperCase() + tela.slice(1)],
      ["Composición", composicion],
      ["Manga", manga],
      ["Para", publico],
      ["Estilo", uso && uso[0]!.toUpperCase() + uso.slice(1)],
    ] as const
  )
    .filter(([, v]) => v)
    .map(([etiqueta, valor]) => ({ etiqueta, valor }));

  /* La frase: «Camisa casual de manga larga para caballero, en oxford de
   * 60 % algodón y 40 % poliéster.» Sólo con lo que hay. El sustantivo es la
   * primera palabra de la descripción («PLAY» → playera); si la descripción
   * es sólo el SKU, la familia. */
  const primera = palabras[0] ?? "";
  const nombre = /\d/.test(primera)
    ? familia && !/sin clasificar/i.test(familia)
      ? familia
      : "Prenda"
    : (SUSTANTIVO[primera] ?? primera);
  const sujeto = [nombre.toLowerCase(), uso].filter(Boolean).join(" ");
  const partes = [
    manga && `de ${manga.toLowerCase()}`,
    publico && publico !== "Unisex" && `para ${publico.toLowerCase()}`,
    publico === "Unisex" && "unisex",
  ].filter(Boolean);
  const tejido = [tela && `en ${tela}`, composicion && `${tela ? "de " : "en "}${composicion}`]
    .filter(Boolean)
    .join(" ");
  const cuerpo = [sujeto, ...partes].join(" ") + (tejido ? `, ${tejido}` : "");
  const parrafo = `${cuerpo[0]!.toUpperCase()}${cuerpo.slice(1)}.`;
  return { parrafo, atributos, destacados };
}
