import {
  CAMPOS_CONTACTO_GUIA,
  ENTREGA_EN_TIENDA,
  GUIAS_LOCALES,
  MARGEN_EMPAQUE_KG,
  PAQUETERIAS_ERP,
  PESO_DECLARADO_VENCEDOR,
  PESO_DE_GUIA_MANUAL,
  RASTREO,
  REFERENCIA_GUIA_MANUAL,
  coberturaDeCP,
  empaqueDelEnvio,
  empaqueInbox,
  faltaContactoDeGuia,
  faltaParaEnviar,
  faltaParaGenerarGuia,
  motivoContactoDeGuia,
  motivoParaEnviar,
  pesoDeclaradoEstafeta,
  pesoDeclaradoInbox,
  pesoDelPedidoKg,
  puedeGenerarGuia,
  revisarNumeroDeGuia,
  servicioPorPeso,
  type ContactoGuia,
  type LimitesDeCaja,
  type PedidoParaGuia,
} from "@/lib/paqueteria";
import type { Entrega, Partida } from "@/lib/calculo";

/* Paqueteria, cobertura de CP, cajas y guias · modulos Paqueterias,
 * PaqueteriasSucursal, GuiasPedidos, GuiasPaqueterias y GuiasAdicionales. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const TIENDA: Entrega = {
  tipo: "TIENDA",
  calle: "",
  numExt: "",
  numInt: "",
  colonia: "",
  codigoPostal: "",
  municipio: "",
  estado: "",
  atencionA: "",
  telefono: "",
  paqueteria: ENTREGA_EN_TIENDA,
  fechaEntrega: "",
  fechaAceptada: false,
};

const A_DOMICILIO: Entrega = {
  ...TIENDA,
  tipo: "DOMICILIO",
  paqueteria: "Estafeta",
  calle: "Hidalgo",
  numExt: "1200",
  colonia: "Centro",
  codigoPostal: "89000",
  municipio: "Tampico",
  estado: "TAMAULIPAS",
  atencionA: "Marisol",
  telefono: "8331234567",
};

function partida(sku: string, cantidad: number): Partida {
  return {
    id: sku,
    grupo: "",
    modelo: "",
    descripcion: "",
    color: "",
    genero: "",
    material: "",
    mangaBase: "",
    lista: "MENUDEO",
    mc: false,
    express: false,
    costoCintas: 0,
    renglones: [
      {
        sku,
        talla: "0M",
        cantidad,
        precio: 0,
        manga: "Original",
        recorte: false,
        elecciones: {},
      },
    ],
  };
}

console.log("\nEl catalogo de paqueterias del ERP");
comprobar("son cinco ids", PAQUETERIAS_ERP.length === 5);
comprobar(
  "Estafeta y DHL generan guia solas, de la 3 en adelante se teclea",
  PAQUETERIAS_ERP.filter((p) => p.guiaAutomatica)
    .map((p) => p.id)
    .includes(1) && PAQUETERIAS_ERP.find((p) => p.id === 3)!.guiaAutomatica === false,
);
comprobar("Estafeta rastrea con el numero en la liga", RASTREO[1]("12345").includes("12345"));
comprobar("Vencedor no acepta el numero en la liga", !RASTREO[5]("12345").includes("12345"));

console.log("\nPaqueteria y tipo de entrega tienen que decir lo mismo");
comprobar("en tienda con TIENDA no falta nada", faltaParaEnviar(TIENDA).length === 0);
comprobar(
  "en tienda con paqueteria se avisa que sobra",
  faltaParaEnviar({ ...TIENDA, paqueteria: "Estafeta" }).some((f) => f.campo === "paqueteria"),
);
comprobar("a domicilio con paqueteria real pasa", faltaParaEnviar(A_DOMICILIO).length === 0);
comprobar(
  "a domicilio con TIENDA se bloquea (el defecto que esto cierra)",
  faltaParaEnviar({ ...A_DOMICILIO, paqueteria: ENTREGA_EN_TIENDA }).some(
    (f) => f.campo === "paqueteria",
  ),
);
comprobar(
  "a domicilio sin paqueteria se bloquea",
  faltaParaEnviar({ ...A_DOMICILIO, paqueteria: "" }).some((f) => f.campo === "paqueteria"),
);
comprobar(
  "sigue exigiendo el domicilio completo de domicilio.ts",
  faltaParaEnviar({ ...A_DOMICILIO, colonia: "" }).some((f) => f.campo === "colonia"),
);
comprobar(
  "el motivo dice por que importa",
  motivoParaEnviar(faltaParaEnviar({ ...A_DOMICILIO, paqueteria: "" })).includes(
    "se paga dos veces",
  ),
);
comprobar("sin faltantes no dice nada", motivoParaEnviar([]) === "");

console.log("\nEl peso del pedido sale de gramos por prenda, y si falta uno no sale");
const PARTIDAS = [partida("AAA", 3), partida("BBB", 2)];
comprobar(
  "3x400g + 2x550g = 2.3 kg",
  pesoDelPedidoKg(PARTIDAS, { AAA: 400, BBB: 550 }).kg === 2.3,
  String(pesoDelPedidoKg(PARTIDAS, { AAA: 400, BBB: 550 }).kg),
);
const incompleto = pesoDelPedidoKg(PARTIDAS, { AAA: 400, BBB: null });
comprobar("con una prenda sin peso el total es null", incompleto.kg === null);
comprobar("y se nombra el SKU que falta", incompleto.skuSinPeso.includes("BBB"));
comprobar("y se manda a la bascula", incompleto.aviso.includes("báscula"));
comprobar(
  "un SKU que no viene en la tabla tambien cuenta como sin peso",
  pesoDelPedidoKg(PARTIDAS, { AAA: 400 }).kg === null,
);

console.log("\nCajas, peso declarado y fletes · la cuenta literal del ERP");
const LIM: LimitesDeCaja = { pesoCaja: 1, pesoLimite: 11 };
const e1 = empaqueDelEnvio(10, LIM);
comprobar("10 kg en cajas de 10 utiles = 1 caja", e1.cajas === 1);
comprobar("un flete por caja", e1.fletes === e1.cajas);
comprobar("peso declarado = 10 + 1x(1 + 0.100)", e1.pesoDeclaradoKg === 11.1);
comprobar("tope por paquete = limite + 0.100", e1.topePaqueteKg === 11.1);
const e2 = empaqueDelEnvio(25, LIM);
comprobar("25 kg en cajas de 10 utiles = 3 cajas (techo, no redondeo)", e2.cajas === 3);
comprobar("tres cajas, tres fletes", e2.fletes === 3);
comprobar("un pedido ligero sigue siendo una caja", empaqueDelEnvio(0.2, LIM).cajas === 1);
comprobar("el margen de empaque es 100 g", MARGEN_EMPAQUE_KG === 0.1);

console.log("\nSin datos no se inventa un numero de cajas");
const sinPeso = empaqueDelEnvio(null, LIM);
comprobar("sin peso del pedido todo es null", sinPeso.cajas === null && sinPeso.fletes === null);
comprobar("y se dice", sinPeso.aviso !== "");
const sinLimites = empaqueDelEnvio(10, null);
comprobar("sin limites de la paqueteria todo es null", sinLimites.cajas === null);
comprobar("y se manda a confirmar con la paqueteria", sinLimites.aviso.includes("paquetería"));
const absurdo = empaqueDelEnvio(10, { pesoCaja: 12, pesoLimite: 11 });
comprobar("limites que no cuadran no producen un numero", absurdo.cajas === null);
comprobar("y se reportan", absurdo.aviso.includes("Repórtalo"));

console.log("\nCobertura del codigo postal · BRECHA DECLARADA, no se afirma");
comprobar("CP de 3 digitos es invalido", coberturaDeCP("890").cobertura === "CP_INVALIDO");
comprobar("CP con letras es invalido", coberturaDeCP("89AB0").cobertura === "CP_INVALIDO");
const desconocida = coberturaDeCP("89000");
comprobar(
  "sin respuesta del servidor la cobertura es DESCONOCIDA",
  desconocida.cobertura === "DESCONOCIDA",
);
comprobar(
  "nunca se contesta que si por no poder contestar que no",
  desconocida.cobertura !== "CON_COBERTURA",
);
comprobar("y el aviso explica el costo", desconocida.aviso.includes("dos veces"));
comprobar(
  "con mensaje del servidor es SIN_COBERTURA y se enseña tal cual",
  coberturaDeCP("99999", { codigoValidacion: "1", mensaje: "CP fuera de cobertura" }).aviso ===
    "CP fuera de cobertura",
);
comprobar(
  "sin mensaje del servidor si hay cobertura",
  coberturaDeCP("89000", { codigoValidacion: "0", mensaje: "" }).cobertura === "CON_COBERTURA",
);

console.log("\nServicio y peso declarado por paqueteria");
comprobar("hasta 2 kg va al servicio 2 (dia siguiente)", servicioPorPeso(2, false) === 2);
comprobar("2.01 kg ya no", servicioPorPeso(2.01, false) === 3);
comprobar("hasta 5 kg va terrestre", servicioPorPeso(5, false) === 3);
comprobar("hasta 5 kg en SuperFast va al 1", servicioPorPeso(5, true) === 1);
comprobar("mas de 5 kg va al 1", servicioPorPeso(5.01, false) === 1);
comprobar("Estafeta declara 1.9 en dia siguiente", pesoDeclaradoEstafeta(2) === 1.9);
comprobar("Estafeta declara 4.9 en terrestre", pesoDeclaradoEstafeta(3) === 4.9);
comprobar("Estafeta declara 24.9 en el resto", pesoDeclaradoEstafeta(1) === 24.9);
comprobar("Inbox declara 5 hasta 5 kg", pesoDeclaradoInbox(5) === 5);
comprobar("Inbox declara 10 hasta 10 kg", pesoDeclaradoInbox(10) === 10);
comprobar("Inbox declara 30 arriba de 10 kg", pesoDeclaradoInbox(10.5) === 30);
comprobar("Inbox usa bolsa (6) hasta 5 kg", empaqueInbox(4) === 6);
comprobar("Inbox usa caja 9 (5) hasta 10 kg", empaqueInbox(9) === 5);
comprobar("Inbox usa la caja grande (3) arriba", empaqueInbox(11) === 3);
comprobar("Vencedor va siempre a 35 kg", PESO_DECLARADO_VENCEDOR === 35);
comprobar("la guia manual se guarda con 5 kg de relleno", PESO_DE_GUIA_MANUAL === 5);
comprobar("y con referencia GuiaManual", REFERENCIA_GUIA_MANUAL === "GuiaManual");

console.log("\nEl numero de guia se escribe bien o no se escribe");
comprobar(
  "sin paqueteria elegida no se teclea",
  revisarNumeroDeGuia(null, "1010123456").ok === false,
);
comprobar(
  "y se dice que primero se elige",
  revisarNumeroDeGuia(null, "1010123456").aviso.includes("Primero elige"),
);
comprobar("guia vacia no pasa", revisarNumeroDeGuia(4, "").ok === false);
comprobar("Estafeta con 22 digitos pasa", revisarNumeroDeGuia(1, "1".repeat(22)).ok);
comprobar("Estafeta con 21 no pasa", revisarNumeroDeGuia(1, "1".repeat(21)).ok === false);
comprobar("Estafeta con 23 no pasa", revisarNumeroDeGuia(1, "1".repeat(23)).ok === false);
comprobar("Inbox con 1010 y 10 digitos pasa", revisarNumeroDeGuia(4, "1010123456").ok);
comprobar("Inbox corta no pasa", revisarNumeroDeGuia(4, "101012").ok === false);
comprobar(
  "Inbox con otro prefijo no pasa y se dice de quien es",
  revisarNumeroDeGuia(4, "4106123456").aviso.includes("Inbox"),
);
comprobar("Vencedor con 4106 pasa", revisarNumeroDeGuia(5, "4106123456").ok);
comprobar(
  "Vencedor con prefijo de Inbox no pasa",
  revisarNumeroDeGuia(5, "1010123456").ok === false,
);
comprobar("la guia local autorizada pasa", revisarNumeroDeGuia(3, GUIAS_LOCALES[0]).ok);
comprobar("una guia local inventada no pasa", revisarNumeroDeGuia(3, "123456").ok === false);

console.log("\nNada sale hasta que esta surtido");
const COMPLETO: PedidoParaGuia = {
  folio: "A-1001",
  aDomicilioDelCliente: true,
  porSurtir: 0,
  complementosSinSurtir: [],
};
comprobar("pedido completo genera guia", puedeGenerarGuia(COMPLETO).puede);
comprobar(
  "pedido a domicilio con piezas pendientes no",
  puedeGenerarGuia({ ...COMPLETO, porSurtir: 4 }).puede === false,
);
comprobar(
  "y se nombra el folio y las piezas",
  puedeGenerarGuia({ ...COMPLETO, porSurtir: 4 }).motivo.includes("A-1001") &&
    puedeGenerarGuia({ ...COMPLETO, porSurtir: 4 }).motivo.includes("4 piezas"),
);
comprobar(
  "si no va a domicilio del cliente, lo pendiente no bloquea (va a otra sucursal)",
  puedeGenerarGuia({ ...COMPLETO, aDomicilioDelCliente: false, porSurtir: 4 }).puede,
);
comprobar(
  "un complemento sin surtir bloquea",
  puedeGenerarGuia({ ...COMPLETO, complementosSinSurtir: ["A-1002"] }).puede === false,
);
comprobar(
  "y se nombra el complemento",
  puedeGenerarGuia({ ...COMPLETO, complementosSinSurtir: ["A-1002"] }).motivo.includes("A-1002"),
);
comprobar(
  "cada pedido se evalua solo (el ERP los evaluaba en bola)",
  puedeGenerarGuia(COMPLETO).puede &&
    puedeGenerarGuia({ ...COMPLETO, folio: "A-1003", porSurtir: 2 }).puede === false,
);

console.log("\nRemitente y destinatario completos");
const CONTACTO: ContactoGuia = {
  nombreContacto: "Marisol Reyes",
  razonSocial: "Hospital General",
  calle: "Hidalgo 1200",
  colonia: "Centro",
  ciudad: "Tampico",
  estado: "TAMAULIPAS",
  codigoPostal: "89000",
  telefono: "8331234567",
};
comprobar(`son ${CAMPOS_CONTACTO_GUIA.length} campos`, CAMPOS_CONTACTO_GUIA.length === 8);
comprobar("completo no falta nada", faltaContactoDeGuia(CONTACTO).length === 0);
for (const campo of CAMPOS_CONTACTO_GUIA.map((c) => c[0])) {
  comprobar(
    `sin ${campo} se bloquea`,
    faltaContactoDeGuia({ ...CONTACTO, [campo]: "" } as ContactoGuia).some(
      (f) => f.campo === campo,
    ),
  );
}
comprobar(
  "el CP del contacto tambien tiene que ser un CP",
  faltaContactoDeGuia({ ...CONTACTO, codigoPostal: "890" }).some((f) => f.campo === "codigoPostal"),
);
comprobar(
  "el motivo distingue remitente de destinatario",
  motivoContactoDeGuia("remitente", faltaContactoDeGuia({ ...CONTACTO, telefono: "" })).includes(
    "remitente",
  ) &&
    motivoContactoDeGuia(
      "destinatario",
      faltaContactoDeGuia({ ...CONTACTO, telefono: "" }),
    ).includes("destinatario"),
);
comprobar("sin faltantes no dice nada", motivoContactoDeGuia("remitente", []) === "");

console.log("\nCantidad de guias y peso declarado");
comprobar("uno y algo de peso pasa", faltaParaGenerarGuia(1, 1.9).length === 0);
comprobar("cero guias no pasa", faltaParaGenerarGuia(0, 1.9).length === 1);
comprobar("peso cero no pasa", faltaParaGenerarGuia(1, 0).length === 1);
comprobar("los dos en cero avisan los dos", faltaParaGenerarGuia(0, 0).length === 2);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
