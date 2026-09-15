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
import { fotoDe } from "@/lib/fotos";

/* Adaptador entre la Lista de Precios OFICIAL y las pantallas.
 *
 * El Excel oficial manda: 212 prendas en 13 clases, con siete listas de
 * precios y tramos por talla. Lo que aporta el resto de los datos es el
 * detalle que el Excel no trae: la corrida de tallas real de cada modelo, el
 * color, el material y la foto.
 */

export { LISTAS, type Lista };

const ORDEN = new Map(TALLAS.map((t) => [t.codigo, t.orden]));

/** Tallas que se pueden pedir de un modelo.
 *
 * El Excel de precios solo trae los TOPES de tramo (XL, 2L), no la corrida
 * completa: con eso no se puede capturar una curva. La corrida sale de los
 * SKUs del ERP cuando existe; si no, se usan los topes, que es lo único
 * confirmado para ese modelo. */
export function tallasDeModelo(modelo: string): string[] {
  const delErp = SKUS_ERP.filter((s) => s.modelo === modelo || s.modelo.startsWith(modelo)).map(
    (s) => s.talla,
  );
  if (delErp.length > 0) {
    return [...new Set(delErp)].sort((a, b) => (ORDEN.get(a) ?? 99) - (ORDEN.get(b) ?? 99));
  }
  const art = articuloPorSku(modelo) ?? articuloPorSku(modelo.slice(0, 10));
  return art ? [...new Set(art.tramos.map((t) => t.talla).filter(Boolean))] : [];
}

export type Prenda = {
  /** Modelo real, con color: PLCSCCHD1002C. Es lo que lleva la foto. */
  sku: string;
  /** Prefijo de 10 con el que el Excel oficial cotiza: PLCSCCHD10. */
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
};

/* El Excel de precios cotiza por modelo SIN color (10 caracteres), pero la
 * foto y la corrida son por modelo CON color (13 o 14). Una prenda del Excel
 * cubre así hasta ocho variantes reales.
 *
 * El catálogo se arma por variante: cada tarjeta es un modelo con su color y
 * su foto, y toma el precio del tramo de su prefijo. Las variantes que el ERP
 * no desglosa quedan como una sola tarjeta con el SKU de precio.
 */
export const PRENDAS: readonly Prenda[] = (() => {
  const out: Prenda[] = [];
  const cubiertos = new Set<string>();

  for (const p of PRODUCTOS) {
    // Variantes reales del ERP que cuelgan de este SKU de precio.
    const variantes = [
      ...new Set(SKUS_ERP.filter((x) => x.modelo.startsWith(p.sku)).map((x) => x.modelo)),
    ];

    for (const modelo of variantes) {
      const s = SKUS_ERP.find((x) => x.modelo === modelo)!;
      const f = fotoDe(modelo);
      out.push({
        sku: modelo,
        skuPrecio: p.sku,
        clase: p.clase,
        descripcion: s.descripcion || p.descripcion,
        genero: s.genero || p.genero,
        color: s.color ?? "",
        material: s.material ?? "",
        manga: s.manga ?? "",
        foto: f ? modelo : "",
        tallas: tallasDeModelo(modelo),
        vistas: f ? f.vistas.length : 0,
      });
      cubiertos.add(p.sku);
    }

    if (!cubiertos.has(p.sku)) {
      out.push({
        sku: p.sku,
        skuPrecio: p.sku,
        clase: p.clase,
        descripcion: p.descripcion,
        genero: p.genero,
        color: "",
        material: "",
        manga: "",
        foto: fotoDe(p.sku) ? p.sku : "",
        tallas: tallasDeModelo(p.sku),
        vistas: 0,
      });
    }
  }

  /* Orden: primero la prenda con las cuatro vistas fotográficas, que es la
   * única que se puede personalizar completa; luego el resto con foto; al
   * final las que todavía no tienen. */
  return out.sort(
    (x, y) =>
      y.vistas - x.vistas ||
      (y.foto ? 1 : 0) - (x.foto ? 1 : 0) ||
      x.descripcion.localeCompare(y.descripcion),
  );
})();

/** Precio real de una talla en una lista. `null` = no se vende en esa lista. */
export function precioPrenda(sku: string, talla: string, lista: Lista): number | null {
  const a = articuloPorSku(sku) ?? articuloPorSku(sku.slice(0, 10));
  return a ? precioDe(a, talla, lista) : null;
}

export function rangoPrenda(sku: string, lista: Lista) {
  const a = articuloPorSku(sku) ?? articuloPorSku(sku.slice(0, 10));
  return a ? rangoDe(a, lista) : null;
}

/** Etiqueta corta de cada clase, para agrupar el catálogo en mostrador. */
export const NOMBRE_CLASE: Record<string, string> = {
  PT_PLAYERA: "Playeras y polos",
  PT_CAMISA: "Camisas",
  PT_BLUSA: "Blusas",
  PT_PANTALN: "Pantalones",
  PT_BERMUDA: "Bermudas",
  PT_CHAMARR: "Chamarras y chalecos",
  PT_BATA: "Batas",
  PT_HOSPITA: "Hospitales",
  PT_RESTAUR: "Hotelería y restaurante",
  PT_OVEROL: "Overoles",
  PT_GORRA: "Gorras",
  PT_CALZADO: "Calzado",
  PT_ACCESOR: "Accesorios",
};

export const clasesConPrendas = (): Array<{ clase: string; nombre: string; n: number }> => {
  const cuenta = new Map<string, number>();
  for (const p of PRENDAS) cuenta.set(p.clase, (cuenta.get(p.clase) ?? 0) + 1);
  return [...cuenta.entries()]
    .map(([clase, n]) => ({ clase, nombre: NOMBRE_CLASE[clase] ?? clase, n }))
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
