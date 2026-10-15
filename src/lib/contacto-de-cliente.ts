/* Contacto del cliente recordado por tablet (WhatsApp y correo). El índice del
 * ERP no los trae; la segunda vez que vuelve el mismo cliente ya viene lleno.
 * Se lee en el paso 1 y se escribe en el cierre (2026-10-15, «¿Cómo le
 * avisamos?» se movió al paso 5). Nunca sale de la tablet. */

export const CONTACTO_KEY = "unitam:contacto-clientes";

export type Contacto = { telefono?: string; correo?: string };

/** El indice del ERP no trae telefono ni correo. Lo que si podemos es
 * recordar el contacto por tablet: la segunda vez que vuelve el mismo
 * cliente, ya viene lleno. */
export function leerContacto(nombre: string): Contacto {
  try {
    const raw = localStorage.getItem(CONTACTO_KEY);
    return raw ? ((JSON.parse(raw) as Record<string, Contacto>)[nombre] ?? {}) : {};
  } catch {
    return {};
  }
}

export function guardarContacto(nombre: string, parche: Contacto): void {
  try {
    const raw = localStorage.getItem(CONTACTO_KEY);
    const todos = raw ? (JSON.parse(raw) as Record<string, Contacto>) : {};
    todos[nombre] = { ...todos[nombre], ...parche };
    localStorage.setItem(CONTACTO_KEY, JSON.stringify(todos));
  } catch {
    /* sin persistencia: el contacto se pide otra vez */
  }
}
