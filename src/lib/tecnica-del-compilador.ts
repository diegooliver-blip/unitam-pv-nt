import type { TipoLogotipo } from "@/lib/logo-compilador";

/** Las técnicas con su NOMBRE del catálogo: el ERP filtra por la primera letra
 *  de ese nombre, así que no es una etiqueta decorativa. Vivía en
 *  `AjustarLogotipo.tsx`; se trajo aquí (2026-10-14) para que las reglas del
 *  cierre la usen sin cargar la pantalla. */
export const TECNICAS: { valor: TipoLogotipo; nombre: string }[] = [
  { valor: 1, nombre: "Bordado" },
  { valor: 3, nombre: "Impreso" },
  { valor: 5, nombre: "Gorra" },
  { valor: 8, nombre: "Vinil" },
];

/** De qué técnica del compilador habla un nombre del catálogo de bordado.
 *
 * El estudio maneja nombres largos y reales —«Bordado dry action», «Bordado con
 * Aplicación»— y el compilador maneja las cuatro claves que el ERP filtra por
 * la primera letra del nombre. El emparejamiento es por prefijo y cae en
 * Bordado, que es lo que se pide en 7 de cada 10 pedidos. */
export function tecnicaDelCompilador(nombre: string): TipoLogotipo {
  const n = nombre.trim().toLowerCase();
  const exacta = TECNICAS.find((t) => t.nombre.toLowerCase() === n);
  if (exacta) return exacta.valor;
  const porPrefijo = TECNICAS.find((t) => n.startsWith(t.nombre.toLowerCase()));
  return porPrefijo?.valor ?? 1;
}
