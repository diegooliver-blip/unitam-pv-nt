import {
  ARREGLOS_REALES,
  avisoArregloSinPrecio,
  avisoTiempoArreglo,
  avisoVinilPendiente,
  CODIGO_ACCION_DESCUENTO,
  descuentoAutorizado,
  destajoSerigrafia,
  entraMarcadoSerigrafia,
  esTipoArreglo,
  estadoQueExige,
  ESTADO_AUTORIZADA,
  ESTADO_SOLICITADA,
  faltaCatalogoArreglo,
  faltaSolicitudDescuento,
  filtroVinil,
  montoDescuentoAplicable,
  motivoCantidadSerigrafia,
  motivoDescuento,
  nombreArreglo,
  operariosQueSeGuardan,
  PERFILES_QUE_AUTORIZAN,
  PERFILES_QUE_GENERAN,
  precioArregloDelErp,
  puedeAccionDescuento,
  puedeCambiarCodigoArreglo,
  puedeReasignarDescuento,
  semanaDestajoPorOmision,
  solicitudesQueProceden,
  type SolicitudDescuento,
  type TrabajoVinil,
} from "@/lib/arreglos-descuentos";

/* Arreglos, descuentos, vinil y serigrafia · modulos Arreglos, SolicitudDesctos,
 * Vinil y Serigrafia del ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ─────────────────────────── Arreglos ─────────────────────────── */

console.log("\nLos arreglos que el ERP mide son tres, ni uno mas");
comprobar("son tres", ARREGLOS_REALES.length === 3);
comprobar(
  "cinta, manga corta y parche",
  ["CINTA", "MANGA_CORTA", "PARCHE"].every((t) => esTipoArreglo(t)),
);
comprobar("un cuarto arreglo no existe", !esTipoArreglo("DOBLADILLO"));
comprobar("MC es Manga Corta", nombreArreglo("MANGA_CORTA") === "Recorte de manga");
comprobar(
  "el ERP les dice Cintas, MC y Parches",
  ARREGLOS_REALES.map((a) => a.abreviatura).join("/") === "Cintas/MC/Parches",
);

console.log("\nBRECHA: el ERP no le pone precio a ningun arreglo");
for (const a of ARREGLOS_REALES) {
  comprobar(`${a.nombre} sin precio de fuente`, precioArregloDelErp(a.tipo) === null);
}
const aviso = avisoArregloSinPrecio("MANGA_CORTA");
comprobar("el aviso dice que no viene de UNITAM", aviso.includes("no viene de UNITAM"));
comprobar("y dice que alla se mide en minutos", aviso.includes("minutos"));

console.log("\nCatalogo de arreglos: que falta para guardarlo");
const ARREGLO_OK = {
  codigo: "ARR-01",
  descripcion: "Recorte manga",
  operacion: 10,
  tiempoMinutos: 4.5,
};
comprobar("completo no falta nada", faltaCatalogoArreglo(ARREGLO_OK, true).length === 0);
comprobar(
  "sin codigo no se da de alta",
  faltaCatalogoArreglo({ ...ARREGLO_OK, codigo: "" }, true).some((f) => f.campo === "codigo"),
);
comprobar(
  "al editar el codigo ya no se pide",
  faltaCatalogoArreglo({ ...ARREGLO_OK, codigo: "" }, false).length === 0,
);
comprobar(
  "sin descripcion no se guarda",
  faltaCatalogoArreglo({ ...ARREGLO_OK, descripcion: "  " }, true).some(
    (f) => f.campo === "descripcion",
  ),
);
comprobar(
  "operacion con decimales no pasa",
  faltaCatalogoArreglo({ ...ARREGLO_OK, operacion: 1.5 }, true).some(
    (f) => f.campo === "operacion",
  ),
);
comprobar(
  "tiempo negativo no pasa",
  faltaCatalogoArreglo({ ...ARREGLO_OK, tiempoMinutos: -1 }, true).some(
    (f) => f.campo === "tiempoMinutos",
  ),
);
comprobar("vacio falta todo", faltaCatalogoArreglo({}, true).length === 4);

console.log("\nEl codigo del arreglo se congela al darlo de alta");
comprobar("en alta si se captura", puedeCambiarCodigoArreglo(true));
comprobar("en edicion no se toca", !puedeCambiarCodigoArreglo(false));

console.log("\nTiempo cero: se guarda pero se avisa");
comprobar("cero avisa", avisoTiempoArreglo(0)?.includes("cero minutos") === true);
comprobar("con tiempo no avisa", avisoTiempoArreglo(4.5) === null);

/* ─────────────────── Semana de destajo ─────────────────── */

console.log("\nEl destajo se paga por la semana que YA cerro: lunes a viernes");
const LUNES = new Date(2026, 8, 14); // lunes 14 de septiembre de 2026
const semanaLunes = semanaDestajoPorOmision(LUNES);
comprobar(
  "desde el lunes anterior",
  semanaLunes.desde.getDay() === 1 && semanaLunes.desde.getDate() === 7,
  semanaLunes.desde.toDateString(),
);
comprobar(
  "hasta el viernes anterior",
  semanaLunes.hasta.getDay() === 5 && semanaLunes.hasta.getDate() === 11,
  semanaLunes.hasta.toDateString(),
);

let siempreLunesAViernes = true;
let siempreAntesDeHoy = true;
for (let i = 0; i < 28; i += 1) {
  const hoy = new Date(2026, 8, 1 + i);
  const s = semanaDestajoPorOmision(hoy);
  if (s.desde.getDay() !== 1 || s.hasta.getDay() !== 5) siempreLunesAViernes = false;
  if (!(s.hasta.getTime() < hoy.getTime())) siempreAntesDeHoy = false;
  if (Math.round((s.hasta.getTime() - s.desde.getTime()) / 86400000) !== 4) {
    siempreLunesAViernes = false;
  }
}
comprobar("cualquier dia del mes cae lunes-viernes", siempreLunesAViernes);
comprobar("y nunca incluye hoy", siempreAntesDeHoy);

/* ─────────────────────── Descuentos ─────────────────────── */

const PASO = {
  fecha: "2026-09-12",
  estatus: "AUTORIZADA",
  usuario: "GTE01",
  nombreUsuario: "Marisol",
};
const PENDIENTE: SolicitudDescuento = {
  solicitud: 5501,
  sucursal: "MATRIZ",
  agente: "A-12",
  cliente: "CTE-900",
  nomina: "10234",
  documento: "FAC-00123",
  monto: 350,
  idEstatus: ESTADO_SOLICITADA,
  observaciones: "",
  bitacora: [],
};
const AUTORIZADA: SolicitudDescuento = {
  ...PENDIENTE,
  idEstatus: ESTADO_AUTORIZADA,
  bitacora: [PASO],
};
const AUTORIZADA_SIN_FIRMA: SolicitudDescuento = {
  ...PENDIENTE,
  idEstatus: ESTADO_AUTORIZADA,
  bitacora: [],
};

console.log("\nUn descuento es dinero: por omision NADIE autoriza");
comprobar("sin perfil no autoriza", !puedeAccionDescuento("AUTORIZAR", undefined));
comprobar("perfil nulo no autoriza", !puedeAccionDescuento("AUTORIZAR", null));
comprobar("perfil desconocido no autoriza", !puedeAccionDescuento("AUTORIZAR", 7));
comprobar("perfil roto no autoriza", !puedeAccionDescuento("AUTORIZAR", NaN));
comprobar("sin perfil no genera", !puedeAccionDescuento("GENERAR", undefined));
comprobar("perfil desconocido no genera", !puedeAccionDescuento("GENERAR", 14));

console.log("\nLos dos padrones del ERP son distintos");
comprobar(
  "autorizan los perfiles 1 y 14",
  PERFILES_QUE_AUTORIZAN.every((p) => puedeAccionDescuento("AUTORIZAR", p)) &&
    PERFILES_QUE_AUTORIZAN.every((p) => puedeAccionDescuento("RECHAZAR", p)),
);
comprobar(
  "generan los perfiles 1, 9 y 32",
  PERFILES_QUE_GENERAN.every((p) => puedeAccionDescuento("GENERAR", p)),
);
comprobar("quien autoriza no siempre genera", !puedeAccionDescuento("GENERAR", 14));
comprobar("quien genera no siempre autoriza", !puedeAccionDescuento("AUTORIZAR", 9));

console.log("\nCada accion exige su estado y manda su codigo");
comprobar("autorizar exige solicitada", estadoQueExige("AUTORIZAR") === ESTADO_SOLICITADA);
comprobar("rechazar exige solicitada", estadoQueExige("RECHAZAR") === ESTADO_SOLICITADA);
comprobar("generar exige autorizada", estadoQueExige("GENERAR") === ESTADO_AUTORIZADA);
comprobar(
  "los codigos del ERP son 1, 2 y 3",
  CODIGO_ACCION_DESCUENTO.AUTORIZAR === 1 &&
    CODIGO_ACCION_DESCUENTO.RECHAZAR === 2 &&
    CODIGO_ACCION_DESCUENTO.GENERAR === 3,
);

console.log("\nMarcar lo que no procede no hace nada, pero aqui si se dice");
comprobar(
  "autorizar solo toca las pendientes",
  solicitudesQueProceden("AUTORIZAR", 1, [PENDIENTE, AUTORIZADA]).length === 1,
);
comprobar(
  "generar solo toca las autorizadas",
  solicitudesQueProceden("GENERAR", 9, [PENDIENTE, AUTORIZADA])[0]?.idEstatus === ESTADO_AUTORIZADA,
);
comprobar(
  "sin permiso no procede ninguna",
  solicitudesQueProceden("AUTORIZAR", 9, [PENDIENTE]).length === 0,
);
comprobar(
  "sin permiso el motivo lo dice",
  motivoDescuento("AUTORIZAR", 9, [PENDIENTE]).includes("no puede autorizar"),
);
comprobar("sin marcar lo dice", motivoDescuento("AUTORIZAR", 1, []).includes("No marcaste"));
comprobar(
  "si ya las movieron lo dice",
  motivoDescuento("AUTORIZAR", 1, [AUTORIZADA]).includes("ya las movieron"),
);
comprobar(
  "avisa cuantas quedan fuera",
  motivoDescuento("AUTORIZAR", 1, [PENDIENTE, AUTORIZADA]).includes("las otras 1"),
);
comprobar("todo en regla no dice nada", motivoDescuento("AUTORIZAR", 1, [PENDIENTE]) === "");

console.log("\nSin firma no hay descuento: nunca 'si' por omision");
comprobar("una pendiente no esta autorizada", !descuentoAutorizado(PENDIENTE));
comprobar("estado 102 sin bitacora tampoco", !descuentoAutorizado(AUTORIZADA_SIN_FIRMA));
comprobar(
  "bitacora sin usuario tampoco",
  !descuentoAutorizado({ ...AUTORIZADA, bitacora: [{ ...PASO, usuario: "  " }] }),
);
comprobar("autorizada y firmada si", descuentoAutorizado(AUTORIZADA));

console.log("\nEl monto no baja del total mientras no este firmado");
comprobar("pendiente descuenta cero", montoDescuentoAplicable(PENDIENTE) === 0);
comprobar("sin firma descuenta cero", montoDescuentoAplicable(AUTORIZADA_SIN_FIRMA) === 0);
comprobar("firmada descuenta su monto", montoDescuentoAplicable(AUTORIZADA) === 350);
comprobar(
  "monto negativo descuenta cero",
  montoDescuentoAplicable({ ...AUTORIZADA, monto: -50 }) === 0,
);

console.log("\nUna solicitud siempre trae documento, cliente, nomina y monto");
comprobar("completa no falta nada", faltaSolicitudDescuento(PENDIENTE).length === 0);
comprobar(
  "sin factura no se manda",
  faltaSolicitudDescuento({ ...PENDIENTE, documento: "" }).some((f) => f.campo === "documento"),
);
comprobar(
  "sin nomina no se le carga a nadie",
  faltaSolicitudDescuento({ ...PENDIENTE, nomina: "" }).some((f) => f.campo === "nomina"),
);
comprobar(
  "monto en cero no es descuento",
  faltaSolicitudDescuento({ ...PENDIENTE, monto: 0 }).some((f) => f.campo === "monto"),
);
comprobar("vacia falta todo", faltaSolicitudDescuento({}).length === 5);

console.log("\nReasignar solo mientras sigue pendiente");
comprobar("pendiente si", puedeReasignarDescuento(PENDIENTE));
comprobar("autorizada no", !puedeReasignarDescuento(AUTORIZADA));

/* ───────────────────────── Vinil ───────────────────────── */

console.log("\nEl vinil solo tiene dos estados y el tablero nunca queda vacio");
comprobar("ambos marcados manda 2", filtroVinil(true, true, "PENDIENTE").codigo === 2);
comprobar("solo pendientes manda 0", filtroVinil(true, false, "TERMINADO").codigo === 0);
comprobar("solo terminados manda 1", filtroVinil(false, true, "PENDIENTE").codigo === 1);
const apagaPendiente = filtroVinil(false, false, "PENDIENTE");
comprobar(
  "apagar pendientes enciende terminados",
  apagaPendiente.terminados && apagaPendiente.codigo === 1,
);
const apagaTerminado = filtroVinil(false, false, "TERMINADO");
comprobar(
  "apagar terminados enciende pendientes",
  apagaTerminado.pendientes && apagaTerminado.codigo === 0,
);

const VINIL: TrabajoVinil = {
  pedido: "MAT-00987",
  nombre: "ESCUELA SOR JUANA",
  descripcion: "VINIL ESPALDA",
  cantidad: 40,
  fechaImpresion: "",
  fechaTermina: "",
  disenador: "",
  estado: "PENDIENTE",
  sucursal: "MATRIZ",
};
comprobar(
  "pendiente avisa que sigue en cola",
  avisoVinilPendiente(VINIL)?.includes("cola de diseño") === true,
);
comprobar("terminado no avisa", avisoVinilPendiente({ ...VINIL, estado: "TERMINADO" }) === null);

/* ─────────────────────── Serigrafia ─────────────────────── */

console.log("\nSerigrafia: tres tarifas distintas, redondeadas una por una");
const TARIFA = { porImpresionChica: 0.85, porImpresionGrande: 1.35, porMuestra: 2.5 };
comprobar(
  "chicas, grandes y muestras suman",
  destajoSerigrafia({ impresionesChicas: 100, impresionesGrandes: 50, muestras: 4 }, TARIFA) ===
    85 + 67.5 + 10,
);
comprobar(
  "sin produccion no hay destajo",
  destajoSerigrafia({ impresionesChicas: 0, impresionesGrandes: 0, muestras: 0 }, TARIFA) === 0,
);
comprobar(
  "chica y grande NO son la misma tarifa",
  destajoSerigrafia({ impresionesChicas: 10, impresionesGrandes: 0, muestras: 0 }, TARIFA) !==
    destajoSerigrafia({ impresionesChicas: 0, impresionesGrandes: 10, muestras: 0 }, TARIFA),
);
comprobar(
  "se redondea cada concepto, no el total",
  destajoSerigrafia(
    { impresionesChicas: 3, impresionesGrandes: 3, muestras: 0 },
    { porImpresionChica: 1.005, porImpresionGrande: 1.005, porMuestra: 0 },
  ) === 6.04,
  String(
    destajoSerigrafia(
      { impresionesChicas: 3, impresionesGrandes: 3, muestras: 0 },
      { porImpresionChica: 1.005, porImpresionGrande: 1.005, porMuestra: 0 },
    ),
  ),
);

console.log("\nLa cantidad de serigrafia nunca es negativa");
comprobar("cero pasa", motivoCantidadSerigrafia(0) === null);
comprobar("negativa se rechaza", motivoCantidadSerigrafia(-1)?.includes("menor a cero") === true);

console.log("\nEl ayudante entra desmarcado; del tablero solo se guarda lo marcado");
comprobar("ayudante desmarcado", !entraMarcadoSerigrafia(1));
comprobar("no ayudante marcado", entraMarcadoSerigrafia(0));
comprobar(
  "solo se guarda lo marcado",
  operariosQueSeGuardan([
    { seleccionado: true, numero: 1 },
    { seleccionado: false, numero: 2 },
  ]).length === 1,
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
