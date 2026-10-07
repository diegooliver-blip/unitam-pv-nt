import { z } from "zod";

/* ENTRADAS DE LAS FUNCIONES DEL ERP · lo que el navegador puede pedir.
 *
 * Nunca la sucursal: la decide la key en el bridge (contrato §Interfaces).
 * Topes de largo y alfabeto cerrado para que nada raro llegue a la URL del
 * túnel; de todas formas cada segmento se codifica (`seg`).
 *
 * ESQUEMAS DE SALIDA: `src/lib/erp/api-v1/*.ts` (otro módulo) aún no existía al
 * escribir esto. Mientras tanto la salida se valida con `DATOS_PENDIENTES`
 * (un comodín JSON dentro de la envoltura `{datos, origen, al}`). Cuando lleguen
 * los esquemas, se cambia AQUÍ y en la llamada de cada función. */
/* `z.json()` y no `z.unknown()`: la salida de una función de servidor tiene que
 * ser serializable, y `unknown` no lo es para el tipo de TanStack Start. Sigue
 * siendo un comodín: sólo exige JSON válido. */
export const DATOS_PENDIENTES = z.json(); // PENDIENTE(api-v1): esquemas de src/lib/erp/api-v1

const sinControl = (s: string) =>
  [...s].every((c) => c.charCodeAt(0) >= 0x20 && c.charCodeAt(0) !== 0x7f);

export const ClaveCliente = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine(sinControl, "sin caracteres de control");

/** SKU de 13 (modelo + color), p. ej. `CACSPMLB5502C`. */
export const Sku13 = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9]{13}$/);
/** Modelo de 10 (padre) o 13 (padre + color). */
export const Modelo10o13 = z
  .string()
  .trim()
  .regex(/^(?:[A-Za-z0-9]{10}|[A-Za-z0-9]{13})$/);
export const Lista = z
  .string()
  .trim()
  .min(1)
  .max(20)
  .regex(/^[A-Za-z0-9 _\-.]+$/);

export const EntradaBusqueda = z.strictObject({ q: z.string().trim().min(3).max(80) });
export const EntradaClave = z.strictObject({ clave: ClaveCliente });
export const EntradaPrecios = z.strictObject({ modelo: Modelo10o13, lista: Lista });
export const EntradaSku = z.strictObject({ sku13: Sku13 });

/* Catálogo, existencias, sucursales e hilos ya usan los esquemas de
 * `src/lib/erp/api-v1/catalogo.ts` (ver `catalogo.ts`). */
