import type { CamposDeBusqueda } from "@/lib/buscador/motor";
import telaPorSku from "@/../datos-reales/derivados/erp-tela-por-sku.json";
import { clasificacionDePrenda } from "@/lib/clasificacion-de-prenda";
import { telasDelTipo, telasPermitidas, type TelaDeMuestra } from "@/lib/erp/telas-de-muestra";

/* SUGERENCIA DE LA TELA DE MUESTRA DEL ALTA (Diego, 2026-10-08).
 *
 * El NT exige, por logotipo nuevo, el par `cve_tipotela` (pvuTipoTela.Cve_tela)
 * + `ITEMNMBR` (art) de la lista que Spu_SolLogObtineTelaMuestra devuelve para
 * el tipo de logotipo (AccionesLogotipos.cs:1755-1775). Es elección humana: aquí
 * sólo se PROPONE, y la pantalla la marca «sugerida — confirma».
 *
 * Cómo se propone, de más a menos seguro. Todo sale de datos reales:
 *  1. «misma-tela»: la `Cve_tela` de la muestra es la MISMA clave de tela con
 *     que el ERP fabrica la prenda del pedido (viTelasArticulo,
 *     erp-tela-por-sku.json). Si además el artículo es el de la prenda, ése.
 *  2. «misma-prenda»: el artículo de la muestra es el modelo de la prenda
 *     (13 caracteres, como el join del SP).
 *  3. «mismo-tejido»: la tela de la prenda y la de la muestra comparten UNA
 *     familia de tejido (gabardina, mezclilla, piqué, oxford, dry…), y sólo
 *     una. El nombre de la tela de la muestra sale de su clave en
 *     viTelasArticulo.
 *  Sin coincidencia: `null`, el selector queda vacío y pide elegir. */

type Datos = { telas: Record<string, [string, string, number][]> };

/** Cve_tela → nombre de la tela en el ERP («TELA GABARDINA …»). */
const NOMBRE_DE_CLAVE: ReadonlyMap<string, string> = (() => {
  const m = new Map<string, string>();
  for (const lista of Object.values((telaPorSku as unknown as Datos).telas))
    for (const [clave, nombre] of lista) if (!m.has(clave)) m.set(clave, nombre);
  return m;
})();

const norm = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

/** Familias de tejido que aparecen en los nombres reales de viTelasArticulo. */
const FAMILIAS: readonly [string, RegExp][] = [
  ["gabardina", /GABARDINA/],
  ["mezclilla", /MEZCLILLA|DENIM/],
  ["pique", /PIQUE/],
  ["oxford", /OXFORD/],
  ["dry", /\bDRY\b|DRYFIT|DRY FIT/],
  ["jersey", /JERSEY/],
  ["lino", /\bLINO\b/],
  ["tergal", /TERGAL/],
  ["nylon", /NYLON/],
  ["ambass", /AMBASS/],
  ["conquerer", /CONQUERER/],
  ["london", /LONDON/],
  ["popelina", /POPELINA/],
  ["polar", /POLAR/],
];

export const familiasDeTela = (nombre: string): string[] =>
  FAMILIAS.filter(([, re]) => re.test(norm(nombre))).map(([f]) => f);

/** El nombre legible de la tela de una muestra: el de su clave en el ERP, o la
 *  descripción del artículo si la clave no está en viTelasArticulo. */
export function nombreDeTelaDeMuestra(t: TelaDeMuestra): string {
  const n = NOMBRE_DE_CLAVE.get(t.clave);
  return n ? n.replace(/^TELA\s+/i, "") : t.descripcion;
}

/** Por dónde se encuentra una tela en el buscador: su nombre de mostrador, su
 *  artículo (clave) y, además, la descripción del ERP y la clave del tipo. */
export const camposDeTela = (t: TelaDeMuestra): CamposDeBusqueda => ({
  nombre: nombreDeTelaDeMuestra(t),
  clave: t.art,
  extras: [t.descripcion, t.clave],
});
export const llaveDeTela = (t: Pick<TelaDeMuestra, "clave" | "art">): string =>
  `${t.clave}|${t.art}`;

export type Sugerencia = {
  tela: TelaDeMuestra;
  por: "misma-tela" | "misma-prenda" | "mismo-tejido";
  motivo: string;
};

const porArt = (a: TelaDeMuestra, b: TelaDeMuestra) =>
  a.art < b.art ? -1 : a.art > b.art ? 1 : a.clave < b.clave ? -1 : 1;

export function sugerirTelaDeMuestra(
  idTipoLogo: number,
  prenda: { sku: string; color?: string; genero?: string },
  /** cve_color de los hilos/tintas: en el impreso descartan las telas que el
   *  NT no dejaría escoger (`telasPermitidas`, 2026-10-13). */
  hilos?: readonly string[],
): Sugerencia | null {
  const lista = [...telasPermitidas(idTipoLogo, hilos ? { hilos } : undefined)].sort(porArt);
  if (!lista.length || !prenda.sku.trim()) return null;
  const c = clasificacionDePrenda(prenda);
  const modelo = prenda.sku.trim().toUpperCase().slice(0, 13);
  const telaPrenda = "pendiente" in c.tela ? null : c.tela;

  if (telaPrenda) {
    const misma = lista.filter((t) => t.clave === telaPrenda.clave);
    if (misma.length) {
      const exacta = misma.find((t) => t.art.slice(0, 13) === modelo) ?? misma[0]!;
      return {
        tela: exacta,
        por: "misma-tela",
        motivo: `La prenda se fabrica con esa tela (${telaPrenda.nombre}).`,
      };
    }
  }
  const mismaPrenda = lista.find((t) => t.art.slice(0, 13) === modelo);
  if (mismaPrenda)
    return { tela: mismaPrenda, por: "misma-prenda", motivo: "Es el artículo de la prenda." };

  const nombres = telaPrenda
    ? [telaPrenda.nombre]
    : "candidatas" in c.tela
      ? c.tela.candidatas
      : [];
  const fams = new Set(nombres.flatMap(familiasDeTela));
  if (fams.size !== 1) return null;
  const [fam] = [...fams];
  const t = lista.find((x) => familiasDeTela(nombreDeTelaDeMuestra(x)).includes(fam!));
  return t
    ? { tela: t, por: "mismo-tejido", motivo: `Mismo tejido que la prenda (${fam}).` }
    : null;
}

/** «ZYRTEC»: el ERP guarda la descripción del logotipo en mayúsculas, sin
 *  acentos raros, hasta 60 caracteres (pvcatlogotipos.descripcion varchar(60)). */
export const LARGO_DESCRIPCION_LOGO = 60;
export const descripcionSugerida = (nombre: string): string =>
  nombre.trim().replace(/\s+/g, " ").toUpperCase().slice(0, LARGO_DESCRIPCION_LOGO);
