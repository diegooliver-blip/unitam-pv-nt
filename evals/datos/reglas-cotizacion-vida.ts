import {
  BRECHAS_COTIZACION,
  COTIZACION_SIEMPRE_EDITABLE,
  duplicarCotizacion,
  edicionDeCotizacion,
  edicionDePedido,
  faltaParaGuardar,
  faltaParaPedidoConAnticipo,
  generarPedidoDesdeCotizacion,
  logotiposSinPrecio,
  montosDelServidor,
  textoAnticipo,
  vaANombreDeProspecto,
  type CotizacionViva,
} from "@/lib/cotizacion-vida";
import {
  calcularTotales,
  ELECCION_INICIAL,
  type Eleccion,
  type Encabezado,
  type Entrega,
  type Opciones,
  type Partida,
} from "@/lib/calculo";
import { IVA_FRONTERA, IVA_NACIONAL } from "@/lib/datos-reales";
import { precioBordado } from "@/lib/bordado";
import { PROSPECTO_VACIO } from "@/lib/cotizacion";

/* La vida de la cotizacion · modulo Cotizaciones del ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── Datos de prueba ─────────────────────────────────────────────────────── */

const ENC: Encabezado = {
  cliente: "UNIFORMES DEL GOLFO SA DE CV",
  clienteClave: "C00123",
  rfc: "UGO900101AAA",
  correo: "",
  telefono: "",
  ordenCompra: "",
  agente: "MARISOL",
  sucursal: "EJERCITO",
  lista: "MENUDEO",
  condicionPago: "CONTADO",
  tipoDocumento: "COTIZACION",
  montoApartado: 0,
  registrado: true,
  factura: false,
  regimenFiscal: "601",
  usoCfdi: "G03",
  tipoPersona: "MORAL",
};

const ENT_LOCAL: Entrega = {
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
  paqueteria: "TIENDA",
  fechaEntrega: "",
  fechaAceptada: false,
};

const ENT_ENVIO: Entrega = {
  ...ENT_LOCAL,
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
  fechaEntrega: "2026-10-01",
  fechaAceptada: true,
};

const OPC: Opciones = {
  surtirParcial: false,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: true,
};

/** SKU real del catalogo oficial: CLISRG0J64, talla UN, MENUDEO $293.10. */
const SKU_REAL = "CLISRG0J64";
const PRECIO_VIGENTE_MENUDEO = 293.1;
const PRECIO_VIGENTE_MAYOREO = 279.31;

const eleccion = (tipo: string, tamano: Eleccion["tamano"]): Eleccion => ({
  ...ELECCION_INICIAL,
  logo: "LG-IMSS",
  logoNombre: "IMSS",
  tipo,
  tamano,
});

function partida(
  cantidad: number,
  precio: number,
  elecciones: Record<string, Eleccion> = {},
  lista = "MENUDEO",
): Partida {
  return {
    id: "p1",
    grupo: "PT_ACCESOR",
    modelo: "CHALECO RESCATISTA",
    descripcion: "CHALECO RESCATISTA GAB",
    color: "NARANJA",
    genero: "",
    material: "",
    mangaBase: "",
    lista,
    mc: false,
    express: false,
    costoCintas: 0,
    renglones: [
      {
        sku: SKU_REAL,
        talla: "UN",
        cantidad,
        precio,
        manga: "Original",
        recorte: false,
        elecciones,
      },
    ],
  };
}

const COT: CotizacionViva = {
  folio: "CTA00000000123456",
  encabezado: ENC,
  prospecto: PROSPECTO_VACIO,
  partidas: [partida(10, PRECIO_VIGENTE_MENUDEO)],
  entrega: ENT_LOCAL,
};

/* ── 1. El checklist completo de guardado ────────────────────────────────── */

console.log("\nGuardar una cotizacion: el checklist del ERP, completo");
comprobar(
  "completa no le falta nada",
  faltaParaGuardar(COT).length === 0,
  JSON.stringify(faltaParaGuardar(COT).map((f) => f.id)),
);
comprobar(
  "sin cliente ni prospecto se bloquea",
  faltaParaGuardar({ ...COT, encabezado: { ...ENC, cliente: "" } }).some((f) => f.id === "quien"),
);
comprobar(
  "sin vendedora se bloquea",
  faltaParaGuardar({ ...COT, encabezado: { ...ENC, agente: "" } }).some((f) => f.id === "agente"),
);
comprobar(
  "con la vendedora en puros espacios tambien",
  faltaParaGuardar({ ...COT, encabezado: { ...ENC, agente: "   " } }).some(
    (f) => f.id === "agente",
  ),
);
comprobar(
  "sin una sola prenda se bloquea",
  faltaParaGuardar({ ...COT, partidas: [] }).some((f) => f.id === "partidas"),
);
comprobar(
  "con prendas en cantidad cero tambien",
  faltaParaGuardar({ ...COT, partidas: [partida(0, PRECIO_VIGENTE_MENUDEO)] }).some(
    (f) => f.id === "partidas",
  ),
);
comprobar(
  "sin paqueteria ni entrega local se bloquea",
  faltaParaGuardar({ ...COT, entrega: { ...ENT_LOCAL, paqueteria: "" } }).some(
    (f) => f.id === "paqueteria",
  ),
);
comprobar(
  "con paqueteria elegida pasa",
  !faltaParaGuardar({ ...COT, entrega: ENT_ENVIO }).some((f) => f.id === "paqueteria"),
);
comprobar(
  "los errores se acumulan, no para en el primero",
  faltaParaGuardar({
    ...COT,
    encabezado: { ...ENC, cliente: "", agente: "" },
    partidas: [],
    entrega: { ...ENT_LOCAL, paqueteria: "" },
  }).length === 4,
);
comprobar(
  "el prospecto tambien puede cotizar",
  faltaParaGuardar({
    ...COT,
    encabezado: { ...ENC, cliente: "" },
    prospecto: { nombre: "TALLER LOS PINOS", contacto: "Rosa", telefono: "8331112233" },
  }).length === 0,
);
comprobar(
  "pero el prospecto sin contacto no",
  faltaParaGuardar({
    ...COT,
    encabezado: { ...ENC, cliente: "" },
    prospecto: { nombre: "TALLER LOS PINOS", contacto: "", telefono: "8331112233" },
  }).some((f) => f.id === "contacto"),
);

/* ── 2. Ningun logotipo sin precio ───────────────────────────────────────── */

console.log("\nNingun logotipo sin precio (el que la plataforma se estaba comiendo)");

const CON_LOGO_OK = partida(10, PRECIO_VIGENTE_MENUDEO, {
  "PECHO IZQ": eleccion("Bordado", "chico"),
});
/* Hasta el 2026-09-15 esta partida era «Bordado / Mediano», que aparecía sin
 * precio. No lo estaba: el ERP lo cotiza en $54.31 (LG001C) y la plataforma lo
 * cobraba en CERO porque buscaba el artículo leyendo descripciones. Arreglado
 * en catalogo-oficial.ts. El caso que sí queda sin precio es una técnica que no
 * está en el catálogo: ahí no hay artículo que cobrar y el pedido se detiene. */
const CON_LOGO_SIN_PRECIO = partida(10, PRECIO_VIGENTE_MENUDEO, {
  "PECHO IZQ": eleccion("Pin", "mediano"),
});
const CON_LOGO_SIN_TECNICA = partida(10, PRECIO_VIGENTE_MENUDEO, {
  "PECHO IZQ": eleccion("", "chico"),
});

comprobar("Bordado Chico si tiene precio y pasa", logotiposSinPrecio([CON_LOGO_OK]).length === 0);
comprobar(
  "una tecnica fuera del catalogo se detiene",
  logotiposSinPrecio([CON_LOGO_SIN_PRECIO]).length === 1,
);
comprobar(
  "Bordado Mediano YA tiene precio: es LG001C, $54.31",
  precioBordado("Bordado", "mediano") === 54.31,
  `precioBordado devuelve ${precioBordado("Bordado", "mediano")}`,
);
comprobar(
  "y un Bordado Chico cuesta el de UN logotipo, no el de dos",
  precioBordado("Bordado", "chico") === 38.79,
  `precioBordado devuelve ${precioBordado("Bordado", "chico")}`,
);
comprobar(
  "y el aviso nombra la tecnica que no existe",
  logotiposSinPrecio([CON_LOGO_SIN_PRECIO])[0]!.tipo === "Pin",
);
comprobar(
  "sin tecnica elegida tampoco se guarda",
  logotiposSinPrecio([CON_LOGO_SIN_TECNICA]).length === 1,
);
comprobar(
  "el aviso nombra la posicion",
  logotiposSinPrecio([CON_LOGO_SIN_TECNICA])[0]!.posicion === "PECHO IZQ",
);
comprobar(
  "Bordado con Aplicacion Grande YA no cae: el ERP lo cotiza",
  logotiposSinPrecio([
    partida(5, PRECIO_VIGENTE_MENUDEO, { ESPALDA: eleccion("Bordado con Aplicación", "grande") }),
  ]).length === 0,
);
comprobar(
  "una eleccion vacia no cuenta como logotipo",
  logotiposSinPrecio([
    partida(5, PRECIO_VIGENTE_MENUDEO, { ESPALDA: { ...ELECCION_INICIAL, tipo: "" } }),
  ]).length === 0,
);
comprobar(
  "el logotipo sin precio bloquea el guardado",
  faltaParaGuardar({ ...COT, partidas: [CON_LOGO_SIN_PRECIO] }).some((f) => f.id === "logotipos"),
);
comprobar(
  "y el logotipo con precio no",
  faltaParaGuardar({ ...COT, partidas: [CON_LOGO_OK] }).length === 0,
);
comprobar(
  "con dos logotipos malos lo dice en plural",
  faltaParaGuardar({
    ...COT,
    partidas: [
      partida(10, PRECIO_VIGENTE_MENUDEO, {
        "PECHO IZQ": eleccion("Pin", "mediano"),
        ESPALDA: eleccion("Pin", "chico"),
      }),
    ],
  })
    .find((f) => f.id === "logotipos")!
    .que.includes("2 logotipos"),
);

/* ── 3. Generar pedido obliga a guardar primero ──────────────────────────── */

console.log("\nGenerar pedido obliga a guardar primero");
comprobar(
  "cotizacion completa: guarda y abre el pedido",
  generarPedidoDesdeCotizacion(COT).abrePedido,
);
comprobar("y no reclama nada", generarPedidoDesdeCotizacion(COT).motivo === "");

const INTENTO_ROTO = generarPedidoDesdeCotizacion({ ...COT, partidas: [] });
comprobar("sin partidas NO guarda", !INTENTO_ROTO.seGuarda);
comprobar("y por lo tanto NO abre el pedido", !INTENTO_ROTO.abrePedido);
comprobar("dice que hay que guardar antes", INTENTO_ROTO.motivo.includes("guardar"));
comprobar("y entrega la lista de lo que falta", INTENTO_ROTO.faltan.length > 0);
comprobar(
  "un logotipo sin precio tambien detiene el pedido",
  !generarPedidoDesdeCotizacion({ ...COT, partidas: [CON_LOGO_SIN_PRECIO] }).abrePedido,
);

/* ── 4. Duplicar ─────────────────────────────────────────────────────────── */

console.log("\nDuplicar: sin folio, sin fecha, en tienda y con los precios de hoy");

const VIEJA: CotizacionViva = {
  ...COT,
  entrega: ENT_ENVIO,
  // Precio de hace meses: $200 donde hoy la lista dice $293.10.
  partidas: [partida(10, 200)],
};
const DUP = duplicarCotizacion(VIEJA);

comprobar("la copia nace sin folio", DUP.copia.folio === "");
comprobar("sin fecha de entrega", DUP.copia.entrega.fechaEntrega === "");
comprobar("y sin fecha aceptada", !DUP.copia.entrega.fechaAceptada);
comprobar("la paqueteria regresa a entrega local", DUP.copia.entrega.paqueteria === "TIENDA");
comprobar("y el tipo de entrega tambien", DUP.copia.entrega.tipo === "TIENDA");
comprobar(
  "el precio se vuelve a leer de la lista vigente",
  DUP.copia.partidas[0]!.renglones[0]!.precio === PRECIO_VIGENTE_MENUDEO,
  `${DUP.copia.partidas[0]!.renglones[0]!.precio}`,
);
comprobar("sin avisos cuando el articulo sigue vivo", DUP.avisos.length === 0);
comprobar("la cotizacion original NO se toca", VIEJA.partidas[0]!.renglones[0]!.precio === 200);
comprobar("ni su folio", VIEJA.folio === "CTA00000000123456");
comprobar("ni su paqueteria", VIEJA.entrega.paqueteria === "Estafeta");

const DUP_MAYOREO = duplicarCotizacion({
  ...COT,
  partidas: [partida(10, 1, {}, "MAYOREO")],
});
comprobar(
  "el precio vigente respeta la lista de la partida",
  DUP_MAYOREO.copia.partidas[0]!.renglones[0]!.precio === PRECIO_VIGENTE_MAYOREO,
  `${DUP_MAYOREO.copia.partidas[0]!.renglones[0]!.precio}`,
);

const DUP_CERO = duplicarCotizacion({ ...COT, partidas: [partida(10, 0)] });
comprobar(
  "un renglon en cero sigue en cero: no se le inventa precio",
  DUP_CERO.copia.partidas[0]!.renglones[0]!.precio === 0,
);
comprobar("y no genera aviso", DUP_CERO.avisos.length === 0);

const CON_SKU_MUERTO: Partida = {
  ...partida(10, 200),
  renglones: [{ ...partida(10, 200).renglones[0]!, sku: "NO-EXISTE-YA" }],
};
const DUP_MUERTO = duplicarCotizacion({ ...COT, partidas: [CON_SKU_MUERTO] });
comprobar("un SKU que ya no existe se avisa", DUP_MUERTO.avisos.length === 1);
comprobar(
  "y el aviso nombra el SKU y la talla",
  DUP_MUERTO.avisos[0]!.que.includes("NO-EXISTE-YA") && DUP_MUERTO.avisos[0]!.que.includes("UN"),
);
comprobar(
  "no se le inventa precio nuevo: queda el viejo, declarado",
  DUP_MUERTO.copia.partidas[0]!.renglones[0]!.precio === 200,
);

// La lista PLATINO existe, pero este articulo no esta cotizado en ella.
const DUP_SIN_LISTA = duplicarCotizacion({
  ...COT,
  partidas: [partida(10, 200, {}, "PLATINO")],
});
comprobar(
  "una lista en la que el articulo no esta cotizado se avisa",
  DUP_SIN_LISTA.avisos.length === 1,
);
comprobar("y el aviso nombra la lista", DUP_SIN_LISTA.avisos[0]!.lista === "PLATINO");
comprobar(
  "el precio viejo se queda tal cual, no se sustituye por el de otra lista",
  DUP_SIN_LISTA.copia.partidas[0]!.renglones[0]!.precio === 200,
);

const DUP_LOGOS = duplicarCotizacion({ ...COT, partidas: [CON_LOGO_OK] });
DUP_LOGOS.copia.partidas[0]!.renglones[0]!.elecciones["PECHO IZQ"] = eleccion("Vinil", "grande");
comprobar(
  "editar los logotipos de la copia NO toca el original",
  CON_LOGO_OK.renglones[0]!.elecciones["PECHO IZQ"]!.tipo === "Bordado",
);

/* ── 5. La cotizacion siempre editable; el pedido no ─────────────────────── */

console.log("\nLa cotizacion nunca se congela");
comprobar("la constante lo dice", COTIZACION_SIEMPRE_EDITABLE === true);
comprobar("y la funcion tambien", edicionDeCotizacion().editable === true);
comprobar("con motivo que se lee", edicionDeCotizacion().motivo.includes("ajustar"));

console.log("\nEl pedido que nace de una cotizacion");
const DESDE_COT = edicionDePedido({
  origenCotizacion: "CTA00000000123456",
  estatus: "",
  existeDocProspecto: false,
});
comprobar("sigue siendo editable en captura", DESDE_COT.editable);
comprobar("pero llega con el prospecto bloqueado", DESDE_COT.prospectoBloqueado);
comprobar(
  "y con el vinculo a la cotizacion a la vista",
  DESDE_COT.vinculo === "Cotización CTA00000000123456",
);
comprobar("con motivo que se lee", DESDE_COT.motivo.includes("cotización"));

const SOLO = edicionDePedido({
  origenCotizacion: "",
  estatus: "",
  existeDocProspecto: false,
});
comprobar("un pedido que nace solo no bloquea el prospecto", !SOLO.prospectoBloqueado);
comprobar("y no muestra vinculo", SOLO.vinculo === "");

const CON_DOCS = edicionDePedido({
  origenCotizacion: "",
  estatus: "A",
  existeDocProspecto: true,
});
comprobar("un prospecto con documentos queda bloqueado igual", CON_DOCS.prospectoBloqueado);
comprobar("estatus A sigue siendo captura", CON_DOCS.editable);

const YA_SALIO = edicionDePedido({
  origenCotizacion: "",
  estatus: "J",
  existeDocProspecto: false,
});
comprobar("estatus J: el pedido ya salio y no es editable", !YA_SALIO.editable);
comprobar("y por eso el prospecto queda bloqueado", YA_SALIO.prospectoBloqueado);
comprobar(
  "el estatus se lee sin importar mayusculas ni espacios",
  edicionDePedido({ origenCotizacion: "", estatus: " a ", existeDocProspecto: false }).editable,
);

/* ── 6. Los montos nunca vienen del cliente ──────────────────────────────── */

console.log("\nLos montos los calcula el servidor, no el cliente");
const PARTIDAS = [partida(10, PRECIO_VIGENTE_MENUDEO)];
const REAL = calcularTotales(PARTIDAS, OPC, "EJERCITO");

const LIMPIO = montosDelServidor(PARTIDAS, OPC, "EJERCITO");
comprobar("sin montos capturados no hay suplantacion", !LIMPIO.suplantacion);
comprobar("y el total es el calculado", LIMPIO.totales.total === REAL.total);

const MENTIRA = montosDelServidor(PARTIDAS, OPC, "EJERCITO", { total: 1 });
comprobar("con un total capturado de $1 se detecta", MENTIRA.suplantacion);
comprobar(
  "y el total sigue siendo el real",
  MENTIRA.totales.total === REAL.total,
  `${MENTIRA.totales.total}`,
);
comprobar("con aviso que se lee", MENTIRA.aviso.includes("no cuadra"));
comprobar(
  "tambien si mienten el subtotal",
  montosDelServidor(PARTIDAS, OPC, "EJERCITO", { subtotal: 0 }).suplantacion,
);
comprobar(
  "tambien si mienten el IVA",
  montosDelServidor(PARTIDAS, OPC, "EJERCITO", { iva: 0 }).suplantacion,
);
comprobar(
  "un total capturado correcto no es suplantacion",
  !montosDelServidor(PARTIDAS, OPC, "EJERCITO", { total: REAL.total }).suplantacion,
);
comprobar(
  "medio centavo de diferencia por redondeo se tolera",
  !montosDelServidor(PARTIDAS, OPC, "EJERCITO", { total: REAL.total + 0.004 }).suplantacion,
);
comprobar(
  "un centavo completo ya no",
  montosDelServidor(PARTIDAS, OPC, "EJERCITO", { total: REAL.total + 0.01 }).suplantacion,
);

console.log("\nEl IVA no es 16 % fijo: depende de la sucursal");
comprobar(
  "Tampico va al 16 %",
  montosDelServidor(PARTIDAS, OPC, "EJERCITO").totales.tasaIva === IVA_NACIONAL,
);
/* Diego, 2026-12-07: la tasa del ERP de la sucursal (sustituye el 16 % fijo). */
comprobar(
  "Reynosa (frontera) va al 8 % del ERP",
  montosDelServidor(PARTIDAS, OPC, "REYNOSA").totales.tasaIva === IVA_FRONTERA &&
    IVA_FRONTERA === 0.08,
);
comprobar(
  "y el total cambia con la sucursal",
  montosDelServidor(PARTIDAS, OPC, "REYNOSA").totales.total <
    montosDelServidor(PARTIDAS, OPC, "EJERCITO").totales.total,
);
comprobar(
  "el total capturado al 16 % no vale en una sucursal al 8 %",
  montosDelServidor(PARTIDAS, OPC, "REYNOSA", { total: REAL.total }).suplantacion,
);

/* ── 7. El anticipo y sus bordes exactos ─────────────────────────────────── */

console.log("\nEl anticipo del pedido: los bordes exactos");
// 10 piezas x $293.10 + IVA 16 % = $3,399.96. Pasa de $3,000: aplica el 50 %.
const TOT = calcularTotales(PARTIDAS, OPC, "EJERCITO");
const MITAD = TOT.total / 2;
comprobar("el pedido de prueba pasa del umbral", TOT.total > 3000, `${TOT.total.toFixed(2)}`);

const conApartado = (monto: number) =>
  faltaParaPedidoConAnticipo({ ...ENC, montoApartado: monto }, PROSPECTO_VACIO, TOT);

comprobar(
  "sin un peso de anticipo no hay pedido",
  conApartado(0).some((f) => f.id === "anticipo"),
);
comprobar(
  "exactamente el 50 % SI pasa",
  !conApartado(MITAD).some((f) => f.id === "anticipo"),
  `${MITAD.toFixed(2)}`,
);
comprobar(
  "el 50 % menos un centavo NO pasa",
  conApartado(MITAD - 0.01).some((f) => f.id === "anticipo"),
);
comprobar(
  "el 50 % mas un centavo pasa",
  !conApartado(MITAD + 0.01).some((f) => f.id === "anticipo"),
);
comprobar(
  "exactamente el total pasa",
  !conApartado(TOT.total).some((f) => f.id === "anticipo-excede"),
);
comprobar(
  "un centavo mas que el total NO pasa",
  conApartado(TOT.total + 0.01).some((f) => f.id === "anticipo-excede"),
);
comprobar(
  "y se dice por que",
  conApartado(TOT.total + 1)
    .find((f) => f.id === "anticipo-excede")!
    .que.includes("no puede pasar del total"),
);
comprobar(
  "la cotizacion, en cambio, no pide ni un peso",
  faltaParaGuardar({ ...COT, encabezado: { ...ENC, montoApartado: 0 } }).length === 0,
);
comprobar(
  "un pedido de $3,000 o menos se cobra completo",
  textoAnticipo(calcularTotales([partida(1, 100)], OPC, "EJERCITO")).includes("monto total"),
);
comprobar("y uno mayor admite el 50 %", textoAnticipo(TOT).includes("50 %"));
comprobar("sin total no se dice nada", textoAnticipo(calcularTotales([], OPC, "EJERCITO")) === "");

console.log("\nEl prospecto y el pedido");
comprobar(
  "una cotizacion a nombre de prospecto se reconoce",
  vaANombreDeProspecto({
    ...COT,
    encabezado: { ...ENC, cliente: "" },
    prospecto: { nombre: "TALLER LOS PINOS", contacto: "Rosa", telefono: "8331112233" },
  }),
);
comprobar("y una a nombre de cliente no", !vaANombreDeProspecto(COT));
comprobar(
  "el prospecto no puede tener pedido, y se le explica nombrandolo",
  faltaParaPedidoConAnticipo(
    { ...ENC, cliente: "", montoApartado: TOT.total },
    { nombre: "TALLER LOS PINOS", contacto: "Rosa", telefono: "8331112233" },
    TOT,
  )
    .find((f) => f.id === "cliente")!
    .que.includes("TALLER LOS PINOS"),
);

console.log("\nLo que todavia no se puede revisar, declarado");
comprobar("hay brechas declaradas", BRECHAS_COTIZACION.length === 4);
comprobar(
  "las cintas incompletas son una de ellas",
  BRECHAS_COTIZACION.some((b) => b.includes("cinta")),
);
comprobar(
  "el Envio Directo $99 es otra",
  BRECHAS_COTIZACION.some((b) => b.includes("Envío Directo")),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
