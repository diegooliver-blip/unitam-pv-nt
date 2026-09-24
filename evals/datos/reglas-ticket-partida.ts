import {
  aperturaDeBusqueda,
  bloquea,
  CANTIDAD_MINIMA,
  conRfcGenerico,
  editarPartida,
  esRfcGenerico,
  estadoDeExistencia,
  estadoDeSku,
  ESTADOS_QUE_BLOQUEAN,
  EXISTENCIA_EN_TIENDA_DISPONIBLE,
  faltaCorreccionRfc,
  faltaPartida,
  importePartida,
  leerSkuTecleado,
  motivoCorreccionRfc,
  motivoEstadoSku,
  motivoPartida,
  MOTIVO_FORMATO_SKU,
  precioConfirmado,
  RETIMBRADO_DISPONIBLE,
  type CorreccionRfc,
  type PartidaTicket,
} from "@/lib/ticket-partida";
import { RFC_MOSTRADOR } from "@/lib/sat";

/* Partida del ticket · Facturas (UscPartidaEdit, UscRFC, EditorVentaMostrador)
 * y ConsultaPedido (UscGridBusqPedidos) del ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* SKUs reales de la lista oficial: el chaleco no se cotiza en PLATINO, la
 * blusa sí. Ninguno inventado. */
const SIN_PLATINO = "CLISRG0J64";
const CON_PLATINO = "BLCSKR0D03";

console.log("\nEstados que el servidor devuelve al buscar un SKU");
comprobar("son tres", ESTADOS_QUE_BLOQUEAN.length === 3);
comprobar("13, 14 y 15 bloquean", bloquea(13) && bloquea(14) && bloquea(15));
comprobar("cualquier otro no", !bloquea(0) && !bloquea(1) && !bloquea(16));

console.log("\n13 · precio cero en la escala seleccionada");
comprobar("prenda que no se vende en PLATINO", estadoDeSku(SIN_PLATINO, "PLATINO") === 13);
comprobar("la misma prenda en MENUDEO sí pasa", estadoDeSku(SIN_PLATINO, "MENUDEO") === null);
comprobar("la que sí se cotiza en PLATINO pasa", estadoDeSku(CON_PLATINO, "PLATINO") === null);
comprobar(
  "con talla también corta",
  estadoDeSku(SIN_PLATINO, "PLATINO", "UN") === 13 &&
    estadoDeSku(SIN_PLATINO, "MENUDEO", "UN") === null,
);

console.log("\n14 · el SKU no existe");
comprobar("un codigo inventado", estadoDeSku("NOEXISTE00", "MENUDEO") === 14);
comprobar("el campo vacio", estadoDeSku("   ", "MENUDEO") === 14);
comprobar("minusculas y espacios no lo rompen", estadoDeSku("  clisrg0j64 ", "MENUDEO") === null);

console.log("\n15 · sin existencia en tienda — BRECHA DECLARADA");
comprobar("hoy la plataforma no la sabe", EXISTENCIA_EN_TIENDA_DISPONIBLE === false);
comprobar("y por eso estadoDeSku nunca la levanta", estadoDeSku(SIN_PLATINO, "MENUDEO") !== 15);
comprobar("existencia desconocida no bloquea", estadoDeExistencia(null) === null);
comprobar("existencia en cero sí", estadoDeExistencia(0) === 15);
comprobar("negativa también", estadoDeExistencia(-3) === 15);
comprobar("con una pieza pasa", estadoDeExistencia(1) === null);

console.log("\nEl motivo se lee en el mostrador, no se descifra");
const m13 = motivoEstadoSku(13, SIN_PLATINO, "PLATINO");
comprobar("13 nombra la lista", m13.includes("PLATINO") && m13.includes("no tiene precio"));
comprobar("13 dice por que importa", m13.includes("En cero no se vende"));
comprobar("14 dice que no existe", motivoEstadoSku(14, "xx").includes("no existe"));
comprobar("15 habla de la tienda", motivoEstadoSku(15, SIN_PLATINO).includes("No queda"));
comprobar("ninguno enseña el numero del estado", !m13.includes("13") && !m13.includes("Estado"));
comprobar("un estado que no bloquea no dice nada", motivoEstadoSku(0, SIN_PLATINO) === "");

console.log("\nEl SKU tecleado, con y sin multiplicador");
comprobar(
  "sin asterisco es una pieza",
  (() => {
    const s = leerSkuTecleado("plcsctpd0310c");
    return s?.cantidad === 1 && s.sku === "PLCSCTPD0310C";
  })(),
);
comprobar(
  "3*SKU son tres piezas",
  (() => {
    const s = leerSkuTecleado("3*PLCSCTPD0310C");
    return s?.cantidad === 3 && s.sku === "PLCSCTPD0310C";
  })(),
);
comprobar("el campo vacio no agrega nada", leerSkuTecleado("   ") === null);

console.log("\nY el formato que el ERP rechaza, aqui tambien se rechaza");
comprobar("tres partes", leerSkuTecleado("3*PLC*0310C") === null);
comprobar("sin numero al inicio", leerSkuTecleado("PLC*3") === null);
comprobar("cero piezas", leerSkuTecleado("0*PLC0310C") === null);
comprobar("decimal", leerSkuTecleado("2.5*PLC0310C") === null);
comprobar("sin codigo despues del asterisco", leerSkuTecleado("5*") === null);
comprobar(
  "y el aviso enseña como se escribe",
  MOTIVO_FORMATO_SKU.includes("3*PLCSCTPD0310C") && !MOTIVO_FORMATO_SKU.includes("formato"),
);

console.log("\nEditar la partida: la cantidad nunca baja de 1");
const BASE: PartidaTicket = {
  sku: SIN_PLATINO,
  talla: "UN",
  cantidad: 2,
  lista: "MENUDEO",
  precioUnitario: 293.1,
  precioPendiente: false,
};
comprobar("el minimo del ERP es 1", CANTIDAD_MINIMA === 1);
comprobar(
  "cantidad 0 se rechaza",
  faltaPartida(0, "MENUDEO").some((f) => f.campo === "cantidad"),
);
comprobar("cantidad 1 pasa", faltaPartida(1, "MENUDEO").length === 0);
comprobar("cantidad 2 pasa", faltaPartida(2, "MENUDEO").length === 0);
comprobar(
  "negativa se rechaza",
  faltaPartida(-1, "MENUDEO").some((f) => f.campo === "cantidad"),
);
comprobar(
  "con decimales se rechaza",
  faltaPartida(1.5, "MENUDEO").some((f) => f.campo === "cantidad"),
);

console.log("\nY siempre queda una lista de precio seleccionada");
comprobar(
  "sin lista se rechaza",
  faltaPartida(2, null).some((f) => f.campo === "lista"),
);
comprobar("sin lista y sin cantidad faltan las dos", faltaPartida(0, null).length === 2);
comprobar("el ERP acumula lista primero", faltaPartida(0, null)[0]?.campo === "lista");

const mp = motivoPartida(faltaPartida(0, null));
comprobar(
  "el motivo nombra las dos cosas",
  mp.includes("lista de precio") && mp.includes("una pieza"),
);
comprobar("y dice que hacer", mp.includes("quítala del ticket"));
comprobar("sin faltantes no dice nada", motivoPartida([]) === "");

console.log("\nAl cambiar de escala el precio se vuelve a consultar, no se recalcula");
const mismaEscala = editarPartida(BASE, 5, "MENUDEO");
comprobar("misma escala: no se consulta", mismaEscala.ok && mismaEscala.consultarPrecio === false);
comprobar(
  "misma escala: el precio se queda",
  mismaEscala.ok && mismaEscala.partida.precioUnitario === 293.1,
);
comprobar(
  "misma escala: la cantidad sí cambia",
  mismaEscala.ok && mismaEscala.partida.cantidad === 5,
);

const otraEscala = editarPartida(BASE, 2, "MAYOREO");
comprobar("otra escala: hay que consultar", otraEscala.ok && otraEscala.consultarPrecio === true);
comprobar(
  "otra escala: el precio queda pendiente",
  otraEscala.ok && otraEscala.partida.precioPendiente === true,
);
comprobar(
  "otra escala: y sin precio en pantalla",
  otraEscala.ok && otraEscala.partida.precioUnitario === null,
);
comprobar(
  "otra escala: no se inventa un importe",
  otraEscala.ok && importePartida(otraEscala.partida) === null,
);
comprobar(
  "el precio entra solo cuando contesta el servidor",
  (() => {
    if (!otraEscala.ok) return false;
    const p = precioConfirmado(otraEscala.partida, 279.31);
    return p.precioPendiente === false && importePartida(p) === 279.31 * 2;
  })(),
);
comprobar(
  "una edicion invalida no devuelve partida",
  (() => {
    const r = editarPartida(BASE, 0, null);
    return !r.ok && r.faltan.length === 2 && r.motivo !== "";
  })(),
);

console.log("\nCorregir el RFC para volver a timbrar");
/* RFC de prueba, no de una persona real: los datos personales no viven en el repo. */
const BUENA: CorreccionRfc = {
  rfc: "AAA010101AAA",
  codigoPostal: "89000",
  nombre: "Cliente de prueba",
};
comprobar(
  "completa no falta nada",
  faltaCorreccionRfc(BUENA).length === 0,
  JSON.stringify(faltaCorreccionRfc(BUENA)),
);
comprobar(
  "vacia falta todo",
  faltaCorreccionRfc({ rfc: "", codigoPostal: "", nombre: "" }).length === 3,
);
comprobar(
  "sin RFC se bloquea",
  faltaCorreccionRfc({ ...BUENA, rfc: "" }).some((f) => f.campo === "rfc"),
);
comprobar(
  "RFC mal escrito se bloquea",
  faltaCorreccionRfc({ ...BUENA, rfc: "OID900101" }).some((f) => f.campo === "rfc"),
);
comprobar(
  "sin nombre se bloquea",
  faltaCorreccionRfc({ ...BUENA, nombre: "  " }).some((f) => f.campo === "nombre"),
);
comprobar(
  "sin codigo postal se bloquea",
  faltaCorreccionRfc({ ...BUENA, codigoPostal: "" }).some((f) => f.campo === "codigoPostal"),
);
comprobar(
  "codigo postal de tres digitos se bloquea",
  faltaCorreccionRfc({ ...BUENA, codigoPostal: "890" }).some((f) => f.campo === "codigoPostal"),
);

console.log("\nEl boton del RFC generico");
const gen = conRfcGenerico({ rfc: "MAL", codigoPostal: "89000", nombre: "Mostrador" });
comprobar("escribe XAXX010101000", gen.rfc === RFC_MOSTRADOR);
comprobar("y el generico es un RFC valido", faltaCorreccionRfc(gen).length === 0);
comprobar(
  "no toca nombre ni codigo postal",
  gen.nombre === "Mostrador" && gen.codigoPostal === "89000",
);
comprobar("se reconoce despues", esRfcGenerico(gen) && !esRfcGenerico(BUENA));

const mr = motivoCorreccionRfc(faltaCorreccionRfc({ rfc: "", codigoPostal: "", nombre: "X" }));
comprobar("el motivo nombra lo que falta", mr.includes("el RFC") && mr.includes("código postal"));
comprobar("y dice por que importa", mr.includes("el SAT rechaza la factura"));
comprobar("sin faltantes no dice nada", motivoCorreccionRfc([]) === "");
comprobar("el re-timbrado sigue siendo brecha declarada", RETIMBRADO_DISPONIBLE === false);

console.log("\nBuscar un pedido: un solo resultado se abre solo");
comprobar(
  "exactamente uno se abre",
  (() => {
    const a = aperturaDeBusqueda(["PB0001"]);
    return a.abrir === "PB0001" && a.enfocarLista === false;
  })(),
);
comprobar(
  "dos mandan el foco a la lista",
  (() => {
    const a = aperturaDeBusqueda(["PB0001", "PB0002"]);
    return a.abrir === null && a.enfocarLista === true;
  })(),
);
comprobar(
  "cero tambien, no se abre nada",
  (() => {
    const a = aperturaDeBusqueda([]);
    return a.abrir === null && a.enfocarLista === true;
  })(),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
