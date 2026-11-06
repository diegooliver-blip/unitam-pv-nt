/* PROBADOR DE TELAS · pieza 3 · las telas reales que el cliente puede probar.
 *
 * Todo sale de `datos-reales/derivados/probador-telas.json`, que escribe
 * `scripts/probador/generar-telas.ts`: el tejido de la tela que el ERP le da al
 * SKU (viTelasArticulo) y el color MEDIDO en la foto real de la prenda. Aquí no
 * se inventa ni un color: si el JSON no lo trae, no existe.
 */
import archivo from "@/../datos-reales/derivados/probador-telas.json";
import type { Tejido, TelaDelProbador } from "./tipos";

type TelaDelArchivo = {
  id: string;
  tejido: string;
  colorHex: string;
  colorNombre: string | null;
  prenda: string;
  procedencia: { sku: string; tipoTelaErp: string | null; foto: string };
  mismoColorEn: string[];
};

/** Nombre comercial del tejido, como se lo dice el mostrador al cliente. */
export const NOMBRE_TEJIDO: Record<Tejido, string> = {
  pique: "Piqué de polo",
  jersey: "Playera de punto",
  oxford: "Oxford",
  gabardina: "Gabardina",
  mezclilla: "Mezclilla",
  popelina: "Tergal liso",
  lino: "Lino",
  nylon: "Nylon",
  malla: "Malla",
  foamy: "Foamy",
};

export const ORDEN_TEJIDOS: readonly Tejido[] = [
  "pique",
  "jersey",
  "oxford",
  "gabardina",
  "mezclilla",
  "popelina",
  "lino",
  "nylon",
  "malla",
  "foamy",
];

const titulo = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase());

/** Sin nombre de color en el ERP (hueco declarado), la tela se nombra por la
 *  prenda real de la que salió su color: «como la Playera Tipo Polo». */
function nombreDeColor(t: TelaDelArchivo): string {
  if (t.colorNombre) return t.colorNombre;
  const corta = t.prenda.split(/\s+/).slice(0, 3).join(" ");
  return `como ${titulo(corta)}`;
}

export type TelaConDetalle = TelaDelProbador & {
  /** El color, solo («Blanco» o «como Playera Tipo Polo»). */
  color: string;
  /** SKUs reales que comparten este color en este tejido (ΔE00 < 4). */
  skus: string[];
};

const TELAS: readonly TelaConDetalle[] = (archivo.telas as TelaDelArchivo[]).map((t) => ({
  id: t.id,
  tejido: t.tejido as Tejido,
  nombre: `${NOMBRE_TEJIDO[t.tejido as Tejido]} · ${nombreDeColor(t)}`,
  color: nombreDeColor(t),
  colorHex: t.colorHex,
  procedencia: {
    sku: t.procedencia.sku,
    tipoTelaErp: t.procedencia.tipoTelaErp,
    foto: t.procedencia.foto,
  },
  skus: [t.procedencia.sku, ...t.mismoColorEn],
}));

/** Todas las telas, agrupadas por tejido en el orden de `ORDEN_TEJIDOS`. */
export function telasDelProbador(): TelaConDetalle[] {
  const orden = (t: Tejido) => ORDEN_TEJIDOS.indexOf(t);
  return [...TELAS].sort((a, b) => orden(a.tejido) - orden(b.tejido));
}

/** Los tejidos que sí tienen al menos un color real, en orden. */
export function tejidosConColores(): Tejido[] {
  const hay = new Set(TELAS.map((t) => t.tejido));
  return ORDEN_TEJIDOS.filter((t) => hay.has(t));
}

/** Por qué un tejido quedó sin colores (declarado en el JSON). */
export const TEJIDOS_SIN_COLOR = archivo.tejidosSinColor as Partial<Record<Tejido, string>>;

const TEJIDO_POR_PADRE = archivo.tejidoPorPadre as Record<string, Tejido>;

/** La tela con la que abre el probador para la prenda donde va el logotipo.
 *  - «exacta»: el modelo de 13 (con color) está medido: su tejido y SU color.
 *  - «parecida»: ese color no tiene foto medida, pero su SKU padre sí tiene
 *    tejido: se abre en ese tejido con un color medido de ese modelo (o del
 *    tejido), y la pantalla lo dice.
 *  null = la prenda no tiene tejido en el catálogo (abre en la primera tela). */
export function telaInicialDeLaPrenda(
  sku: string | null | undefined,
): { tela: TelaConDetalle; como: "exacta" | "parecida" } | null {
  if (!sku) return null;
  const modelo = sku.slice(0, 13);
  const exacta = TELAS.find((t) => t.skus.includes(modelo));
  if (exacta) return { tela: exacta, como: "exacta" };
  const padre = sku.slice(0, 10);
  const delModelo = TELAS.find((t) => t.skus.some((s) => s.startsWith(padre)));
  if (delModelo) return { tela: delModelo, como: "parecida" };
  const tejido = TEJIDO_POR_PADRE[padre];
  const delTejido = tejido ? TELAS.find((t) => t.tejido === tejido) : undefined;
  return delTejido ? { tela: delTejido, como: "parecida" } : null;
}

/** Sólo la tela de `telaInicialDeLaPrenda`. */
export function telaDeLaPrenda(sku: string | null | undefined): TelaConDetalle | null {
  return telaInicialDeLaPrenda(sku)?.tela ?? null;
}
