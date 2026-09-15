import {
  ATRIBUTOS_XML_LOGOTIPOS,
  AVISO_SIN_PRECIO,
  aplicacionBloqueada,
  avisoPosicionOcupada,
  bordado3DDelAlta,
  crearPersonalizacion,
  especificacionEs3D,
  faltaParaAplicar,
  faltaParaMandarAlErp,
  hayCatalogoDePreciosDeBordado,
  hayPosicion3D,
  importe,
  ivaDe,
  listaDePreciosDelLogotipo,
  logotiposSinPrecio,
  medidaDeTexto,
  posicionCompleta,
  posicionElegidaDe,
  posicionOcupada,
  precioDeLaPrenda,
  precioUnitario,
  quitarPersonalizacion,
  redondearAlPar,
  subtotalDe,
  valida3D,
  xmlDeLogotipos,
  type LogotipoElegido,
  type Personalizacion,
  type PosicionElegida,
  type RenglonDePrecio,
} from "@/lib/personalizacion-partida";

/* La personalización de una partida · `PedidoItemPersonalizacion` del ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const LOGO: LogotipoElegido = {
  id: "LN25357",
  idSucursal: "NORTE",
  descripcion: "FERRETERIA JIMENEZ",
  claveTamanio: "LG010A",
  descripcionTamanio: "Bordado chico",
  observaciones: "quitar el fondo",
  idTipoLogotipo: 1,
  idTamano: 2,
  idPersonalizado: 0,
  existePNG: true,
  validarNombres: false,
  ancho: "6.5",
  alto: "4.2",
  anchoX: 6.5,
  altoY: 4.2,
  especificacionPosic: "PECHO IZQUIERDO",
};

const POS: PosicionElegida = {
  linea: "PL",
  sublinea: "01",
  posicion: "PI",
  descripcion: "Pecho izquierdo",
};

const PARTIDA = { clasificacion: "PLAYERA", cantidad: 3 };
const base = () => crearPersonalizacion(LOGO, POS, PARTIDA);

console.log("\n— El renglón copia del logotipo y de la posición, sin confundirlos —");

const p = base();
comprobar("la clave de la posición es la CLAVE", p.clavePosicion === "PI");
comprobar("y `posicion` es el texto que lee la gente", p.posicion === "Pecho izquierdo");
comprobar(
  "la descripción arranca igual al texto de la posición",
  p.descripcion === "Pecho izquierdo",
);
comprobar("la clave del tamaño viaja del logotipo", p.claveTamanio === "LG010A");
comprobar("las observaciones del logotipo también", p.observacionesLogotipo === "quitar el fondo");
comprobar("la especificación de la posición también", p.especificacionPosic === "PECHO IZQUIERDO");
comprobar("la cantidad la hereda de la prenda, no se captura", p.cantidad === 3);
comprobar("y nace sin lista de precios", p.listaPrecios === null);
comprobar("el texto bordado NO se captura aquí", p.texto === "");
comprobar("ni el número de estilo", p.numeroEstilo === 0);
comprobar(
  "`posicionElegidaDe` arma la posición con las tres partes",
  posicionElegidaDe({
    idPosicionPrenda: 1,
    idGrupo: "G",
    idTipoPrenda: 2,
    idRegion: 1,
    idLinea: "PL",
    idSubLinea: "01",
    posc: "PI",
    descripcion: "Pecho izquierdo",
    especificacion: "",
    cDiametro: "N",
    vDiametro: "",
    principal: true,
    girado: false,
    est: 1,
    medidas: [],
  }).posicion === "PI",
);

console.log("\n— La posición completa son tres campos pegados —");

comprobar("PL + 01 + PI", posicionCompleta(p) === "PL01PI");
comprobar(
  "la misma posición de otra prenda es otra llave",
  posicionCompleta({ ...p, sublinea: "02" }) === "PL02PI",
);

console.log("\n— Ancho y alto llegan como texto, y a veces no llegan —");

comprobar("6.5 se parsea", medidaDeTexto("6.5") === 6.5);
comprobar("el vacío no es cero, es desconocido", medidaDeTexto("  ") === null);
comprobar("la basura tampoco es cero", medidaDeTexto("s/m") === null);
comprobar("el renglón guarda el número", p.ancho === 6.5 && p.alto === 4.2);
const sinMedida = crearPersonalizacion({ ...LOGO, ancho: "", alto: "" }, POS, PARTIDA);
comprobar(
  "sin medida se declara desconocida, no cero",
  sinMedida.ancho === null && sinMedida.alto === null,
);

console.log("\n— El 3D no se pregunta: se lee de la especificación —");

comprobar("«GORRA 3D» es 3D", especificacionEs3D("GORRA 3D"));
comprobar("«GORRA» no lo es", !especificacionEs3D("GORRA"));
comprobar(
  "«gorra 3d» en minúscula NO activa el relieve, igual que en el ERP",
  !especificacionEs3D("gorra 3d"),
);
comprobar("sin posiciones, Valida3D es 0 (no se sabe)", valida3D([]) === 0);
comprobar("con una 3D, es 1", valida3D(["FRENTE", "GORRA 3D"]) === 1);
comprobar("con posiciones y ninguna 3D, es 2", valida3D(["FRENTE", "LATERAL"]) === 2);
comprobar("no saber y saber que no, no son lo mismo", valida3D([]) !== valida3D(["FRENTE"]));
comprobar("`hayPosicion3D` sin posiciones es null", hayPosicion3D([]) === null);
comprobar("con 3D es true", hayPosicion3D(["GORRA 3D"]) === true);
comprobar("sin 3D es false", hayPosicion3D(["FRENTE"]) === false);

console.log("\n— El parámetro `bordado3D` del alta solo muerde en gorra chica —");

comprobar("gorra tamaño 4 con 3D manda 1", bordado3DDelAlta("G", 4, ["GORRA 3D"]) === 1);
comprobar("gorra tamaño 4 sin 3D manda 0", bordado3DDelAlta("G", 4, ["FRENTE"]) === 0);
comprobar("gorra tamaño 4 sin posiciones se queda en 3", bordado3DDelAlta("G", 4, []) === 3);
comprobar("gorra de otro tamaño no pregunta", bordado3DDelAlta("G", 2, ["GORRA 3D"]) === 3);
comprobar("otro tipo no pregunta", bordado3DDelAlta("B", 4, ["GORRA 3D"]) === 3);

console.log("\n— La lista de precios del bordado, tres reglas en orden —");

const PRECIOS: RenglonDePrecio[] = [
  { idListaPrecio: "MENUDEO", precioUnitario: 48.28, precioAnterior: 45 },
  { idListaPrecio: "DISTRIBUID", precioUnitario: 38.5, precioAnterior: 36 },
  { idListaPrecio: "MAYOREO", precioUnitario: 42, precioAnterior: 40 },
];

comprobar(
  "prendas dañadas manda DISTRIBUID aunque el cliente tenga lista",
  listaDePreciosDelLogotipo(PRECIOS, { prendasDaniadas: true, listaDelCliente: "MAYOREO" }).renglon
    ?.idListaPrecio === "DISTRIBUID",
);
comprobar(
  "la lista del cliente gana cuando existe",
  listaDePreciosDelLogotipo(PRECIOS, { prendasDaniadas: false, listaDelCliente: "MAYOREO" }).renglon
    ?.idListaPrecio === "MAYOREO",
);
comprobar(
  "se compara sin importar mayúsculas",
  listaDePreciosDelLogotipo(PRECIOS, { prendasDaniadas: false, listaDelCliente: "mayoreo" }).renglon
    ?.idListaPrecio === "MAYOREO",
);
const noEsta = listaDePreciosDelLogotipo(PRECIOS, {
  prendasDaniadas: false,
  listaDelCliente: "ESPECIAL",
});
comprobar(
  "si la lista del cliente no tiene ese tamaño, cae a MENUDEO",
  noEsta.renglon?.idListaPrecio === "MENUDEO",
);
comprobar("y lo dice", noEsta.motivo.includes("ESPECIAL"), noEsta.motivo);
comprobar(
  "sin lista de cliente, MENUDEO",
  listaDePreciosDelLogotipo(PRECIOS, { prendasDaniadas: false, listaDelCliente: null }).renglon
    ?.idListaPrecio === "MENUDEO",
);
comprobar(
  "la cadena vacía es no tener lista",
  listaDePreciosDelLogotipo(PRECIOS, { prendasDaniadas: false, listaDelCliente: "  " }).renglon
    ?.idListaPrecio === "MENUDEO",
);
comprobar(
  "catálogo vacío no inventa un precio",
  listaDePreciosDelLogotipo([], { prendasDaniadas: false, listaDelCliente: null }).renglon === null,
);

console.log("\n— El dinero se deriva, nunca se captura —");

const conPrecio: Personalizacion = { ...base(), listaPrecios: PRECIOS[0] };
comprobar("sin lista, el precio unitario es cero", precioUnitario(base()) === 0);
comprobar("con lista, el de la lista", precioUnitario(conPrecio) === 48.28);
comprobar(
  "al recargar el pedido manda el precio anterior",
  precioUnitario({ ...conPrecio, cargar: true }) === 45,
);
comprobar("importe = precio redondeado × cantidad", importe(conPrecio) === 48.28 * 3);
comprobar(
  "el precio se redondea ANTES de multiplicar",
  importe({
    ...base(),
    listaPrecios: { idListaPrecio: "X", precioUnitario: 48.285, precioAnterior: 0 },
  }) ===
    48.28 * 3,
  "48.285 al medio par baja a 48.28",
);
comprobar("el redondeo es al par: 2.5 a dos decimales de 0.025", redondearAlPar(0.025, 2) === 0.02);
comprobar("y 0.035 sube a 0.04", redondearAlPar(0.035, 2) === 0.04);
comprobar(
  "el IVA usa la tasa de la partida, a cuatro decimales",
  ivaDe(conPrecio, 0.16) === redondearAlPar(0.16 * (48.28 * 3), 4),
);
comprobar(
  "y la tasa de frontera da otro número",
  ivaDe(conPrecio, 0.08) !== ivaDe(conPrecio, 0.16),
);
comprobar(
  "subtotal es importe más IVA",
  subtotalDe(conPrecio, 0.16) === importe(conPrecio) + ivaDe(conPrecio, 0.16),
);

console.log("\n— El bordado sube el precio de la prenda, no va aparte —");

comprobar("suma el unitario del logotipo", precioDeLaPrenda(200, [conPrecio], true) === 248.28);
comprobar(
  "dos logotipos suman dos veces",
  precioDeLaPrenda(200, [conPrecio, conPrecio], true) === 200 + 48.28 * 2,
);
comprobar(
  "si el pedido no incluye el precio del logo, no sube",
  precioDeLaPrenda(200, [conPrecio], false) === 200,
);
comprobar("sin logotipos se queda igual", precioDeLaPrenda(200, [], true) === 200);

console.log("\n— La misma posición no se ocupa dos veces —");

comprobar("la posición libre no choca", !posicionOcupada([], POS));
comprobar("la ocupada sí", posicionOcupada([p], POS));
comprobar("editar el mismo renglón no choca consigo mismo", !posicionOcupada([p], POS, p));
comprobar("otra sublínea es otra posición", !posicionOcupada([p], { ...POS, sublinea: "02" }));
comprobar("el aviso nombra la posición", avisoPosicionOcupada(POS).includes("Pecho izquierdo"));

console.log("\n— Las guardas para aplicar, en el orden del ERP —");

const entradaOk = {
  logo: LOGO,
  pos: POS,
  sucursalDelPedido: "NORTE",
  skuTalla: "PLCSCR0A37M",
  propiedadDeCliente: false,
  tieneArticuloRelacionado: false,
  partida: [] as Personalizacion[],
  mensajeTipoLogoXPrenda: null,
};

comprobar("con todo en orden no falta nada", faltaParaAplicar(entradaOk).length === 0);
comprobar(
  "sin logotipo, bloquea",
  aplicacionBloqueada(faltaParaAplicar({ ...entradaOk, logo: null })),
);
comprobar(
  "sin posición, bloquea",
  aplicacionBloqueada(faltaParaAplicar({ ...entradaOk, pos: null })),
);
comprobar(
  "logotipo de otra sucursal, bloquea",
  faltaParaAplicar({ ...entradaOk, sucursalDelPedido: "EJERCITO" }).some(
    (f) => f.id === "otra-sucursal" && f.bloquea,
  ),
);
comprobar(
  "edición México no acepta logotipos",
  faltaParaAplicar({ ...entradaOk, skuTalla: "CACGPULD0301CM" }).some(
    (f) => f.id === "edicion-mexico" && f.bloquea,
  ),
);
comprobar(
  "propiedad de cliente sin artículo relacionado, bloquea",
  faltaParaAplicar({ ...entradaOk, propiedadDeCliente: true }).some(
    (f) => f.id === "propiedad-cliente" && f.bloquea,
  ),
);
comprobar(
  "propiedad de cliente CON artículo relacionado, pasa",
  !faltaParaAplicar({
    ...entradaOk,
    propiedadDeCliente: true,
    tieneArticuloRelacionado: true,
  }).some((f) => f.id === "propiedad-cliente"),
);
comprobar(
  "el mensaje del servidor sobre tipo de logo × prenda bloquea con su propio texto",
  faltaParaAplicar({ ...entradaOk, mensajeTipoLogoXPrenda: "Ese logotipo no va en gorra" }).some(
    (f) => f.que === "Ese logotipo no va en gorra" && f.bloquea,
  ),
);
comprobar(
  "sin medida avisa pero NO bloquea, como el ERP",
  faltaParaAplicar({ ...entradaOk, logo: { ...LOGO, ancho: "" } }).some(
    (f) => f.id === "sin-medida" && !f.bloquea,
  ),
);
comprobar(
  "la posición ocupada bloquea",
  faltaParaAplicar({ ...entradaOk, partida: [p] }).some(
    (f) => f.id === "posicion-ocupada" && f.bloquea,
  ),
);
comprobar(
  "los dos vetos previos van antes que todo",
  faltaParaAplicar({ ...entradaOk, logo: null, propiedadDeCliente: true })[0]?.id ===
    "propiedad-cliente",
);

console.log("\n— Quitar un logotipo de estilo se lleva el estilo entero —");

const suelto = { ...base(), idLogotipo: "A" };
const estilo1 = { ...base(), idLogotipo: "B", numeroEstilo: 7 };
const estilo2 = { ...base(), idLogotipo: "C", numeroEstilo: 7, clavePosicion: "MA" };
const otroEstilo = { ...base(), idLogotipo: "D", numeroEstilo: 9 };

const quitaSuelto = quitarPersonalizacion([suelto, estilo1], suelto);
comprobar("un logotipo suelto se quita solo", quitaSuelto.quedan.length === 1);
comprobar("y no arrastra nada", quitaSuelto.arrastradas.length === 0 && quitaSuelto.aviso === null);

const quitaEstilo = quitarPersonalizacion([suelto, estilo1, estilo2, otroEstilo], estilo1);
comprobar("quitar uno del estilo 7 se lleva los dos", quitaEstilo.quedan.length === 2);
comprobar(
  "el estilo 9 no se toca",
  quitaEstilo.quedan.some((x) => x.idLogotipo === "D"),
);
comprobar(
  "el suelto tampoco",
  quitaEstilo.quedan.some((x) => x.idLogotipo === "A"),
);
comprobar("dice a quién se lleva", quitaEstilo.arrastradas.length === 1);
comprobar(
  "y lo avisa antes",
  (quitaEstilo.aviso ?? "").includes("estilo 7"),
  quitaEstilo.aviso ?? "",
);

console.log("\n— Lo que no tiene precio se dice, no se escribe cero —");

comprobar("el renglón sin lista sale listado", logotiposSinPrecio([base()]).length === 1);
comprobar("el que sí tiene, no", logotiposSinPrecio([conPrecio]).length === 0);
comprobar(
  "un precio de cero también cuenta como sin precio",
  logotiposSinPrecio([
    { ...base(), listaPrecios: { idListaPrecio: "X", precioUnitario: 0, precioAnterior: 0 } },
  ]).length === 1,
);
comprobar("el aviso es el del ERP", AVISO_SIN_PRECIO.includes("no tienen precio asignado"));
comprobar(
  "y antes de mandar al ERP se nombra la partida que falta",
  faltaParaMandarAlErp([{ partida: 2, p: base() }])[0]?.includes("Partida 2") === true,
  faltaParaMandarAlErp([{ partida: 2, p: base() }])[0],
);
comprobar(
  "con lista, no falta nada",
  faltaParaMandarAlErp([{ partida: 2, p: conPrecio }]).length === 0,
);

console.log("\n— El XML que viaja al procedimiento —");

comprobar("son quince atributos", ATRIBUTOS_XML_LOGOTIPOS.length === 15);
comprobar("y el noveno es Importe, no Total", ATRIBUTOS_XML_LOGOTIPOS[8] === "Importe");
const xml = xmlDeLogotipos([{ partida: 1, sku: "PLCSCR0A37M", p: conPrecio, pctIVA: 0.16 }]);
comprobar("el orden es el del ERP", xml.indexOf("POS=") < xml.indexOf("SKU="));
comprobar("lleva la clave del logotipo", xml.includes('Clave="LN25357"'));
comprobar("lleva la clave de la posición, no el texto", xml.includes('Posicion="PI"'));
comprobar("la especificación NO viaja: es del catálogo", !xml.includes("Especificacion"));
comprobar(
  "las comillas y los ampersands del texto se escapan",
  xmlDeLogotipos([
    { partida: 1, sku: "X", p: { ...conPrecio, texto: 'A & "B"' }, pctIVA: 0.16 },
  ]).includes("A &amp; &quot;B&quot;"),
);

console.log("\n— Lo que todavía no tenemos, declarado —");

comprobar("no hay catálogo de precios de bordado", !hayCatalogoDePreciosDeBordado());

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
