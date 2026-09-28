import type { Encabezado, Entrega, Opciones, Partida } from "@/lib/calculo";
import type { Pago } from "@/lib/pago";

/* El borrador del pedido, guardado en la tablet.
 *
 * El problema que resuelve: en mostrador, una recarga del navegador, un
 * cierre accidental de la pestaña o una tablet que se queda sin batería
 * borraban un pedido de veinte renglones ya capturado. No hay nada más caro
 * que volver a preguntarle todo al cliente que ya te lo dijo.
 *
 * Qué se guarda: lo que se puede volver a capturar sin consecuencias —el
 * cliente, las partidas con sus tallas y bordados, las opciones, la entrega y
 * las observaciones— Y LOS PAGOS YA RECIBIDOS. Estos no son «recapturables»:
 * son dinero que ya está en caja. Sin ellos (auditoría §2.7) un pedido con
 * $1,500 cobrados se retomaba en cero, el checklist decía «Recibido» y el
 * siguiente paso natural era cobrar otra vez.
 *
 * Qué NO se guarda, y es deliberado:
 *  · La FIRMA. Una firma aprueba un diseño concreto que el cliente vio en
 *    pantalla; restaurarla desde el disco sería heredar una aprobación para
 *    algo que nadie volvió a mirar. Al recuperar un borrador hay que firmar
 *    otra vez, y eso es correcto, no una molestia.
 *  · El FOLIO. Un pedido ya levantado no es un borrador.
 *  · EL PROCESO DEL ARTE (`Eleccion.arte.proceso`): la foto recibida, el
 *    recorte y la vista con puntada, tres data URL por bordado. Juntas pasan
 *    fácil de la cuota de localStorage, y un borrador que no se puede escribir
 *    es un borrador perdido entero. Se quitan antes de guardar; el pedido
 *    retomado llega sin ellas y el PDF lo dice con una línea
 *    (`LogotipoDelPdf.proceso`), sin imagen de relleno.
 *
 * Cuándo se borra: al confirmar el pedido, al empezar uno nuevo, y solo por
 * caducidad. La tablet es compartida: un borrador de ayer no debe aparecerle
 * al cliente de hoy, así que caduca en ocho horas —un turno de mostrador— y
 * al vencer se borra sin preguntar.
 */

const LLAVE = "unitam:borrador";
/** Sube cuando cambie la forma del pedido. Un borrador de una versión que se
 * sabe migrar se migra (v1 → v2: no traía pagos, entra con `[]`); cualquier
 * otra se descarta en vez de restaurarse a medias. */
export const VERSION_BORRADOR = 2;
const VERSION = VERSION_BORRADOR;
const HORAS_DE_VIDA = 8;

export type Borrador = {
  v: number;
  en: number;
  encabezado: Encabezado;
  opciones: Opciones;
  partidas: Partida[];
  entrega: Entrega;
  observaciones: string;
  /** Lo ya cobrado. Desde la v2. */
  pagos: Pago[];
};

export function guardarBorrador(b: Omit<Borrador, "v" | "en">): void {
  try {
    // Un pedido sin cliente ni partidas no es un borrador: es una pantalla
    // recién abierta, y guardarla solo dejaría basura en la tablet.
    if (b.encabezado.cliente.trim() === "" && b.partidas.length === 0) {
      localStorage.removeItem(LLAVE);
      return;
    }
    localStorage.setItem(
      LLAVE,
      JSON.stringify({ ...b, partidas: sinProceso(b.partidas), v: VERSION, en: Date.now() }),
    );
  } catch {
    /* Sin almacenamiento (modo privado, cuota llena) el pedido sigue vivo en
     * memoria: se pierde la red de seguridad, no la captura. */
  }
}

/** Las partidas sin `arte.proceso` en ninguna elección: ver arriba por qué no
 *  se guarda. No toca el pedido vivo; devuelve una copia. */
function sinProceso(partidas: readonly Partida[]): Partida[] {
  return partidas.map((p) => ({
    ...p,
    renglones: p.renglones.map((r) => ({
      ...r,
      elecciones: Object.fromEntries(
        Object.entries(r.elecciones).map(([pos, e]) => {
          if (!e.arte?.proceso) return [pos, e];
          const { proceso: _fuera, ...arte } = e.arte;
          return [pos, { ...e, arte }];
        }),
      ),
    })),
  }));
}

export function leerBorrador(): Borrador | null {
  try {
    const raw = localStorage.getItem(LLAVE);
    if (!raw) return null;
    const leido = JSON.parse(raw) as Omit<Borrador, "pagos"> & { pagos?: unknown };
    const b: Borrador | null =
      leido.v === VERSION && Array.isArray(leido.pagos)
        ? (leido as Borrador)
        : leido.v === 1
          ? { ...leido, v: VERSION, pagos: [] }
          : null;
    if (!b) {
      localStorage.removeItem(LLAVE);
      return null;
    }
    if (Date.now() - b.en > HORAS_DE_VIDA * 3_600_000) {
      localStorage.removeItem(LLAVE);
      return null;
    }
    if (!Array.isArray(b.partidas) || typeof b.encabezado?.cliente !== "string") {
      localStorage.removeItem(LLAVE);
      return null;
    }
    return b;
  } catch {
    return null;
  }
}

export function olvidarBorrador(): void {
  try {
    localStorage.removeItem(LLAVE);
  } catch {
    /* nada que borrar si no hay almacenamiento */
  }
}

/** Cuánto tiempo lleva guardado, en palabras de mostrador. */
export function haceCuanto(en: number): string {
  const min = Math.round((Date.now() - en) / 60000);
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} ${min === 1 ? "minuto" : "minutos"}`;
  const h = Math.round(min / 60);
  return `hace ${h} ${h === 1 ? "hora" : "horas"}`;
}
