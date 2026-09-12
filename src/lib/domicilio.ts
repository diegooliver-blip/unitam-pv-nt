import type { Entrega } from "@/lib/calculo";
import { CP_VALIDO } from "@/lib/sat";

/* Domicilio de entrega · regla del módulo EntregaPedidos del ERP (2026-09-11).
 *
 * LA REGLA, literal: si la entrega NO es local, el domicilio debe venir
 * COMPLETO —atención a, calle, número exterior, colonia, ciudad, estado, código
 * postal y teléfono—. Falta uno y el pedido se bloquea.
 *
 * POR QUÉ IMPORTA MÁS DE LO QUE PARECE. Un envío sin dirección completa no es
 * un pedido con un campo vacío: es una caja que sale de la sucursal, viaja, y
 * regresa. El costo del flete se paga dos veces y el cliente espera el doble.
 * La paquetería no adivina la colonia.
 *
 * Hasta hoy la plataforma tenía los nueve campos en pantalla y **no validaba
 * ninguno**: se podía levantar un envío a domicilio con la dirección en blanco.
 *
 * El número interior NO es obligatorio: hay domicilios que no lo tienen. Esa es
 * la única excepción, y también es la del ERP.
 */

/** Los campos que el ERP exige cuando la entrega no es local. */
export const CAMPOS_DOMICILIO = [
  ["atencionA", "a nombre de quién llega"],
  ["calle", "la calle"],
  ["numExt", "el número exterior"],
  ["colonia", "la colonia"],
  ["municipio", "el municipio"],
  ["estado", "el estado"],
  ["codigoPostal", "el código postal"],
  ["telefono", "un teléfono de contacto"],
] as const;

export type FaltaDomicilio = { campo: string; que: string };

/** Qué le falta al domicilio para poder mandar el pedido.
 *
 * Con entrega en tienda no se pide nada: el cliente pasa por él. */
export function faltaDomicilio(entrega: Entrega): FaltaDomicilio[] {
  if (entrega.tipo !== "DOMICILIO") return [];

  const out: FaltaDomicilio[] = [];
  for (const [campo, que] of CAMPOS_DOMICILIO) {
    if (!String(entrega[campo] ?? "").trim()) out.push({ campo, que });
  }
  // El CP además tiene que ser un CP, no cualquier cosa.
  if (String(entrega.codigoPostal ?? "").trim() && !CP_VALIDO(entrega.codigoPostal)) {
    out.push({ campo: "codigoPostal", que: "un código postal de cinco dígitos" });
  }
  return out;
}

export function motivoDomicilio(faltan: FaltaDomicilio[]): string {
  if (faltan.length === 0) return "";
  const lista = faltan.map((f) => f.que);
  const ultimo = lista.pop()!;
  const texto = lista.length > 0 ? `${lista.join(", ")} y ${ultimo}` : ultimo;
  return `Para mandarlo a domicilio falta ${texto}. Una caja sin dirección completa se va y regresa.`;
}
