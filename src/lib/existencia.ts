import type { Partida, RenglonTalla } from "@/lib/calculo";

/* Existencia · R1 y R2, traducidas del ERP.
 *
 * Fuente: Unitam.Core/Pedidos/Models/ValidarInventario.cs del NT (SVN UnitamCode,
 * leído el 2026-09-11) y proceso-01 de las colaboradoras.
 *
 * LO QUE APRENDIMOS LEYENDO EL ERP: la existencia no es un número, son cuatro.
 * Una talla de una partida se surte de tres orígenes distintos y se compara
 * contra lo que de verdad hay:
 *
 *   deAlmacen     lo que se toma del almacén central
 *   deTienda      lo que se toma del piso de la sucursal
 *   deTraspaso    lo que viene de otra sucursal
 *   existencia    lo que de verdad hay en almacén
 *
 * Y dos reglas, copiadas de ValidarInventario.Validar():
 *
 *   1. deAlmacen + deTraspaso > existencia  ->  el pedido NO se guarda.
 *   2. Tomar de tienda solo se permite si la sucursal es "libre" (SucLib en el
 *      ERP). Si no lo es, el mensaje del ERP es literal: "No se puede tomar de
 *      tienda".
 *
 * POR QUÉ HOY NO BLOQUEA NADA: no tenemos feed de inventario. En datos-reales/
 * no hay una sola cifra de existencia, y el ERP la saca de su base de datos en
 * vivo. Inventar existencias para que la pantalla se vea completa es justo lo
 * que la regla de procedencia prohíbe. Así que:
 *
 *   - La regla está escrita, probada y lista.
 *   - `existencia: null` significa "no sabemos", y se dice en pantalla.
 *   - El día que exista el feed, la validación empieza a morder sin tocar una
 *     línea de producto: solo se llena `existencia`.
 *
 * Un pedido con existencia sin verificar NO se bloquea —dejaría la plataforma
 * inservible— pero queda marcado, y esa marca llega al documento del cliente.
 */

/* CORRECCION del 2026-09-11, despues de leer ExistenciaxSuc del ERP. El modelo
 * de arriba se quedaba corto en dos cosas, y las dos importan:
 *
 *  1. EXISTENCIA NO ES LO MISMO QUE DISPONIBLE. `Spu_ExistenciaxSuc` devuelve
 *     tres cifras por sucursal: Exist, Asign y disponible. Lo asignado ya esta
 *     comprometido en otros pedidos. Validar contra `existencia` en vez de
 *     contra `disponible` deja vender dos veces la misma prenda.
 *  2. HAY EXISTENCIA EN TIENDA, aparte de la del almacen. `PedidoPartida` del
 *     ERP trae `ExistenciaAlmacen` Y `ExistenciaTienda`, las dos anulables:
 *     el propio ERP admite no saber.
 *
 * Y hay un concepto que no teniamos: lo que viene EN CAMINO. El mismo SP
 * devuelve una segunda tabla con las ordenes de produccion pendientes de ese
 * SKU, con fecha y cantidad. Eso es lo que permite prometer una fecha cuando no
 * hay existencia hoy (R9), en vez de decir que no y perder la venta. */

export type OrdenProduccion = {
  /** Folio de la orden de produccion en el ERP. */
  op: string;
  /** Fecha comprometida, yyyy-mm-dd. */
  fecha: string;
  cantidad: number;
};

export type Disponibilidad = {
  /** Lo que hay fisicamente en el almacen central. null = no lo sabemos. */
  existencia: number | null;
  /** De lo anterior, lo ya comprometido en otros pedidos. */
  asignado?: number;
  /** Lo que hay en el piso de la sucursal. null = no lo sabemos. */
  enTienda?: number | null;
  /** Piezas que se toman del piso de la sucursal. */
  deTienda: number;
  /** Piezas que vienen de otra sucursal. */
  deTraspaso: number;
  /** Lo que viene en camino de produccion, si lo hay. */
  enProduccion?: OrdenProduccion[];
};

/** Lo que de verdad se puede comprometer: lo que hay menos lo ya asignado.
 * Es contra ESTO que valida el ERP, no contra la existencia bruta. */
export function disponibleDe(d: Disponibilidad): number | null {
  if (d.existencia == null) return null;
  return Math.max(0, d.existencia - (d.asignado ?? 0));
}

/** La orden de produccion mas proxima que cubre lo que falta. Sirve para
 * proponerle al cliente una fecha en vez de decirle que no hay. */
export function proximaEntrada(d: Disponibilidad, faltan: number): OrdenProduccion | null {
  const ops = [...(d.enProduccion ?? [])].sort((a, b) => a.fecha.localeCompare(b.fecha));
  let suma = 0;
  for (const op of ops) {
    suma += op.cantidad;
    if (suma >= faltan) return op;
  }
  return null;
}

export const SIN_VERIFICAR: Disponibilidad = {
  existencia: null,
  deTienda: 0,
  deTraspaso: 0,
};

/** Lo que se toma del almacén: lo pedido menos lo que sale de tienda o traspaso. */
export function deAlmacen(r: RenglonTalla): number {
  const d = r.disponibilidad ?? SIN_VERIFICAR;
  return Math.max(0, r.cantidad - d.deTienda - d.deTraspaso);
}

export type EstadoTalla = "sin-verificar" | "en-almacen" | "de-tienda" | "insuficiente";

/* SucLib del ERP: si la sucursal puede surtir del piso o no. Es configuración
 * por sucursal y NO la tenemos: datos-reales/ no trae esa bandera. `null` es
 * "no sabemos", y con null la regla de tienda no acusa a nadie. */
export type SucursalLibre = boolean | null;

export function sucursalEsLibre(_clave: string): SucursalLibre {
  return null; // PENDIENTE: falta el mapa sucursal -> SucLib del ERP.
}

/** El semáforo de una cantidad contra su disponibilidad. */
export function estadoDeCantidad(
  cantidad: number,
  disponibilidad: Disponibilidad | undefined,
  sucursalLibre: SucursalLibre,
): EstadoTalla {
  const d = disponibilidad ?? SIN_VERIFICAR;
  const hay = disponibleDe(d);
  if (hay == null) return "sin-verificar";
  const delAlmacen = Math.max(0, cantidad - d.deTienda - d.deTraspaso);
  if (delAlmacen + d.deTraspaso > hay) return "insuficiente";
  if (d.deTienda > 0) return sucursalLibre === false ? "insuficiente" : "de-tienda";
  return "en-almacen";
}

/** El semáforo de una talla ya capturada. */
export const estadoDe = (r: RenglonTalla, sucursalLibre: SucursalLibre): EstadoTalla =>
  estadoDeCantidad(r.cantidad, r.disponibilidad, sucursalLibre);

export type FaltaExistencia = {
  partida: number;
  talla: string;
  pedido: number;
  hay: number;
  /** true cuando el problema es que se está tomando de tienda sin permiso. */
  porTienda: boolean;
  /** Cuándo entra lo que falta, si viene en camino de producción. */
  entra?: OrdenProduccion;
};

/** R1 · La validación del ERP, traducida renglón por renglón.
 *
 * `sucursalLibre` es el SucLib del ERP: en una sucursal libre sí se puede tomar
 * del piso; en las demás, no. */
export function faltaExistencia(
  partidas: Partida[],
  sucursalLibre: SucursalLibre,
): FaltaExistencia[] {
  const out: FaltaExistencia[] = [];
  partidas.forEach((p, i) => {
    for (const r of p.renglones) {
      const d = r.disponibilidad;
      // Sin dato no se acusa a nadie: eso es "sin verificar", no "insuficiente".
      if (!d) continue;
      const hay = disponibleDe(d);
      if (hay == null) continue;
      if (deAlmacen(r) + d.deTraspaso > hay) {
        const pedido = deAlmacen(r) + d.deTraspaso;
        out.push({
          partida: i + 1,
          talla: r.talla,
          pedido,
          hay,
          porTienda: false,
          ...(proximaEntrada(d, pedido - hay) ? { entra: proximaEntrada(d, pedido - hay)! } : {}),
        });
      }
      if (d.deTienda > 0 && sucursalLibre === false) {
        out.push({
          partida: i + 1,
          talla: r.talla,
          pedido: d.deTienda,
          hay,
          porTienda: true,
        });
      }
    }
  });
  return out;
}

/** Renglones cuya existencia todavía no se puede consultar. No bloquean: se
 * declaran. */
export function sinVerificar(partidas: Partida[]): number {
  return partidas.reduce(
    (a, p) =>
      a +
      p.renglones.filter(
        (r) => r.cantidad > 0 && (r.disponibilidad ? disponibleDe(r.disponibilidad) : null) == null,
      ).length,
    0,
  );
}

/** El mensaje del ERP, con su forma: partida, talla y las dos cifras.
 * "Partida 003 - Talla M: 12/7" era ilegible en mostrador; aquí se dice en
 * palabras, pero con los mismos números. */
export function motivoExistencia(faltan: FaltaExistencia[]): string {
  if (faltan.length === 0) return "";
  const linea = (f: FaltaExistencia) =>
    f.porTienda
      ? `talla ${f.talla} de la partida ${f.partida} no se puede tomar del piso en esta sucursal`
      : `talla ${f.talla} de la partida ${f.partida}: se piden ${f.pedido} y hay ${f.hay}` +
        (f.entra ? ` (entran ${f.entra.cantidad} el ${f.entra.fecha})` : "");
  return `No alcanza el inventario: ${faltan.map(linea).join("; ")}.`;
}
