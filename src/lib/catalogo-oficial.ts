import preciosErp from "@/../datos-reales/derivados/precios-iv00108.json";
import articulosErp from "@/../datos-reales/derivados/articulos-iv00101.json";
import { enCajaDePantalla, NOMBRE_OFICIAL_ERP, nombreDeFamilia } from "@/lib/erp/familias-del-erp";
import { clavesDeVariante } from "@/lib/variantes-matriz";
import { SKUS as SKUS_ERP, TALLAS } from "@/lib/datos-reales";
import {
  articuloPorSku,
  LISTAS,
  precioDe,
  PRODUCTOS,
  rangoDe,
  SERVICIOS,
  type Lista,
  type Producto,
} from "@/lib/precios";
import { fotoDe, FOTOS } from "@/lib/fotos";

/* Adaptador entre la Lista de Precios OFICIAL y las pantallas.
 *
 * El Excel oficial manda: 212 prendas en 13 clases, con siete listas de
 * precios y tramos por talla. Lo que aporta el resto de los datos es el
 * detalle que el Excel no trae: la corrida de tallas real de cada modelo, el
 * color, el material y la foto.
 */

export { LISTAS, type Lista };

const ORDEN = new Map(TALLAS.map((t) => [t.codigo, t.orden]));

/* El orden de una corrida que viene de IV00101 / IV00108. `TALLAS` sólo conoce
 * las 9 de letra; el ERP trae además 5L y 6L (van después de 4L) y las
 * numéricas, que llegaban en el orden del SELECT con las descontinuadas al
 * final (CACSML0A2414C: «…50,52,30,54»; calzado: «24,26,28,22,23…»). Las
 * numéricas van de menor a mayor (2026-12-04). */
const ordenDeTalla = (t: string): number =>
  (ORDEN as ReadonlyMap<string, number>).get(t) ??
  (/^[5-9]L$/.test(t) ? 5 + Number(t[0]) : /^\d+$/.test(t) ? 100 + Number(t) : 99);
const enOrdenDeTalla = (tallas: readonly string[]): string[] =>
  [...new Set(tallas)].sort((x, y) => ordenDeTalla(x) - ordenDeTalla(y));

/* LOS ARTÍCULOS DEL ERP (bitácora de ingenieros, PRE-01, 2026-12-04).
 *
 * En UNITAM el color no se elige: cada color es un ARTÍCULO distinto, modelo
 * (10) + color (3) = 13 caracteres, y lo que se vende es artículo + talla (15).
 * `scripts/exportar-articulos-erp.ts` baja de UNITA..IV00101 los artículos de
 * cada modelo del catálogo con el estado de cada talla (ITEMTYPE 1 vigente /
 * 2 descontinuado), la descripción completa (trae el color), el color
 * (sol_gck00160) y la tela (SOL_GCK00140). Sólo entran los que tienen precio
 * MXP > 0 en IV00108, igual que `spu_Productos_Pedidos_Grd`. */
export type ArticuloErp = {
  descripcion: string;
  clase: string;
  color: string;
  tela: string;
  vigentes: string[];
  descontinuadas: string[];
};
export const ARTICULOS_ERP: Readonly<Record<string, ArticuloErp>> = (
  articulosErp as { articulos: Record<string, ArticuloErp> }
).articulos;
/** Fecha de la copia de IV00101 (para decir «sin verificar con el ERP»). */
export const FECHA_ARTICULOS_ERP: string = (articulosErp as { fecha: string }).fecha;

/** El artículo (13) en la copia de IV00101; `null` si el ERP no lo trae. */
export const articuloErp = (modelo: string): ArticuloErp | null =>
  ARTICULOS_ERP[modelo.trim().toUpperCase().slice(0, 13)] ?? null;

/** Artículos (13) de un modelo de 10 con AL MENOS una talla vigente. Un
 *  artículo con todas sus tallas descontinuadas no se ofrece (CAT-01). */
const ARTICULOS_VIGENTES_DE = (() => {
  const m = new Map<string, string[]>();
  for (const [modelo, a] of Object.entries(ARTICULOS_ERP)) {
    if (modelo.length !== 13 || a.vigentes.length === 0) continue;
    const k = modelo.slice(0, 10);
    m.set(k, [...(m.get(k) ?? []), modelo]);
  }
  return m;
})();
export const articulosVigentesDe = (modelo10: string): readonly string[] =>
  ARTICULOS_VIGENTES_DE.get(modelo10.trim().toUpperCase().slice(0, 10)) ?? [];

/** ¿La copia de IV00101 marca esta talla del artículo como descontinuada?
 *  Sirve para avisar cuando el ERP no responde; con el ERP vivo manda él. */
export function tallaDescontinuadaEnCopia(modelo: string, talla: string): boolean {
  const a = articuloErp(modelo);
  return Boolean(a && a.descontinuadas.includes(talla.trim().toUpperCase()));
}

/** La clave que se puede vender es la del ARTÍCULO: 13 caracteres o más. Una
 *  clave de modelo (10, sin color) no es un artículo del ERP (PRE-01). */
export const LARGO_DE_ARTICULO = 13;
export const esClaveDeArticulo = (clave: string): boolean =>
  clave.trim().length >= LARGO_DE_ARTICULO;

/* LA CORRIDA CUANDO EL ERP NO LA TRAE.
 *
 * Los tramos del Excel de precios son TOPES: «hasta 44» un precio, «hasta 52»
 * otro (`MASTER-DATOS-REALES.md` §2.3: CACSML0B55 se vende 32…44 a $276.72 y
 * 46…52 a $293.97). Antes, sin SKUs del ERP, la prenda enseñaba sólo los topes
 * —«44 y 52»— como si fueran las únicas tallas: 374 de 462 prendas cotizables.
 *
 * Decisión del negocio (2026-09-29): enseñar la corrida completa del sistema
 * de tallas de la prenda HASTA su último tope, cada talla con el precio real de
 * su tramo, y MARCADA como sin confirmar (`corridaSinConfirmar`): qué tallas
 * existen de ese modelo lo sabe el ERP, no nosotros. Se cierra cuando
 * `scripts/exportar-del-erp.ps1` traiga las tallas por modelo.
 *   · números: pares desde 28 (lo decidido) hasta el tope mayor
 *   · letras: XS, CH, 0M, 0L, XL, 2L, 3L, 4L hasta el tope mayor (CH, no 0S:
 *     es el código de «chico» que usa el ERP en 100 de 104 variantes)
 *   · UN y cualquier otro tope se quedan tal cual */
const PRIMERA_TALLA_NUMERICA = 28;
const CORRIDA_DE_LETRAS = ["XS", "CH", "0M", "0L", "XL", "2L", "3L", "4L"] as const;

function corridaHastaElTope(topes: readonly string[]): string[] | null {
  if (topes.length === 0) return null;
  if (topes.every((t) => /^\d{2,3}$/.test(t))) {
    const tope = Math.max(...topes.map(Number));
    if (tope < PRIMERA_TALLA_NUMERICA) return null;
    const out: string[] = [];
    for (let n = PRIMERA_TALLA_NUMERICA; n <= tope; n += 2) out.push(String(n));
    /* Un tope impar (p. ej. 45) también es talla de ese modelo. */
    for (const t of topes) if (!out.includes(t)) out.push(t);
    return out.sort((a, b) => Number(a) - Number(b));
  }
  const idx = topes.map((t) =>
    (CORRIDA_DE_LETRAS as readonly string[]).indexOf(t === "0S" ? "CH" : t),
  );
  /* Un solo tramo no es un tope: todas las tallas pagan ese precio (precioDe
   * toma el último tramo para cualquier talla mayor). Filipinas y chamarras
   * con un único «XS»: la corrida entera de letras. */
  if (idx.every((i) => i >= 0))
    return topes.length === 1
      ? [...CORRIDA_DE_LETRAS]
      : CORRIDA_DE_LETRAS.slice(0, Math.max(...idx) + 1);
  return null;
}

/** ¿La corrida de este modelo salió de los SKUs del ERP (confirmada) o se
 *  armó hasta el tope de precio (sin confirmar)? */
export function corridaSinConfirmar(modelo: string, clase = ""): boolean {
  if (SKUS_ERP.some((s) => s.modelo === modelo || s.modelo.startsWith(modelo))) return false;
  /* La corrida del artículo salió de IV00101: es la del ERP. */
  if (modelo.length === 13 && articuloErp(modelo)) return false;
  const art = articuloPorSku(modelo) ?? articuloPorSku(modelo.slice(0, 10));
  if (!art) return false;
  /* Calzado: sus topes se enseñan tal cual, pero tampoco están confirmados. */
  if (clase === "PT_CALZADO") return true;
  return corridaHastaElTope(art.tramos.map((t) => t.talla).filter(Boolean)) !== null;
}

/** Tallas que se pueden pedir de un modelo.
 *
 * La corrida sale de los SKUs del ERP cuando existe (confirmada). Si no, se
 * arma hasta el último tope de precio y se marca sin confirmar (ver arriba).
 * Si ni eso se puede, quedan los topes, que es lo único confirmado. */
export function tallasDeModelo(modelo: string, clase = ""): string[] {
  const delErp = SKUS_ERP.filter((s) => s.modelo === modelo || s.modelo.startsWith(modelo)).map(
    (s) => s.talla,
  );
  if (delErp.length > 0) {
    return [...new Set(delErp)].sort((a, b) => (ORDEN.get(a) ?? 99) - (ORDEN.get(b) ?? 99));
  }
  /* 2026-12-04 · PRE-01: el artículo trae su corrida real de IV00101 (vigentes
   * y descontinuadas; la descontinuada se pide hasta la existencia y se marca). */
  const delArticulo = modelo.length === 13 ? articuloErp(modelo) : null;
  if (delArticulo) {
    return enOrdenDeTalla([...delArticulo.vigentes, ...delArticulo.descontinuadas]);
  }
  const art = articuloPorSku(modelo) ?? articuloPorSku(modelo.slice(0, 10));
  if (!art) {
    /* 2026-10-15 · Sin artículo en la Lista OFICIAL ni SKUs del ERP, la
     * corrida sale de IV00108: cada SKU de 15 con precio es modelo (13) +
     * talla. Son tallas reales del ERP, no armadas (p. ej. JQHSCBAB5510C). */
    if (modelo.length !== 13) return [];
    const deIv = (SKUS_ERP_DE.get(modelo) ?? []).map((s) => s.slice(13)).filter(Boolean);
    return enOrdenDeTalla(deIv);
  }
  const topes = [...new Set(art.tramos.map((t) => t.talla).filter(Boolean))];
  /* CALZADO NO: el zapato se mide en otra escala (23, 24, 25…, con medios), y
   * la corrida de pares desde 28 de la ropa la inventaría. Se quedan sus topes,
   * marcados sin confirmar, hasta que el ERP traiga la corrida real. */
  if (clase === "PT_CALZADO") return topes;
  return corridaHastaElTope(topes) ?? topes;
}

export type Prenda = {
  /** Modelo real, con color: PLCSCCHD1002C. Es lo que lleva la foto. */
  sku: string;
  /** Prefijo de 10 con el que el Excel oficial cotiza: PLCSCCHD10.
   *  Vacío cuando ninguna clave de la lista oficial cotiza este modelo. */
  skuPrecio: string;
  clase: string;
  descripcion: string;
  genero: string;
  color: string;
  material: string;
  manga: string;
  foto: string;
  tallas: string[];
  vistas: number;
  /** false = la Lista de Precios OFICIAL no cotiza este modelo. No se puede
   *  agregar al pedido: no hay monto real que cobrar. */
  cotizable: boolean;
  /** Por qué no se puede cotizar. Vacío cuando sí se puede. */
  motivoSinPrecio: string;
  /** La corrida de tallas se armó hasta el tope de precio porque el ERP no la
   *  trae: se enseña marcada «sin confirmar con el ERP». */
  corridaSinConfirmar: boolean;
  /** v42 · Modelo que solo existe en el ERP vivo (`catalogo-vivo.ts`): sin
   *  foto, sin Lista OFICIAL; tallas, existencias y precio llegan en la ficha. */
  delErp?: boolean;
  /** El ERP lo marca descontinuado y solo se ve con «Incluir descontinuados»
   *  (EditorPedido.cs:183). Se pide hasta la existencia (TallaPropertyDescriptor.cs:88). */
  descontinuado?: boolean;
};

/* Los 261 modelos de 13 caracteres (modelo + color) que tienen fotografía real
 * de producto con sus cuatro vistas.
 *
 * La lista NO se copia aquí: son las llaves de `FOTOS` (`src/lib/fotos.ts`),
 * que es archivo generado desde las carpetas de fotos reales de marketing. Una
 * copia se desincronizaría en silencio la próxima vez que lleguen fotos; esto
 * no puede. Y por eso el catálogo sabe que estos 261 modelos EXISTEN aunque la
 * Lista de Precios OFICIAL no los cotice: hay una foto de la prenda. */
export const MODELOS_FOTOGRAFIADOS: readonly string[] = Object.keys(FOTOS);

/** Clase de las tarjetas cuya familia no resuelve a una sola clase real.
 *  No es un código del ERP a propósito: es un hueco declarado, no una
 *  clasificación silenciosa. */
export const CLASE_PENDIENTE = "SIN_CLASE";

/** Lo que se le dice al mostrador cuando el modelo no tiene precio.
 *  La pantalla la usa como primera mitad de la frase, sin punto final. */
const MOTIVO_SIN_PRECIO = "Sin precio en la Lista de Precios OFICIAL";

/* Clase de un modelo que la Lista de Precios OFICIAL no cotiza.
 *
 * No se adivina por la descripción ni por el código de color. Se deriva de la
 * FAMILIA —las dos primeras letras del SKU, que es como agrupa el ERP— contra
 * los productos de la lista oficial que empiezan con esas mismas dos letras:
 * si los 27 productos «BL…» son todos PT_BLUSA, un modelo «BL…» es una blusa.
 * Eso es dato derivado de fuente real, no una corazonada.
 *
 * Si la familia NO resuelve a una sola clase, no se elige ninguna: «BA…» son
 * batas, uniformes de hospital Y de restaurante a la vez. Esos quedan en
 * CLASE_PENDIENTE y se declaran como pendientes. */
const claseDeFamilia = new Map<string, string>();
function clasePorFamilia(sku: string): string {
  const fam = sku.slice(0, 2);
  const visto = claseDeFamilia.get(fam);
  if (visto) return visto;
  const clases = new Set(PRODUCTOS.filter((p) => p.sku.startsWith(fam)).map((p) => p.clase));
  const clase = clases.size === 1 ? [...clases][0]! : CLASE_PENDIENTE;
  claseDeFamilia.set(fam, clase);
  return clase;
}

/** Precio real de una talla en una lista. `null` = no se vende en esa lista. */
/** EL PRECIO DEL ERP MANDA (Diego, 2026-10-13). `IV00108` por SKU de 15 y
 *  lista, bajado con `scripts/exportar-precios-erp.ts`: el mismo precio que el
 *  bridge exige antes de ejecutar `Usp_InsPedidoPv`. La Lista OFICIAL (tramos)
 *  queda de respaldo para lo que el ERP no trae: se leía al revés en blusas
 *  (XL al precio de 4L) y ya no era la vigente en 749 de 2 466 tallas. */
const PRECIOS_ERP = (preciosErp as { precios: Record<string, Partial<Record<Lista, number>>> })
  .precios;

/** Los SKU de 15 del modelo (13 caracteres, o 10 sin color) con precio del ERP. */
const SKUS_ERP_DE = (() => {
  const m = new Map<string, string[]>();
  for (const sku of Object.keys(PRECIOS_ERP))
    for (const n of [13, 10]) {
      const k = sku.slice(0, n);
      m.set(k, [...(m.get(k) ?? []), sku]);
    }
  return m;
})();

/** ¿El ERP (IV00108) trae precio para este modelo, con color (13) o sin él (10)? */
const tienePrecioErp = (modelo: string) =>
  SKUS_ERP_DE.has(modelo.slice(0, 13)) || SKUS_ERP_DE.has(modelo.slice(0, 10));

/* Arma la tarjeta de un modelo. Cada campo sale del ERP o de la Lista de
 * Precios OFICIAL; lo que no está en ninguno de los dos queda en cadena vacía,
 * que es el hueco declarado. El color NO se deduce del código de color del
 * SKU: «…03D» no dice qué color es sin la tabla del ERP.
 *
 * La descripción es la excepción a la cadena vacía: cuando no hay ni ERP ni
 * producto (los 50 sin precio), la tarjeta se queda con su propio modelo como
 * nombre. Es el único identificador verdadero que existe de esa prenda; un
 * nombre comercial ahí sería invención. */
function tarjeta(modelo: string): Prenda {
  const s = SKUS_ERP.find((x) => x.modelo === modelo);
  const p =
    PRODUCTOS.find((x) => x.sku === modelo) ?? PRODUCTOS.find((x) => x.sku === modelo.slice(0, 10));
  const art = articuloPorSku(modelo) ?? articuloPorSku(modelo.slice(0, 10));
  const f = fotoDe(modelo);
  /* PRE-01: lo que `datos-reales` no trae del artículo sale de IV00101. La
   * descripción del ERP ya dice el color; sin dato, cadena vacía (hueco declarado). */
  const a = modelo.length === 13 ? articuloErp(modelo) : null;
  return {
    sku: modelo,
    skuPrecio: art ? art.sku : "",
    // El ERP no trae clase en sus SKUs: la clase sale del producto de la lista
    // oficial, y si no hay producto, de la familia.
    clase: p?.clase ?? clasePorFamilia(modelo),
    descripcion: s?.descripcion || a?.descripcion || p?.descripcion || modelo,
    genero: s?.genero || p?.genero || "",
    color: s?.color ?? a?.color ?? "",
    material: s?.material ?? a?.tela ?? "",
    manga: s?.manga ?? "",
    foto: f ? modelo : "",
    /* Cotizable sólo por IV00108 (sin artículo OFICIAL que cubra con tramos):
     * se ofrecen las tallas que el ERP cotiza, no las que no tienen precio. */
    tallas: tallasDeModelo(modelo, p?.clase ?? clasePorFamilia(modelo)).filter(
      (t) => Boolean(art) || modelo.length !== 13 || PRECIOS_ERP[`${modelo}${t}`] !== undefined,
    ),
    corridaSinConfirmar: corridaSinConfirmar(modelo, p?.clase ?? clasePorFamilia(modelo)),
    vistas: f ? f.vistas.length : 0,
    /* 2026-10-15 · EL PRECIO DEL ERP MANDA también para decidir si se cobra:
     * `precioPrenda` ya cobraba con IV00108, pero la tarjeta sólo miraba la
     * Lista OFICIAL y decía «sin precio» a modelos que el ERP sí cotiza
     * (p. ej. JQHSCBAB5510C, filipina quirúrgica). */
    cotizable: Boolean(art) || tienePrecioErp(modelo),
    motivoSinPrecio: art || tienePrecioErp(modelo) ? "" : MOTIVO_SIN_PRECIO,
  };
}

/* El Excel de precios cotiza por modelo SIN color (10 caracteres), pero la
 * foto y la corrida son por modelo CON color (13). Una prenda del Excel cubre
 * así hasta ocho variantes reales.
 *
 * El catálogo se arma en dos pasadas, y ninguna borra a la otra:
 *
 *  1. La Lista de Precios OFICIAL: por cada uno de sus 212 productos, una
 *     tarjeta por variante del ERP; y si el ERP no desglosa ese producto, una
 *     sola tarjeta con el SKU de 10, sin color. Es el catálogo que ya existía
 *     y no pierde una sola tarjeta.
 *  2. Las fotos: cada uno de los 261 modelos fotografiados que la pasada 1 no
 *     haya sacado ya, con su color y sus cuatro vistas. La mayoría vivía
 *     colapsada dentro de una tarjeta de 10 caracteres; ahora cada color es su
 *     propia tarjeta. Los que la lista oficial no cotiza entran igual —la foto
 *     y la prenda son reales— pero marcados `cotizable: false`.
 */
export const PRENDAS: readonly Prenda[] = (() => {
  const out: Prenda[] = [];
  const hechos = new Set<string>();
  const mete = (modelo: string) => {
    if (hechos.has(modelo)) return;
    hechos.add(modelo);
    out.push(tarjeta(modelo));
  };

  for (const p of PRODUCTOS) {
    // Variantes reales del ERP que cuelgan de este SKU de precio.
    const variantes = [
      ...new Set(SKUS_ERP.filter((x) => x.modelo.startsWith(p.sku)).map((x) => x.modelo)),
    ];
    for (const modelo of variantes) mete(modelo);
    /* PRE-01 (2026-12-04): la tarjeta de 10 sin color YA NO EXISTE. No era un
     * artículo del ERP, anunciaba el precio de un color y cobraba el de otro, y
     * su pedido no llegaba al NT. En su lugar, una tarjeta por cada artículo
     * (13) con alguna talla vigente en IV00101. El modelo de 10 sigue vivo como
     * noción (precio OFICIAL, calibración, fotos, prefijos); lo que se va es la
     * tarjeta vendible. Un modelo sin ningún artículo vigente no saca tarjeta
     * (`MODELOS_SIN_ARTICULO_VIGENTE`). */
    for (const modelo of articulosVigentesDe(p.sku)) mete(modelo);
  }

  for (const modelo of MODELOS_FOTOGRAFIADOS) mete(modelo);

  /* Orden: en mostrador, primero lo que se puede vender.
   *
   * El criterio viejo —primero la de cuatro vistas— dejó de distinguir el día
   * que 261 modelos llegaron con sus cuatro vistas. Ahora manda si se cobra:
   *
   *  1. cotizable CON foto  — se ve y se cobra: es lo que se ofrece.
   *  2. cotizable SIN foto  — se cobra aunque todavía no se vea.
   *  3. no cotizable        — aunque tenga las cuatro vistas: enseñarla
   *                           primero sería prometer un precio que no existe.
   *
   * Dentro de cada grupo, por descripción, que es como se busca de memoria. */
  const grupo = (p: Prenda) => (!p.cotizable ? 2 : p.foto ? 0 : 1);
  return out.sort((x, y) => grupo(x) - grupo(y) || x.descripcion.localeCompare(y.descripcion));
})();

/** Modelos de la Lista OFICIAL (10) que no sacan tarjeta: el ERP no les trae
 *  ningún artículo con talla vigente y precio, ni hay foto de alguno. Hueco
 *  declarado: reaparecen solos al volver a correr `exportar-articulos-erp.ts`. */
export const MODELOS_SIN_ARTICULO_VIGENTE: readonly string[] = PRODUCTOS.map((p) => p.sku).filter(
  (m) => !PRENDAS.some((x) => x.sku.startsWith(m)),
);

/** SIN FOTO, YA NO SE ESCONDE (Diego, 2026-11-06: «no sale nada en el catálogo
 *  si busco DRY o FORTLAUDER … son de lo que MÁS se vende»). La copia de Drive
 *  del 2026-10-10 no trae ninguna foto de DRY, Fort Lauder, Prime ni Comfort: 113
 *  de 242 modelos quedaban sin un solo color a la venta, el 45 % de los bordados
 *  de los últimos 6 meses. Se ofrecen con «Foto pendiente» (placeholder honesto)
 *  y la foto entra sola cuando llegue (`npm run fotos:generar`).
 *
 *  Antes — SIN FOTO, ESCONDIDA (Diego, 2026-10-13: «deja esos SKUs sin foto como
 *  escondidos; ya que tenga las otras fotos ya los integramos»).
 *
 *  Sólo se esconde lo que se OFRECE —catálogo de Prendas, buscador, sugerencias
 *  de RENO, selector de color—. `PRENDAS` sigue entero: de ahí salen precios,
 *  montos del servidor, «Comprar otra vez», la edición de un pedido y el envío
 *  al ERP, y un pedido viejo con un modelo sin foto tiene que seguir cobrándose
 *  igual. Cuando lleguen las fotos (`npm run fotos:generar` llena `FOTOS`), el
 *  modelo reaparece solo; para volver a enseñarlas todas, `false` aquí.
 *  Al 2026-10-13: 251 de 593 modelos sin foto, los 251 con precio (nada que borrar). */
export const ESCONDER_SIN_FOTO = false;
export const seOfrece = (p: Pick<Prenda, "foto">): boolean => !ESCONDER_SIN_FOTO || Boolean(p.foto);

/** TALLA SIN PRECIO DEL ERP, ESCONDIDA (2026-10-21). Desde el 2026-10-15 se
 *  cobra con el precio por talla de IV00108; una talla que el ERP no cotiza
 *  (p. ej. PLCSTPCJ6316C en XS: IV00108 sólo trae CH, 0M, 0L, XL, 2L) no se
 *  OFRECE —ficha de prenda del paso Prendas, «Agregar talla» del carrito,
 *  cambio de modelo—, aunque la Lista OFICIAL le arme un tramo.
 *
 *  Igual que `seOfrece`, no borra el dato: `Prenda.tallas` sigue entera para
 *  el historial, «Comprar otra vez», la edición de un pedido viejo y el aviso
 *  «La talla X no existe en este modelo». Un modelo sin ningún SKU en IV00108
 *  no se toca: ahí la corrida y el precio siguen saliendo de la Lista OFICIAL. */
export function tallaSeOfrece(modelo: string, talla: string): boolean {
  const m = modelo.trim().toUpperCase();
  const t = talla.trim().toUpperCase();
  /* Con color (13) si el ERP lo trae; si no, cualquier color del modelo (10). */
  const delModelo = SKUS_ERP_DE.get(m.slice(0, 13)) ?? SKUS_ERP_DE.get(m.slice(0, 10));
  if (!delModelo || delModelo.length === 0) return true;
  return delModelo.some((sku) => sku.slice(13) === t);
}

/** Las tallas de la prenda que se ofrecen (ver `tallaSeOfrece`). */
export const tallasQueSeOfrecen = (p: Pick<Prenda, "sku" | "tallas">): string[] =>
  p.tallas.filter((t) => tallaSeOfrece(p.sku, t));

export function precioPrenda(sku: string, talla: string, lista: Lista): number | null {
  const s = sku.trim().toUpperCase();
  const t = talla.trim().toUpperCase();
  /* `sku` llega como modelo+talla (CACSML0A2238C34) o como modelo solo. */
  const delErp = PRECIOS_ERP[s.endsWith(t) ? s : `${s}${t}`]?.[lista];
  if (delErp != null) return delErp;
  const a = articuloPorSku(sku) ?? articuloPorSku(sku.slice(0, 10));
  return a ? precioDe(a, talla, lista) : null;
}

/** El rango de precios de UN artículo entre sus tallas (las extendidas cuestan
 *  más). Nunca mezcla colores: cada color es otro artículo. */
export function rangoPrenda(sku: string, lista: Lista) {
  const modelo = sku.trim().toUpperCase();
  /* PRE-01 (2026-12-04): el rango es el de SU artículo. Antes, sin precios del
   * artículo, caía al mínimo y máximo de TODOS los colores del modelo, y la
   * tarjeta anunciaba «desde» el precio de un color descontinuado. */
  const delErp = (
    SKUS_ERP_DE.get(modelo.length >= 13 ? modelo.slice(0, 13) : modelo.slice(0, 10)) ?? []
  )
    .map((x) => PRECIOS_ERP[x]?.[lista])
    .filter((v): v is number => v != null);
  if (delErp.length) return { min: Math.min(...delErp), max: Math.max(...delErp) };
  const a = articuloPorSku(sku) ?? articuloPorSku(sku.slice(0, 10));
  return a ? rangoDe(a, lista) : null;
}

/** Nombre de cada clase en pantalla: el nombre OFICIAL del ERP
 *  (`IV40400.ITMCLSDC` vía spu_FamiliasDisponibles_Grd, `familias-del-erp.ts`),
 *  solo con la caja ajustada. Curadas y modelos del ERP caen en la misma familia
 *  porque las dos llevan el `ITMCLSCD` (trim) en `clase`. Una clase sin
 *  nombre en el ERP no está aquí: `nombreDeFamilia` la enseña con su código y
 *  marca honesta. */
export const NOMBRE_CLASE: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(NOMBRE_OFICIAL_ERP).map(([c, n]) => [c, enCajaDePantalla(n)]),
  ),
  /* Hueco declarado: la familia del SKU no resuelve a una sola clase y no hay
   * producto en la lista oficial del que tomarla. Va al final a propósito. */
  [CLASE_PENDIENTE]: "Sin clasificar",
};

/** Los chips de familia: una por clase con prendas. `vivos` = nombres que mandó
 *  el bridge (ganan a la copia). */
export const clasesConPrendas = (
  prendas: readonly Pick<Prenda, "clase">[] = PRENDAS,
  vivos?: ReadonlyMap<string, string> | null,
): Array<{ clase: string; nombre: string; n: number; oficial: boolean }> => {
  const cuenta = new Map<string, number>();
  for (const p of prendas) cuenta.set(p.clase, (cuenta.get(p.clase) ?? 0) + 1);
  return [...cuenta.entries()]
    .map(([clase, n]) => {
      const f =
        clase === CLASE_PENDIENTE
          ? { nombre: "Sin clasificar", oficial: false }
          : nombreDeFamilia(clase, vivos);
      return { clase, n, ...f };
    })
    .sort((a, b) => b.n - a.n);
};

/* ── Bordados, impresos y parches ─────────────────────────────────────────
 * Los 25 artículos de la clase LOGOS del Excel oficial, con sus siete listas
 * y, donde la descripción la trae, sus medidas en cm.
 */

export const LOGOS_SERVICIO = SERVICIOS.filter(
  (s) => s.tipo !== "Digitalizacion" && !/NO USAR/i.test(s.descripcion),
);

export const TIPOS_LOGO = [...new Set(LOGOS_SERVICIO.map((s) => s.tipo))].sort();

/** Artículo de bordado que corresponde a un tipo y un tamaño.
 *
 * LA CLAVE LA DECIDE EL CATÁLOGO DEL ERP, no la descripción de la lista de
 * precios. Buscar por descripción salía mal de dos maneras y las dos costaban
 * dinero de verdad (2026-09-15):
 *
 *  · «2 LOGOTIPO BORDADO CHICO» se leía como «Bordado / Chico». No lo es: es
 *    el artículo de DOS logotipos. Un logotipo chico se estaba cobrando a
 *    $48.28 (LG002A) cuando vale $38.79 (LG001A). Lo mismo en Grande: $153.45
 *    (el de 50-75 mil puntadas) en vez de $111.21.
 *  · Las tres técnicas de bordado comparten clave en el ERP, pero la
 *    descripción solo alcanzaba para una. Por eso «Bordado / Mediano» y las
 *    tres tallas de «Bordado con Aplicación» aparecían sin precio y se
 *    cobraban en CERO, cuando el ERP las cotiza.
 *
 * Ahora: la matriz dice qué clave es, y la Lista de Precios OFICIAL dice cuánto
 * cuesta esa clave en cada lista. Si la variante no existe en el catálogo, o su
 * clave no está en la lista de precios, NO hay respaldo a otro tamaño: no hay
 * artículo, y `sinPrecio()` lo declara. */
export function servicioLogo(tipo: string, tamano: string) {
  for (const fila of clavesDeVariante(tipo, tamano)) {
    const s = LOGOS_SERVICIO.find((x) => x.sku === fila.Clave);
    if (s) return s;
  }
  return null;
}

/** Lo que el ERP aceptaría para esta variante, con el precio de referencia de
 * su catálogo. Sirve para DECLARAR la ambigüedad —hay combinaciones con dos y
 * tres artículos de precios muy distintos— sin resolverla a la ligera. */
export function clavesDelCatalogoErp(tipo: string, tamano: string) {
  return clavesDeVariante(tipo, tamano).map((f) => ({
    clave: f.Clave,
    descripcion: f.Descripcion,
    precioCatalogo: f.Precio,
    enListaOficial: LOGOS_SERVICIO.some((x) => x.sku === f.Clave),
  }));
}

export function precioLogo(tipo: string, tamano: string, lista: Lista): number {
  const s = servicioLogo(tipo, tamano);
  return (s && precioDe(s, "UN", lista)) ?? 0;
}

export const TAMANOS_LOGO = ["Chico", "Mediano", "Grande"] as const;

export { fotoDe };
