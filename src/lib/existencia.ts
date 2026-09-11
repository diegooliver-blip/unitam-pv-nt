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

export type Disponibilidad = {
  /** Lo que hay en el almacén central. null = no lo sabemos todavía. */
  existencia: number | null;
  /** Piezas que se toman del piso de la sucursal. */
  deTienda: number;
  /** Piezas que vienen de otra sucursal. */
  deTraspaso: number;
};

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
  if (d.existencia == null) return "sin-verificar";
  const delAlmacen = Math.max(0, cantidad - d.deTienda - d.deTraspaso);
  if (delAlmacen + d.deTraspaso > d.existencia) return "insuficiente";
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
      if (!d || d.existencia == null) continue;
      if (deAlmacen(r) + d.deTraspaso > d.existencia) {
        out.push({
          partida: i + 1,
          talla: r.talla,
          pedido: deAlmacen(r) + d.deTraspaso,
          hay: d.existencia,
          porTienda: false,
        });
      }
      if (d.deTienda > 0 && sucursalLibre === false) {
        out.push({
          partida: i + 1,
          talla: r.talla,
          pedido: d.deTienda,
          hay: d.existencia,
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
      p.renglones.filter((r) => r.cantidad > 0 && (r.disponibilidad?.existencia ?? null) == null)
        .length,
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
      : `talla ${f.talla} de la partida ${f.partida}: se piden ${f.pedido} y hay ${f.hay}`;
  return `No alcanza el inventario: ${faltan.map(linea).join("; ")}.`;
}
