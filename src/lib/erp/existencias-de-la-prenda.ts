import type { ArticuloDelErp } from "@/lib/erp/contrato-bridge";

/* EXISTENCIAS DE LA PRENDA, A PETICIÓN (orden de Diego, 2026-12-14).
 *
 * Lo que la colaboradora ve en el NT al picar «Agregar productos» y elegir un
 * modelo: la rejilla por talla con «Exi.Alm.» y «Exi.Tda.»
 * (UscSelectorProducto.Designer.cs:251 y :278) y, al abrir el «+» de una talla,
 * sus órdenes de producción con OP, Fecha y Cantidad (:133-154). El NT lo llena
 * con `spu_PedidoPartida_Sel`: tabla 3 = inventario por talla, tabla 4 = OPs de
 * `fncPlaneadoDetallado` (ProductosPedido.cs:42-48 y :184-195).
 *
 * Aquí sale de `/erp/articulo/:modelo` con la sucursal de la sesión, que lee
 * las mismas cifras: disponible = QTYONHND − ATYALLOC del almacén de la
 * sucursal y de `ALM PT`, y las mismas OPs (`spu_ConsultaArticulo` RS0 y RS3;
 * comparado en vivo el 2026-12-14 contra `spu_PedidoPartida_Sel`: iguales).
 * DIFERENCIA DECLARADA: el NT pone la tienda en 0 si la sucursal no está en
 * `Spu_SucursalLib` (no puede tomar de tienda); aquí se dice lo que hay.
 *
 * Módulo puro: ni red ni React. Lo que el ERP no mandó viaja `null`, nunca 0. */

export type LlegadaATienda = {
  /** Folio de la orden de producción, tal cual lo manda el ERP. */
  op: string;
  /** `AAAA-MM-DD`; `null` = el ERP no le puso fecha (centinela 1900-01-01). */
  fecha: string | null;
  cantidad: number;
};

export type FilaDeExistencia = {
  sku: string;
  talla: string;
  enTienda: number;
  enAlmacen: number;
  /** Piezas en el almacén de tránsito de la sucursal; `null` = no vino. */
  enTransito: number | null;
  descontinuada: boolean;
  /** Lo del «+» del NT, de la más próxima a la más lejana. */
  llegadas: LlegadaATienda[];
  /** La primera llegada con fecha y piezas; `null` = nada programado. */
  proxima: LlegadaATienda | null;
};

export type TablaDeExistencias = {
  sucursal: string;
  filas: FilaDeExistencia[];
  totalEnTienda: number;
  totalEnAlmacen: number;
};

const entero = (n: number | null | undefined): number =>
  typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;

/** `orden`: posición de la talla en el catálogo (las desconocidas al final). */
export function tablaDeExistencias(
  articulo: Pick<ArticuloDelErp, "sucursal" | "tallas">,
  orden: (talla: string) => number | undefined = () => undefined,
): TablaDeExistencias {
  const filas = articulo.tallas.map((t): FilaDeExistencia => {
    const llegadas = (t.ops ?? [])
      /* El ERP manda OPs ya surtidas con Cantidad 0: no traen nada a tienda. */
      .filter((o) => o.cantidad > 0)
      .map((o) => ({ op: o.op.trim(), fecha: o.fecha ?? null, cantidad: entero(o.cantidad) }))
      .sort((a, b) => (a.fecha ?? "9999").localeCompare(b.fecha ?? "9999"));
    return {
      sku: t.sku,
      talla: t.talla,
      enTienda: entero(t.tienda),
      enAlmacen: entero(t.almacen),
      enTransito: t.transito == null ? null : entero(t.transito),
      descontinuada: t.descontinuada,
      llegadas,
      proxima: llegadas.find((l) => l.fecha !== null) ?? null,
    };
  });
  filas.sort(
    (a, b) =>
      (orden(a.talla) ?? Number.MAX_SAFE_INTEGER) - (orden(b.talla) ?? Number.MAX_SAFE_INTEGER) ||
      a.talla.localeCompare(b.talla),
  );
  return {
    sucursal: articulo.sucursal,
    filas,
    totalEnTienda: filas.reduce((s, f) => s + f.enTienda, 0),
    totalEnAlmacen: filas.reduce((s, f) => s + f.enAlmacen, 0),
  };
}

/** Lo que la hoja enseña según cómo contestó el ERP. */
export type EstadoDeLaConsulta =
  /** La consulta va en camino: ninguna cifra en pantalla. */
  | { fase: "consultando" }
  /** El ERP no contestó y no hay nada que enseñar: se dice y se ofrece reintentar. */
  | { fase: "sin-respuesta" }
  /** El ERP contestó ahora. */
  | { fase: "al-momento"; tabla: TablaDeExistencias; al: string }
  /** El ERP no contestó; lo que se ve es lo último que dijo, con su hora. */
  | { fase: "ultima-conocida"; tabla: TablaDeExistencias; al: string }
  /** Bridge simulado (desarrollo y pruebas): cifras de demostración, se dice. */
  | { fase: "demostracion"; tabla: TablaDeExistencias; al: string }
  /** El ERP contestó y no tiene tallas de ese modelo en esa sucursal. */
  | { fase: "sin-tallas"; sucursal: string };

export type RespuestaDeExistencias = {
  datos: Pick<ArticuloDelErp, "sucursal" | "tallas">;
  origen: "vivo" | "snapshot" | "simulado";
  al: string;
  copiaLocal: boolean;
} | null;

export function estadoDeLaConsulta(
  consultando: boolean,
  r: RespuestaDeExistencias,
  orden?: (talla: string) => number | undefined,
): EstadoDeLaConsulta {
  if (consultando) return { fase: "consultando" };
  if (!r) return { fase: "sin-respuesta" };
  const vivo = r.origen === "vivo" && !r.copiaLocal;
  if (r.datos.tallas.length === 0)
    return vivo ? { fase: "sin-tallas", sucursal: r.datos.sucursal } : { fase: "sin-respuesta" };
  const tabla = tablaDeExistencias(r.datos, orden);
  if (r.origen === "simulado" && !r.copiaLocal) return { fase: "demostracion", tabla, al: r.al };
  return { fase: vivo ? "al-momento" : "ultima-conocida", tabla, al: r.al };
}

/** «Llegan 54 el 25 dic 2026»: el resumen de la talla sin abrir el «+». */
export function resumenDeLlegada(
  f: Pick<FilaDeExistencia, "llegadas" | "proxima">,
  fecha: (iso: string) => string,
): string {
  if (f.llegadas.length === 0) return "Sin producción programada";
  if (!f.proxima) return "Producción programada sin fecha en el ERP";
  const mas = f.llegadas.length - 1;
  return `${f.proxima.cantidad} pzas · ${fecha(f.proxima.fecha as string)}${mas > 0 ? ` · +${mas} más` : ""}`;
}
