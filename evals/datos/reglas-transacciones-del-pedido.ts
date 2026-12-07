import type { Encabezado } from "@/lib/calculo";
import { filaDeBorimp } from "@/lib/erp/codigo-digit";
import { claveLgDelBordado } from "@/lib/erp/pedido-nt/armar";
import { pedidoDelPlan, planDelEnvio } from "@/lib/erp/plan-json";
import { tasaIvaDeSucursal } from "@/lib/erp/sucursales-del-erp";
import { encabezado, entradaDelPlan } from "./fixture-plan-al-nt";

/* EL PLAN ÚNICO HACIA EL NT (Diego, 2026-10-06) sobre un pedido de ejemplo:
 * 2 partidas, un logotipo NUEVO bordado mediano + uno de catálogo chico.
 * Fuente: conocimiento/negocio/transacciones-del-pedido.md y
 * spu_Pedidos_Ins_Upd.sql:651-687 (lectura de Logotipos). Nada toca el ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const plan = planDelEnvio(entradaDelPlan());
comprobar("es simulación", plan.simulacion === true);
comprobar("escribe en PRUEBAS", plan.sucursal === "PRUEBAS");
const sps = plan.transacciones.map((t) => t.sp).join();
comprobar(
  "SP en el orden del NT: alta, hilos, pedido",
  sps === "Spu_SolLogInsertaNvoLog,Spu_SolLogInsertaHilos,spu_Pedidos_Ins_Upd",
  sps,
);
const alta = plan.transacciones[0]!.parametros;
comprobar("alta: cve_sucursal PRUEBAS", alta["cve_sucursal"] === "PRUEBAS");
comprobar("alta: qgenera JBARRIOS", alta["qgenera"] === "JBARRIOS");
comprobar("alta: agente JBARRIOS", alta["agente"] === "JBARRIOS");
/* Sin medida del arte no hay tamaño del ERP: el par (tipologo, tamano) no se
 * puede comprobar en pvcatborimp_codigo y va PENDIENTE con su motivo. */
const tipologo = alta["tipologo"];
comprobar(
  "alta: tipologo sin medida → PENDIENTE honesto (pvcatborimp_codigo)",
  typeof tipologo === "object" &&
    tipologo !== null &&
    /pvcatborimp_codigo/.test(tipologo.PENDIENTE) &&
    tipologo.candidato === "Bordado",
  JSON.stringify(tipologo),
);
comprobar(
  "alta: celular y correo del encabezado",
  alta["celular"] === 8331234567 && alta["correo"] === "cliente@ejemplo.com",
  `${JSON.stringify(alta["celular"])} ${JSON.stringify(alta["correo"])}`,
);
const sinContacto = planDelEnvio(
  entradaDelPlan({ ...encabezado, telefono: "", correo: "" } as Encabezado),
).transacciones[0]!.parametros;
comprobar(
  "alta sin contacto: celular PENDIENTE",
  String(sinContacto["celular"]).startsWith("PENDIENTE"),
);
const celCorto = planDelEnvio(entradaDelPlan({ ...encabezado, telefono: "12345" } as Encabezado))
  .transacciones[0]!.parametros;
comprobar(
  "alta con celular corto: PENDIENTE (faltaDeContacto)",
  typeof celCorto["celular"] === "object" && celCorto["celular"] !== null,
);

comprobar(
  "borimp: Bordado×Mediano existe",
  filaDeBorimp("Bordado", "Mediano")?.digitalizacion === "LG012A",
);
comprobar(
  "borimp: «Parche » con espacio casa con Parche",
  filaDeBorimp("Parche", "Mediano") !== null,
);
comprobar("borimp: Bordado×Frente no existe", filaDeBorimp("Bordado", "Frente") === null);
comprobar("mapeo chico → LG001A", claveLgDelBordado("Bordado", "chico") === "LG001A");
comprobar("mapeo mediano → LG001C", claveLgDelBordado("Bordado", "mediano") === "LG001C");
comprobar("mapeo grande → LG001B", claveLgDelBordado("Bordado", "grande") === "LG001B");

const p = pedidoDelPlan(entradaDelPlan()).parametros;
const val = (c: (typeof p)[keyof typeof p]): string =>
  c.pendiente === true ? (c.candidato ?? "") : String(c.valor ?? "");
comprobar("pedido: pCve_Sucursal PRUEBAS", val(p.pCve_Sucursal) === "PRUEBAS");
comprobar("pedido: pAgente JBARRIOS", val(p.pAgente) === "JBARRIOS");
comprobar("pedido: pCve_Usuario JBARRIOS", val(p.pCve_Usuario) === "JBARRIOS");
const pp = p.pPartidas;
const partidasXml = val(pp);
comprobar(
  "partidas: ListaPrecios con el ID del ERP (MED MAYORE)",
  /ListaPrecios="MED MAYORE"/.test(partidasXml),
  partidasXml.slice(0, 240),
);
comprobar("partidas: nunca el nombre «MEDIO MAYOREO»", !/MEDIO MAYOREO/.test(partidasXml));
const kit = val(p.pLogotipos);
comprobar(
  "pvPedKitLog: un Item por talla (4)",
  (kit.match(/<Item /g) ?? []).length === 4,
  kit.slice(0, 300),
);
comprobar(
  "pvPedKitLog: Posicion de 2, Linea y Sublinea aparte",
  /Posicion="PI" Linea="01" Sublinea="01"/.test(kit),
);
comprobar(
  "pvPedKitLog: SKU, Cantidad, ListaPrecios, PrecioUnitario, Importe",
  ["SKU=", "Cantidad=", "ListaPrecios=", "PrecioUnitario=", "Importe="].every((a) =>
    kit.includes(a),
  ),
);
comprobar("pvPedKitLog: sin «Precio=» suelto", !/ Precio=/.test(kit));
comprobar(
  "pvPedKitLog: Cantidad por talla (2 y 1)",
  /Cantidad="2"/.test(kit) && /Cantidad="1"/.test(kit),
);
comprobar(
  "pvPedKitLog: lista de la partida 2 con ID del ERP",
  /ListaPrecios="MED MAYORE"/.test(kit),
);
comprobar(
  "IVA del ERP por sucursal (Diego 2026-12-07): TIJUANA 8 %, PRUEBAS 16 %",
  tasaIvaDeSucursal("TIJUANA").tasa === 0.08 && tasaIvaDeSucursal("PRUEBAS").tasa === 0.16,
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
