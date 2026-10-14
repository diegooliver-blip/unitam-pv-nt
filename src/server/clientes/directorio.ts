import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";

/* EL DIRECTORIO DE CLIENTES DEL ERP · consultable, no descargable.
 *
 * ── EL DEFECTO QUE CIERRA (auditoría H4) ───────────────────────────────────
 *
 * Los 4 329 nombres reales del ERP —muchos de personas físicas— vivían en
 * `src/lib/clientes.ts` y la pantalla los traía con `import()` diferido. Un
 * import diferido sigue siendo un archivo del navegador: cualquiera podía
 * bajarse el directorio completo de clientes de UNITAM desde la URL pública.
 *
 * Ahora el índice vive en `indice.server.ts` (el sufijo hace que el build
 * FALLE si algo del navegador lo importa) y se carga aquí con `import()`
 * DENTRO del handler, que solo existe en el servidor. La pantalla recibe:
 *
 *  · `buscarClientesDelERP`      ≤ 20 filas [nombre, clave], desde 3 letras.
 *                                Nunca RFC: el índice no lo tiene.
 *  · `revisarClaveEnDirectorio`  la clave propuesta para un nombre, y si una
 *                                clave ya está ocupada. Un sí/no, no la lista.
 *
 * Las dos pasan por `contextoDePlataforma` (auth según AUTH_MODO y límite de
 * frecuencia de `limites.ts`), así que recorrer el directorio letra por letra
 * cuesta cientos de llamadas contadas, no una descarga.
 */

/** [nombre, clave, prioridad del ERP]. La prioridad (`RM00101.CUSTPRIORITY`,
 *  copia en `prioridad.server.ts`) decide qué listas puede usar el cliente;
 *  `null` = clave desconocida, se juzga como 0 (2026-10-14). */
export type FilaCliente = readonly [nombre: string, clave: string, prioridad: number | null];

const MAX_FILAS = 20;

const EntradaDeBusqueda = z.strictObject({
  q: z.string().max(80),
  limite: z.number().int().min(1).max(MAX_FILAS).optional(),
});

export const buscarClientesDelERP = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDeBusqueda))
  .handler(async ({ data }): Promise<{ filas: FilaCliente[]; total: number }> => {
    const [indice, { prioridadDelCliente }] = await Promise.all([
      import("./indice.server"),
      import("./prioridad-del-cliente.server"),
    ]);
    /* Menos de tres letras no se busca: es la regla de la pantalla, y aquí
     * además impide pedir «a», «b», «c»… y llevarse medio directorio. */
    if (data.q.trim().length < 3) return { filas: [], total: indice.TOTAL_CLIENTES };
    const filas: FilaCliente[] = await Promise.all(
      indice
        .buscarClientes(data.q, data.limite ?? 8)
        .slice(0, MAX_FILAS)
        .map(
          async ([nombre, clave]) =>
            [nombre, clave, (await prioridadDelCliente(clave)).prioridad] as const,
        ),
    );
    return { filas, total: indice.TOTAL_CLIENTES };
  });

const EntradaDeClave = z.strictObject({
  /** Para proponer una clave a partir del nombre. */
  nombre: z.string().max(200).optional(),
  /** Para saber si esa clave ya está ocupada. */
  clave: z.string().max(40).optional(),
});

export type RevisionDeClave = {
  /** Cuántas claves reales tiene el índice para comparar. */
  comparadas: number;
  /** Clave sugerida para `nombre` que no choca con ninguna; `null` sin nombre. */
  propuesta: string | null;
  /** `true` si `clave` ya existe en el índice; `null` sin clave. */
  repetida: boolean | null;
};

export const revisarClaveEnDirectorio = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDeClave))
  .handler(async ({ data }): Promise<RevisionDeClave> => {
    const [{ CLIENTES }, { claveExiste, sugerirClave }] = await Promise.all([
      import("./indice.server"),
      import("@/lib/clave-cliente"),
    ]);
    const claves = CLIENTES.map((c) => c[1]).filter(Boolean);
    const nombre = data.nombre?.trim() ?? "";
    const clave = data.clave?.trim() ?? "";
    return {
      comparadas: claves.length,
      propuesta: nombre.length > 1 ? sugerirClave(nombre, claves) || null : null,
      repetida: clave ? claveExiste(clave, claves) : null,
    };
  });
