import type { Prenda } from "@/lib/catalogo-oficial";
import type { ProductoDelErp } from "@/lib/erp/contrato-bridge";
import { recorteDeMangaPara } from "@/lib/manga-de-la-prenda";

/* LAS RESTRICCIONES DEL CATÁLOGO · qué tarjeta se ofrece, con qué filtro y con
 * qué aviso. Cada regla cita el NT; la matriz completa vive en
 * `conocimiento/negocio/restricciones-catalogo.md`.
 *
 * Sondeo en vivo (2026-10-05, spu_Productos_Pedidos_Grd @Modulo=0): 2 898
 * filas, 2 364 descontinuadas; 15 «propiedad del cliente» (PROPCLI) y son las
 * ÚNICAS con precio 0; PT_CONCEPT tiene 67 artículos en IV00101, todos
 * ITEMTYPE 5 (anticipo, arreglos), y de ellos solo FOTOBOPROPCLI entra. */

/** El SKU de un renglón «propiedad del cliente». spu_Productos_Pedidos_Grd.sql
 *  (HAVING ... LIKE '%PROPCLI%'; @Modulo=2 trae SOLO estos) y
 *  EditorPedido.cs:1059/1618 (`SKU.Contains("PROPCLI")`). */
export const MARCA_PROPUESTA_CLIENTE = "PROPCLI";
export const esPropuestaCliente = (sku: string) =>
  sku.trim().toUpperCase().includes(MARCA_PROPUESTA_CLIENTE);

/** Servicios y arreglos: no son prenda. PedidoItem.cs:628 (`EsPrenda` =
 *  clase ≠ PT_CONCEPT, salvo FOTOBOPROPCLI). */
export const CLASE_CONCEPTO = "PT_CONCEPT";
export const esConcepto = (clase: string) => clase.trim().toUpperCase() === CLASE_CONCEPTO;

export const MOTIVO_PROPUESTA_CLIENTE =
  "Prenda propiedad del cliente: en el NT se asocia a un SKU (UscAsociarSku), no es tarjeta del catálogo";
export const MOTIVO_CONCEPTO = "Servicio o arreglo (PT_CONCEPT): no es prenda";
export const MOTIVO_SIN_PRECIO_EN_LISTAS = "Sin precio en ninguna lista del ERP (precioMaximo 0)";

/** ¿Por qué un modelo del ERP NO entra como tarjeta? `null` = sí entra.
 *  El SP ya exige `MAX(UOMPRICE) > 0` salvo PROPCLI; aquí se repite por si un
 *  bridge viejo lo deja pasar. */
export function motivoFueraDelCatalogo(
  p: Pick<ProductoDelErp, "sku" | "clase" | "precioMaximo">,
): string | null {
  if (esPropuestaCliente(p.sku)) return MOTIVO_PROPUESTA_CLIENTE;
  if (esConcepto(p.clase)) return MOTIVO_CONCEPTO;
  if (p.precioMaximo != null && p.precioMaximo <= 0) return MOTIVO_SIN_PRECIO_EN_LISTAS;
  return null;
}

/* ── La clave que se vende es la del ARTÍCULO (PRE-01, 2026-12-04) ──────────
 * En UNITAM cada color es un artículo: modelo (10) + color (3) = 13 caracteres,
 * y el SKU que viaja al ERP es artículo + talla = 15. El ERP de escritorio exige
 * el SKU completo y lo rechaza al guardar (`spu_Pedidos_Ins_Upd.sql:257-284`);
 * `pedido-pv/partidas.ts` marca «falta» una clave que no sea 13 + talla. Un
 * renglón con clave de modelo (10) recibía folio en la plataforma y no llegaba
 * al NT. Vale para TODA tarjeta: curada o del ERP vivo. */
export const LARGO_CLAVE_DE_ARTICULO = 13;

/** ¿Por qué esta clave no se puede vender? `null` = es clave de artículo. */
export function motivoClaveIncompleta(clave: string): string | null {
  const c = clave.trim().toUpperCase();
  if (c.length >= LARGO_CLAVE_DE_ARTICULO) return null;
  return `La clave ${c || "(vacía)"} es de modelo, sin color (${c.length} caracteres): el ERP vende por artículo, modelo + color = ${LARGO_CLAVE_DE_ARTICULO} caracteres. Quita ese renglón y elige la prenda con su color.`;
}

/* ── Género ──────────────────────────────────────────────────────────────── */

export const GENEROS = ["Dama", "Caballero", "Unisex"] as const;
export type Genero = (typeof GENEROS)[number];

/** El carácter 13 del SKU: D Dama, C Caballero, lo demás Unisex.
 *  spu_Productos_Pedidos_Grd.sql (`Case SUBSTRING(ITEMNMBR,13,1)`).
 *  `null` con un SKU de menos de 13: sin color no hay carácter que leer. */
export function generoDeSku(sku: string): Genero | null {
  const s = sku.trim().toUpperCase();
  if (s.length < 13) return null;
  const c = s.charAt(12);
  return c === "D" ? "Dama" : c === "C" ? "Caballero" : "Unisex";
}

/** El género con el que filtra el NT (EditorPedido.cs:183-230, `MostrarGenero`).
 *  Del SKU si tiene 13; si no, el campo de la prenda si es uno de los tres. */
export function generoDe(p: Pick<Prenda, "sku" | "genero">): Genero | null {
  const delSku = generoDeSku(p.sku);
  if (delSku) return delSku;
  const g = GENEROS.find((x) => x.toLowerCase() === p.genero.trim().toLowerCase());
  return g ?? null;
}

/** El filtro del NT: «Todos» o igualdad exacta. Una prenda sin género leído no
 *  pasa un filtro de género (no se adivina). */
export const pasaGenero = (p: Pick<Prenda, "sku" | "genero">, filtro: Genero | "Todos") =>
  filtro === "Todos" || generoDe(p) === filtro;

/* ── Chips de la tarjeta ─────────────────────────────────────────────────── */

export type Chip = { texto: string; tono: "aviso" | "neutro" };

/** Las restricciones que la tarjeta enseña, en el punto de decisión. Cortas. */
export function chipsDeRestriccion(
  p: Pick<Prenda, "sku" | "clase" | "descripcion" | "manga" | "cotizable" | "descontinuado">,
): Chip[] {
  const chips: Chip[] = [];
  /* TallaPropertyDescriptor.cs:88: de una talla descontinuada solo se pide lo
   * que hay en almacén. */
  if (p.descontinuado) chips.push({ texto: "Descontinuado · solo existencia", tono: "aviso" });
  if (!p.cotizable) chips.push({ texto: "Sin precio", tono: "aviso" });
  const manga = recorteDeMangaPara(p);
  if (manga && !manga.sePuedeCortar) chips.push({ texto: "Sin corte de manga", tono: "neutro" });
  return chips;
}
