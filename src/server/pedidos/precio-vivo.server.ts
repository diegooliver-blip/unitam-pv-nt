import { preciosDelModelo } from "@/lib/erp/api-v1/clientes";
import { llamarApi, sobre, TIMEOUTS_MS } from "@/server/erp/cliente-api.server";
import {
  hayApiConLlave,
  leerDelBridgeInterno,
  type DependenciasDelBridgeInterno,
} from "@/server/erp/bridge-interno.server";
import type { ConsultaDePrecios } from "./precio-vivo";

/* EL ADAPTADOR REAL del precio vivo: `GET /api/v1/precios?modelo=&lista=`
 * (IV00108 ⨝ IV00101, MXP, UOMPRICE > 0) por el cliente de la API v1; la key
 * vive sólo en el servidor. Si el ERP no contesta → `null` → `precio-vivo.ts`
 * cae a la copia DECLARADA. Se cobra con las tallas VIGENTES; las
 * descontinuadas el contrato las da aparte y aquí no se mezclan. */

const Respuesta = sobre(preciosDelModelo);

/** Con API con llave, por ella. Sin ella (servidor de IIS, modo directo), por
 *  el bridge local con la sesión de la tablet: el MISMO precio vivo con que el
 *  bridge vuelve a juzgar los montos al escribir. Antes caía siempre a la copia
 *  y, donde la copia difería del vivo, el bridge rechazaba el pedido. */
export function consultorDePreciosDelErp(
  firma?: string | null,
  dep: DependenciasDelBridgeInterno = {},
): ConsultaDePrecios {
  return async (modelo, lista) => {
    try {
      const op = {
        query: { modelo, lista },
        esquema: Respuesta,
        timeoutMs: TIMEOUTS_MS.detalle,
        nullSi404: true,
      };
      const r = hayApiConLlave(dep.env ?? process.env)
        ? await llamarApi("/precios", op)
        : await leerDelBridgeInterno("/precios", { ...op, firma }, dep);
      /* 404 = el modelo no tiene renglones en esa lista: el ERP contestó. */
      return r ? r.datos.precios : [];
    } catch {
      return null;
    }
  };
}

export const consultarPreciosDelErp: ConsultaDePrecios = consultorDePreciosDelErp(null);
