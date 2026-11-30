import { z } from "zod";

/* ENTRADAS DE LAS FUNCIONES DEL ERP · lo que el navegador puede pedir.
 *
 * Nunca la sucursal: la decide la key en el bridge (contrato §Interfaces).
 * Topes de largo y alfabeto cerrado para que nada raro llegue a la URL del
 * túnel; de todas formas cada segmento se codifica (`seg`).
 *
 * ESQUEMAS DE SALIDA: `src/lib/erp/api-v1/*.ts` (clientes, listas, precios,
 * catálogo) y `src/lib/erp/contrato-bridge.ts` (salud y los alias de `/erp/*`).
 *
 * LA SUCURSAL: la pone el servidor, hardcodeada por orden de Diego 2026-10-07
 * (`sucursal-de-consulta.ts`: PRUEBAS para listas, NORTE para lo demás), nunca
 * la entrada. Por eso todas las entradas son estrictas y ninguna la
 * acepta. */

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

/* ── Alias de lo que ya servía `/erp/*` (`bridge/api-v1.ts`, `alias`) ───── */

/** Texto corto de una consulta (clase, vista, girado, bordado, q…). */
const TextoCorto = z.string().trim().max(80).refine(sinControl, "sin caracteres de control");
const Entero = z.number().int().min(0).max(1_000_000);

export const EntradaArticulo = z.strictObject({
  sku: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[A-Za-z0-9-]+$/),
  fresco: z.boolean().optional(),
});
export const EntradaSkuCorto = z.strictObject({
  sku: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[A-Za-z0-9-]+$/),
});
export const EntradaVistas = z.strictObject({
  clase: TextoCorto,
  idTipoPrenda: Entero,
  girado: Entero.optional(),
  bordado3d: Entero.optional(),
});
export const EntradaPosiciones = z.strictObject({
  vista: TextoCorto,
  clase: TextoCorto,
  idTipoPrenda: Entero,
  tipoMediano: Entero.optional(),
  idTipoLogo: Entero.optional(),
  girado: TextoCorto.optional(),
  bordado3d: Entero.optional(),
});
export const EntradaClase = z.strictObject({ clase: TextoCorto });
export const EntradaLogotipos = z.strictObject({ cliente: ClaveCliente, q: TextoCorto.optional() });
export const EntradaUsoDeLogotipos = z.strictObject({ cliente: ClaveCliente });
export const EntradaPedidosDelCliente = z.strictObject({
  clave: ClaveCliente,
  n: z.number().int().min(1).max(50).optional(),
});
export const EntradaHistorialDelCliente = z.strictObject({ clave: ClaveCliente });
/** v44 · «Lo que suele comprar»: ventana en meses (24 por omisión). */
export const EntradaPrendasDelCliente = z.strictObject({
  clave: ClaveCliente,
  meses: z.number().int().min(1).max(60).optional(),
});
export const EntradaPedido = z.strictObject({
  serie: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[A-Za-z0-9-]+$/),
  folio: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[A-Za-z0-9-]+$/),
});
export const EntradaTamanoLogo = z.strictObject({
  tamano: Entero,
  bordado: TextoCorto,
  bordado3d: Entero.optional(),
});
/* Catálogo, existencias, sucursales e hilos ya usan los esquemas de
 * `src/lib/erp/api-v1/catalogo.ts` (ver `catalogo.ts`). */
