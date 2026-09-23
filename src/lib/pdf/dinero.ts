/* El dinero, en el PDF, solo se FORMATEA. Nunca se opera.
 *
 * LA REGLA. Si la plantilla del PDF pudiera sumar, restar o multiplicar un
 * monto, existiría una segunda verdad del mismo pedido: la del mostrador y la
 * del papel. Cualquier diferencia entre las dos —un redondeo distinto, un
 * cargo que aquí sí se cuenta y allá no— la descubre el cliente con el
 * documento firmado en la mano. Por eso este archivo es el único sitio del
 * generador donde un monto se toca, y lo único que hace es escribirlo.
 *
 * CÓMO SE VERIFICA. `evals/datos/reglas-pedido-pdf.ts` lee el código fuente de
 * `secciones.ts` —la plantilla— con los comentarios y las cadenas ya quitados,
 * y falla si encuentra un operador aritmético en una línea que mencione un
 * monto. No es una promesa: es una prueba que corre.
 */
import { formatoMXN } from "@/lib/datos-reales";

/** Un monto, tal como llegó del servidor. */
export const pesos = (n: number): string => formatoMXN(n);

/** La tasa de IVA NO es un monto: es la tasa que la sucursal tiene asignada
 *  (16 % o 8 % en frontera). Pasarla a por ciento es notación, no cuenta del
 *  pedido, y por eso vive aquí y no en la plantilla. */
export const tasaEnPorCiento = (tasa: number): string => `${(tasa * 100).toFixed(0)} %`;

/** Una medida en milímetros con un decimal. Tampoco es dinero. */
export const mm = (v: number | null): string => (v == null ? "PENDIENTE" : `${v.toFixed(1)} mm`);
