import {
  agregarPago,
  cobroBloqueado,
  creditoImposible,
  esCredito,
  faltaParaCobrar,
  formaDe,
  FORMAS_PAGO,
  metodoDePago,
  pendienteDe,
  quitarPago,
  revisarPago,
  totalPagado,
  type ClaveFormaPago,
  type Pago,
} from "@/lib/pago";
import { facturaDe } from "@/lib/sat";

/* Formas de pago · Facturas / Venta Mostrador del ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

let n = 0;
const pago = (clave: ClaveFormaPago, importe: number): Pago => {
  n += 1;
  return { id: `p${n}`, clave, importe, referencia: "", autorizacion: "" };
};

console.log("\n— El catálogo es el del ERP, no uno inventado —");

const CLAVES = ["EF", "TA", "TD", "TR", "CH", "CP", "CR"];
comprobar(
  "las siete claves del ticket están, y solo esas",
  FORMAS_PAGO.length === 7 && CLAVES.every((c) => FORMAS_PAGO.some((f) => f.clave === c)),
  FORMAS_PAGO.map((f) => f.clave).join(" "),
);
comprobar(
  "solo la transferencia trae clave SAT confirmada; el resto se declara sin ella",
  FORMAS_PAGO.filter((f) => f.claveSat !== null).length === 1 && formaDe("TR").claveSat === "03",
);
comprobar(
  "solo el efectivo admite recibir de más",
  FORMAS_PAGO.filter((f) => f.admiteCambio)
    .map((f) => f.clave)
    .join() === "EF",
);

console.log("\n— El crédito es excluyente y fuerza PPD —");

comprobar("sin pagos el método es PUE", metodoDePago([]) === "PUE");
comprobar("con efectivo el método es PUE", metodoDePago([pago("EF", 100)]) === "PUE");
comprobar("con crédito el método es PPD", metodoDePago([pago("CR", 100)]) === "PPD");

const mixto = agregarPago(agregarPago([], pago("EF", 500)), pago("TA", 300));
comprobar("dos medios distintos conviven en el mismo ticket", mixto.length === 2);
comprobar("y suman lo capturado", totalPagado(mixto) === 800);

const conCredito = agregarPago(mixto, pago("CR", 1160));
comprobar(
  "al entrar el crédito, borra TODAS las demás formas de pago",
  conCredito.length === 1 && conCredito[0].clave === "CR",
  `quedaron ${conCredito.map((p) => p.clave).join()}`,
);
const despues = agregarPago(conCredito, pago("EF", 200));
comprobar(
  "y si después se captura otro medio, el crédito sale",
  !esCredito(despues) && despues.length === 1,
);
comprobar("quitar un pago lo saca por id", quitarPago(mixto, mixto[0].id).length === 1);

console.log("\n— Lo que se aplica y lo que es cambio —");

const efectivoDeMas = revisarPago("EF", 500, 232);
comprobar(
  "en efectivo se aplica solo lo que se debe",
  efectivoDeMas.aplica === 232 && efectivoDeMas.rechazo === null,
);
comprobar("y el resto sale como cambio", efectivoDeMas.cambio === 268);

const tarjetaDeMas = revisarPago("TA", 500, 232);
comprobar(
  "en tarjeta, cobrar de más se rechaza: no hay cambio que dar",
  tarjetaDeMas.rechazo !== null && tarjetaDeMas.aplica === 0,
  tarjetaDeMas.rechazo?.motivo,
);

comprobar("un pago de cero se rechaza", revisarPago("EF", 0, 100).rechazo !== null);
comprobar("un pago negativo se rechaza", revisarPago("EF", -50, 100).rechazo !== null);
comprobar(
  "no se cobra si ya no se debe nada",
  revisarPago("EF", 100, 0).rechazo !== null,
  revisarPago("EF", 100, 0).rechazo?.motivo,
);
comprobar("un pago exacto entra completo", revisarPago("TR", 232, 232).aplica === 232);

console.log("\n— El pendiente cuadra al centavo —");

comprobar("pendiente de 1160 con 500 pagados es 660", pendienteDe(1160, [pago("EF", 500)]) === 660);
comprobar(
  "tres pagos con decimales cuadran exacto",
  pendienteDe(1160.4, [pago("EF", 500.13), pago("TA", 400.27), pago("TR", 260)]) === 0,
);
comprobar("pagar de más nunca deja pendiente negativo", pendienteDe(100, [pago("EF", 500)]) === 0);

console.log("\n— Lo que impide cerrar el cobro —");

const base = {
  aCobrar: 1160,
  hayDigitalizacion: false,
  logosRelacionados: 0,
  regimenFiscal: "",
  facturar: false,
};

comprobar(
  "sin nada que cobrar, no falta nada",
  faltaParaCobrar({ ...base, aCobrar: 0, pagos: [] }).length === 0,
);

const sinForma = faltaParaCobrar({ ...base, pagos: [] });
/* Antes esto AVISABA y no bloqueaba. La pantalla de pedidos del ERP no guarda
 * un pedido sin apartado: `UscPedidosEdit.cs:1474-1479` ("El monto del
 * apartado debe ser mayor que cero", ok = false), y Venta Mostrador tampoco
 * sin forma de pago (`UscVentaMostrador.cs:711-715`). */
comprobar("sin forma de pago se dice una sola cosa", sinForma.length === 1);
comprobar("y BLOQUEA el pedido, como el ERP", cobroBloqueado(sinForma));

const incompleto = faltaParaCobrar({ ...base, pagos: [pago("EF", 500)] });
comprobar(
  "un cobro incompleto bloquea, como en el ERP",
  cobroBloqueado(incompleto) && incompleto[0].id === "incompleto",
  incompleto[0]?.que,
);
comprobar(
  "cubierto al centavo, ya no falta nada",
  faltaParaCobrar({ ...base, pagos: [pago("EF", 1160)] }).length === 0,
);

const digitSinLogos = faltaParaCobrar({
  ...base,
  pagos: [pago("EF", 1160)],
  hayDigitalizacion: true,
  logosRelacionados: 0,
});
comprobar(
  "cobrar digitalización sin un solo logotipo relacionado bloquea",
  digitSinLogos.some((f) => f.id === "digit-sin-logos" && f.bloquea),
);

const digitCredito = faltaParaCobrar({
  ...base,
  pagos: [pago("CR", 1160)],
  hayDigitalizacion: true,
  logosRelacionados: 2,
});
comprobar(
  "digitalización a crédito bloquea",
  digitCredito.some((f) => f.id === "digit-credito" && f.bloquea),
  digitCredito.find((f) => f.id === "digit-credito")?.que,
);
comprobar(
  "pero digitalización con logos y pagada en efectivo pasa",
  faltaParaCobrar({
    ...base,
    pagos: [pago("EF", 1160)],
    hayDigitalizacion: true,
    logosRelacionados: 2,
  }).length === 0,
);

console.log("\n— Régimen fiscal, solo cuando se factura —");

comprobar(
  "sin factura, el régimen vacío no estorba",
  faltaParaCobrar({ ...base, pagos: [pago("EF", 1160)] }).length === 0,
);
comprobar(
  "con factura y sin régimen, bloquea",
  faltaParaCobrar({ ...base, pagos: [pago("EF", 1160)], facturar: true }).some(
    (f) => f.id === "sin-regimen" && f.bloquea,
  ),
);
comprobar(
  "con factura y con régimen, pasa",
  faltaParaCobrar({
    ...base,
    pagos: [pago("EF", 1160)],
    facturar: true,
    regimenFiscal: "601 · General de Ley Personas Morales",
  }).length === 0,
);

console.log("\n— Cuándo el crédito ni siquiera se ofrece —");

comprobar(
  "con digitalización, el crédito no se ofrece",
  creditoImposible({ hayDigitalizacion: true, clienteRegistrado: true }) !== null,
);
comprobar(
  "a un cliente sin registrar tampoco",
  creditoImposible({ hayDigitalizacion: false, clienteRegistrado: false }) !== null,
);
comprobar(
  "a un cliente registrado y sin digitalización, sí",
  creditoImposible({ hayDigitalizacion: false, clienteRegistrado: true }) === null,
);

console.log("\n— ¿Va a facturar? Se pregunta, no se deduce (Diego, 2026-10-25) —");

const cubierto = { ...base, pagos: [pago("TA", 1160)] };
comprobar(
  "un registrado al que no se le preguntó NO levanta: falta la respuesta",
  faltaParaCobrar({ ...cubierto, facturar: null }).some(
    (f) => f.id === "sin-respuesta-factura" && f.bloquea,
  ),
);
comprobar(
  "dijo que no factura: su RFC del ERP sin régimen ya no estorba",
  faltaParaCobrar({ ...cubierto, facturar: false, rfc: "AAA010101AAA" }).length === 0,
);
comprobar(
  "dijo que sí, sin régimen: se pide el régimen",
  faltaParaCobrar({ ...cubierto, facturar: true, rfc: "AAA010101AAA" }).some(
    (f) => f.id === "sin-regimen",
  ),
);
comprobar(
  "dijo que sí con el RFC genérico: se pide su RFC",
  faltaParaCobrar({
    ...cubierto,
    facturar: true,
    rfc: "XAXX010101000",
    regimenFiscal: "601",
  }).some((f) => f.id === "rfc-para-factura"),
);
comprobar(
  "dijo que sí, con RFC y régimen: pasa",
  faltaParaCobrar({
    ...cubierto,
    facturar: true,
    rfc: "AAA010101AAA",
    regimenFiscal: "601 · General de Ley Personas Morales",
  }).length === 0,
);
comprobar(
  "facturaDe: registrado sin respuesta es null",
  facturaDe({ rfc: "AAA010101AAA", registrado: true }) === null,
);
comprobar(
  "facturaDe: lo contestado manda",
  facturaDe({ rfc: "AAA010101AAA", registrado: true, factura: false }) === false,
);
comprobar(
  "facturaDe: cliente nuevo se lee de su RFC, el genérico es «no»",
  facturaDe({ rfc: "XAXX010101000", registrado: false }) === false &&
    facturaDe({ rfc: "AAA010101AAA", registrado: false }) === true,
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
