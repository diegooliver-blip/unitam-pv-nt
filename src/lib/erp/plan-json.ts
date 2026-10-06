import type { PlanDeTransacciones, ValorDeParametro } from "@/lib/erp/transacciones-del-pedido";

/* EL PLAN AL NT, EN JSON (Diego, 2026-10-06: «que siempre sea un JSON, ya que
 * así lo solicita el sistema NT»).
 *
 * Es lo que pinta «Simular envío al punto de venta» y lo que se copia. Lleva
 * TODAS las variables de cada SP, con su nombre tal cual y su valor tal cual
 * sale de `planDeTransacciones`: los PENDIENTE siguen siendo el texto
 * «PENDIENTE: <motivo>» (placeholder honesto, nunca un valor inventado) y los
 * renglones (pvPedKitLog, pagos) son arreglos de objetos. Lo interno del plan
 * —de dónde sale cada valor, evidencia— no viaja: no es parte de lo que recibe
 * el NT. */

export type TransaccionJson = {
  orden: number;
  transaccion: 1 | 2 | 3;
  sp: string;
  paso: string;
  logotipo?: string;
  parametros: Record<string, ValorDeParametro>;
};

export type PlanJson = {
  simulacion: true;
  sucursal: string;
  transacciones: TransaccionJson[];
  pendientes: string[];
};

export function planComoJson(plan: PlanDeTransacciones): PlanJson {
  return {
    simulacion: plan.simulacion,
    sucursal: plan.sucursal,
    transacciones: plan.pasos.map((p, i) => ({
      orden: i + 1,
      transaccion: p.transaccion,
      sp: p.sp,
      paso: p.paso,
      ...(p.logotipo ? { logotipo: p.logotipo } : {}),
      parametros: { ...p.parametros },
    })),
    pendientes: [...plan.pendientes],
  };
}

/** El texto exacto que se muestra y se copia: JSON válido, sangría de 2. */
export function textoJsonDelPlan(plan: PlanDeTransacciones): string {
  return JSON.stringify(planComoJson(plan), null, 2);
}
