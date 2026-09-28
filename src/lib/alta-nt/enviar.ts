import { createServerFn } from "@tanstack/react-start";
import type { AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";
import {
  PuertoHttp,
  PuertoSimulado,
  type PuertoNT,
  type ResultadoAlta,
} from "@/lib/alta-nt/puerto";

/* EL ENVÍO, DEL LADO DEL SERVIDOR.
 *
 * El token del NT vive en el entorno del servidor (`NT_ALTA_URL`,
 * `NT_ALTA_TOKEN`) y este es el único lugar que lo lee: el navegador manda el
 * alta, nunca la credencial. Sin las dos variables se usa el puerto simulado,
 * que valida y contesta «endpoint no conectado» — que es la verdad de hoy.
 *
 * El servidor vuelve a validar lo que llega (`validarAlta` corre dentro de
 * los dos puertos): un alta armada en la tablet no se da por buena solo porque
 * la tablet la haya armado. */

function puertoDelEntorno(): PuertoNT {
  const url = process.env["NT_ALTA_URL"];
  const token = process.env["NT_ALTA_TOKEN"];
  return url && token ? new PuertoHttp({ url, token }) : new PuertoSimulado();
}

export const enviarAltaAlNT = createServerFn({ method: "POST" })
  .inputValidator((d: { alta: AltaDeLogotipoNT }) => {
    if (!d || typeof d !== "object" || !d.alta || typeof d.alta !== "object") {
      throw new Error("No llegó el alta del logotipo.");
    }
    return d;
  })
  .handler(({ data }): Promise<ResultadoAlta> => puertoDelEntorno().alta(data.alta));
