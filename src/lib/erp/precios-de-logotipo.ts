import catalogo from "@/../datos-reales/derivados/erp-precios-logotipo.json";

/* PRECIOS DE LOS LOGOTIPOS EN EL NT · UNITA..IV00108 (CURNCYID 'MXP') de los
 * SKU LG*, bajados de la base viva (erp-precios-logotipo.json, su `fuente`).
 *
 * Es contra esta tabla que el SP cruza el precio de cada renglón de
 * pvPedKitLog: ITEMNMBR = @Tamanio (la LG00xx) y PRCLEVEL = @ListaPrecios
 *   spu_Pedidos_Ins_Upd :777-786 (validación SuperFast).
 * Y la suma de esos precios por renglón es el CostoLogo de pvpedmod
 *   EditorPedido.cs:2095-2102; el SP lo guarda, o 0 con @pIncluirCostoLogo='N' (:1221).
 *
 * La plataforma cobra con `precios.ts` (Lista de Precios OFICIAL). Las dos
 * tablas COINCIDEN en todo SKU LG que tienen en común, lista por lista;
 * `evals/datos/reglas-catalogos-faltantes.ts` lo fija. La única diferencia es
 * de forma: IV00108 trae FLDISTRIBU en 0 y precios.ts no la cotiza (null).
 *
 * Puro: sin red ni DOM. `null` = el par (SKU, lista) NO está en IV00108. */

export type FilaPrecioLogotipo = {
  sku: string;
  lista: string;
  precio: number;
  descripcion: string;
  tipoArticulo: number;
};

export const FILAS_PRECIO_LOGOTIPO: readonly FilaPrecioLogotipo[] = catalogo.filas;
export const FUENTE_PRECIOS_LOGOTIPO: string = catalogo.fuente;

const llave = (sku: string, lista: string) =>
  `${sku.trim().toUpperCase()}|${lista.trim().toUpperCase()}`;
const porLlave = new Map<string, number>(
  FILAS_PRECIO_LOGOTIPO.map((f) => [llave(f.sku, f.lista), f.precio]),
);

/** Precio de IV00108 de un SKU LG en una lista del ERP (PRCLEVEL, p. ej. «MED MAYORE»). */
export function precioDeLogotipoEnErp(sku: string, listaErp: string): number | null {
  return porLlave.get(llave(sku, listaErp)) ?? null;
}

/** CostoLogo de un renglón de pvpedmod: la suma de los precios unitarios de sus
 *  personalizaciones (EditorPedido.cs:2095-2102), o 0 si el pedido no incluye
 *  el costo del logo (spu_Pedidos_Ins_Upd :1221). A centavos. */
export function costoLogoDelRenglon(precios: readonly number[], incluirCostoLogo: boolean): number {
  if (!incluirCostoLogo) return 0;
  return Math.round(precios.reduce((a, p) => a + p, 0) * 100) / 100;
}
