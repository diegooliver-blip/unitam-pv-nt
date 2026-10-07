import { preciosDelModelo } from "@/lib/erp/api-v1/clientes";
import { llamarApi, sobre, TIMEOUTS_MS } from "@/server/erp/cliente-api.server";
import type { ConsultaDePrecios } from "./precio-vivo";

/* EL ADAPTADOR REAL del precio vivo: `GET /api/v1/precios?modelo=&lista=`
 * (IV00108 ⨝ IV00101, MXP, UOMPRICE > 0) por el cliente de la API v1; la key
 * vive sólo en el servidor. Si el ERP no contesta → `null` → `precio-vivo.ts`
 * cae a la copia DECLARADA. Se cobra con las tallas VIGENTES; las
 * descontinuadas el contrato las da aparte y aquí no se mezclan. */

const Respuesta = sobre(preciosDelModelo);

export const consultarPreciosDelErp: ConsultaDePrecios = async (modelo, lista) => {
  try {
    const r = await llamarApi("/precios", {
      query: { modelo, lista },
      esquema: Respuesta,
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
    /* 404 = el modelo no tiene renglones en esa lista: el ERP contestó. */
    return r ? r.datos.precios : [];
  } catch {
    return null;
  }
};
