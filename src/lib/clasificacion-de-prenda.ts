import erp from "@/../datos-reales/derivados/erp-tela-por-sku.json";
import { genericoDeSku } from "@/lib/posiciones-de-la-prenda";

/* LA CLASIFICACIÓN DE UNA PRENDA, COMO LA TIENE EL ERP (Diego, 2026-10-07).
 *
 * «La clasificación de cada prenda (tela, género, modelo) debe usarse en el
 * pedido para especificar el tipo de tela sobre la que va el bordado.»
 *
 * FUENTE: `datos-reales/derivados/erp-tela-por-sku.json` (REAL, base viva,
 * recorte de `erp-posiciones-por-prenda.json`):
 *   · tipo de prenda: `pvuTiposPrendaDetalle` (SKU padre → IdTipoPrenda) +
 *     `pvuTiposPrenda` / `pvuClasesPrendas` (descripción, familia, género);
 *   · tela: `viTelasArticulo` (SKU padre → telas con que se fabrica).
 *
 * REGLAS (ninguna elige a ojo):
 *   · SKU padre = los 10 primeros caracteres (`genericoDeSku`).
 *   · Género: el del catálogo de la partida (salvo «NA»); si falta, el del
 *     tipo de prenda del ERP (mujer → Dama, hombre → Caballero). Se guarda la
 *     fuente.
 *   · Tela: si el SKU padre tiene UNA tela, ésa. Si tiene varias (por color o
 *     forro) y exactamente una lleva el color de la prenda en su nombre, ésa.
 *     Si no, «Tela por confirmar» con las candidatas: no se elige.
 *   · `PLCGTPMA44` está en dos tipos (5 Polo Dama, 7 Polo Caballero): se
 *     resuelve con el género; sin género, el tipo queda sin decir.
 *
 * La clave cruda de la tela (TEPAL7030AMBBCO) viaja aparte, nunca en el
 * texto del cliente. Esto NO es `cve_tipotela` del alta de logotipo: ésa es la
 * tela de MUESTRA (`pvuTipoTela`), otro catálogo, y sigue PENDIENTE. */

type Datos = {
  repetidos: [string, number, number][];
  tipos: Record<string, [string, string, string, string]>;
  sku: Record<string, number>;
  telas: Record<string, [string, string, number][]>;
  telaPendiente: Record<string, string>;
};
const D = erp as unknown as Datos;

export type FuenteDelGenero = "catalogo" | "erp";

export type TelaDeLaPrenda =
  | { nombre: string; clave: string; por: "unica" | "color" }
  | { pendiente: true; motivo: string; candidatas: string[] };

export type ClasificacionDePrenda = {
  skuPadre: string;
  tipoPrenda: { id: number; descripcion: string; clase: string } | null;
  familia: string | null;
  genero: { valor: string; fuente: FuenteDelGenero } | null;
  tela: TelaDeLaPrenda;
};

const GENERO_ERP: Record<string, string> = { mujer: "Dama", hombre: "Caballero" };

const norm = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();

/** «TELA AMBASS 70/30 POL/ALG. BLANCO» → «ambass 70/30 pol/alg. blanco». */
export const nombreDeTela = (erpNombre: string): string =>
  erpNombre
    .trim()
    .replace(/^TELA\s+/i, "")
    .toLowerCase();

function tipoDe(sp: string, genero: string | null): number | null {
  const rep = D.repetidos.filter((r) => r[0] === sp);
  if (rep.length === 0) return D.sku[sp] ?? null;
  const ids = [...new Set([D.sku[sp]!, ...rep.flatMap((r) => [r[1], r[2]])])];
  const quiere = genero === "Dama" ? "mujer" : genero === "Caballero" ? "hombre" : null;
  const del = ids.filter((id) => quiere && D.tipos[id]?.[3] === quiere);
  return del.length === 1 ? del[0]! : null;
}

export function clasificacionDePrenda(args: {
  sku: string;
  color?: string;
  genero?: string;
}): ClasificacionDePrenda {
  const sp = genericoDeSku(args.sku);
  const gCat = args.genero?.trim();
  const delCatalogo = gCat && norm(gCat) !== "NA" ? gCat : null;
  const id = tipoDe(sp, delCatalogo);
  const t = id != null ? D.tipos[id] : undefined;
  const ambiguo = id == null && D.repetidos.some((r) => r[0] === sp);

  const genero = delCatalogo
    ? { valor: delCatalogo, fuente: "catalogo" as const }
    : t && GENERO_ERP[t[3]]
      ? { valor: GENERO_ERP[t[3]]!, fuente: "erp" as const }
      : null;

  const lista = D.telas[sp] ?? [];
  let tela: TelaDeLaPrenda;
  if (lista.length === 1) {
    tela = { nombre: nombreDeTela(lista[0]![1]), clave: lista[0]![0], por: "unica" };
  } else if (lista.length > 1) {
    const color = args.color ? norm(args.color) : "";
    const m = color ? lista.filter((x) => norm(x[1]).includes(color)) : [];
    tela =
      m.length === 1
        ? { nombre: nombreDeTela(m[0]![1]), clave: m[0]![0], por: "color" }
        : {
            pendiente: true,
            motivo: `${lista.length} telas en el ERP para este modelo`,
            candidatas: lista.map((x) => nombreDeTela(x[1])),
          };
  } else {
    tela = {
      pendiente: true,
      motivo: ambiguo
        ? "el modelo está en dos tipos de prenda y falta el género"
        : id == null
          ? "el modelo no está en pvuTiposPrendaDetalle"
          : (D.telaPendiente[id] ?? "sin tela en viTelasArticulo"),
      candidatas: [],
    };
  }

  return {
    skuPadre: sp,
    tipoPrenda: t ? { id: id!, descripcion: t[2], clase: t[0] } : null,
    familia: t ? t[1] : null,
    genero,
    tela,
  };
}

export const telaPendiente = (
  t: TelaDeLaPrenda,
): t is Extract<TelaDeLaPrenda, { pendiente: true }> => "pendiente" in t;

/** «ambass 70/30 pol/alg. blanco» · «tela por confirmar». */
export const telaParaCliente = (c: ClasificacionDePrenda): string =>
  telaPendiente(c.tela) ? "tela por confirmar" : c.tela.nombre;

/** «Tela: ambass 70/30 pol/alg. blanco · Dama · Modelo: Línea de oro». */
export function lineaDeClasificacion(c: ClasificacionDePrenda): string {
  return [
    telaPendiente(c.tela) ? "Tela por confirmar" : `Tela: ${c.tela.nombre}`,
    c.genero?.valor ?? null,
    c.tipoPrenda ? `Modelo: ${c.tipoPrenda.descripcion}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
