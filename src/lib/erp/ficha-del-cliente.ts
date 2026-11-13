import { etiqueta, REGIMENES, USOS_CFDI } from "@/lib/sat";
import type { FichaClienteDelErp } from "@/lib/erp/contrato-bridge";
import { listaInicialDelCliente, listasDelCliente } from "@/lib/erp/listas-del-cliente";
import type { Lista } from "@/lib/precios";

/* LA FICHA DEL ERP PRELLENA EL ENCABEZADO (v42).
 *
 * Al elegir un cliente del ERP, `GET /erp/cliente/:clave` trae lo que el NT
 * lee con `BuscadorClientesRepository.cs:63-94` (_Lkp) y `:106-…` (_Sel). Esta
 * función pura decide qué campos del encabezado llena y con qué:
 *  · régimen y uso CFDI solo si la clave está en el catálogo SAT de la
 *    plataforma (`sat.ts`); una clave desconocida no se inventa ni se fuerza:
 *    queda vacía para que la colaboradora la capture.
 *  · listas habilitadas con la prioridad EXACTA del `_Sel` (Distribuidor ⇔ 20,
 *    Mayoreo ⇔ 19, `spu_pvuClientes_Sel.sql:21-22`).
 *  · teléfono/correo/plazo solo si vienen; nunca se borra lo capturado. El
 *    agente NO: el NT solo lo toma del cliente si no hay uno (`UscPedidosEdit.cs:1433-1436`)
 *    y aquí el agente es quien atiende, ya elegido.
 */

export type ParcheDeEncabezado = {
  rfc?: string;
  regimenFiscal?: string;
  usoCfdi?: string;
  telefono?: string;
  correo?: string;
  condicionPago?: string;
  lista: Lista;
  listasHabilitadas: Lista[];
  prioridad: number | null;
};

const regimenSat = (clave: string | null) => {
  const r = clave ? REGIMENES.find((x) => x.clave === clave.trim()) : undefined;
  return r ? etiqueta(r) : undefined;
};
const usoSat = (clave: string | null) => {
  const u = clave ? USOS_CFDI.find((x) => x.clave === clave.trim().toUpperCase()) : undefined;
  return u ? etiqueta(u) : undefined;
};

export function encabezadoDesdeFicha(
  f: FichaClienteDelErp,
  _sucursal?: string,
): ParcheDeEncabezado {
  /* Las listas se juzgan en `SUCURSAL_DE_LISTAS` (2026-10-14), no en la
   * sucursal del pedido. El bridge consulta el _Lkp como NORTE: ahí
   * `Distribuidor` = CUSTPRIORITY 20. */
  const habilitadas = listasDelCliente(f.prioridad, f.distribuidor);
  const p: ParcheDeEncabezado = {
    lista: listaInicialDelCliente(f.listaPreferida, habilitadas),
    listasHabilitadas: habilitadas,
    prioridad: f.prioridad,
  };
  if (f.rfc) p.rfc = f.rfc;
  const reg = regimenSat(f.regimen);
  if (reg) p.regimenFiscal = reg;
  const uso = usoSat(f.usoCfdi);
  if (uso) p.usoCfdi = uso;
  const tel = f.telefono?.replace(/\D/g, "");
  if (tel && tel.length === 10) p.telefono = tel;
  if (f.correo) p.correo = f.correo;
  if (f.plazo) p.condicionPago = f.plazo;
  return p;
}

/* CAMBIAR DE CLIENTE EMPIEZA EN BLANCO (auditoría, 2026-11-12).
 *
 * `setEncabezado` FUSIONA: lo que el parche no trae se queda. Al elegir otro
 * cliente, al borrar con la X o al pasar a «Darlo de alta», se ponía encima lo
 * del nuevo y se quedaban el RFC, correo, teléfono, régimen, uso CFDI, plazo y
 * hasta la CLAVE del anterior cuando el nuevo no los traía: el pedido se
 * facturaba o avisaba a otra persona. Este parche vacía TODO lo que depende
 * del cliente; encima se aplica lo que traen la búsqueda y la ficha. El
 * nombre, la sucursal, el agente y la orden de compra no se tocan. */
export type ParcheSinCliente = {
  clienteClave: string;
  rfc: string;
  correo: string;
  telefono: string;
  regimenFiscal: string;
  usoCfdi: string;
  tipoPersona: string;
  condicionPago: string;
  lista: Lista;
  registrado: boolean;
  factura: null;
  listasHabilitadas: undefined;
  prioridad: undefined;
};

export function encabezadoSinCliente(): ParcheSinCliente {
  return {
    clienteClave: "",
    rfc: "",
    correo: "",
    telefono: "",
    regimenFiscal: "",
    usoCfdi: "",
    tipoPersona: "",
    /* Lo mismo con que nace el pedido (`ENCABEZADO_INICIAL`, pedido-erp.tsx). */
    condicionPago: "CONTADO",
    lista: "MENUDEO",
    registrado: false,
    factura: null,
    listasHabilitadas: undefined,
    prioridad: undefined,
  };
}
