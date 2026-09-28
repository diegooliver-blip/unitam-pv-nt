import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";

/* EL ÍNDICE DE LOGOTIPOS DE LA CASA · consultable, no descargable.
 *
 * ── EL DEFECTO QUE CIERRA ──────────────────────────────────────────────────
 *
 * Los 26 859 logotipos de Sucursal Norte vivían en `src/lib/logos-norte.ts` y
 * «¿De dónde sale el logotipo?» los traía con `import()` diferido: 1.4 MB en
 * la URL pública, cada logotipo con el NOMBRE DE SU CLIENTE. Cualquiera podía
 * bajarse quién le compra uniformes bordados a UNITAM, con su logotipo.
 *
 * Mismo arreglo que el directorio de clientes (`../clientes/directorio.ts`):
 * el índice vive en `indice.server.ts` y se carga con `import()` DENTRO del
 * handler. La pantalla recibe:
 *
 *  · `buscarLogotipos`      ≤ 30 filas por clave o descripción, desde 2 letras.
 *                           Nunca el nombre del cliente: ni se busca por él ni
 *                           viaja. Si se manda el cliente del pedido, cada fila
 *                           dice solo si es SUYA (`delCliente`), y el nombre lo
 *                           pone la pantalla, que ya lo tiene.
 *  · `logotiposDelCliente`  los logotipos a nombre EXACTO del cliente que se
 *                           está atendiendo. El índice no trae clave de
 *                           cliente —solo el nombre del Excel— así que la llave
 *                           es el nombre completo que la vendedora ya capturó;
 *                           un nombre a medias no devuelve nada.
 *
 * RFC: el índice no lo tiene (evals/datos/reglas-sin-rfc-en-el-repo.ts).
 * Las dos pasan por `contextoDePlataforma` (auth + límite de `limites.ts`).
 */

/** Lo único que pinta el selector: clave, descripción y si hay PNG publicado
 *  (la URL la arma `urlArteLogo` con la clave). */
export type LogotipoDelIndice = {
  clave: string;
  descripcion: string;
  arte: boolean;
  /** Solo cuando se pidió con `cliente`: si el logotipo es de ese cliente. */
  delCliente?: boolean;
};

const MAX_FILAS = 30;

const Nombre = z.string().max(200);

const EntradaDeBusqueda = z.strictObject({
  q: z.string().max(80),
  /** El nombre del cliente del pedido, para marcar cuáles son suyos. */
  cliente: Nombre.optional(),
  limite: z.number().int().min(1).max(MAX_FILAS).optional(),
});

export const buscarLogotipos = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDeBusqueda))
  .handler(async ({ data }): Promise<{ filas: LogotipoDelIndice[]; total: number }> => {
    const indice = await import("./indice.server");
    const propio = data.cliente?.trim().toLowerCase() ?? "";
    const marcar = propio.length >= 3;
    const filas = indice
      .buscarLogos(data.q, data.limite ?? MAX_FILAS)
      .slice(0, MAX_FILAS)
      .map(([clave, descripcion, cliente, arte]) => ({
        clave,
        descripcion,
        arte: arte === 1,
        ...(marcar ? { delCliente: cliente.trim().toLowerCase() === propio } : {}),
      }));
    return { filas, total: indice.TOTAL_LOGOS };
  });

const EntradaDelCliente = z.strictObject({
  cliente: Nombre,
  limite: z.number().int().min(1).max(MAX_FILAS).optional(),
});

export const logotiposDelCliente = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDelCliente))
  .handler(async ({ data }): Promise<{ filas: LogotipoDelIndice[] }> => {
    const { logotiposANombreDe } = await import("./sugerencias.server");
    const filas = logotiposANombreDe(data.cliente, data.limite ?? 24)
      .slice(0, MAX_FILAS)
      .map(([clave, descripcion, , arte]) => ({ clave, descripcion, arte: arte === 1 }));
    return { filas };
  });
