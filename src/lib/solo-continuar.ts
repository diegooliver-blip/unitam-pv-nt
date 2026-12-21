/* C44 · SOLO «CONTINUAR» AVANZA (Diego, 2026-12-21).
 *
 * Ningún otro botón, selección, borrado, guardado ni campo completo cambia de
 * pantalla, pestaña, paso, sección ni mueve el foco por sí solo. «Continuar»
 * guarda antes de avanzar; si algo falta, no avanza y dice qué falta.
 *
 * Aquí vive la lógica pura que las pantallas comparten y que la regla
 * `evals/datos/reglas-solo-continuar-avanza.ts` fija. */

import { formatoTelefono } from "@/lib/momentos";

/** El turno que se ve en el alta de cliente.
 *
 * - `editando`: el turno que la persona reabrió a mano (renglón o atrás).
 * - `fijo`: el turno en el que está; sólo cambia cuando toca «Seguir»/Enter.
 * - `derivado`: el turno que tocaría según lo capturado.
 *
 * Que un dato quede completo cambia `derivado`, NUNCA lo que se ve. La única
 * excepción es la clave repetida que el ERP descubre después de llegar al
 * cierre: ahí se regresa a corregirla, porque con ella el alta no se puede
 * mandar (no es avanzar, es no dejar pasar algo que falta). */
export function turnoDelAlta<T extends string>(
  editando: T | null,
  fijo: T | "cierre",
  derivado: T | "cierre",
): T | "cierre" {
  if (editando !== null) return editando;
  if (fijo === "cierre" && derivado === ("clave" as T)) return derivado;
  return fijo;
}

/** El teléfono como se LEE mientras se escribe: «8331234567» → «833 123 4567».
 * Sólo presentación: lo que se guarda sigue siendo lo que ya guardaba la
 * plataforma (los dígitos tal como se teclearon). */
export function telefonoAgrupado(digitos: string): string {
  return formatoTelefono(digitos);
}
