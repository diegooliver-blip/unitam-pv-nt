import {
  aNombreDe,
  convertirAPedido,
  faltaParaCotizar,
  faltaParaPedido,
  PROSPECTO_VACIO,
  type Cotizacion,
} from "@/lib/cotizacion";
import { calcularTotales, type Encabezado, type Entrega, type Partida } from "@/lib/calculo";
import { cotizarLocal, FALLA_CINTAS_SIN_PRECIO, SolicitudDeCotizacion } from "@/lib/reno/cotizar";

/* Cotizacion vs pedido · modulo Cotizaciones del ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const ENC: Encabezado = {
  cliente: "",
  clienteClave: "",
  rfc: "",
  correo: "",
  telefono: "",
  ordenCompra: "",
  agente: "",
  sucursal: "EJERCITO",
  lista: "MENUDEO",
  condicionPago: "CONTADO",
  tipoDocumento: "PEDIDO",
  montoApartado: 0,
  registrado: false,
  regimenFiscal: "",
  usoCfdi: "",
  tipoPersona: "",
};
const ENT: Entrega = {
  tipo: "DOMICILIO",
  calle: "Hidalgo",
  numExt: "12",
  numInt: "",
  colonia: "Centro",
  codigoPostal: "89000",
  municipio: "Tampico",
  estado: "TAMPS",
  atencionA: "",
  telefono: "",
  paqueteria: "DHL",
  fechaEntrega: "2026-12-24",
  fechaAceptada: true,
};
const OPC = {
  surtirParcial: false,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: true,
};

const partida = (cantidad: number): Partida => ({
  id: "p1",
  grupo: "G",
  modelo: "M",
  descripcion: "Polo",
  color: "BLANCO",
  genero: "CABALLERO",
  material: "",
  mangaBase: "Corta",
  lista: "MENUDEO",
  mc: false,
  express: false,
  costoCintas: 0,
  renglones: [
    {
      sku: "S-M",
      talla: "M",
      cantidad,
      precio: 200,
      manga: "Original",
      recorte: false,
      elecciones: {},
    },
  ],
});

const PROSPECTO = { nombre: "TALLER LOS PINOS", contacto: "Marisol", telefono: "8331234567" };

console.log("\nCliente y prospecto son excluyentes");
comprobar(
  "con cliente, va a nombre del cliente",
  aNombreDe({ ...ENC, cliente: "DIEGO" }, PROSPECTO).tipo === "cliente",
);
comprobar("sin cliente, va a nombre del prospecto", aNombreDe(ENC, PROSPECTO).tipo === "prospecto");
comprobar("sin ninguno, ninguno", aNombreDe(ENC, PROSPECTO_VACIO).tipo === "ninguno");

console.log("\nLa cotizacion pide menos que el pedido");
const ps = [partida(10)];
const t = calcularTotales(ps, OPC, "EJERCITO");
comprobar("un prospecto SI puede cotizar", faltaParaCotizar(ENC, PROSPECTO, ps).length === 0);
comprobar(
  "pero NO puede tener pedido",
  faltaParaPedido(ENC, PROSPECTO, t).some((f) => f.id === "cliente"),
);
comprobar(
  "y se le explica por que, nombrandolo",
  faltaParaPedido(ENC, PROSPECTO, t)
    .find((f) => f.id === "cliente")!
    .que.includes("TALLER LOS PINOS"),
);

console.log("\nLo que la cotizacion si exige");
comprobar(
  "sin nadie a quien cotizar, falta",
  faltaParaCotizar(ENC, PROSPECTO_VACIO, ps).some((f) => f.id === "quien"),
);
comprobar(
  "sin prendas, falta",
  faltaParaCotizar(ENC, PROSPECTO, []).some((f) => f.id === "partidas"),
);
comprobar(
  "con prospecto sin contacto, falta el contacto",
  faltaParaCotizar(ENC, { ...PROSPECTO, contacto: "" }, ps).some((f) => f.id === "contacto"),
);
comprobar(
  "con cliente registrado no se pide contacto aparte",
  faltaParaCotizar({ ...ENC, cliente: "DIEGO" }, PROSPECTO_VACIO, ps).length === 0,
);

console.log("\nEl anticipo: el pedido si, la cotizacion no");
comprobar(
  "la cotizacion no pide ni un peso",
  !faltaParaCotizar({ ...ENC, cliente: "DIEGO" }, PROSPECTO_VACIO, ps).some(
    (f) => f.id === "anticipo",
  ),
);
comprobar(
  "el pedido sin anticipo, falta",
  faltaParaPedido({ ...ENC, cliente: "DIEGO" }, PROSPECTO_VACIO, t).some(
    (f) => f.id === "anticipo",
  ),
);
comprobar(
  "con anticipo insuficiente, tambien falta",
  faltaParaPedido({ ...ENC, cliente: "DIEGO", montoApartado: 10 }, PROSPECTO_VACIO, t).some(
    (f) => f.id === "anticipo",
  ),
);
// Debajo de $3,000 el 50 % NO alcanza: la regla R26 pide el monto total.
comprobar(
  "debajo del umbral, la mitad NO alcanza",
  faltaParaPedido(
    { ...ENC, cliente: "DIEGO", montoApartado: t.total / 2 },
    PROSPECTO_VACIO,
    t,
  ).some((f) => f.id === "anticipo"),
  `total ${t.total.toFixed(2)}`,
);
comprobar(
  "debajo del umbral, el total si",
  !faltaParaPedido({ ...ENC, cliente: "DIEGO", montoApartado: t.total }, PROSPECTO_VACIO, t).some(
    (f) => f.id === "anticipo",
  ),
);
// Arriba de $3,000 el 50 % es suficiente.
const grande = calcularTotales([partida(40)], OPC, "EJERCITO");
comprobar(
  "arriba del umbral, el 50 % alcanza",
  !faltaParaPedido(
    { ...ENC, cliente: "DIEGO", montoApartado: grande.total / 2 },
    PROSPECTO_VACIO,
    grande,
  ).some((f) => f.id === "anticipo"),
  `total ${grande.total.toFixed(2)}`,
);

console.log("\nLa conversion crea un documento NUEVO");
const cot: Cotizacion = {
  folio: "CT-A-000123",
  partidas: ps,
  aNombreDe: "DIEGO",
  tipo: "cliente",
  total: t.total,
};
const nuevo = convertirAPedido(cot, ENT);
comprobar("guarda el folio de origen", nuevo.origenCotizacion === "CT-A-000123");
comprobar("reinicia la paqueteria a entrega local", nuevo.entrega.paqueteria === "TIENDA");
comprobar("y el tipo de entrega tambien", nuevo.entrega.tipo === "TIENDA");
comprobar(
  "la fecha se vuelve a acordar",
  nuevo.entrega.fechaEntrega === "" && !nuevo.entrega.fechaAceptada,
);
comprobar(
  "escribe de oficio el aviso legal",
  nuevo.observaciones.includes("firmar de conformidad"),
);
comprobar("copia las partidas", nuevo.partidas.length === 1);
nuevo.partidas[0]!.renglones[0]!.cantidad = 99;
comprobar(
  "y editar el pedido NO toca la cotizacion",
  cot.partidas[0]!.renglones[0]!.cantidad === 10,
);

console.log("\nRENO · cotizar no toma dinero del cliente ni sucursales inventadas");
{
  /* `costoCintas` era un monto del navegador que se sumaba tal cual; y la
   * sucursal, texto libre que decidía el IVA. */
  const esc = (p: Record<string, unknown>, sucursal = "EJERCITO") => ({
    escenarios: [{ etiqueta: "x", partidas: [p], opciones: OPC, sucursal }],
  });
  const { costoCintas: _c, ...sinCintas } = partida(2);
  comprobar(
    "la partida sin costoCintas pasa el esquema",
    SolicitudDeCotizacion.safeParse(esc(sinCintas)).success,
  );
  comprobar(
    "con costoCintas (dinero del cliente) se rechaza",
    !SolicitudDeCotizacion.safeParse(esc({ ...sinCintas, costoCintas: 500 })).success,
  );
  comprobar(
    "una sucursal fuera de datos-reales se rechaza",
    !SolicitudDeCotizacion.safeParse(esc(sinCintas, "SUCURSAL INVENTADA")).success,
  );
  const cot = cotizarLocal({
    etiqueta: "x",
    partidas: [{ ...partida(2), costoCintas: 500 }],
    opciones: OPC,
    sucursal: "EJERCITO",
  });
  comprobar(
    "aun en memoria, las cintas entran en $0 y se dice por qué",
    cot.totales.subtotalCintas === 0 &&
      cot.fallas.some((f) => f.regla === FALLA_CINTAS_SIN_PRECIO.regla),
    JSON.stringify(cot.totales),
  );
}

console.log(fallas === 0 ? "\nCotizacion: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
