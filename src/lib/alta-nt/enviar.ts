import { createServerFn } from "@tanstack/react-start";
import type { AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";
import { altaDelServidor, EntradaDeAlta } from "@/lib/alta-nt/entrada";
import { entornoServidor } from "@/lib/entorno-servidor";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";
import {
  PuertoHttp,
  PuertoSimulado,
  type PuertoNT,
  type ResultadoAlta,
} from "@/lib/alta-nt/puerto";

/* EL ENVÍO, DEL LADO DEL SERVIDOR.
 *
 * El token del NT vive en el entorno del servidor (`NT_ALTA_URL`,
 * `NT_ALTA_TOKEN`, y opcional `NT_ALTA_ESQUEMA`) y este es el único lugar que
 * lo lee: el navegador manda el alta, nunca la credencial. Sin las dos
 * variables se usa el puerto simulado, que valida y contesta «endpoint no
 * conectado» — que es la verdad de hoy.
 *
 * Lo que llega se PARSEA con un esquema estricto y lo que sigue adelante es
 * lo parseado, no la entrada (antes se validaba y se reenviaba el objeto
 * crudo). Lo que el navegador DECLARA —cliente mostrador, reglas del ERP,
 * quién genera— se recalcula aquí (`entrada.ts`, `altaDelServidor`), y
 * `validarAlta` corre dentro de los dos puertos sobre esa alta. */

const validarEntrada = validarCon(EntradaDeAlta);

type ContextoLeido = { usuario?: { id: string } | null };

function puertoDelEntorno(): PuertoNT {
  const nt = entornoServidor().nt;
  return nt
    ? new PuertoHttp({ url: nt.url, token: nt.token, esquema: nt.esquema })
    : new PuertoSimulado();
}

export const enviarAltaAlNT = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  /* Quien llama sigue viendo el tipo del contrato; lo que pasa al handler es
   * la salida de zod, no lo que llegó. */
  .inputValidator((d: { alta: AltaDeLogotipoNT }) =>
    validarEntrada(d as unknown as Parameters<typeof validarEntrada>[0]),
  )
  .handler(({ data, context }): Promise<ResultadoAlta> => {
    const ctx = (context ?? {}) as ContextoLeido;
    return puertoDelEntorno().alta(altaDelServidor(data, { usuarioId: ctx.usuario?.id ?? null }));
  });
