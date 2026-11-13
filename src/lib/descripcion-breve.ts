import { CLASE_PENDIENTE, NOMBRE_CLASE, type Prenda } from "@/lib/catalogo-oficial";

/* LA DESCRIPCIÓN BREVE DE LA FICHA (v41 · 7-H).
 *
 * El catálogo oficial no trae descripción comercial: `descripcion` es el
 * nombre del modelo. Así que la frase se ARMA solo con los atributos reales
 * del producto —familia, género, material y manga— y se declara generada
 * (`generada: true`) para que alguien la revise. Nada de «transpirable»,
 * «resistente» ni «antimanchas»: ninguna fuente de UNITAM lo dice, y un
 * atributo que no está en los datos no se escribe.
 *
 * Si algún día el producto trae texto comercial real, entra por
 * `comercial` y gana sin marca de generada. */

export const LARGO_MAXIMO_DESCRIPCION = 120;

/* Los códigos de composición tal como vienen en los SKUs del ERP. Solo se
 * traducen las abreviaturas sin ambigüedad; lo demás se deja literal. */
const FIBRA: Record<string, string> = {
  A: "algodón",
  ALG: "algodón",
  P: "poliéster",
  POL: "poliéster",
};

/** «50P/50A» → «50 % poliéster y 50 % algodón»; «100% ALG» → «100 % algodón». */
export function materialLegible(material: string): string {
  const m = material.trim();
  if (!m) return "";
  const partes = m.split("/").map((x) => x.trim());
  const leidas = partes.map((p) => {
    const r = /^(\d{1,3})\s*%?\s*([A-Z]+)$/i.exec(p);
    const fibra = r ? FIBRA[r[2]!.toUpperCase()] : undefined;
    return r && fibra ? `${r[1]} % ${fibra}` : null;
  });
  if (leidas.some((x) => x == null)) return m;
  return leidas.join(" y ");
}

/** Nombre de la familia (clase ITMCLSCD) para la etiqueta «Familia · …». */
export function nombreDeFamilia(clase: string): string {
  return NOMBRE_CLASE[clase] ?? clase;
}

export function descripcionBreve(
  prenda: Pick<Prenda, "clase" | "genero" | "material" | "manga">,
  comercial?: string,
): { texto: string; generada: boolean } {
  if (comercial && comercial.trim()) {
    return { texto: recortar(comercial.trim()), generada: false };
  }
  /* La familia «Sin clasificar» es un hueco declarado, no un nombre de
   * prenda: la frase dice solo «Prenda». */
  const familia =
    NOMBRE_CLASE[prenda.clase] && prenda.clase !== CLASE_PENDIENTE
      ? nombreDeFamilia(prenda.clase)
      : "Prenda";
  const genero = /^(dama|caballero)$/i.test(prenda.genero)
    ? ` para ${prenda.genero.toLowerCase()}`
    : "";
  const material = materialLegible(prenda.material);
  const manga = prenda.manga ? `manga ${prenda.manga.toLowerCase()}` : "";
  const detalle = [material && `en ${material}`, manga && `de ${manga}`].filter(Boolean).join(", ");
  const texto = `${familia}${genero}${detalle ? `, ${detalle}` : ""}.`;
  return { texto: recortar(texto), generada: true };
}

function recortar(t: string): string {
  return t.length <= LARGO_MAXIMO_DESCRIPCION
    ? t
    : `${t.slice(0, LARGO_MAXIMO_DESCRIPCION - 1).trimEnd()}…`;
}

/* LO QUE DISTINGUE VA PRIMERO EN LA TARJETA (auditoría 2026-11-12). La
 * tarjeta del catálogo corta el nombre a 2 renglones, y en el ERP lo que
 * separa una polo de otra («CAB», «DAMA», «ML», el color) viene después del
 * carácter 30: siete tarjetas decían «PLAYERA TIPO POLO UNITA…». Si el
 * nombre comparte un arranque de 2 palabras o más con otra tarjeta de la
 * misma página, ese arranque pasa al final: «CAB NEGRO 0L · PLAYERA TIPO
 * POLO UNITAM 50P/50A». Sólo se reordena el texto real; el nombre completo
 * sigue en la ficha y en el `title` de la tarjeta. */
const MIN_PALABRAS_COMUNES = 2;

function palabrasComunes(a: readonly string[], b: readonly string[]): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n += 1;
  return n;
}

/** Para cada descripción de la página, el nombre que se pinta en la tarjeta. */
export function nombresParaTarjetas(descripciones: readonly string[]): string[] {
  const palabras = descripciones.map((d) => d.trim().split(/\s+/).filter(Boolean));
  return descripciones.map((d, i) => {
    const mias = palabras[i]!;
    let comun = 0;
    palabras.forEach((otras, j) => {
      if (j !== i && descripciones[j]!.trim() !== d.trim())
        comun = Math.max(comun, palabrasComunes(mias, otras));
    });
    /* Que quede algo que distinga; si todo es común, el nombre tal cual. */
    if (comun < MIN_PALABRAS_COMUNES || comun >= mias.length) return d;
    return `${mias.slice(comun).join(" ")} · ${mias.slice(0, comun).join(" ")}`;
  });
}
