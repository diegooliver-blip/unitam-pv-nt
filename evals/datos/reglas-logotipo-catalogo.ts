import {
  claveBase,
  claveUsable,
  confirmacionDeOperacion,
  estadoDeCobro,
  extensionDelArte,
  faltaParaBuscar,
  faltaParaProducir,
  fechaDeLaSolicitud,
  listoParaProducir,
  nombreEstatus,
  nombreTipoSolicitud,
  OPERACIONES_CATALOGO,
  parecidosEnResultados,
  PERFILES_INCIDENCIA,
  PERFILES_MANTENIMIENTO,
  puedeDarMantenimiento,
  puedeEnviarIncidencia,
  rangoInicialDelListado,
  rastroDeEdicion,
  rutaArteLogotipo,
  siguientePasoDelContorno,
  sinCliente,
  tieneHermanaEnCatalogo,
  type LogotipoEnCola,
  type RenglonCatalogo,
  type SolicitudDeLogotipo,
} from "@/lib/logotipo-catalogo";
import { LOGOS_NORTE } from "@/server/logotipos/indice.server";

/* El catálogo del logotipo · Logotipos, LogosSinContorno y LogosDiseniadora
 * del ERP. La última sección mide las reglas contra el índice real de 26 859
 * logotipos, no contra ejemplos inventados. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\n— La clave no puede romper el emparejado del ERP —");
comprobar("una clave normal pasa", claveUsable("LN25357A"));
comprobar("una con apostrofo no", !claveUsable("LN25'357"));
comprobar("una con comilla no", !claveUsable('LN25"357'));
comprobar("vacia no", !claveUsable("   "));

console.log("\n— Los tres catalogos de una letra —");
comprobar("S es Solicitado", nombreEstatus("S") === "Solicitado");
comprobar("A es Autorizado", nombreEstatus("A") === "Autorizado");
comprobar("C es Cancelado", nombreEstatus("C") === "Cancelado");
comprobar("una letra desconocida no se inventa", nombreEstatus("Z") === "Sin estatus");
comprobar("N es Nuevo", nombreTipoSolicitud("n") === "Nuevo");
comprobar("R es Recodificacion", nombreTipoSolicitud("R") === "Recodificación");
comprobar("M es Modificacion", nombreTipoSolicitud("M") === "Modificación");
comprobar("vacio no se inventa", nombreTipoSolicitud("") === "Sin tipo");

console.log("\n— Una modificacion se fecha por cuando se modifico —");
comprobar(
  "tipo M toma la fecha de modificacion",
  fechaDeLaSolicitud("M", "2026-01-01", "2026-06-01") === "2026-06-01",
);
comprobar(
  "tipo N toma la de generacion",
  fechaDeLaSolicitud("N", "2026-01-01", "2026-06-01") === "2026-01-01",
);
comprobar(
  "tipo R tambien la de generacion",
  fechaDeLaSolicitud("R", "2026-01-01", "2026-06-01") === "2026-01-01",
);

console.log("\n— El cobro tiene TRES estados, no dos —");
const yaCobrado = estadoDeCobro("S");
const pendiente = estadoDeCobro("N");
const antiguo = estadoDeCobro("");
comprobar(
  "S ya cobrado y no se vuelve a cobrar",
  yaCobrado.etiqueta === "Ya cobrado" && !yaCobrado.seCobra,
);
comprobar(
  "N pendiente y si se cobra",
  pendiente.etiqueta === "Pendiente de cobro" && pendiente.seCobra,
);
comprobar(
  "vacio es ANTIGUO, no un hueco",
  antiguo.etiqueta === "Anterior al sistema de cobro" && !antiguo.seCobra,
);
comprobar("y el ANTIGUO dice que se pregunte", antiguo.porQue.includes("pregunta"));
comprobar(
  "los tres explican por que",
  [yaCobrado, pendiente, antiguo].every((e) => e.porQue.length > 20),
);

console.log("\n— La bandera del arte se lee AL REVES, y asi se replica —");
comprobar("ExistePNG verdadero pide .jpg", extensionDelArte(true) === "jpg");
comprobar("ExistePNG falso pide .png", extensionDelArte(false) === "png");
comprobar(
  "la ruta es sucursal + clave + extension",
  rutaArteLogotipo("NORTE", "LN25357", false) === "NORTE/LN25357.png",
);

console.log("\n— Listo para bordarse: las TRES condiciones a la vez —");
const LISTO: LogotipoEnCola = {
  clave: "LN25357",
  contorno: 1,
  anchoX: 8.5,
  altoY: 4.2,
  observaciones: "Bordado a dos hilos",
  imagenCargada: true,
  puntos: 12,
};
comprobar("completo, listo", listoParaProducir(LISTO));
comprobar("sin contorno, no", !listoParaProducir({ ...LISTO, contorno: 0 }));
comprobar("sin ancho, no", !listoParaProducir({ ...LISTO, anchoX: 0 }));
comprobar("sin alto, no", !listoParaProducir({ ...LISTO, altoY: 0 }));
comprobar("listo no le falta nada", faltaParaProducir(LISTO).length === 0);
comprobar(
  "vacio le faltan las tres",
  faltaParaProducir({ ...LISTO, contorno: 0, anchoX: 0, altoY: 0 }).length === 3,
);

console.log("\n— Las puertas del ERP siguen cerradas, pero ahora dicen por que —");
comprobar(
  "el que ya esta listo no tiene siguiente paso",
  siguientePasoDelContorno(LISTO).paso === "nada",
);

const sinObs = siguientePasoDelContorno({ ...LISTO, contorno: 0, puntos: 0, observaciones: "" });
comprobar("sin observaciones no se marca contorno", sinObs.paso === "nada");
comprobar("y se dice que faltan observaciones", sinObs.motivo.includes("observaciones"));

const sinMedidas = siguientePasoDelContorno({ ...LISTO, contorno: 0, puntos: 0, anchoX: 0 });
comprobar("sin ancho toca capturar medidas primero", sinMedidas.paso === "capturar-medidas");
comprobar("y se dice por que", sinMedidas.motivo.includes("centímetros"));

const sinAlto = siguientePasoDelContorno({ ...LISTO, contorno: 0, puntos: 0, altoY: 0 });
comprobar("sin alto tambien", sinAlto.paso === "capturar-medidas");

const conPuntos = siguientePasoDelContorno({ ...LISTO, contorno: 0, puntos: 7 });
comprobar("con puntos ya marcados no se re-marca", conPuntos.paso === "nada");

const sinArte = siguientePasoDelContorno({
  ...LISTO,
  contorno: 0,
  puntos: 0,
  imagenCargada: false,
});
comprobar("sin arte cargado no se marca", sinArte.paso === "nada");
comprobar("y se dice que el arte no cargo", sinArte.motivo.includes("no cargó"));

const puedeMarcar = siguientePasoDelContorno({ ...LISTO, contorno: 0, puntos: 0 });
comprobar("con todo en su lugar, a marcar", puedeMarcar.paso === "marcar-contorno");

console.log("\n— El rastro de edicion se acumula —");
comprobar("primero T", rastroDeEdicion("", "T") === "T");
comprobar("luego C se suma", rastroDeEdicion("T", "C") === "T,C");
comprobar("y sigue acumulando", rastroDeEdicion("T,C", "C") === "T,C,C");

console.log("\n— Quien puede mover el catalogo —");
comprobar("son dos perfiles", PERFILES_MANTENIMIENTO.length === 2);
comprobar("perfil 11 si", puedeDarMantenimiento(11));
comprobar("perfil 1 si", puedeDarMantenimiento(1));
comprobar("perfil 18 NO da mantenimiento", !puedeDarMantenimiento(18));
comprobar("perfil cualquiera no", !puedeDarMantenimiento(7));
comprobar("la incidencia admite uno mas", PERFILES_INCIDENCIA.length === 3);

console.log("\n— Doce operaciones, y cada una dice lo suyo —");
comprobar("son doce", OPERACIONES_CATALOGO.length === 12);
comprobar(
  "los doce codigos son distintos",
  new Set(OPERACIONES_CATALOGO.map((o) => o[0])).size === 12,
);
comprobar(
  "todos son de dos letras",
  OPERACIONES_CATALOGO.every((o) => o[0].length === 2),
);
comprobar(
  "ninguno usa la confirmacion generica del ERP",
  OPERACIONES_CATALOGO.every((o) => !o[2].includes("desea continuar")),
);
comprobar(
  "las doce confirmaciones son distintas entre si",
  new Set(OPERACIONES_CATALOGO.map((o) => o[2])).size === 12,
);
comprobar(
  "eliminar avisa que no se deshace",
  confirmacionDeOperacion("EL").includes("No se puede deshacer"),
);
comprobar(
  "eliminar solicitud tambien",
  confirmacionDeOperacion("ES").includes("No se puede deshacer"),
);
comprobar(
  "corregir fecha de bordado NO lo dice",
  !confirmacionDeOperacion("FB").includes("No se puede deshacer"),
);
comprobar("un codigo inventado no devuelve texto", confirmacionDeOperacion("ZZ") === "");

console.log("\n— La incidencia cabe en una ventana exacta —");
const VENTANA: SolicitudDeLogotipo = {
  fechaImpresion: "2026-09-01",
  fechaDiseno: "",
  fechaTermina: "",
  fechaAutoriza: "",
};
comprobar("impresa y sin nada mas: si", puedeEnviarIncidencia(VENTANA, 11));
comprobar("perfil 18 tambien", puedeEnviarIncidencia(VENTANA, 18));
comprobar("perfil 1 tambien", puedeEnviarIncidencia(VENTANA, 1));
comprobar("otro perfil no", !puedeEnviarIncidencia(VENTANA, 7));
comprobar("sin imprimir, no", !puedeEnviarIncidencia({ ...VENTANA, fechaImpresion: "" }, 11));
comprobar("ya diseñada, no", !puedeEnviarIncidencia({ ...VENTANA, fechaDiseno: "2026-09-02" }, 11));
comprobar(
  "ya terminada, no",
  !puedeEnviarIncidencia({ ...VENTANA, fechaTermina: "2026-09-03" }, 11),
);
comprobar(
  "ya autorizada, no",
  !puedeEnviarIncidencia({ ...VENTANA, fechaAutoriza: "2026-09-04" }, 11),
);

console.log("\n— Dos modos de busqueda en el mismo cuadro —");
comprobar("sin clave y sin sucursal, se pide sucursal", faltaParaBuscar("", "") !== "");
comprobar("el aviso se lee", faltaParaBuscar("", "").includes("sucursal"));
comprobar("sin clave pero con sucursal, corre", faltaParaBuscar("NORTE", "") === "");
comprobar("con clave, corre aunque no haya sucursal", faltaParaBuscar("", "LN25357") === "");

console.log("\n— El listado nunca abre el catalogo completo —");
const rango = rangoInicialDelListado(new Date(2026, 8, 14));
comprobar(
  "arranca el dia 1 del mes en curso",
  rango.desde.getDate() === 1 && rango.desde.getMonth() === 8,
);
comprobar("y termina hoy", rango.hasta.getDate() === 14);

console.log("\n— Claves que se parecen: forma, nunca interpretacion —");
comprobar("la letra final se quita", claveBase("LN25357A") === "LN25357");
comprobar("una clave que acaba en digito no cambia", claveBase("LN25357") === "LN25357");
comprobar("no se toca lo que no tiene digito antes", claveBase("VINSCH") === "VINSCH");
const CLAVES = new Set(["LN25357", "LN25357A", "LN99999B"]);
comprobar("con base presente, hay hermana", tieneHermanaEnCatalogo("LN25357A", CLAVES));
comprobar("la base misma no es hermana de nadie", !tieneHermanaEnCatalogo("LN25357", CLAVES));
comprobar("sin base presente, no", !tieneHermanaEnCatalogo("LN99999B", CLAVES));

const RESULTADOS: RenglonCatalogo[] = [
  {
    clave: "LN25357",
    sucursal: "NORTE",
    descripcion: "FERRETERIA JIMENEZ",
    cliente: "CLIENTE UNO",
  },
  {
    clave: "LN25357A",
    sucursal: "NORTE",
    descripcion: "FERRETERIA JIMENEZ",
    cliente: "CLIENTE UNO",
  },
  { clave: "LN11111", sucursal: "NORTE", descripcion: "TALLER DEL GOLFO", cliente: "" },
];
const parecidos = parecidosEnResultados(RESULTADOS);
comprobar(
  "se detecta el par que se llama igual",
  parecidos.some((p) => p.motivo === "misma-descripcion"),
);
comprobar(
  "el aviso nombra las dos claves",
  parecidos.some((p) => p.claves.includes("LN25357") && p.claves.includes("LN25357A")),
);
comprobar(
  "el aviso pide ver el arte",
  parecidos.some((p) => p.aviso.includes("arte")),
);
comprobar(
  "el que no se parece a nadie no aparece",
  !parecidos.some((p) => p.claves.includes("LN11111")),
);
comprobar("sin parecidos no se avisa nada", parecidosEnResultados([RESULTADOS[2]]).length === 0);
comprobar("se cuentan los que no traen cliente", sinCliente(RESULTADOS).length === 1);

console.log("\n— Contra el indice real de Sucursal Norte, no contra ejemplos —");
const INDICE: RenglonCatalogo[] = LOGOS_NORTE.map((f) => ({
  clave: f[0],
  sucursal: "NORTE",
  descripcion: f[1],
  cliente: f[2],
}));
const clavesReales = new Set(INDICE.map((f) => f.clave));
const conHermana = INDICE.filter((f) => tieneHermanaEnCatalogo(f.clave, clavesReales));
const mismaDesc = conHermana.filter((f) => {
  const base = INDICE.find((x) => x.clave === claveBase(f.clave));
  return base !== undefined && base.descripcion === f.descripcion;
});
const huerfanos = sinCliente(INDICE);
const noLN = INDICE.filter((f) => !f.clave.startsWith("LN"));

comprobar("el indice trae 26 859 logotipos", INDICE.length === 26859, String(INDICE.length));
comprobar("no hay claves repetidas", clavesReales.size === INDICE.length);
comprobar(
  "6 710 claves tienen hermana en el catalogo",
  conHermana.length === 6710,
  `${conHermana.length} de ${INDICE.length}`,
);
comprobar(
  "6 556 de ellas repiten la descripcion palabra por palabra",
  mismaDesc.length === 6556,
  String(mismaDesc.length),
);
comprobar(
  "9 592 logotipos no traen cliente: ese camino esta cerrado para el 36 %",
  huerfanos.length === 9592,
  `${huerfanos.length} de ${INDICE.length}`,
);
comprobar(
  "45 claves no empiezan con LN en un indice rotulado Norte",
  noLN.length === 45,
  noLN
    .slice(0, 6)
    .map((f) => f.clave)
    .join(" "),
);
comprobar(
  "todas las claves reales son usables sin romper el emparejado",
  INDICE.every((f) => claveUsable(f.clave)),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
