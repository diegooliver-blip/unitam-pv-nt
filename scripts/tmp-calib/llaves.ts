import { aLlavesDelSp } from "@/lib/erp/pedido-pv/llaves-del-sp";
const j = aLlavesDelSp({ pedidoEnc: { super_fast: "S", cve_cte: "X" }, general: {}, logotipos: [], Pedlogos: [], PedidoPartidas: [] } as never) as Record<string, Record<string, unknown>>;
console.log(JSON.stringify(j.pedidoEnc));
