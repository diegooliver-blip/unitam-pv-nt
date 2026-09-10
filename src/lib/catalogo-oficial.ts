import { SKUS as SKUS_ERP, TALLAS } from "@/lib/datos-reales";
import {
  articuloPorSku, LISTAS, precioDe, PRODUCTOS, rangoDe, SERVICIOS,
  type Lista, type Producto,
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
export function tallasDeModelo(sku10: string): string[] {
  const delErp = SKUS_ERP.filter((s) => s.modelo.startsWith(sku10)).map((s) => s.talla);
  if (delErp.length > 0) {
    return [...new Set(delErp)].sort(
      (a, b) => (ORDEN.get(a) ?? 99) - (ORDEN.get(b) ?? 99),
    );
  }
  const art = articuloPorSku(sku10);
  return art ? [...new Set(art.tramos.map((t) => t.talla).filter(Boolean))] : [];
}

/** Color y material salen de los SKUs del ERP, que sí los traen. */
function detalleErp(sku10: string) {
  const s = SKUS_ERP.find((x) => x.modelo.startsWith(sku10));
  return {
    color: s?.color ?? "",
    material: s?.material ?? "",
    manga: s?.manga ?? "",
  };
}

export type Prenda = {
  sku: string;
  clase: string;
  descripcion: string;
  genero: string;
  color: string;
  material: string;
  manga: string;
  foto: string;
  tallas: string[];
};

export const PRENDAS: readonly Prenda[] = PRODUCTOS.map((p: Producto) => {
  const d = detalleErp(p.sku);
  return {
    sku: p.sku,
    clase: p.clase,
    descripcion: p.descripcion,
    genero: p.genero,
    color: d.color,
    material: d.material,
    manga: d.manga,
    foto: p.foto,
    tallas: tallasDeModelo(p.sku),
  };
});

/** Precio real de una talla en una lista. `null` = no se vende en esa lista. */
export function precioPrenda(sku10: string, talla: string, lista: Lista): number | null {
  const a = articuloPorSku(sku10);
  return a ? precioDe(a, talla, lista) : null;
}

export function rangoPrenda(sku10: string, lista: Lista) {
  const a = articuloPorSku(sku10);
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

/** Artículo de bordado que corresponde a un tipo y un tamaño. */
export function servicioLogo(tipo: string, tamano: string) {
  return (
    LOGOS_SERVICIO.find((s) => s.tipo === tipo && s.tamano === tamano) ??
    LOGOS_SERVICIO.find((s) => s.tipo === tipo) ??
    null
  );
}

export function precioLogo(tipo: string, tamano: string, lista: Lista): number {
  const s = servicioLogo(tipo, tamano);
  return (s && precioDe(s, "UN", lista)) ?? 0;
}

export const TAMANOS_LOGO = ["Chico", "Mediano", "Grande"] as const;

export { fotoDe };


/* ── Agrupado por modelo ───────────────────────────────────────────────────
 * El catálogo repite la misma prenda una vez por color: "PLAYERA DRY ACTION
 * CAB." aparece ocho veces seguidas. Para el vendedor son ocho tarjetas
 * idénticas donde debería haber una con ocho muestras de color.
 *
 * El agrupado es solo de presentación: cada variante conserva su SKU, su
 * corrida de tallas y su precio, porque el pedido se levanta por SKU.
 */

export type Grupo = {
  /** Descripción sin el color, que es lo que hace grupo. */
  titulo: string;
  clase: string;
  genero: string;
  material: string;
  manga: string;
  variantes: Prenda[];
};

/** Quita el color del final de la descripción para poder agrupar. */
function tituloSinColor(desc: string, color: string): string {
  let t = desc.trim();
  if (color) {
    const c = color.trim().toUpperCase();
    if (t.toUpperCase().endsWith(c)) t = t.slice(0, t.length - c.length).trim();
  }
  return t.replace(/[-–,]$/, "").trim();
}

export const GRUPOS: readonly Grupo[] = (() => {
  const mapa = new Map<string, Grupo>();
  for (const p of PRENDAS) {
    const titulo = tituloSinColor(p.descripcion, p.color);
    const llave = `${p.clase}|${titulo}|${p.genero}`;
    const g = mapa.get(llave);
    if (g) {
      g.variantes.push(p);
    } else {
      mapa.set(llave, {
        titulo,
        clase: p.clase,
        genero: p.genero,
        material: p.material,
        manga: p.manga,
        variantes: [p],
      });
    }
  }
  // Primero los grupos con foto: en mostrador se compra viendo.
  return [...mapa.values()].sort(
    (a, b) =>
      (b.variantes.some((v) => v.foto) ? 1 : 0) - (a.variantes.some((v) => v.foto) ? 1 : 0),
  );
})();

export function grupoCoincide(g: Grupo, t: string): boolean {
  if (!t) return true;
  return (
    g.titulo.toLowerCase().includes(t) ||
    g.material.toLowerCase().includes(t) ||
    g.variantes.some(
      (v) => v.sku.toLowerCase().includes(t) || v.color.toLowerCase().includes(t),
    )
  );
}
