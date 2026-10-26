import {
  auditadoCompleto,
  avisoDeHojaIncompleta,
  brechasDeLaHoja,
  CAMPOS_HOJA_ERP,
  codigoBarrasPedido,
  contenedoresConSobrepeso,
  DIGITOS_FOLIO,
  descripcionArreglo,
  direccionFiscalImpresa,
  ESTATUS_QUE_BLOQUEA_IMPRESION,
  faltaParaAuditar,
  faltantesDeLaHoja,
  folioParaReimprimir,
  hayAlMenosUnContenedorAuditado,
  leyendaNumeroImpresion,
  LOGO_AUTORIZADO_PARA_IMPRIMIR,
  motivoAuditoriaIncompleta,
  motivoNoImprime,
  motivoNoReimprime,
  motivoSobrepeso,
  observacionDePosicion,
  pedidoParaReimprimir,
  PESO_MAXIMO_CONTENEDOR,
  posicionesResaltadas,
  PROCESOS_DE_RETRABAJO,
  puedeImprimirse,
  puedeReimprimirse,
  siguienteNumeroImpresion,
  sobrepasaPeso,
  textoComplemento,
  type ContenedorAuditado,
  type DatosDeLaHoja,
  type MovimientosDeRetrabajo,
} from "@/lib/impresion-pedido";
import { ELECCION_INICIAL, type Encabezado, type Entrega, type Partida } from "@/lib/calculo";

/* La hoja impresa del pedido · ImpresionPedidos y AuditarPedido del ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── Datos de prueba ─────────────────────────────────────────────────────── */

const ENCABEZADO: Encabezado = {
  cliente: "ESCUELA PRIMARIA BENITO JUAREZ",
  clienteClave: "C0001",
  rfc: "EPB980101AB1",
  correo: "compras@primaria.mx",
  telefono: "8331234567",
  ordenCompra: "",
  agente: "A12",
  sucursal: "MATRIZ",
  lista: "Menudeo",
  condicionPago: "CONTADO",
  tipoDocumento: "PEDIDO",
  montoApartado: 0,
  registrado: true,
  factura: false,
  regimenFiscal: "601",
  usoCfdi: "G03",
  tipoPersona: "MORAL",
};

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
  paqueteria: "TIENDA",
  fechaEntrega: "",
  fechaAceptada: false,
};

const DOMICILIO: Entrega = {
  ...TIENDA,
  tipo: "DOMICILIO",
  paqueteria: "DHL",
  calle: "Hidalgo",
  numExt: "1200",
  colonia: "Centro",
  codigoPostal: "89000",
  municipio: "Tampico",
  estado: "TAMAULIPAS",
  atencionA: "Marisol",
  telefono: "8331234567",
};

const PARTIDA_LISA: Partida = {
  id: "p1",
  grupo: "PLAYERA",
  modelo: "PL-001",
  descripcion: "PLAYERA POLO BLANCA",
  color: "BLANCO",
  genero: "UNISEX",
  material: "ALGODON",
  mangaBase: "Larga",
  lista: "Menudeo",
  mc: false,
  express: false,
  costoCintas: 0,
  renglones: [
    {
      sku: "PL001M",
      talla: "M",
      cantidad: 10,
      precio: 200,
      manga: "Original",
      recorte: false,
      elecciones: {},
    },
  ],
};

const PARTIDA_CON_BORDADO: Partida = {
  ...PARTIDA_LISA,
  id: "p2",
  renglones: [
    {
      ...PARTIDA_LISA.renglones[0],
      elecciones: {
        "Pecho izquierdo": { ...ELECCION_INICIAL, logo: "LG-99", logoNombre: "ESCUDO" },
      },
    },
  ],
};

const PARTIDA_MANGA_CORTA: Partida = {
  ...PARTIDA_LISA,
  id: "p3",
  mc: true,
  renglones: [{ ...PARTIDA_LISA.renglones[0], manga: "Corta", recorte: true }],
};

const HOJA_MINIMA: DatosDeLaHoja = {
  encabezado: ENCABEZADO,
  partidas: [PARTIDA_LISA],
  entrega: TIENDA,
};

/* ── 1. La comparación contra el papel del ERP ───────────────────────────── */

console.log("\nEl catalogo de campos del papel del ERP");
comprobar("tiene campos catalogados", CAMPOS_HOJA_ERP.length > 0, `${CAMPOS_HOJA_ERP.length}`);
comprobar(
  "cada campo dice donde esta en el ERP",
  CAMPOS_HOJA_ERP.every((c) => c.evidencia.includes(".cs:")),
);
comprobar(
  "cada campo dice que se rompe sin el",
  CAMPOS_HOJA_ERP.every((c) => c.seRompe.trim().length > 20),
);
comprobar(
  "ningun campo con brecha finge tener el dato",
  CAMPOS_HOJA_ERP.every((c) => c.brecha === "" || c.tiene === undefined),
);
comprobar(
  "las claves no se repiten",
  new Set(CAMPOS_HOJA_ERP.map((c) => c.clave)).size === CAMPOS_HOJA_ERP.length,
);

console.log("\nUn pedido de mostrador sin nada especial: casi nada se pierde");
comprobar(
  "la hoja minima no pierde campos",
  faltantesDeLaHoja(HOJA_MINIMA).length === 0,
  JSON.stringify(faltantesDeLaHoja(HOJA_MINIMA).map((c) => c.clave)),
);
comprobar("y por eso no avisa nada", avisoDeHojaIncompleta(HOJA_MINIMA) === "");

console.log("\nEl hueco mas caro: el bordado sin su posicion");
const conBordado: DatosDeLaHoja = { ...HOJA_MINIMA, partidas: [PARTIDA_CON_BORDADO] };
const clavesBordado = faltantesDeLaHoja(conBordado).map((c) => c.clave);
comprobar("se detecta que falta la posicion", clavesBordado.includes("posicionDelBordado"));
comprobar("se detecta que falta el tamano", clavesBordado.includes("tamanoDelBordado"));
comprobar("se detecta que falta la tecnica", clavesBordado.includes("tecnicaDelBordado"));
comprobar(
  "el aviso nombra la posicion",
  avisoDeHojaIncompleta(conBordado).includes("en qué parte de la prenda va cada logo"),
);
comprobar(
  "y le dice a la trabajadora que lo revise con el cliente",
  avisoDeHojaIncompleta(conBordado).includes("antes de que firme"),
);

console.log("\nUn envio a domicilio: el papel de hoy no lleva la direccion");
const aDomicilio: DatosDeLaHoja = { ...HOJA_MINIMA, entrega: DOMICILIO };
const clavesEnvio = faltantesDeLaHoja(aDomicilio).map((c) => c.clave);
comprobar("falta la direccion de entrega", clavesEnvio.includes("direccionEntrega"));
comprobar("falta a nombre de quien llega", clavesEnvio.includes("atencionA"));
comprobar("falta la paqueteria", clavesEnvio.includes("paqueteria"));
comprobar("en tienda no se pide nada de eso", !faltantesDeLaHoja(HOJA_MINIMA).length);

console.log("\nOtros datos que la plataforma YA tiene y no imprime");
comprobar(
  "la orden de compra",
  faltantesDeLaHoja({
    ...HOJA_MINIMA,
    encabezado: { ...ENCABEZADO, ordenCompra: "OC-4471" },
  })
    .map((c) => c.clave)
    .includes("ordenCompra"),
);
comprobar(
  "la marca de manga corta",
  faltantesDeLaHoja({ ...HOJA_MINIMA, partidas: [PARTIDA_MANGA_CORTA] })
    .map((c) => c.clave)
    .includes("mangaCorta"),
);
comprobar(
  "el surtido parcial",
  faltantesDeLaHoja({ ...HOJA_MINIMA, surtirParcial: true })
    .map((c) => c.clave)
    .includes("surtirParcial"),
);
comprobar(
  "las prendas danadas",
  faltantesDeLaHoja({ ...HOJA_MINIMA, prendasDanadas: true })
    .map((c) => c.clave)
    .includes("prendasDanadas"),
);

console.log("\nLo que falta porque no tenemos el dato se declara, no se inventa");
const brechas = brechasDeLaHoja();
comprobar("hay brechas declaradas", brechas.length > 0, `${brechas.length}`);
comprobar(
  "cada brecha dice que hace falta para cerrarla",
  brechas.every((c) => c.brecha.trim().length > 10),
);
comprobar(
  "el codigo de barras es una de ellas",
  brechas.map((c) => c.clave).includes("codigoBarras"),
);
comprobar(
  "la lista de nombres bordados tambien",
  brechas.map((c) => c.clave).includes("nombresBordados"),
);
comprobar(
  "ninguna brecha se cuela en los faltantes de un pedido",
  faltantesDeLaHoja(aDomicilio).every((c) => c.brecha === ""),
);

/* ── 2. Numero de impresion y codigo de barras ───────────────────────────── */

console.log("\nEl numero de impresion, tal como se lee en el papel");
comprobar("la primera dice 1 a. vez", leyendaNumeroImpresion(1) === "1 a. vez");
comprobar("la tercera dice 3 a. vez", leyendaNumeroImpresion(3) === "3 a. vez");

console.log("\nLa vista preliminar no consume numero de impresion");
comprobar("imprimir de verdad suma", siguienteNumeroImpresion(1, true) === 2);
comprobar("la vista previa no suma", siguienteNumeroImpresion(1, false) === 1);

console.log("\nEl codigo de barras: serie + folio sin ceros + guion + impresion");
comprobar(
  "arma el codigo del ERP",
  codigoBarrasPedido("PB000000000012345", 1) === "PB12345-1",
  codigoBarrasPedido("PB000000000012345", 1),
);
comprobar(
  "cada reimpresion tiene su propio codigo",
  codigoBarrasPedido("PB000000000012345", 2) === "PB12345-2",
);
comprobar("un folio que no es folio no inventa codigo", codigoBarrasPedido("P", 1) === "");

/* ── 3. Los candados de impresion ────────────────────────────────────────── */

console.log("\nSolo se imprime con el logo autorizado");
comprobar("son tres marcas", LOGO_AUTORIZADO_PARA_IMPRIMIR.length === 3);
for (const marca of LOGO_AUTORIZADO_PARA_IMPRIMIR) {
  comprobar(`con ${marca} se imprime`, puedeImprimirse({ logoAutorizado: marca, estatus: "E" }));
}
comprobar("con NO no se imprime", !puedeImprimirse({ logoAutorizado: "NO", estatus: "E" }));
comprobar(
  "y el motivo se lee, no se descifra",
  motivoNoImprime({ logoAutorizado: "NO", estatus: "E" }).includes("no está autorizado"),
);
comprobar(
  "el motivo dice por que importa",
  motivoNoImprime({ logoAutorizado: "NO", estatus: "E" }).includes("no se quita de la prenda"),
);

console.log(`\nEl estatus ${ESTATUS_QUE_BLOQUEA_IMPRESION} bloquea la impresion`);
comprobar(
  "aunque el logo este autorizado",
  !puedeImprimirse({ logoAutorizado: "SI", estatus: ESTATUS_QUE_BLOQUEA_IMPRESION }),
);
comprobar(
  "y lo dice",
  motivoNoImprime({ logoAutorizado: "SI", estatus: "A" }).includes("no admite impresión"),
);
comprobar(
  "sin motivo cuando si se puede",
  motivoNoImprime({ logoAutorizado: "SI", estatus: "E" }) === "",
);

console.log("\nReimpresion: logotipos autorizados y pedido cerrado");
comprobar(
  "con todo en orden se reimprime",
  puedeReimprimirse({ logotiposAutorizados: true, pedidoAbierto: false }),
);
comprobar(
  "con logotipos sin autorizar no",
  !puedeReimprimirse({ logotiposAutorizados: false, pedidoAbierto: false }),
);
comprobar(
  "con el pedido abierto tampoco",
  !puedeReimprimirse({ logotiposAutorizados: true, pedidoAbierto: true }),
);
comprobar(
  "el motivo del pedido abierto dice que hacer",
  motivoNoReimprime({ logotiposAutorizados: true, pedidoAbierto: true }).includes("Ciérralo"),
);
comprobar(
  "sin motivo cuando si se puede",
  motivoNoReimprime({ logotiposAutorizados: true, pedidoAbierto: false }) === "",
);

/* ── 4. El folio con el que se pide la reimpresion ───────────────────────── */

console.log("\nEl folio se rellena a 15 digitos, como el ERP");
comprobar("son 15 digitos", DIGITOS_FOLIO === 15);
comprobar("123 se vuelve 000000000000123", folioParaReimprimir("123") === "000000000000123");
comprobar("los ceros de sobra no se suman", folioParaReimprimir("000123").length === 15);
comprobar("las letras se tiran", folioParaReimprimir("PB123") === "000000000000123");
comprobar("sin digitos no hay folio", folioParaReimprimir("PB") === "");

console.log("\nLa reimpresion se pide como el ERP: sucursal, serie y folio por separado");
const rei = pedidoParaReimprimir("PB000000000012345", "MATRIZ");
comprobar("trae la sucursal", rei?.sucursal === "MATRIZ");
comprobar("trae la serie", rei?.serie === "PB");
comprobar("trae el folio a 15 digitos", rei?.folio === "000000000012345", rei?.folio);
comprobar("un folio invalido no arma peticion", pedidoParaReimprimir("P", "MATRIZ") === null);

/* ── 5. Los bloques que arma el papel ────────────────────────────────────── */

console.log("\nLa direccion fiscal en los cuatro renglones del ERP");
const dir = direccionFiscalImpresa({
  rfc: "EPB980101AB1",
  calle: "AV HIDALGO 1200",
  ciudad: "TAMPICO",
  estado: "TAMAULIPAS",
  codigoPostal: "89000",
  pais: "MEXICO",
  referencia: "FRENTE AL PARQUE",
});
comprobar("son cuatro renglones", dir.length === 4);
comprobar("el RFC va en el primero", dir[0] === "RFC: EPB980101AB1");
comprobar("calle y ciudad juntas", dir[1] === "AV HIDALGO 1200 TAMPICO");
comprobar("estado y codigo postal juntos", dir[2] === "TAMAULIPAS 89000");

console.log("\nEl rotulo del pedido complemento");
comprobar("sin complemento no dice nada", textoComplemento("", "") === "");
comprobar(
  "con complemento lo nombra",
  textoComplemento("PB0001", "") === "Complemento del pedido PB0001",
);

console.log("\nEl rotulo del arreglo, literal del ERP");
comprobar("sin arreglo no dice nada", descripcionArreglo(false, false) === "");
comprobar("solo cinta", descripcionArreglo(true, false) === "ARREGLO DE CINTA");
comprobar("solo parche", descripcionArreglo(false, true) === "ARREGLO DE PARCHE");
comprobar("los dos", descripcionArreglo(true, true) === "ARREGLO DE CINTA  Y  PARCHE");

console.log("\nLa observacion de posicion: en mayusculas y con su prefijo");
comprobar(
  "lleva el prefijo Obs:",
  observacionDePosicion("lado izquierdo") === "Obs: LADO IZQUIERDO",
);
comprobar("resalta el lado", posicionesResaltadas("lado izquierdo").includes("LADO IZQUIERDO"));
comprobar(
  "gana la frase larga sobre la corta",
  posicionesResaltadas("izquierdo centrado")[0] === "IZQUIERDO CENTRADO",
  JSON.stringify(posicionesResaltadas("izquierdo centrado")),
);
comprobar(
  "y no lo confunde con CENTRADO a secas",
  !posicionesResaltadas("izquierdo centrado").includes("CENTRADO"),
);
comprobar("centrado a secas si se resalta", posicionesResaltadas("centrado")[0] === "CENTRADO");
comprobar("sin posicion no resalta nada", posicionesResaltadas("con cuidado").length === 0);

/* ── 6. Lo que se revisa antes de dar el pedido por bueno ────────────────── */

const SIN_MOVIMIENTOS: MovimientosDeRetrabajo = {
  entroArreglos: 0,
  salioArreglos: 0,
  entroBordados: 0,
  salioBordados: 0,
  entroSerigrafia: 0,
  salioSerigrafia: 0,
};

const CAJA: ContenedorAuditado = {
  contenedor: "CNT001",
  articulos: 10,
  variacion: 0,
  retrabajos: "DEMP",
  peso: 10,
  paqueteria: 1,
};

console.log("\nUn pedido con bordado tuvo que entrar y salir de bordados");
comprobar("son tres procesos", PROCESOS_DE_RETRABAJO.length === 3);
const conBord = [{ ...CAJA, retrabajos: "BORD" }];
const faltanBord = faltaParaAuditar(conBord, SIN_MOVIMIENTOS);
comprobar("falta la entrada", faltanBord.includes("El pedido no ha entrado a BORDADOS"));
comprobar("falta la salida", faltanBord.includes("El pedido no ha salido de BORDADOS"));
comprobar(
  "con entrada y salida no falta nada",
  faltaParaAuditar(conBord, { ...SIN_MOVIMIENTOS, entroBordados: 1, salioBordados: 1 }).length ===
    0,
);
comprobar(
  "un pedido sin retrabajo no pide nada",
  faltaParaAuditar([CAJA], SIN_MOVIMIENTOS).length === 0,
);
comprobar(
  "arreglos y serigrafia se revisan igual",
  faltaParaAuditar([{ ...CAJA, retrabajos: "ARRE,SERI" }], SIN_MOVIMIENTOS).length === 4,
);
comprobar(
  "el aviso explica la consecuencia",
  motivoAuditoriaIncompleta(faltanBord).includes("regresa completo"),
);
comprobar("sin faltantes no dice nada", motivoAuditoriaIncompleta([]) === "");

console.log("\nEl auditado se cierra cuando no queda pieza por contar");
comprobar("todo contado", auditadoCompleto([CAJA, { ...CAJA, contenedor: "CNT002" }]));
comprobar("con variacion no", !auditadoCompleto([CAJA, { ...CAJA, variacion: 3 }]));
comprobar("sin cajas no hay auditado completo", !auditadoCompleto([]));
comprobar(
  "pero un solo contenedor contado ya cuenta para el pedido general",
  hayAlMenosUnContenedorAuditado([CAJA, { ...CAJA, variacion: 3 }]),
);
comprobar(
  "y sin ninguno completo, no",
  !hayAlMenosUnContenedorAuditado([{ ...CAJA, variacion: 3 }]),
);

console.log(`\nEl tope de peso del contenedor: ${PESO_MAXIMO_CONTENEDOR} kg`);
comprobar("el tope es el del ERP", PESO_MAXIMO_CONTENEDOR === 23.3);
comprobar("justo en el tope pasa", !sobrepasaPeso({ ...CAJA, peso: 23.3 }));
comprobar("un gramo mas no", sobrepasaPeso({ ...CAJA, peso: 23.301 }));
comprobar(
  "solo aplica a la paqueteria con tope",
  !sobrepasaPeso({ ...CAJA, peso: 30, paqueteria: 3 }),
);
comprobar(
  "se nombra la caja pasada",
  contenedoresConSobrepeso([CAJA, { ...CAJA, contenedor: "CNT009", peso: 30 }])[0] === "CNT009",
);
comprobar(
  "el motivo dice que hacer",
  motivoSobrepeso([{ ...CAJA, peso: 30 }]).includes("Repártela"),
);
comprobar("sin sobrepeso no dice nada", motivoSobrepeso([CAJA]) === "");

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
