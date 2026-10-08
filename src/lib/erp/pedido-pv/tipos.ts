import type { RegistroDePedido } from "@/server/pedidos/repositorio";
import type { ClavesDeLogo } from "@/lib/erp/pedido-nt/armar";
import type { EntradaDelAlta } from "@/lib/alta-nt/armar";

/* EL PEDIDO AL NT POR `Usp_InsPedidoPv` (Diego, 2026-10-08) · contrato común.
 * Contrato completo y decisiones en `docs/erp/pedido-pv-contrato.md`. Cada
 * sección (`logotipos.ts`, `encabezado.ts`, `partidas.ts`,
 * `textos-entrega.ts`) devuelve su parte del JSON y sus pendientes; `armar.ts`
 * las compone. Un dato que falta va `null` + un `Pendiente`: nunca se inventa. */

/** Lo que falta o no cuadra; con uno solo, el JSON no se envía. */
export type Pendiente = { campo: string; motivo: string };

/** La misma entrada que hoy arma el pedido de mostrador, más las altas de
 *  logotipo nuevas que viajan en el mismo JSON. */
export type EntradaPedidoPv = {
  registro: RegistroDePedido;
  claves?: ClavesDeLogo;
  altas?: readonly EntradaDelAlta[];
};

export type Seccion<T> = { datos: T; pendientes: Pendiente[] };
