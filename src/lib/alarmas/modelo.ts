/* EL MODELO ÚNICO DE ALARMA (v45, Diego 2026-11-30).
 *
 * «Cuando el sistema identifique una restricción, que me dé el tip para
 * resolverlo, que me diga qué está pasando y que me deje dar click en la alarma
 * para que me mande hacia el lugar específico donde se arregla.»
 *
 * Toda restricción que frena o advierte al levantar un pedido —el catálogo de
 * la campana, «Falta en …» del cierre, la zona de avisos del estudio, las
 * restricciones que el sistema aplicó solo— se traduce a ESTA forma por un
 * adaptador (`adaptadores.ts`). Ningún generador reescribe su lógica: sólo se
 * le pone qué pasa, el tip y el lugar exacto. La navegación vive en `ir.ts`. */

export type SeveridadDeAlarma = "bloquea" | "importante" | "aviso";

/** La pantalla donde se arregla.
 *  - `cliente` / `prendas`: el bloque de armar.
 *  - `carrito`: el panel del pedido, en la línea de la prenda.
 *  - `estudio`: el estudio de bordado de ESA prenda (y posición, si hay clave).
 *  - `cierre`: «¿Así va tu pedido?» (la sección la dice `seccion`).
 *  - `aqui`: se arregla en un control que está en todas las pantallas (el pie). */
export type PantallaDeAlarma = "cliente" | "prendas" | "carrito" | "estudio" | "cierre" | "aqui";

export type DestinoDeAlarmaUnica = {
  pantalla: PantallaDeAlarma;
  partidaId?: string | undefined;
  sku?: string | undefined;
  /** La posición (clave del ERP) dentro de la prenda. */
  clave?: string | undefined;
  /** Sección del cierre: el resumen, la firma o levantar. */
  seccion?: "pedido" | "firma" | "levantar" | undefined;
  /** `data-testid` del control exacto que lo resuelve; se enfoca y resalta. */
  control?: string | undefined;
};

export type AlarmaDelPedido = {
  /** Estable mientras la restricción siga viva. */
  id: string;
  severidad: SeveridadDeAlarma;
  /** Una frase, en lenguaje de mostrador: qué está pasando. */
  queEstaPasando: string;
  /** Qué hacer: verbo + objeto, tuteo. */
  tip: string;
  destino: DestinoDeAlarmaUnica;
  /** De dónde sale: la regla o el ERP, con su cita. */
  origen: { regla: string; cita: string };
};

export const PESO_DE_SEVERIDAD: Record<SeveridadDeAlarma, number> = {
  bloquea: 0,
  importante: 1,
  aviso: 2,
};

export const ROTULO_DE_SEVERIDAD: Record<SeveridadDeAlarma, string> = {
  bloquea: "No deja avanzar",
  importante: "Importante",
  aviso: "Aviso",
};

/** Lo que bloquea, primero; a igual severidad, el orden de llegada. */
export function ordenarAlarmas<T extends Pick<AlarmaDelPedido, "severidad">>(
  alarmas: readonly T[],
): T[] {
  return alarmas
    .map((a, i) => ({ a, i }))
    .sort(
      (x, y) => PESO_DE_SEVERIDAD[x.a.severidad] - PESO_DE_SEVERIDAD[y.a.severidad] || x.i - y.i,
    )
    .map((x) => x.a);
}

/** Una alarma está completa si dice qué pasa, da tip y lleva a un lugar. */
export function alarmaCompleta(a: AlarmaDelPedido): boolean {
  return (
    a.queEstaPasando.trim().length > 0 &&
    a.tip.trim().length > 0 &&
    !!a.destino.pantalla &&
    !!a.destino.control
  );
}
