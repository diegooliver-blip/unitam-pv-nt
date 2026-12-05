import type { Prenda } from "@/lib/catalogo-oficial";
import type { ArticuloDelErp, ProductoDelErp } from "@/lib/erp/contrato-bridge";
import type { Lista } from "@/lib/precios";
import { motivoFueraDelCatalogo } from "@/lib/erp/restricciones-catalogo";

/* EL CATÁLOGO VIVO (v41 · 7-E, v42) · el ERP como fuente del catálogo.
 *
 * Con `/erp/productos` vivo (spu_Productos_Pedidos_Grd, ~2 898 modelos de 13):
 *
 *  1. Los descontinuados del ERP (`descontinuado = true`, todas sus tallas con
 *     `ITEMTYPE = 2`, mapa-erp.md R5) salen del catálogo y del buscador. NO
 *     salen de la base de RENO (`src/lib/reno*`).
 *  2. Las 512 prendas curadas (`PRENDAS`, con foto y precio de la Lista
 *     OFICIAL) se quedan tal cual.
 *  3. Cada modelo NO descontinuado del ERP que las 512 no cubren entra como
 *     prenda «del ERP» (`prendaDelErp`): sin foto (campo VACÍO, como los 251
 *     sin foto; nunca una imagen de relleno), sin tallas propias (las trae
 *     `/erp/articulo` al abrir la ficha) y `cotizable: false` con su motivo,
 *     hasta que el precio lo calcule el servidor. Los montos nunca vienen del
 *     cliente: el precio del ERP se ENSEÑA en la ficha, no se cobra.
 *
 * Un modelo del ERP ya está cubierto si las 512 tienen su SKU de 13 exacto, o
 * una tarjeta de 10 (sin color) con su prefijo: esa tarjeta habla por todos
 * sus colores y duplicarla confundiría al mostrador.
 *
 * Reversible: `FILTRAR_DESCONTINUADOS = false` regresa el catálogo curado sin
 * filtrar; `SUMAR_MODELOS_DEL_ERP = false` deja fuera los modelos del ERP. Sin
 * respuesta del ERP no se toca nada: un catálogo nunca se recorta ni se
 * amplía por una suposición.
 */
export const FILTRAR_DESCONTINUADOS = true;
export const SUMAR_MODELOS_DEL_ERP = true;

/** Lo que dice la ficha de un modelo que solo existe en el ERP. */
export const MOTIVO_SIN_PRECIO_ERP =
  "Precio por talla en vivo del ERP; sin Lista OFICIAL en la plataforma";

const norm = (sku: string) => sku.trim().toUpperCase();

/* CAT-01 (bitácora de ingenieros, 2026-12-04) · SIN ERP, EL CATÁLOGO NO ESTÁ
 * VERIFICADO. `catalogoVivo` sin respuesta del ERP regresa las curadas tal
 * cual (no hay con qué filtrar los descontinuados de hoy), y antes lo hacía sin
 * decir nada. Ahora la pantalla lo declara con este aviso, a la vista. */
export const AVISO_CATALOGO_SIN_VERIFICAR =
  "Catálogo sin verificar con el ERP: no respondió. Puede traer prendas o tallas descontinuadas; confirma existencia antes de prometer.";

/** ¿El catálogo que se ofrece salió filtrado por el ERP en vivo? */
export const catalogoVerificado = (
  productos: readonly ProductoDelErp[] | null | undefined,
): boolean => Array.isArray(productos);

/** SKU de 13 de los modelos que el ERP marca descontinuados. Modulo=0 repite
 *  SKU cuando el mismo modelo tiene dos descripciones (229 filas en vivo,
 *  2026-10-05: el GROUP BY es por SKU + descripción): un SKU sale solo si TODAS
 *  sus filas vienen descontinuadas; si una sigue vigente, el NT lo ofrece. */
export function descontinuadosDe(productos: readonly ProductoDelErp[] | null | undefined) {
  const vigentes = new Set<string>();
  const fuera = new Set<string>();
  for (const p of productos ?? []) (p.descontinuado ? fuera : vigentes).add(norm(p.sku));
  for (const s of vigentes) fuera.delete(s);
  return fuera;
}

/** Prefijos de 10 (modelo sin color) cuyos colores en el ERP están TODOS
 *  descontinuados: una tarjeta curada de 10 habla por todos sus colores, así
 *  que sale cuando ya no queda ninguno vigente. Si el ERP no trae el prefijo,
 *  no se toca (no hay dato para decir que está descontinuado). */
export function prefijosDescontinuadosDe(productos: readonly ProductoDelErp[] | null | undefined) {
  const vigentes = new Set<string>();
  const fuera = new Set<string>();
  for (const p of productos ?? []) {
    const pre = norm(p.sku).slice(0, 10);
    (p.descontinuado ? fuera : vigentes).add(pre);
  }
  for (const s of vigentes) fuera.delete(s);
  return fuera;
}

/** ¿El ERP saca esta prenda curada? SKU de 13 exacto, o tarjeta de 10 sin
 *  ningún color vigente. */
function salePorErp(sku: string, fuera13: Set<string>, fuera10: Set<string>) {
  const s = norm(sku);
  return s.length <= 10 ? fuera10.has(s) : fuera13.has(s);
}

/* La manga se lee de la DESCRIPCIÓN del ERP con las mismas formas que ya
 * acepta el buscador («ML», «M/LARGA», «MANGA LARGA»; «MC», «M/CORTA»…). Si
 * la descripción no la dice, el campo queda vacío: no se adivina por la clase. */
const DICE_LARGA = /\bML\b|M\/LARGA|MANGA LARGA/i;
const DICE_CORTA = /\bMC\b|M\/CORTA|MANGA CORTA/i;
export function mangaDeDescripcion(descripcion: string): string {
  const larga = DICE_LARGA.test(descripcion);
  const corta = DICE_CORTA.test(descripcion);
  if (larga === corta) return "";
  return larga ? "Larga" : "Corta";
}

/** La tarjeta de un modelo que solo existe en el ERP. Cada campo sale de un
 *  campo del ERP; lo que no venga queda en cadena vacía (hueco declarado). */
export function prendaDelErp(p: ProductoDelErp): Prenda {
  const sku = norm(p.sku);
  const descripcion = p.descripcion.trim();
  return {
    sku,
    skuPrecio: "",
    clase: p.clase.trim(),
    descripcion: descripcion || sku,
    genero: (p.genero ?? "").trim(),
    color: (p.color ?? "").trim(),
    material: "",
    manga: mangaDeDescripcion(descripcion),
    foto: "",
    tallas: [],
    vistas: 0,
    cotizable: false,
    motivoSinPrecio: MOTIVO_SIN_PRECIO_ERP,
    corridaSinConfirmar: false,
    delErp: true,
    ...(p.descontinuado ? { descontinuado: true } : {}),
  };
}

/** El catálogo con el ERP: las curadas sin descontinuados + los modelos vivos
 *  del ERP que las curadas no cubren. Sin ERP, las curadas tal cual.
 *
 *  `incluirDescontinuados` es la casilla «Incluir descontinuados» del NT
 *  (EditorPedido.cs:183-230, UscConsultaArticulo.cs:419): los descontinuados
 *  NO salen, se quedan marcados `descontinuado` (se piden hasta la existencia,
 *  TallaPropertyDescriptor.cs:88). Por omisión, apagada como en el NT
 *  (UscConsultaArticulo.cs:72).
 *
 *  Nunca entran como tarjeta las propuestas del cliente (PROPCLI), los
 *  servicios PT_CONCEPT ni lo que no tiene precio en ninguna lista
 *  (`motivoFueraDelCatalogo`). */
export function catalogoVivo(
  prendas: readonly Prenda[],
  productos: readonly ProductoDelErp[] | null | undefined,
  filtrar: boolean = FILTRAR_DESCONTINUADOS,
  sumar: boolean = SUMAR_MODELOS_DEL_ERP,
  incluirDescontinuados = false,
): readonly Prenda[] {
  if (!productos) return prendas;
  const fuera = filtrar ? descontinuadosDe(productos) : new Set<string>();
  const fuera10 = filtrar ? prefijosDescontinuadosDe(productos) : new Set<string>();
  const curadas =
    fuera.size + fuera10.size === 0
      ? [...prendas]
      : incluirDescontinuados
        ? prendas.map((p) =>
            salePorErp(p.sku, fuera, fuera10) ? { ...p, descontinuado: true } : p,
          )
        : prendas.filter((p) => !salePorErp(p.sku, fuera, fuera10));
  if (!sumar)
    return curadas.length === prendas.length && !incluirDescontinuados ? prendas : curadas;

  const cubiertos = new Set(prendas.map((p) => norm(p.sku)));
  const vistos = new Set<string>();
  const nuevas: Prenda[] = [];
  for (const p of productos) {
    const sku = norm(p.sku);
    const descontinuado = fuera.has(sku) || p.descontinuado;
    if (!sku || vistos.has(sku)) continue;
    if (descontinuado && !incluirDescontinuados) continue;
    if (motivoFueraDelCatalogo(p)) continue;
    vistos.add(sku);
    /* PRE-01 (2026-12-04): ya no hay tarjetas de modelo (10) que «hablen por
     * todos sus colores»; cada artículo del ERP se cubre sólo con su clave. */
    if (cubiertos.has(sku)) continue;
    nuevas.push(prendaDelErp({ ...p, descontinuado }));
  }
  nuevas.sort((x, y) => x.descripcion.localeCompare(y.descripcion));
  return [...curadas, ...nuevas];
}

/* ── La ficha con `/erp/articulo` vivo ──────────────────────────────────── */

export type FilaDeExistencia = {
  talla: string;
  tienda: number;
  almacen: number;
  /** `null` = el bridge no la mandó (no se rellena con 0). */
  transito: number | null;
  programada: number | null;
  fechaProgramada: string | null;
  /** Precio SIN IVA del ERP de esa talla en la lista del pedido. */
  precioErp: number | null;
  /** Lo que cobra la plataforma (Lista OFICIAL); `null` = no cotiza. */
  precioPlataforma: number | null;
  /** Los dos existen y difieren en al menos un centavo. */
  difiere: boolean;
};

/** Un renglón por talla del ERP, con su existencia y los dos precios. Solo
 *  informa: el monto que se cobra sigue saliendo del servidor. */
export function filasDeExistencia(
  articulo: ArticuloDelErp | null | undefined,
  lista: Lista,
  precioPlataforma: (talla: string) => number | null,
): FilaDeExistencia[] {
  if (!articulo) return [];
  return articulo.tallas.map((t) => {
    const talla = t.talla.trim().toUpperCase();
    const erp = t.precios[lista] ?? null;
    const plat = precioPlataforma(talla);
    const nuestro = plat != null && plat > 0 ? plat : null;
    return {
      talla,
      tienda: t.tienda,
      almacen: t.almacen,
      transito: t.transito ?? null,
      programada: t.programada ?? null,
      fechaProgramada: t.fechaProgramada ?? null,
      precioErp: erp,
      precioPlataforma: nuestro,
      difiere: precioDifiere(erp, nuestro),
    };
  });
}

/** ¿El ERP y la plataforma dicen montos distintos? (al centavo) */
export function precioDifiere(erp: number | null, plataforma: number | null): boolean {
  if (erp == null || plataforma == null) return false;
  return Math.round(erp * 100) !== Math.round(plataforma * 100);
}
