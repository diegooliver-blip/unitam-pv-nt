import { puedeCortarLaManga, type Veredicto } from "@/lib/erp/corte-de-manga";

/* ¿A QUÉ PRENDA SE LE OFRECE «RECORTAR A CORTA»?
 *
 * Reportado: «no lo está poniendo en el lugar correcto». La ficha preguntaba
 * solo `/larga/i.test(prenda.manga)`, y el campo `manga` viene lleno en 20 de
 * 512 prendas. Las 8 que dicen «Larga» son TODAS PT_PLAYERA —que el ERP no deja
 * cortar (`spu_Productos_Pedidos_Grd.sql:27`)— y las 170 camisas, blusas,
 * batas y overoles de manga larga, que sí se cortan, nunca enseñaban la opción
 * porque su manga solo está escrita en la descripción («ML», «M/LARGA»).
 *
 * Aquí se juntan las dos preguntas: ¿es de manga larga? (campo o descripción,
 * la misma lectura que ya usa el buscador) y ¿el ERP la deja cortar?
 * (`puedeCortarLaManga`, que cita el `CASE` de PermiteMC y `PedidoItem.cs:618-624`). */

const DICE_LARGA = /\bML\b|M\/LARGA|MANGA LARGA/i;
const DICE_CORTA = /corta/i;

export type PrendaConManga = { sku: string; clase: string; descripcion: string; manga: string };

/** `true` si la prenda es de manga larga de fábrica. */
export const esMangaLarga = (p: PrendaConManga): boolean =>
  /larga/i.test(p.manga) || (!DICE_CORTA.test(p.manga) && DICE_LARGA.test(p.descripcion));

/** El veredicto del ERP, o `null` cuando la prenda no es de manga larga
 *  (no hay nada que recortar y la ficha no pregunta). */
export function recorteDeMangaPara(p: PrendaConManga): Veredicto | null {
  if (!esMangaLarga(p)) return null;
  return puedeCortarLaManga({ sku: p.sku, clase: p.clase, descripcion: p.descripcion });
}

/** ¿Se enseña el control «Larga (fábrica) / Recortar a corta»? */
export const ofreceRecorteDeManga = (p: PrendaConManga): boolean =>
  recorteDeMangaPara(p)?.sePuedeCortar ?? false;
