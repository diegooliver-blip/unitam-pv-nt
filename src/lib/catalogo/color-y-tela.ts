import { articuloErp, type Prenda } from "@/lib/catalogo-oficial";

/* EL COLOR EXACTO Y LA TELA DE CADA PRENDA, A LA VISTA EN EL CATÁLOGO
 * (orden de Diego, 2026-12-09: «ponles el color EXACTO como está en el ERP…
 * identificando la tela… para que se pueda saber rápidamente cuál es el color
 * exacto de esa prenda sin tener que darle click»).
 *
 * DE DÓNDE SALE. Cada tarjeta es un ARTÍCULO del ERP (13 caracteres). La copia
 * de `UNITA..IV00101` (`datos-reales/derivados/articulos-iv00101.json`, la baja
 * `scripts/exportar-articulos-erp.ts`, sólo SELECT) trae, por artículo, el
 * color de `sol_gck00160` y la tela de `SOL_GCK00140`. Eso es lo que se enseña,
 * LETRA POR LETRA: no se abrevia, no se traduce, no se deduce de la foto ni de
 * la clave de color del SKU.
 *
 * Por qué no `Prenda.color` / `Prenda.material`: en las prendas que también
 * vienen en los SKU de `datos-reales` esos campos traen la versión recortada
 * de la descripción («MARINO», «100% ALG») y no la del catálogo de colores y
 * telas del ERP («AZUL MARINO», «CAMISETA 100% ALGODÓN»).
 *
 * SIN DATO, NADA. Un artículo que la copia no trae queda sin leyenda (hueco
 * declarado): no se rellena con el color de la descripción ni con otro
 * artículo del mismo modelo. `evals/datos/reglas-color-y-tela.ts` lo fija. */

export type ColorYTela = {
  /** Color exacto del ERP (`sol_gck00160`). Vacío = el repo no lo tiene. */
  color: string;
  /** Tela exacta del ERP (`SOL_GCK00140`). Vacío = el repo no la tiene. */
  tela: string;
};

type PrendaConColor = Pick<Prenda, "sku" | "color" | "delErp">;

/** El color y la tela del ERP para una prenda del catálogo. */
export function colorYTelaDe(p: PrendaConColor): ColorYTela {
  const a = articuloErp(p.sku);
  if (a) return { color: a.color, tela: a.tela };
  /* Modelo que sólo existe en el ERP vivo (`catalogo-vivo.ts`): su color llega
   * del ERP en la respuesta del bridge; la tela no viaja en esa respuesta. */
  if (p.delErp) return { color: p.color, tela: "" };
  return { color: "", tela: "" };
}

/** La leyenda de la tarjeta en un solo renglón de texto («AZUL MARINO ·
 *  PIQUE 50POL/50ALG.»). Cadena vacía cuando no hay ni color ni tela. */
export function leyendaDeColorYTela(p: PrendaConColor): string {
  const { color, tela } = colorYTelaDe(p);
  return [color, tela].filter(Boolean).join(" · ");
}

/* LA FOTO NO ES LA PRENDA (orden de Diego, 2026-12-09: «una leyenda chiquita…
 * porque muchas veces los clientes creen que será exactamente igual y a veces
 * no es así»). Va SÓLO en la vista que se abre al dar click a la prenda, nunca
 * en la tarjeta de la rejilla, y en todos los productos, con foto o sin ella. */
export const AVISO_COLORES_PUEDEN_VARIAR = "Los colores pueden variar. Pregunta con el equipo.";
