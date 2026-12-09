import {
  calcularEntregaEnVivo,
  type CalendarioSuperFast,
  type ContactoDeSucursal,
  type DatosDelErp,
  type EntregaEnVivo,
  type ExistenciaDeSucursal,
  type Festivo,
} from "@/lib/entrega/en-vivo";
import type { EntradaRevisarEntrega } from "@/lib/entrega/contrato";
import { enMexico } from "@/lib/entrega/en-vivo";
import { plazoPorOmisionDeSucursal, plazosDeSucursal } from "@/lib/erp/plazos-de-entrega";

/* EL SERVICIO ÚNICO DE ENTREGA (v44 · P8B, C35). Toda fecha que se le dice al
 * cliente sale de aquí: el panel «Revisar entrega», el comprobante y el
 * `fechaent` que viaja al punto de venta.
 *
 * Sin `createServerFn` ni red propia: recibe `pedir` (la llamada al bridge) y
 * `ahora` (el reloj), así la prueba corre con dobles y reloj fijo. La función
 * de servidor (`revisar-entrega.ts`) le pasa `llamarApi` y `new Date()`.
 *
 * Caché de 60 s por recurso del bridge: el calendario Super Fast y la
 * existencia cambian durante el día, pero no entre dos toques seguidos. Un
 * recurso que falla NO se guarda (el siguiente toque vuelve a intentar). */

export const CACHE_MS = 60_000;

export type Recurso =
  | { ruta: "/super-fast/calendario" }
  | { ruta: "/festivos"; desde: string }
  | { ruta: "/sucursales/contacto" }
  | { ruta: "/existencias"; sku13: string };

export type DependenciasDeEntrega = {
  ahora: () => Date;
  /** Devuelve `datos` del sobre del bridge, o lanza si el ERP no contestó. */
  pedir: (r: Recurso) => Promise<unknown>;
  /** Sucursal de la existencia «aquí» y la de los plazos (hardcodes). */
  sucursalExistencia: string;
  sucursalPlazos: string;
};

const MOTIVO: Record<Recurso["ruta"], string> = {
  "/super-fast/calendario": "el calendario Super Fast no contestó",
  "/festivos": "los días festivos no contestaron",
  "/sucursales/contacto": "los teléfonos de las sucursales no contestaron",
  "/existencias": "la existencia no contestó",
};

export function crearServicioDeEntrega(dep: DependenciasDeEntrega) {
  const cache = new Map<string, { hasta: number; valor: unknown }>();

  async function leer<T>(r: Recurso, motivos: string[]): Promise<T | null> {
    const llave = JSON.stringify(r);
    const t = dep.ahora().getTime();
    const guardado = cache.get(llave);
    if (guardado && guardado.hasta > t) return guardado.valor as T;
    try {
      const valor = await dep.pedir(r);
      cache.set(llave, { hasta: t + CACHE_MS, valor });
      if (cache.size > 500) for (const [k, v] of cache) if (v.hasta <= t) cache.delete(k);
      return valor as T;
    } catch {
      if (!motivos.includes(MOTIVO[r.ruta])) motivos.push(MOTIVO[r.ruta]);
      return null;
    }
  }

  return async function revisarEntrega(entrada: EntradaRevisarEntrega): Promise<EntregaEnVivo> {
    const ahora = dep.ahora();
    const hoy = enMexico(ahora).dia;
    const desde = `${hoy.slice(0, 4)}-${hoy.slice(4, 6)}-${hoy.slice(6, 8)}`;
    const motivos: string[] = [];
    const modelos = [...new Set(entrada.partidas.map((p) => p.sku13))];
    const [calendario, festivos, contactos, ...porModelo] = await Promise.all([
      entrada.modalidad === "super-fast"
        ? leer<CalendarioSuperFast>({ ruta: "/super-fast/calendario" }, motivos)
        : Promise.resolve(null),
      leer<Festivo[]>({ ruta: "/festivos", desde }, motivos),
      leer<ContactoDeSucursal[]>({ ruta: "/sucursales/contacto" }, motivos),
      ...modelos.map((sku13) =>
        leer<ExistenciaDeSucursal[]>({ ruta: "/existencias", sku13 }, motivos),
      ),
    ]);
    const existencias: DatosDelErp["existencias"] = {};
    modelos.forEach((m, i) => (existencias[m] = porModelo[i] ?? null));
    /* Sin plazo elegido: el de omisión de la sucursal de los plazos, no el de
     * PRUEBAS (2026-12-09). Sin plazos para ella, `plazo` queda null. */
    const cve = entrada.cveEntrega || plazoPorOmisionDeSucursal(dep.sucursalPlazos);
    const plazo = plazosDeSucursal(dep.sucursalPlazos).find((p) => p.clave === cve) ?? null;
    return calcularEntregaEnVivo({
      ahora,
      modalidad: entrada.modalidad,
      sucursal: dep.sucursalExistencia,
      plazo: plazo
        ? { clave: plazo.clave, descripcion: plazo.descripcion, dias: plazo.dias }
        : null,
      partidas: entrada.partidas,
      erp: { calendario, festivos, existencias, contactos, motivos },
      fechaCapturada: entrada.fechaCapturada ?? null,
    });
  };
}
